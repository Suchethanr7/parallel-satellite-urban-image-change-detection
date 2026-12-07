#include "postprocessing.hpp"

cv::Mat morphological_refine(const cv::Mat& binary_mask,
                             int open_ksize,
                             int close_ksize) {
    cv::Mat refined = binary_mask.clone();

    if (open_ksize > 1) {
        int k = (open_ksize % 2 == 0) ? open_ksize + 1 : open_ksize;
        cv::Mat open_kernel = cv::getStructuringElement(cv::MORPH_ELLIPSE, cv::Size(k, k));
        cv::morphologyEx(refined, refined, cv::MORPH_OPEN, open_kernel);
    }

    if (close_ksize > 1) {
        int k = (close_ksize % 2 == 0) ? close_ksize + 1 : close_ksize;
        cv::Mat close_kernel = cv::getStructuringElement(cv::MORPH_ELLIPSE, cv::Size(k, k));
        cv::morphologyEx(refined, refined, cv::MORPH_CLOSE, close_kernel);
    }

    return refined;
}

cv::Mat filter_small_regions(const cv::Mat& mask,
                             int min_area,
                             std::vector<ConnectedRegion>& out_regions) {
    out_regions.clear();
    cv::Mat labels, stats, centroids;
    int num_labels = cv::connectedComponentsWithStats(mask, labels, stats, centroids, 8, CV_32S);

    cv::Mat filtered = cv::Mat::zeros(mask.size(), CV_8UC1);
    std::vector<bool> keep(num_labels, false);

    int region_id = 1;
    for (int i = 1; i < num_labels; i++) {
        int area = stats.at<int>(i, cv::CC_STAT_AREA);
        if (area >= min_area) {
            keep[i] = true;
            ConnectedRegion reg;
            reg.id = region_id++;
            reg.area = area;
            reg.x = stats.at<int>(i, cv::CC_STAT_LEFT);
            reg.y = stats.at<int>(i, cv::CC_STAT_TOP);
            reg.width = stats.at<int>(i, cv::CC_STAT_WIDTH);
            reg.height = stats.at<int>(i, cv::CC_STAT_HEIGHT);
            reg.centroid_x = centroids.at<double>(i, 0);
            reg.centroid_y = centroids.at<double>(i, 1);
            out_regions.push_back(reg);
        }
    }

    if (min_area <= 1) {
        return mask.clone();
    }

    for (int y = 0; y < mask.rows; y++) {
        const int* lbl = labels.ptr<int>(y);
        uchar* dst = filtered.ptr<uchar>(y);
        for (int x = 0; x < mask.cols; x++) {
            if (keep[lbl[x]]) {
                dst[x] = 255;
            }
        }
    }
    return filtered;
}

cv::Mat create_overlay(const cv::Mat& imageB_color,
                       const cv::Mat& mask,
                       cv::Scalar colour,
                       double alpha) {
    cv::Mat colour_img;
    if (imageB_color.channels() == 1) {
        cv::cvtColor(imageB_color, colour_img, cv::COLOR_GRAY2BGR);
    } else {
        colour_img = imageB_color.clone();
    }

    for (int y = 0; y < mask.rows; y++) {
        const uchar* m_row = mask.ptr<uchar>(y);
        cv::Vec3b* c_row = colour_img.ptr<cv::Vec3b>(y);
        for (int x = 0; x < mask.cols; x++) {
            if (m_row[x] > 0) {
                c_row[x][0] = static_cast<uchar>(c_row[x][0] * (1.0 - alpha) + colour[0] * alpha);
                c_row[x][1] = static_cast<uchar>(c_row[x][1] * (1.0 - alpha) + colour[1] * alpha);
                c_row[x][2] = static_cast<uchar>(c_row[x][2] * (1.0 - alpha) + colour[2] * alpha);
            }
        }
    }
    return colour_img;
}

cv::Mat draw_connected_regions(const cv::Mat& overlay_img,
                               const std::vector<ConnectedRegion>& regions) {
    cv::Mat annotated = overlay_img.clone();
    for (const auto& r : regions) {
        cv::Rect box(r.x, r.y, r.width, r.height);
        cv::rectangle(annotated, box, cv::Scalar(0, 255, 200), 2);
        std::string label = "#" + std::to_string(r.id) + " (" + std::to_string(r.area) + "px)";
        int text_y = std::max(14, r.y - 4);
        cv::putText(annotated, label, cv::Point(r.x, text_y),
                    cv::FONT_HERSHEY_SIMPLEX, 0.4, cv::Scalar(0, 255, 200), 1, cv::LINE_AA);
    }
    return annotated;
}

void run_postprocessing(DetectionOutput& out,
                        const cv::Mat& imgB_color,
                        const PipelineConfig& cfg) {
    Timer timer;
    timer.start();

    cv::Mat morph = morphological_refine(out.binary_mask, cfg.open_ksize, cfg.close_ksize);
    out.refined_mask = filter_small_regions(morph, cfg.min_area, out.regions);
    out.overlay = create_overlay(imgB_color, out.refined_mask);
    out.regions_overlay = draw_connected_regions(out.overlay, out.regions);

    out.timings.postprocess_ms = timer.stop_ms();
}
