#include <mpi.h>
#include "common.hpp"
#include "image_loader.hpp"
#include "preprocessing.hpp"
#include "postprocessing.hpp"
#include "metrics.hpp"
#include "serial_engine.hpp"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <numeric>
#include <sstream>

#ifdef _OPENMP
#include <omp.h>
#endif

namespace fs = std::filesystem;

static std::string get_arg(int argc, char** argv, const std::string& flag, const std::string& def = "") {
    for (int i = 1; i < argc - 1; i++) {
        if (std::string(argv[i]) == flag) return std::string(argv[i + 1]);
    }
    return def;
}

static bool has_flag(int argc, char** argv, const std::string& flag) {
    for (int i = 1; i < argc; i++) {
        if (std::string(argv[i]) == flag) return true;
    }
    return false;
}

// Halo-exchanged 3x3 morphological pass (erode=0, dilate=1) over distributed rows
static void distributed_morph_3x3(const std::vector<uchar>& local_in,
                                  std::vector<uchar>& local_out,
                                  int local_rows,
                                  int width,
                                  int rank,
                                  int world_size,
                                  bool is_dilate,
                                  int omp_threads,
                                  double& comm_ms_accum) {
    std::vector<uchar> top_halo(width, 0);
    std::vector<uchar> bot_halo(width, 0);

    double t_comm0 = MPI_Wtime();
    if (local_rows > 0) {
        int up_rank = (rank > 0) ? rank - 1 : MPI_PROC_NULL;
        int dn_rank = (rank < world_size - 1) ? rank + 1 : MPI_PROC_NULL;

        // Send top row up, receive bottom halo from down
        MPI_Sendrecv(local_in.data(), width, MPI_UNSIGNED_CHAR, up_rank, 10,
                     bot_halo.data(), width, MPI_UNSIGNED_CHAR, dn_rank, 10,
                     MPI_COMM_WORLD, MPI_STATUS_IGNORE);

        // Send bottom row down, receive top halo from up
        MPI_Sendrecv(local_in.data() + (local_rows - 1) * width, width, MPI_UNSIGNED_CHAR, dn_rank, 11,
                     top_halo.data(), width, MPI_UNSIGNED_CHAR, up_rank, 11,
                     MPI_COMM_WORLD, MPI_STATUS_IGNORE);
    }
    comm_ms_accum += (MPI_Wtime() - t_comm0) * 1000.0;

    auto get_px = [&](int r, int c) -> uchar {
        if (c < 0 || c >= width) return is_dilate ? 0 : 255;
        if (r < 0) return (rank == 0) ? (is_dilate ? 0 : 255) : top_halo[c];
        if (r >= local_rows) return (rank == world_size - 1) ? (is_dilate ? 0 : 255) : bot_halo[c];
        return local_in[r * width + c];
    };

#ifdef _OPENMP
    omp_set_num_threads(omp_threads);
    #pragma omp parallel for schedule(static) if(omp_threads > 1)
#endif
    for (int r = 0; r < local_rows; r++) {
        for (int c = 0; c < width; c++) {
            uchar val = is_dilate ? 0 : 255;
            for (int dr = -1; dr <= 1; dr++) {
                for (int dc = -1; dc <= 1; dc++) {
                    uchar p = get_px(r + dr, c + dc);
                    val = is_dilate ? std::max(val, p) : std::min(val, p);
                }
            }
            local_out[r * width + c] = val;
        }
    }
}

