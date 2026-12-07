export const ENGINE_COLORS: Record<string, string> = {
  serial: '#59D5FF',
  openmp: '#3B82F6',
  mpi: '#A855F7',
  hybrid_mpi_openmp: '#2DD4BF',
}

export const ENGINE_LABELS: Record<string, string> = {
  serial: 'Serial CPU',
  openmp: 'OpenMP',
  mpi: 'MPI Distributed',
  hybrid_mpi_openmp: 'MPI + OpenMP',
}

export type PageId =
  | 'overview'
  | 'workspace'
  | 'detection'
  | 'parallel'
  | 'benchmark'
  | 'distributed'
  | 'accuracy'
  | 'archive'
  | 'diagnostics'

export interface NavItem {
  id: PageId
  label: string
  section: string
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', section: 'Command' },
  { id: 'workspace', label: 'Image Workspace', section: 'Geospatial' },
  { id: 'detection', label: 'Change Detection', section: 'Geospatial' },
  { id: 'parallel', label: 'Parallel Lab', section: 'Compute' },
  { id: 'benchmark', label: 'Benchmark & Analytics', section: 'Compute' },
  { id: 'distributed', label: 'Distributed Visualizer', section: 'Compute' },
  { id: 'accuracy', label: 'Accuracy Analysis', section: 'Analysis' },
  { id: 'archive', label: 'Experiment Archive', section: 'Registry' },
  { id: 'diagnostics', label: 'System Diagnostics', section: 'System' },
]
