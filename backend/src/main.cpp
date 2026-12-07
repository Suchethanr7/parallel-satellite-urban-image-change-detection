#include "common.hpp"
#include "image_loader.hpp"
#include "preprocessing.hpp"
#include "postprocessing.hpp"
#include "metrics.hpp"
#include "serial_engine.hpp"
#include "openmp_engine.hpp"

#include <filesystem>
#include <iostream>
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

static DiffMode parse_diff_mode(const std::string& s) {
    if (s == "color_l1") return DiffMode::COLOR_L1;
    if (s == "color_euclidean") return DiffMode::COLOR_EUCLIDEAN;
    return DiffMode::GRAYSCALE;
}

static OmpSchedule parse_schedule(const std::string& s) {
    if (s == "dynamic") return OmpSchedule::DYNAMIC;
    if (s == "guided") return OmpSchedule::GUIDED;
    return OmpSchedule::STATIC;
}

static void save_outputs(const std::string& outdir, const DetectionOutput& out) {
    fs::create_directories(outdir);
    cv::imwrite(outdir + "/difference.png", out.difference);
    cv::imwrite(outdir + "/binary_mask.png", out.binary_mask);
    cv::imwrite(outdir + "/refined_mask.png", out.refined_mask);
    cv::imwrite(outdir + "/overlay.png", out.overlay);
    cv::imwrite(outdir + "/regions_overlay.png", out.regions_overlay);
}

static void append_result_json(std::ostringstream& json,
                               const std::string& method,
                               const std::string& backend_type,
                               int width, int height,
                               const DetectionOutput& out,
                               const CorrectnessMetrics& corr,
                               const AccuracyMetrics* acc,
                               double serial_total_ms) {
    double speedup = (serial_total_ms > 0.0 && out.timings.total_ms > 0.0)
                     ? (serial_total_ms / out.timings.total_ms) : 1.0;
    double efficiency = (backend_type == "openmp" && out.threads_used > 0)
                        ? (speedup / out.threads_used)
                        : (backend_type == "serial" ? 1.0 : 0.0);

    json << "{"
         << "\"method\":\"" << method << "\","
         << "\"backend_type\":\"" << backend_type << "\","
         << "\"width\":" << width << ","
         << "\"height\":" << height << ","
         << "\"pixels\":" << (static_cast<int64_t>(width) * height) << ","
         << "\"threads\":" << out.threads_used << ","
         << "\"mpi_procs\":" << out.mpi_procs_used << ","
         << "\"used_threshold\":" << out.used_threshold << ","
         << "\"preprocess_ms\":" << out.timings.preprocess_ms << ","
         << "\"compute_ms\":" << out.timings.compute_ms << ","
         << "\"comm_ms\":" << out.timings.comm_ms << ","
         << "\"postprocess_ms\":" << out.timings.postprocess_ms << ","
         << "\"total_ms\":" << out.timings.total_ms << ","
         << "\"mean_ms\":" << out.timings.mean_ms << ","
         << "\"std_ms\":" << out.timings.std_ms << ","
         << "\"speedup\":" << speedup << ","
         << "\"efficiency\":" << efficiency << ","
         << "\"exact_match\":" << (corr.exact_match ? "true" : "false") << ","
         << "\"mismatched_pixels\":" << corr.mismatched_pixels << ","
         << "\"max_pixel_diff\":" << corr.max_pixel_diff << ","
         << "\"mean_abs_error\":" << corr.mean_abs_error << ","
         << "\"regions_count\":" << out.regions.size();

    if (acc) {
        json << ",\"accuracy\":{"
             << "\"TP\":" << acc->TP << ","
             << "\"FP\":" << acc->FP << ","
             << "\"FN\":" << acc->FN << ","
             << "\"TN\":" << acc->TN << ","
             << "\"precision\":" << acc->precision << ","
             << "\"recall\":" << acc->recall << ","
             << "\"f1\":" << acc->f1 << ","
             << "\"iou\":" << acc->iou << ","
             << "\"pixel_accuracy\":" << acc->pixel_accuracy
             << "}";
    } else {
        json << ",\"accuracy\":null";
    }
    json << "}";
}

