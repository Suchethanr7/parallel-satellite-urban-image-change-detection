import React, { useState } from 'react'
import { Network, Play, ArrowDown } from 'lucide-react'
import { api } from '../api/client'
import { ActiveWorkspace, Experiment, ExperimentImages, SystemInfo } from '../types'

interface Props {
  sysInfo: SystemInfo | null
  workspace: ActiveWorkspace | null
  activeExperiment: Experiment | null
  activeImages: ExperimentImages | null
  onExperimentComplete: (exp: Experiment, imgs: ExperimentImages) => void
}

const RANK_COLORS = ['#59D5FF', '#A855F7', '#4BE3A1', '#FFBF69', '#3B82F6', '#2DD4BF', '#FF6B79', '#8C7CFF']

export const DistributedVisualizerPage: React.FC<Props> = ({
  sysInfo,
  workspace,
  activeExperiment,
  activeImages,
  onExperimentComplete,
}) => {
  const [procs, setProcs] = useState(4)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const mpiAvail = sysInfo?.backends.mpi.available ?? false

  const handleRunMpi = async () => {
    if (!workspace) return
    setError('')
    setRunning(true)
    try {
      const exp = await api.runDetection({
        image_a_path: workspace.image_a_path,
        image_b_path: workspace.image_b_path,
        gt_path: workspace.gt_path,
        backend: 'mpi',
        target_size: 1024,
        mpi_procs: procs,
        repeats: 3,
        warmup_runs: 1,
      })
      const imgs = await api.getExperimentImages(exp.id)
      onExperimentComplete(exp, imgs)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  const mpiRun = activeExperiment?.runs?.find((r) => r.backend_type === 'mpi' || r.backend_type === 'hybrid_mpi_openmp')
  const partitions = activeExperiment?.partitions || []
  const imgHeight = activeExperiment?.height || workspace?.height || 1024
  const imgWidth = activeExperiment?.width || workspace?.width || 1024

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <div className="orbital-panel rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <Network className="w-4 h-4 text-[#A855F7]" />
          <span className="font-display font-semibold text-[#EDF4FF]">MPI Row-Partition Visualizer</span>
          <select value={procs} onChange={(e) => setProcs(Number(e.target.value))}
            className="rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]">
            <option value={2}>2 MPI Processes</option>
            <option value={4}>4 MPI Processes</option>
            <option value={8}>8 MPI Processes</option>
          </select>
        </div>

        <button
          onClick={handleRunMpi}
          disabled={!mpiAvail || running || !workspace}
          className="inline-flex items-center gap-2 rounded-md bg-[#A855F7] hover:bg-[#B975FA] disabled:opacity-40 text-[#080D16] font-semibold px-4 py-2 text-xs transition"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running MPI Scatter/Gather...' : 'Execute Distributed MPI'}
        </button>
      </div>

      {error && <div className="text-xs text-[#FF6B79]">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Partitioned Satellite Image */}
        <div className="lg:col-span-6 orbital-panel rounded-lg p-5">
          <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
            Horizontal Row Domain Decomposition ({imgWidth}×{imgHeight})
          </div>
          <div className="relative rounded overflow-hidden border border-[rgba(145,163,186,0.2)] bg-[#080D16]">
            {activeImages?.image_b || workspace?.image_b_url ? (
              <img src={activeImages?.image_b || workspace?.image_b_url} className="w-full block opacity-55" />
            ) : (
              <div className="h-80" />
            )}

            {/* Overlay actual partition bands */}
            {partitions.length > 0 && (
              <div className="absolute inset-0 flex flex-col">
                {partitions.map((p) => {
                  const pct = (p.row_count / imgHeight) * 100
                  const c = RANK_COLORS[p.rank % RANK_COLORS.length]
                  return (
                    <div
                      key={p.rank}
                      style={{ height: `${pct}%`, borderColor: c, backgroundColor: `${c}22` }}
                      className="border-b-2 flex items-center justify-between px-3 text-[11px] font-mono text-[#EDF4FF]"
                    >
                      <span className="font-bold" style={{ color: c }}>WORKER {p.rank}</span>
                      <span>Rows {p.start_row}–{p.start_row + p.row_count - 1} ({p.row_count}×{imgWidth})</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: MPI Flow + Timing Breakdown */}
        <div className="lg:col-span-6 space-y-4">
          <div className="orbital-panel rounded-lg p-5 font-mono text-xs space-y-3">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">
              MPI Execution Topology
            </div>
            <div className="rounded bg-[#0D1421] border border-[#A855F7]/40 p-3 text-center text-[#EDF4FF]">
              MASTER PROCESS (Rank 0) — Load &amp; Broadcast Metadata
            </div>
            <div className="flex justify-center text-[#91A3BA]"><ArrowDown className="w-4 h-4" /></div>
            <div className="rounded bg-[#080D16] border border-[rgba(145,163,186,0.15)] p-3 text-center text-[#59D5FF]">
              MPI_Scatterv (Distribute Row Partitions)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(partitions.length > 0 ? partitions : Array.from({ length: procs }).map((_, i) => ({ rank: i, start_row: 0, row_count: 0 }))).map((p) => (
                <div key={p.rank} className="rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] p-2 text-center">
                  <div className="font-bold text-[#A855F7]">Rank {p.rank}</div>
                  <div className="text-[10px] text-[#91A3BA]">Diff + Halo</div>
                </div>
              ))}
            </div>
            <div className="rounded bg-[#080D16] border border-[rgba(145,163,186,0.15)] p-3 text-center text-[#4BE3A1]">
              MPI_Gatherv → Master Reconstruction
            </div>
          </div>

          <div className="orbital-panel rounded-lg p-5 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-[10px] uppercase text-[#91A3BA]">Processes</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#EDF4FF]">
                {mpiRun ? mpiRun.mpi_procs : partitions.length || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[#91A3BA]">Local Compute</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#59D5FF]">
                {mpiRun ? `${mpiRun.compute_ms.toFixed(3)} ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[#91A3BA]">MPI Communication</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#A855F7]">
                {mpiRun ? `${mpiRun.comm_ms.toFixed(3)} ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[#91A3BA]">Total Reconstruction</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#4BE3A1]">
                {mpiRun ? `${mpiRun.total_ms.toFixed(3)} ms` : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
