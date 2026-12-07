#include "metrics.hpp"
#include <algorithm>
#include <cmath>
#include <numeric>

AccuracyMetrics compute_accuracy(const cv::Mat& predicted,
                                 const cv::Mat& ground_truth) {
    CV_Assert(predicted.size() == ground_truth.size());
    CV_Assert(predicted.type() == CV_8UC1 && ground_truth.type() == CV_8UC1);

    AccuracyMetrics m;

    for (int y = 0; y < predicted.rows; y++) {
        const uchar* p = predicted.ptr<uchar>(y);
        const uchar* g = ground_truth.ptr<uchar>(y);
        for (int x = 0; x < predicted.cols; x++) {
            bool pred = (p[x] > 0);
            bool gt   = (g[x] > 0);
            if (pred && gt)       m.TP++;
            else if (pred && !gt) m.FP++;
            else if (!pred && gt) m.FN++;
            else                  m.TN++;
        }
    }

    int64_t total = m.TP + m.FP + m.FN + m.TN;
    m.precision = (m.TP + m.FP > 0) ? static_cast<double>(m.TP) / (m.TP + m.FP) : 0.0;
    m.recall    = (m.TP + m.FN > 0) ? static_cast<double>(m.TP) / (m.TP + m.FN) : 0.0;
    m.f1        = (m.precision + m.recall > 0)
                  ? 2.0 * m.precision * m.recall / (m.precision + m.recall)
                  : 0.0;
    m.iou       = (m.TP + m.FP + m.FN > 0)
                  ? static_cast<double>(m.TP) / (m.TP + m.FP + m.FN)
                  : 0.0;
    m.pixel_accuracy = (total > 0)
                       ? static_cast<double>(m.TP + m.TN) / total
                       : 0.0;

    return m;
}

CorrectnessMetrics compare_with_reference(const cv::Mat& candidate,
                                          const cv::Mat& reference) {
    CV_Assert(candidate.size() == reference.size());
    CV_Assert(candidate.type() == CV_8UC1 && reference.type() == CV_8UC1);

    CorrectnessMetrics cm;
    int64_t sum_abs = 0;
    int64_t total = static_cast<int64_t>(candidate.rows) * candidate.cols;

    for (int y = 0; y < candidate.rows; y++) {
        const uchar* c = candidate.ptr<uchar>(y);
        const uchar* r = reference.ptr<uchar>(y);
        for (int x = 0; x < candidate.cols; x++) {
            int d = std::abs(static_cast<int>(c[x]) - static_cast<int>(r[x]));
            if (d > 0) {
                cm.mismatched_pixels++;
                if (d > cm.max_pixel_diff) cm.max_pixel_diff = d;
                sum_abs += d;
            }
        }
    }

    cm.exact_match = (cm.mismatched_pixels == 0);
    cm.mean_abs_error = (total > 0) ? static_cast<double>(sum_abs) / total : 0.0;
    return cm;
}

int compute_otsu_threshold(const cv::Mat& diff_gray) {
    cv::Mat dummy;
    double otsu_val = cv::threshold(diff_gray, dummy, 0, 255, cv::THRESH_BINARY | cv::THRESH_OTSU);
    return static_cast<int>(std::round(otsu_val));
}

void compute_timing_stats(const std::vector<double>& times,
                          double& out_median,
                          double& out_mean,
                          double& out_std) {
    if (times.empty()) {
        out_median = out_mean = out_std = 0.0;
        return;
    }
    std::vector<double> sorted = times;
    std::sort(sorted.begin(), sorted.end());
    out_median = (sorted.size() % 2 == 0)
        ? 0.5 * (sorted[sorted.size() / 2 - 1] + sorted[sorted.size() / 2])
        : sorted[sorted.size() / 2];

    out_mean = std::accumulate(times.begin(), times.end(), 0.0) / times.size();
    double sq_sum = 0.0;
    for (double v : times) sq_sum += (v - out_mean) * (v - out_mean);
    out_std = std::sqrt(sq_sum / times.size());
}
