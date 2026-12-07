#include "common.hpp"
#include "preprocessing.hpp"
#include "postprocessing.hpp"
#include "metrics.hpp"
#include "serial_engine.hpp"
#include "openmp_engine.hpp"

#include <cassert>
#include <iostream>

int main() {
    std::cout << "=== Running C++ Core Test Suite ===\n";

    // Create synthetic 301x257 (odd/non-square) test images to test uneven row partitioning
    int H = 301, W = 257;
    cv::Mat imgA = cv::Mat::zeros(H, W, CV_8UC3);
    cv::Mat imgB = cv::Mat::zeros(H, W, CV_8UC3);
    cv::Mat gt   = cv::Mat::zeros(H, W, CV_8UC1);

    cv::rectangle(imgB, cv::Rect(40, 50, 60, 70), cv::Scalar(200, 200, 200), -1);
    cv::rectangle(gt,   cv::Rect(40, 50, 60, 70), cv::Scalar(255), -1);

    PipelineConfig cfg;
    cfg.threshold = 30;
    cfg.warmup_runs = 1;
    cfg.repeats = 2;

    PreprocessedPair pp = preprocess_images(imgA, imgB, cfg);
    DetectionOutput serial_out = run_serial_detection(pp.procA, pp.procB, imgB, cfg);

    assert(!serial_out.binary_mask.empty());
    assert(serial_out.regions.size() == 1);
    assert(serial_out.regions[0].area == 60 * 70);
    std::cout << "[PASS] Serial detection + connected components (1 region, area=4200)\n";

    // Test accuracy metrics
    AccuracyMetrics acc = compute_accuracy(serial_out.refined_mask, gt);
    assert(acc.f1 > 0.99 && acc.iou > 0.99);
    std::cout << "[PASS] Accuracy metrics (F1=" << acc.f1 << ", IoU=" << acc.iou << ")\n";

    // Test OpenMP across thread counts & schedules
    for (int t : {1, 2, 4, 8}) {
        for (auto sched : {OmpSchedule::STATIC, OmpSchedule::DYNAMIC, OmpSchedule::GUIDED}) {
            PipelineConfig oc = cfg;
            oc.threads = t;
            oc.omp_schedule = sched;
            DetectionOutput omp_out = run_openmp_detection(pp.procA, pp.procB, imgB, oc);
            CorrectnessMetrics cm = compare_with_reference(omp_out.binary_mask, serial_out.binary_mask);
            assert(cm.exact_match);
        }
    }
    std::cout << "[PASS] OpenMP exact match across threads {1,2,4,8} and schedules {static,dynamic,guided}\n";

    // Test Otsu thresholding
    PipelineConfig otsu_cfg = cfg;
    otsu_cfg.thresh_mode = ThreshMode::OTSU;
    DetectionOutput otsu_out = run_serial_detection(pp.procA, pp.procB, imgB, otsu_cfg);
    assert(otsu_out.used_threshold > 0);
    std::cout << "[PASS] Otsu adaptive threshold (T=" << otsu_out.used_threshold << ")\n";

    std::cout << "=== All C++ Tests Passed ===\n";
    return 0;
}