int main(int argc, char** argv) {
    if (has_flag(argc, argv, "--info")) {
        int max_threads = 1;
        bool has_omp = false;
#ifdef _OPENMP
        has_omp = true;
        max_threads = omp_get_max_threads();
#endif
        std::cout << "{"
                  << "\"opencv_version\":\"" << CV_VERSION << "\","
                  << "\"openmp_available\":" << (has_omp ? "true" : "false") << ","
                  << "\"max_threads\":" << max_threads
                  << "}" << std::endl;
        return 0;
    }

    std::string pathA   = get_arg(argc, argv, "--imageA");
    std::string pathB   = get_arg(argc, argv, "--imageB");
    std::string gt_path = get_arg(argc, argv, "--gt");
    std::string method  = get_arg(argc, argv, "--method", "serial");
    std::string outdir  = get_arg(argc, argv, "--outdir", "results");
    bool no_images      = has_flag(argc, argv, "--no-images");

    if (pathA.empty() || pathB.empty()) {
        std::cerr << "ERROR: --imageA and --imageB are required.\n";
        return 1;
    }

    PipelineConfig cfg;
    cfg.target_size     = std::atoi(get_arg(argc, argv, "--size", "0").c_str());
    cfg.crop_x          = std::atoi(get_arg(argc, argv, "--crop-x", "0").c_str());
    cfg.crop_y          = std::atoi(get_arg(argc, argv, "--crop-y", "0").c_str());
    cfg.crop_w          = std::atoi(get_arg(argc, argv, "--crop-w", "0").c_str());
    cfg.crop_h          = std::atoi(get_arg(argc, argv, "--crop-h", "0").c_str());
    cfg.diff_mode       = parse_diff_mode(get_arg(argc, argv, "--diff-mode", "grayscale"));
    cfg.thresh_mode     = (get_arg(argc, argv, "--thresh-mode", "manual") == "otsu") ? ThreshMode::OTSU : ThreshMode::MANUAL;
    cfg.threshold       = std::atoi(get_arg(argc, argv, "--threshold", "30").c_str());
    cfg.gaussian_ksize  = std::atoi(get_arg(argc, argv, "--gaussian", "0").c_str());
    cfg.open_ksize      = std::atoi(get_arg(argc, argv, "--open-ksize", "3").c_str());
    cfg.close_ksize     = std::atoi(get_arg(argc, argv, "--close-ksize", "5").c_str());
    cfg.min_area        = std::atoi(get_arg(argc, argv, "--min-area", "0").c_str());
    cfg.threads         = std::atoi(get_arg(argc, argv, "--threads", "4").c_str());
    cfg.omp_schedule    = parse_schedule(get_arg(argc, argv, "--schedule", "static"));
    cfg.warmup_runs     = std::atoi(get_arg(argc, argv, "--warmup", "2").c_str());
    cfg.repeats         = std::max(1, std::atoi(get_arg(argc, argv, "--repeats", "5").c_str()));

    LoadedPair lp = load_image_pair(pathA, pathB, gt_path, cfg);
    PreprocessedPair pp = preprocess_images(lp.imgA_color, lp.imgB_color, cfg);

    int width = pp.procA.cols;
    int height = pp.procA.rows;

    // Always compute serial baseline when needed for correctness/speedup
    DetectionOutput serial_out = run_serial_detection(pp.procA, pp.procB, lp.imgB_color, cfg);
    serial_out.timings.preprocess_ms = pp.elapsed_ms;
    double serial_ms = serial_out.timings.total_ms;

    std::ostringstream json;
    json << "{"
         << "\"width\":" << width << ","
         << "\"height\":" << height << ","
         << "\"warning\":\"" << lp.warning_msg << "\","
         << "\"results\":[";

    bool first = true;
    bool saved = false;
    DetectionOutput primary_out = serial_out;

    auto emit = [&](const std::string& name, const std::string& btype, DetectionOutput& out) {
        out.timings.preprocess_ms = pp.elapsed_ms;
        CorrectnessMetrics corr = compare_with_reference(out.binary_mask, serial_out.binary_mask);
        AccuracyMetrics acc;
        bool has_acc = lp.have_gt;
        if (has_acc) {
            acc = compute_accuracy(out.refined_mask, lp.ground_truth);
        }
        if (!first) json << ",";
        first = false;
        append_result_json(json, name, btype, width, height, out, corr, has_acc ? &acc : nullptr, serial_ms);
        if (!saved && !no_images) {
            save_outputs(outdir, out);
            primary_out = out;
            saved = true;
        }
    };

    if (method == "serial" || method == "all") {
        emit("serial", "serial", serial_out);
    }

    if (method == "openmp") {
        DetectionOutput omp_out = run_openmp_detection(pp.procA, pp.procB, lp.imgB_color, cfg);
        std::string name = "openmp_" + std::to_string(omp_out.threads_used) + "t";
        emit(name, "openmp", omp_out);
    } else if (method == "all") {
        int max_t = 8;
#ifdef _OPENMP
        max_t = std::max(8, omp_get_max_threads());
#endif
        std::vector<int> t_counts = {1, 2, 4, 8};
        if (max_t > 8) t_counts.push_back(max_t);
        for (int t : t_counts) {
            if (t > max_t && t > 8) continue;
            PipelineConfig c2 = cfg;
            c2.threads = t;
            DetectionOutput omp_out = run_openmp_detection(pp.procA, pp.procB, lp.imgB_color, c2);
            emit("openmp_" + std::to_string(t) + "t", "openmp", omp_out);
        }
    }

    json << "],\"regions\":[";
    for (size_t i = 0; i < primary_out.regions.size(); i++) {
        const auto& r = primary_out.regions[i];
        if (i > 0) json << ",";
        json << "{\"id\":" << r.id
             << ",\"area\":" << r.area
             << ",\"x\":" << r.x
             << ",\"y\":" << r.y
             << ",\"width\":" << r.width
             << ",\"height\":" << r.height
             << ",\"centroid_x\":" << r.centroid_x
             << ",\"centroid_y\":" << r.centroid_y << "}";
    }
    json << "]}";

    std::cout << json.str() << std::endl;
    return 0;
}
