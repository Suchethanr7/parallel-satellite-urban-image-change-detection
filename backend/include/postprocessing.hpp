#pragma once

#include "common.hpp"

cv::Mat morphological_refine(const cv::Mat& binary_mask,
                             int open_ksize,
                             int close_ksize);

cv::Mat filter_small_regions(const cv::Mat& mask,
                             int min_area,
                             std::vector<ConnectedRegion>& out_regions);

cv::Mat create_overlay(const cv::Mat& imageB_color,
                       const cv::Mat& mask,
                       cv::Scalar colour = cv::Scalar(0, 60, 255),
                       double alpha = 0.45);

cv::Mat draw_connected_regions(const cv::Mat& overlay_img,
                               const std::vector<ConnectedRegion>& regions);

void run_postprocessing(DetectionOutput& out,
                        const cv::Mat& imgB_color,
                        const PipelineConfig& cfg);
