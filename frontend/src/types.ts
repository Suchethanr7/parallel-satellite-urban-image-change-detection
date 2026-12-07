export interface BackendCapability {
  available: boolean
  status?: string
  max_threads?: number
  mode?: string
  version?: string
  gpu_name?: string
  compute_capability?: string
  vram_mb?: number
}

export interface SystemInfo {
  os: string
  cpu_model: string
  physical_cores: number
  logical_processors: number
  ram_gb: number
  display_gpu: string
  native_binary_ready: boolean
  opencv_version: string
  compiler: string
  backends: {
    serial: BackendCapability
    openmp: BackendCapability
    mpi: BackendCapability
    hybrid_mpi_openmp: BackendCapability
  }
}

export interface DatasetSample {
  name: string
  width: number
  height: number
  has_gt: boolean
  image_a_path: string
  image_b_path: string
  gt_path: string | null
  image_a_url: string
  image_b_url: string
  gt_url: string | null
}

export interface ConnectedRegion {
  id: number
  area: number
  x: number
  y: number
  width: number
  height: number
  centroid_x: number
  centroid_y: number
}

export interface BenchmarkRun {
  id: number
  experiment_id: string
  method: string
  backend_type: string
  width: number
  height: number
  pixels: number
  threads: number
  mpi_procs: number
  cuda_block_size: number
  used_threshold: number
  preprocess_ms: number
  compute_ms: number
  comm_ms: number
  h2d_ms: number
  d2h_ms: number
  postprocess_ms: number
  total_ms: number
  mean_ms: number
  std_ms: number
  speedup: number
  efficiency: number
  exact_match: number
  mismatched_pixels: number
  max_pixel_diff: number
  mean_abs_error: number
  regions_count: number
  precision: number | null
  recall: number | null
  f1: number | null
  iou: number | null
  pixel_accuracy: number | null
  created_at?: string
  image_a_name?: string
  image_b_name?: string
}

export interface MpiPartition {
  rank: number
  start_row: number
  row_count: number
}

export interface Experiment {
  id: string
  created_at: string
  mode: string
  image_a_name: string
  image_b_name: string
  gt_name: string | null
  image_a_path: string
  image_b_path: string
  gt_path: string | null
  width: number
  height: number
  config: Record<string, any>
  regions: ConnectedRegion[]
  partitions: MpiPartition[]
  warning: string
  status: string
  runs?: BenchmarkRun[]
  run_count?: number
  fastest_ms?: number
  max_speedup?: number
}

export interface ExperimentImages {
  image_a: string | null
  image_b: string | null
  ground_truth: string | null
  difference?: string
  binary_mask?: string
  refined_mask?: string
  overlay?: string
  regions_overlay?: string
}

export interface ActiveWorkspace {
  name: string
  image_a_path: string
  image_b_path: string
  gt_path: string | null
  image_a_url: string
  image_b_url: string
  gt_url: string | null
  width: number
  height: number
  dimension_mismatch?: boolean
}
