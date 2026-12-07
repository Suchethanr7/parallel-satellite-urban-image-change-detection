#include "openmp_engine.hpp"
#include "postprocessing.hpp"
#include "metrics.hpp"
#include <algorithm>
#include <cmath>
#include <numeric>

#ifdef _OPENMP
#include <omp.h>
#endif

static void omp_diff_pass(const cv::Mat& procA,
                          const cv::Mat& procB,
                          cv::Mat& diff_out,
                          DiffMode mode,
                          OmpSchedule sched) {
    const int height = procA.rows;
    const int width  = procA.cols;

    auto run_gray = [&](auto dispatch_tag) {
        (void)dispatch_tag;
    };
    (void)run_gray;

    if (mode == DiffMode::GRAYSCALE) {
        if (sched == OmpSchedule::DYNAMIC) {
            #pragma omp parallel for schedule(dynamic, 16)
            for (int y = 0; y < height; y++) {
                const uchar* rowA = procA.ptr<uchar>(y);
                const uchar* rowB = procB.ptr<uchar>(y);
                uchar* rowD = diff_out.ptr<uchar>(y);
                for (int x = 0; x < width; x++) {
                    rowD[x] = static_cast<uchar>(std::abs(static_cast<int>(rowA[x]) - static_cast<int>(rowB[x])));
                }
            }
        } else if (sched == OmpSchedule::GUIDED) {
            #pragma omp parallel for schedule(guided)
            for (int y = 0; y < height; y++) {
                const uchar* rowA = procA.ptr<uchar>(y);
                const uchar* rowB = procB.ptr<uchar>(y);
                uchar* rowD = diff_out.ptr<uchar>(y);
                for (int x = 0; x < width; x++) {
                    rowD[x] = static_cast<uchar>(std::abs(static_cast<int>(rowA[x]) - static_cast<int>(rowB[x])));
                }
            }
        } else {
            #pragma omp parallel for schedule(static)
            for (int y = 0; y < height; y++) {
                const uchar* rowA = procA.ptr<uchar>(y);
                const uchar* rowB = procB.ptr<uchar>(y);
                uchar* rowD = diff_out.ptr<uchar>(y);
                for (int x = 0; x < width; x++) {
                    rowD[x] = static_cast<uchar>(std::abs(static_cast<int>(rowA[x]) - static_cast<int>(rowB[x])));
                }
            }
        }
    } else if (mode == DiffMode::COLOR_L1) {
        #pragma omp parallel for schedule(static)
        for (int y = 0; y < height; y++) {
            const cv::Vec3b* rowA = procA.ptr<cv::Vec3b>(y);
            const cv::Vec3b* rowB = procB.ptr<cv::Vec3b>(y);
            uchar* rowD = diff_out.ptr<uchar>(y);
            for (int x = 0; x < width; x++) {
                int db = std::abs(static_cast<int>(rowA[x][0]) - static_cast<int>(rowB[x][0]));
                int dg = std::abs(static_cast<int>(rowA[x][1]) - static_cast<int>(rowB[x][1]));
                int dr = std::abs(static_cast<int>(rowA[x][2]) - static_cast<int>(rowB[x][2]));
                rowD[x] = static_cast<uchar>((db + dg + dr) / 3);
            }
        }
    } else {
        #pragma omp parallel for schedule(static)
        for (int y = 0; y < height; y++) {
            const cv::Vec3b* rowA = procA.ptr<cv::Vec3b>(y);
            const cv::Vec3b* rowB = procB.ptr<cv::Vec3b>(y);
            uchar* rowD = diff_out.ptr<uchar>(y);
            for (int x = 0; x < width; x++) {
                int db = static_cast<int>(rowA[x][0]) - static_cast<int>(rowB[x][0]);
                int dg = static_cast<int>(rowA[x][1]) - static_cast<int>(rowB[x][1]);
                int dr = static_cast<int>(rowA[x][2]) - static_cast<int>(rowB[x][2]);
                double dist = std::sqrt(static_cast<double>(db * db + dg * dg + dr * dr) / 3.0);
                rowD[x] = static_cast<uchar>(std::min(255.0, dist));
            }
        }
    }
}

static void omp_threshold_pass(const cv::Mat& diff_out,
                               cv::Mat& mask_out,
                               int threshold,
                               OmpSchedule sched) {
    const int height = diff_out.rows;
    const int width  = diff_out.cols;

    if (sched == OmpSchedule::DYNAMIC) {
        #pragma omp parallel for schedule(dynamic, 16)
        for (int y = 0; y < height; y++) {
            const uchar* rowD = diff_out.ptr<uchar>(y);
            uchar* rowM = mask_out.ptr<uchar>(y);
            for (int x = 0; x < width; x++) {
                rowM[x] = (rowD[x] > threshold) ? 255 : 0;
            }
        }
    } else if (sched == OmpSchedule::GUIDED) {
        #pragma omp parallel for schedule(guided)
        for (int y = 0; y < height; y++) {
            const uchar* rowD = diff_out.ptr<uchar>(y);
            uchar* rowM = mask_out.ptr<uchar>(y);
            for (int x = 0; x < width; x++) {
                rowM[x] = (rowD[x] > threshold) ? 255 : 0;
            }
        }
    } else {
        #pragma omp parallel for schedule(static)
        for (int y = 0; y < height; y++) {
            const uchar* rowD = diff_out.ptr<uchar>(y);
            uchar* rowM = mask_out.ptr<uchar>(y);
            for (int x = 0; x < width; x++) {
                rowM[x] = (rowD[x] > threshold) ? 255 : 0;
            }
        }
    }
}

DetectionOutput run_openmp_detection(const cv::Mat& procA,
                                       const cv::Mat& procB,
                                       const cv::Mat& imgB_color,
                                       const PipelineConfig& cfg) {
    CV_Assert(procA.size() == procB.size());

    DetectionOutput out;
    out.difference.create(procA.rows, procA.cols, CV_8UC1);
    out.binary_mask.create(procA.rows, procA.cols, CV_8UC1);
    out.mpi_procs_used = 1;

    int actual_threads = 1;
#ifdef _OPENMP
    int req_threads = (cfg.threads > 0) ? cfg.threads : omp_get_max_threads();
    omp_set_num_threads(req_threads);
    #pragma omp parallel
    {
        #pragma omp single
        actual_threads = omp_get_num_threads();
    }
#endif
    out.threads_used = actual_threads;

    int used_T = cfg.threshold;
    auto execute_once = [&]() {
        Timer t;
        t.start();
        omp_diff_pass(procA, procB, out.difference, cfg.diff_mode, cfg.omp_schedule);
        if (cfg.thresh_mode == ThreshMode::OTSU) {
            used_T = compute_otsu_threshold(out.difference);
        }
        omp_threshold_pass(out.difference, out.binary_mask, used_T, cfg.omp_schedule);
        return t.stop_ms();
    };

    for (int w = 0; w < cfg.warmup_runs; w++) {
        execute_once();
    }

    std::vector<double> times;
    times.reserve(cfg.repeats);
    for (int r = 0; r < std::max(1, cfg.repeats); r++) {
        times.push_back(execute_once());
    }

    double median = 0.0, mean = 0.0, std_dev = 0.0;
    compute_timing_stats(times, median, mean, std_dev);

    out.used_threshold = used_T;
    out.timings.compute_ms = median;
    out.timings.total_ms = median;
    out.timings.mean_ms = mean;
    out.timings.std_ms = std_dev;

    run_postprocessing(out, imgB_color, cfg);
    return out;
}
