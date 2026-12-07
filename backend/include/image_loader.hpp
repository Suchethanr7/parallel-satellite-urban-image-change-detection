#pragma once

#include "common.hpp"
#include <string>

struct LoadedPair {
    cv::Mat imgA_color;
    cv::Mat imgB_color;
    cv::Mat ground_truth; // empty if not provided
    bool have_gt = false;
    bool dimension_mismatch_warned = false;
    std::string warning_msg;
};

LoadedPair load_image_pair(const std::string& pathA,
                           const std::string& pathB,
                           const std::string& gt_path,
                           const PipelineConfig& cfg);
