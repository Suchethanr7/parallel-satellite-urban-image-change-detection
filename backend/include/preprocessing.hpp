#pragma once

#include "common.hpp"

struct PreprocessedPair {
    cv::Mat procA; // 8UC1 (grayscale) or 8UC3 (color)
    cv::Mat procB;
    double elapsed_ms = 0.0;
};

PreprocessedPair preprocess_images(const cv::Mat& imgA_color,
                                   const cv::Mat& imgB_color,
                                   const PipelineConfig& cfg);
