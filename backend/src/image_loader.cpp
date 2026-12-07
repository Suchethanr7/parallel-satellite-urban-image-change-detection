#include "image_loader.hpp"
#include <iostream>

LoadedPair load_image_pair(const std::string& pathA,
                           const std::string& pathB,
                           const std::string& gt_path,
                           const PipelineConfig& cfg) {
    LoadedPair lp;

    lp.imgA_color = cv::imread(pathA, cv::IMREAD_COLOR);
    if (lp.imgA_color.empty()) {
        std::cerr << "ERROR: Failed to load Image A: " << pathA << std::endl;
        std::exit(EXIT_FAILURE);
    }

    lp.imgB_color = cv::imread(pathB, cv::IMREAD_COLOR);
    if (lp.imgB_color.empty()) {
        std::cerr << "ERROR: Failed to load Image B: " << pathB << std::endl;
        std::exit(EXIT_FAILURE);
    }

    // Check dimension compatibility before resizing/cropping
    if (lp.imgA_color.size() != lp.imgB_color.size()) {
        lp.dimension_mismatch_warned = true;
        lp.warning_msg = "Image dimensions differ (" +
            std::to_string(lp.imgA_color.cols) + "x" + std::to_string(lp.imgA_color.rows) +
            " vs " +
            std::to_string(lp.imgB_color.cols) + "x" + std::to_string(lp.imgB_color.rows) +
            "). Resizing Image B to match Image A.";
        cv::resize(lp.imgB_color, lp.imgB_color, lp.imgA_color.size(), 0, 0, cv::INTER_AREA);
    }

    // Optional crop
    if (cfg.crop_w > 0 && cfg.crop_h > 0) {
        int x = std::max(0, std::min(cfg.crop_x, lp.imgA_color.cols - 1));
        int y = std::max(0, std::min(cfg.crop_y, lp.imgA_color.rows - 1));
        int w = std::min(cfg.crop_w, lp.imgA_color.cols - x);
        int h = std::min(cfg.crop_h, lp.imgA_color.rows - y);
        cv::Rect roi(x, y, w, h);
        lp.imgA_color = lp.imgA_color(roi).clone();
        lp.imgB_color = lp.imgB_color(roi).clone();
    }

    // Optional resize
    if (cfg.target_size > 0 &&
        (lp.imgA_color.cols != cfg.target_size || lp.imgA_color.rows != cfg.target_size)) {
        cv::Size sz(cfg.target_size, cfg.target_size);
        cv::resize(lp.imgA_color, lp.imgA_color, sz, 0, 0, cv::INTER_AREA);
        cv::resize(lp.imgB_color, lp.imgB_color, sz, 0, 0, cv::INTER_AREA);
    }

    // Optional ground truth
    if (!gt_path.empty()) {
        lp.ground_truth = cv::imread(gt_path, cv::IMREAD_GRAYSCALE);
        if (!lp.ground_truth.empty()) {
            if (cfg.crop_w > 0 && cfg.crop_h > 0) {
                int x = std::max(0, std::min(cfg.crop_x, lp.ground_truth.cols - 1));
                int y = std::max(0, std::min(cfg.crop_y, lp.ground_truth.rows - 1));
                int w = std::min(cfg.crop_w, lp.ground_truth.cols - x);
                int h = std::min(cfg.crop_h, lp.ground_truth.rows - y);
                lp.ground_truth = lp.ground_truth(cv::Rect(x, y, w, h)).clone();
            }
            if (lp.ground_truth.size() != lp.imgA_color.size()) {
                cv::resize(lp.ground_truth, lp.ground_truth, lp.imgA_color.size(), 0, 0, cv::INTER_NEAREST);
            }
            cv::threshold(lp.ground_truth, lp.ground_truth, 127, 255, cv::THRESH_BINARY);
            lp.have_gt = true;
        }
    }

    return lp;
}
