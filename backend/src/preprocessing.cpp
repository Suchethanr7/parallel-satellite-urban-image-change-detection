#include "preprocessing.hpp"

PreprocessedPair preprocess_images(const cv::Mat& imgA_color,
                                   const cv::Mat& imgB_color,
                                   const PipelineConfig& cfg) {
    Timer timer;
    timer.start();

    PreprocessedPair pp;

    if (cfg.diff_mode == DiffMode::GRAYSCALE) {
        cv::cvtColor(imgA_color, pp.procA, cv::COLOR_BGR2GRAY);
        cv::cvtColor(imgB_color, pp.procB, cv::COLOR_BGR2GRAY);
    } else {
        pp.procA = imgA_color.clone();
        pp.procB = imgB_color.clone();
    }

    // Optional Gaussian noise reduction
    if (cfg.gaussian_ksize >= 3) {
        int k = (cfg.gaussian_ksize % 2 == 0) ? cfg.gaussian_ksize + 1 : cfg.gaussian_ksize;
        cv::GaussianBlur(pp.procA, pp.procA, cv::Size(k, k), 0);
        cv::GaussianBlur(pp.procB, pp.procB, cv::Size(k, k), 0);
    }

    pp.elapsed_ms = timer.stop_ms();
    return pp;
}
