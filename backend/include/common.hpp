#pragma once

#include <opencv2/opencv.hpp>
#include <chrono>
#include <cstdint>
#include <string>
#include <vector>

enum class DiffMode {
    GRAYSCALE = 0,
    COLOR_L1 = 1,
    COLOR_EUCLIDEAN = 2
};

enum class ThreshMode {
    MANUAL = 0,
    OTSU = 1
};

enum class OmpSchedule {
    STATIC = 0,
    DYNAMIC = 1,
    GUIDED = 2
};

struct PipelineConfig {
    int target_size = 0;       // 0 = keep original
    int crop_x = 0;
    int crop_y = 0;
    int crop_w = 0;            // 0 = no crop
    int crop_h = 0;

    DiffMode diff_mode = DiffMode::GRAYSCALE;
    ThreshMode thresh_mode = ThreshMode::MANUAL;
    int threshold = 30;
    int gaussian_ksize = 0;    // 0 or <=1 = disabled; odd >=3 = enabled
    int open_ksize = 3;
    int close_ksize = 5;
    int min_area = 0;          // 0 = no area filtering

    int threads = 4;           // OpenMP threads
    OmpSchedule omp_schedule = OmpSchedule::STATIC;
    int warmup_runs = 2;
    int repeats = 5;
};

struct ConnectedRegion {
    int id = 0;
    int area = 0;
    int x = 0;
    int y = 0;
    int width = 0;
    int height = 0;
    double centroid_x = 0.0;
    double centroid_y = 0.0;
};

struct AccuracyMetrics {
    int64_t TP = 0;
    int64_t FP = 0;
    int64_t FN = 0;
    int64_t TN = 0;
    double precision = 0.0;
    double recall = 0.0;
    double f1 = 0.0;
    double iou = 0.0;
    double pixel_accuracy = 0.0;
};

struct CorrectnessMetrics {
    bool exact_match = true;
    int64_t mismatched_pixels = 0;
    int max_pixel_diff = 0;
    double mean_abs_error = 0.0;
};

struct TimingBreakdown {
    double preprocess_ms = 0.0;
    double compute_ms = 0.0;     // Kernel / local compute time
    double comm_ms = 0.0;        // MPI communication time
    double postprocess_ms = 0.0;
    double total_ms = 0.0;       // Primary execution metric (median of repeats)
    double mean_ms = 0.0;
    double std_ms = 0.0;
};

struct DetectionOutput {
    cv::Mat difference;          // 8UC1 grayscale difference map
    cv::Mat binary_mask;         // 8UC1 thresholded binary mask (0 or 255)
    cv::Mat refined_mask;        // 8UC1 morphologically refined & area-filtered mask
    cv::Mat overlay;             // 8UC3 colour overlay on Image B
    cv::Mat regions_overlay;     // 8UC3 overlay with bounding boxes + region IDs
    std::vector<ConnectedRegion> regions;
    TimingBreakdown timings;
    int used_threshold = 30;
    int threads_used = 1;
    int mpi_procs_used = 1;
};

class Timer {
public:
    void start() { t0 = std::chrono::high_resolution_clock::now(); }
    double stop_ms() const {
        auto t1 = std::chrono::high_resolution_clock::now();
        return std::chrono::duration<double, std::milli>(t1 - t0).count();
    }
private:
    std::chrono::high_resolution_clock::time_point t0;
};
