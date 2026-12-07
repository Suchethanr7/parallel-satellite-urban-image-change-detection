#pragma once

#include "common.hpp"

DetectionOutput run_openmp_detection(const cv::Mat& procA,
                                       const cv::Mat& procB,
                                       const cv::Mat& imgB_color,
                                       const PipelineConfig& cfg);
