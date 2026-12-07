#pragma once

#include "common.hpp"

AccuracyMetrics compute_accuracy(const cv::Mat& predicted,
                                 const cv::Mat& ground_truth);

CorrectnessMetrics compare_with_reference(const cv::Mat& candidate,
                                          const cv::Mat& reference);

int compute_otsu_threshold(const cv::Mat& diff_gray);

void compute_timing_stats(const std::vector<double>& times,
                          double& out_median,
                          double& out_mean,
                          double& out_std);