int main(int argc, char** argv) {
    int provided = 0;
    MPI_Init_thread(&argc, &argv, MPI_THREAD_FUNNELED, &provided);

    int rank = 0, world_size = 1;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &world_size);

    std::string pathA   = get_arg(argc, argv, "--imageA");
    std::string pathB   = get_arg(argc, argv, "--imageB");
    std::string gt_path = get_arg(argc, argv, "--gt");
    std::string outdir  = get_arg(argc, argv, "--outdir", "results");
    bool no_images      = has_flag(argc, argv, "--no-images");

    PipelineConfig cfg;
    cfg.target_size = std::atoi(get_arg(argc, argv, "--size", "0").c_str());
    cfg.threshold   = std::atoi(get_arg(argc, argv, "--threshold", "30").c_str());
    cfg.threads     = std::max(1, std::atoi(get_arg(argc, argv, "--threads", "1").c_str()));
    cfg.warmup_runs = std::atoi(get_arg(argc, argv, "--warmup", "2").c_str());
    cfg.repeats     = std::max(1, std::atoi(get_arg(argc, argv, "--repeats", "5").c_str()));
    cfg.open_ksize  = std::atoi(get_arg(argc, argv, "--open-ksize", "3").c_str());
    cfg.close_ksize = std::atoi(get_arg(argc, argv, "--close-ksize", "5").c_str());
    cfg.min_area    = std::atoi(get_arg(argc, argv, "--min-area", "0").c_str());
    bool is_hybrid  = has_flag(argc, argv, "--hybrid") || (cfg.threads > 1);

    LoadedPair lp;
    PreprocessedPair pp;
    int meta[4] = {0, 0, 1, cfg.threshold}; // height, width, channels, threshold

    if (rank == 0) {
        if (pathA.empty() || pathB.empty()) {
            std::cerr << "ERROR: --imageA and --imageB are required.\n";
            MPI_Abort(MPI_COMM_WORLD, 1);
        }
        lp = load_image_pair(pathA, pathB, gt_path, cfg);
        pp = preprocess_images(lp.imgA_color, lp.imgB_color, cfg);
        meta[0] = pp.procA.rows;
        meta[1] = pp.procA.cols;
        meta[2] = pp.procA.channels();
        meta[3] = cfg.threshold;
    }

    MPI_Bcast(meta, 4, MPI_INT, 0, MPI_COMM_WORLD);
    int height   = meta[0];
    int width    = meta[1];
    int channels = meta[2];
    int thresh   = meta[3];

    // Uneven row partitioning across MPI ranks
    std::vector<int> row_counts(world_size), row_starts(world_size);
    std::vector<int> sendcounts_in(world_size), displs_in(world_size);
    std::vector<int> sendcounts_out(world_size), displs_out(world_size);

    int base_rows = height / world_size;
    int rem_rows  = height % world_size;
    int r_offset  = 0;
    for (int i = 0; i < world_size; i++) {
        row_counts[i] = base_rows + (i < rem_rows ? 1 : 0);
        row_starts[i] = r_offset;
        sendcounts_out[i] = row_counts[i] * width;
        displs_out[i]     = r_offset * width;
        sendcounts_in[i]  = sendcounts_out[i] * channels;
        displs_in[i]      = displs_out[i] * channels;
        r_offset += row_counts[i];
    }

    int local_rows = row_counts[rank];
    std::vector<uchar> local_A(local_rows * width * channels);
    std::vector<uchar> local_B(local_rows * width * channels);
    std::vector<uchar> local_diff(local_rows * width);
    std::vector<uchar> local_mask(local_rows * width);
    std::vector<uchar> local_morph(local_rows * width);

    cv::Mat full_diff, full_mask;
    if (rank == 0) {
        full_diff.create(height, width, CV_8UC1);
        full_mask.create(height, width, CV_8UC1);
    }

    int omp_t = is_hybrid ? cfg.threads : 1;

    auto run_mpi_once = [&](double& out_compute_ms, double& out_comm_ms, double& out_total_ms) {
        MPI_Barrier(MPI_COMM_WORLD);
        double t_tot0 = MPI_Wtime();
        double t_comm = 0.0;

        double t_c0 = MPI_Wtime();
        MPI_Scatterv(rank == 0 ? pp.procA.data : nullptr, sendcounts_in.data(), displs_in.data(), MPI_UNSIGNED_CHAR,
                     local_A.data(), local_rows * width * channels, MPI_UNSIGNED_CHAR, 0, MPI_COMM_WORLD);
        MPI_Scatterv(rank == 0 ? pp.procB.data : nullptr, sendcounts_in.data(), displs_in.data(), MPI_UNSIGNED_CHAR,
                     local_B.data(), local_rows * width * channels, MPI_UNSIGNED_CHAR, 0, MPI_COMM_WORLD);
        t_comm += (MPI_Wtime() - t_c0) * 1000.0;

        double t_comp0 = MPI_Wtime();
#ifdef _OPENMP
        omp_set_num_threads(omp_t);
        #pragma omp parallel for schedule(static) if(omp_t > 1)
#endif
        for (int r = 0; r < local_rows; r++) {
            for (int c = 0; c < width; c++) {
                int idx = r * width + c;
                int d = std::abs(static_cast<int>(local_A[idx]) - static_cast<int>(local_B[idx]));
                local_diff[idx] = static_cast<uchar>(d);
                local_mask[idx] = (d > thresh) ? 255 : 0;
            }
        }
        double local_comp_ms = (MPI_Wtime() - t_comp0) * 1000.0;

        // Halo-exchanged morphological opening step (erode -> dilate) across MPI boundaries
        if (cfg.open_ksize > 1) {
            std::vector<uchar> tmp_erode(local_rows * width);
            distributed_morph_3x3(local_mask, tmp_erode, local_rows, width, rank, world_size, false, omp_t, t_comm);
            distributed_morph_3x3(tmp_erode, local_morph, local_rows, width, rank, world_size, true, omp_t, t_comm);
        } else {
            local_morph = local_mask;
        }

        double t_g0 = MPI_Wtime();
        MPI_Gatherv(local_diff.data(), local_rows * width, MPI_UNSIGNED_CHAR,
                    rank == 0 ? full_diff.data : nullptr, sendcounts_out.data(), displs_out.data(), MPI_UNSIGNED_CHAR,
                    0, MPI_COMM_WORLD);
        MPI_Gatherv(local_mask.data(), local_rows * width, MPI_UNSIGNED_CHAR,
                    rank == 0 ? full_mask.data : nullptr, sendcounts_out.data(), displs_out.data(), MPI_UNSIGNED_CHAR,
                    0, MPI_COMM_WORLD);
        t_comm += (MPI_Wtime() - t_g0) * 1000.0;

        double local_tot_ms = (MPI_Wtime() - t_tot0) * 1000.0;
        MPI_Reduce(&local_comp_ms, &out_compute_ms, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);
        MPI_Reduce(&t_comm, &out_comm_ms, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);
        MPI_Reduce(&local_tot_ms, &out_total_ms, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);
    };

    double c_ms = 0, cm_ms = 0, tot_ms = 0;
    for (int w = 0; w < cfg.warmup_runs; w++) {
        run_mpi_once(c_ms, cm_ms, tot_ms);
    }

    std::vector<double> comp_list, comm_list, tot_list;
    for (int r = 0; r < cfg.repeats; r++) {
        run_mpi_once(c_ms, cm_ms, tot_ms);
        comp_list.push_back(c_ms);
        comm_list.push_back(cm_ms);
        tot_list.push_back(tot_ms);
    }

    if (rank == 0) {
        auto med = [](std::vector<double> v) {
            std::sort(v.begin(), v.end());
            return (v.size() % 2 == 0) ? 0.5 * (v[v.size() / 2 - 1] + v[v.size() / 2]) : v[v.size() / 2];
        };
        double med_tot  = med(tot_list);
        double med_comp = med(comp_list);
        double med_comm = med(comm_list);
        double mean_tot = std::accumulate(tot_list.begin(), tot_list.end(), 0.0) / tot_list.size();

        // Serial reference for correctness & speedup
        DetectionOutput serial_out = run_serial_detection(pp.procA, pp.procB, lp.imgB_color, cfg);
        CorrectnessMetrics corr = compare_with_reference(full_mask, serial_out.binary_mask);

        DetectionOutput mpi_out;
        mpi_out.difference = full_diff;
        mpi_out.binary_mask = full_mask;
        run_postprocessing(mpi_out, lp.imgB_color, cfg);

        if (!no_images) {
            fs::create_directories(outdir);
            cv::imwrite(outdir + "/difference.png", mpi_out.difference);
            cv::imwrite(outdir + "/binary_mask.png", mpi_out.binary_mask);
            cv::imwrite(outdir + "/refined_mask.png", mpi_out.refined_mask);
            cv::imwrite(outdir + "/overlay.png", mpi_out.overlay);
            cv::imwrite(outdir + "/regions_overlay.png", mpi_out.regions_overlay);
        }

        double speedup = (serial_out.timings.total_ms > 0 && med_tot > 0)
                         ? serial_out.timings.total_ms / med_tot : 1.0;
        int total_workers = world_size * omp_t;
        double efficiency = speedup / total_workers;

        std::string method_name = is_hybrid
            ? ("hybrid_mpi" + std::to_string(world_size) + "_omp" + std::to_string(omp_t))
            : ("mpi_" + std::to_string(world_size) + "p");
        std::string btype = is_hybrid ? "hybrid_mpi_openmp" : "mpi";

        std::ostringstream json;
        json << "{\"width\":" << width << ",\"height\":" << height
             << ",\"results\":[{"
             << "\"method\":\"" << method_name << "\","
             << "\"backend_type\":\"" << btype << "\","
             << "\"width\":" << width << ",\"height\":" << height << ","
             << "\"pixels\":" << (static_cast<int64_t>(width) * height) << ","
             << "\"threads\":" << omp_t << ","
             << "\"mpi_procs\":" << world_size << ","
             << "\"preprocess_ms\":" << pp.elapsed_ms << ","
             << "\"compute_ms\":" << med_comp << ","
             << "\"comm_ms\":" << med_comm << ","
             << "\"postprocess_ms\":" << mpi_out.timings.postprocess_ms << ","
             << "\"total_ms\":" << med_tot << ","
             << "\"mean_ms\":" << mean_tot << ","
             << "\"speedup\":" << speedup << ","
             << "\"efficiency\":" << efficiency << ","
             << "\"exact_match\":" << (corr.exact_match ? "true" : "false") << ","
             << "\"mismatched_pixels\":" << corr.mismatched_pixels << ","
             << "\"max_pixel_diff\":" << corr.max_pixel_diff << ","
             << "\"mean_abs_error\":" << corr.mean_abs_error << ","
             << "\"regions_count\":" << mpi_out.regions.size();

        if (lp.have_gt) {
            AccuracyMetrics acc = compute_accuracy(mpi_out.refined_mask, lp.ground_truth);
            json << ",\"accuracy\":{"
                 << "\"TP\":" << acc.TP << ",\"FP\":" << acc.FP
                 << ",\"FN\":" << acc.FN << ",\"TN\":" << acc.TN
                 << ",\"precision\":" << acc.precision
                 << ",\"recall\":" << acc.recall
                 << ",\"f1\":" << acc.f1
                 << ",\"iou\":" << acc.iou
                 << ",\"pixel_accuracy\":" << acc.pixel_accuracy << "}";
        } else {
            json << ",\"accuracy\":null";
        }
        json << "}],\"partitions\":[";
        for (int i = 0; i < world_size; i++) {
            if (i > 0) json << ",";
            json << "{\"rank\":" << i
                 << ",\"start_row\":" << row_starts[i]
                 << ",\"row_count\":" << row_counts[i] << "}";
        }
        json << "]}";
        std::cout << json.str() << std::endl;
    }

    MPI_Finalize();
    return 0;
}
