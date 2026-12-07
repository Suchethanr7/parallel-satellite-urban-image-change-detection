from typing import List, Optional
from pydantic import BaseModel, Field


class DetectionRequest(BaseModel):
    image_a_path: str
    image_b_path: str
    gt_path: Optional[str] = None
    backend: str = Field(default="openmp", pattern="^(serial|openmp|mpi|hybrid_mpi_openmp|all)$")
    target_size: int = Field(default=0, ge=0, le=4096)
    crop_x: int = Field(default=0, ge=0)
    crop_y: int = Field(default=0, ge=0)
    crop_w: int = Field(default=0, ge=0)
    crop_h: int = Field(default=0, ge=0)
    diff_mode: str = Field(default="grayscale", pattern="^(grayscale|color_l1|color_euclidean)$")
    thresh_mode: str = Field(default="manual", pattern="^(manual|otsu)$")
    threshold: int = Field(default=30, ge=0, le=255)
    gaussian_ksize: int = Field(default=0, ge=0, le=15)
    open_ksize: int = Field(default=3, ge=0, le=15)
    close_ksize: int = Field(default=5, ge=0, le=15)
    min_area: int = Field(default=0, ge=0)
    threads: int = Field(default=4, ge=1, le=64)
    omp_schedule: str = Field(default="static", pattern="^(static|dynamic|guided)$")
    mpi_procs: int = Field(default=2, ge=1, le=16)
    warmup_runs: int = Field(default=2, ge=0, le=20)
    repeats: int = Field(default=5, ge=1, le=50)


class BenchmarkSuiteRequest(BaseModel):
    image_a_path: str
    image_b_path: str
    gt_path: Optional[str] = None
    backends: List[str] = Field(default=["serial", "openmp", "mpi", "hybrid_mpi_openmp"])
    resolutions: List[int] = Field(default=[256, 512, 1024])
    thread_counts: List[int] = Field(default=[1, 2, 4, 8])
    mpi_proc_counts: List[int] = Field(default=[1, 2, 4])
    omp_schedule: str = Field(default="static", pattern="^(static|dynamic|guided)$")
    threshold: int = Field(default=30, ge=0, le=255)
    diff_mode: str = Field(default="grayscale", pattern="^(grayscale|color_l1|color_euclidean)$")
    open_ksize: int = Field(default=3, ge=0, le=15)
    close_ksize: int = Field(default=5, ge=0, le=15)
    warmup_runs: int = Field(default=2, ge=0, le=20)
    repeats: int = Field(default=5, ge=1, le=50)
    include_weak_scaling: bool = False


class DatasetSelectRequest(BaseModel):
    sample_name: str


class PreprocessPreviewRequest(BaseModel):
    image_a_path: str
    image_b_path: str
    target_size: int = 0
    crop_x: int = 0
    crop_y: int = 0
    crop_w: int = 0
    crop_h: int = 0
    gaussian_ksize: int = 0
