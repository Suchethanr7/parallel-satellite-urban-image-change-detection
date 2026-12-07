import React, { useState } from 'react'
import { Play, CheckCircle2, XCircle, Cpu, Layers, Network, Server } from 'lucide-react'
import { api } from '../api/client'
import { ActiveWorkspace, BenchmarkRun, Experiment, ExperimentImages, SystemInfo } from '../types'
import { ENGINE_COLORS } from '../constants/engines'

interface Props {
  sysInfo: SystemInfo | null
  workspace: ActiveWorkspace | null
  activeExperiment: Experiment | null
  onExperimentComplete: (exp: Experiment, imgs: ExperimentImages) => void
}

export const ParallelLabPage: React.FC<Props> = ({
  sysInfo,
  workspace,
  activeExperiment,
  onExperimentComplete,
}) => {
  const [threads, setThreads] = useState(4)
  const [schedule, setSchedule] = useState<'static' | 'dynamic' | 'guided'>('static')
  const [mpiProcs, setMpiProcs] = useState(2)
  const [hybridProcs, setHybridProcs] = useState(2)
  const [hybridThreads, setHybridThreads] = useState(2)
  const [targetSize, setTargetSize] = useState(1024)
  const [repeats, setRepeats] = useState(5)
  const [running, setRunning] = useState<string | null>(null)
  const [error, setError] = useState('')

  const runEngine = async (backend: string, extra: Record<string, any> = {}) => {
    if (!workspace) {
      setError('Load an image pair in Image Workspace first.')
      return
    }
    setError('')
    setRunning(backend)
    try {
      const exp = await api.runDetection({
        image_a_path: workspace.image_a_path,
        image_b_path: workspace.image_b_path,
        gt_path: workspace.gt_path,
        backend,
        target_size: targetSize,
        threads: extra.threads ?? threads,
        omp_schedule: schedule,
        mpi_procs: extra.mpi_procs ?? mpiProcs,
        repeats,
        warmup_runs: 2,
      })
      const imgs = await api.getExperimentImages(exp.id)
      onExperimentComplete(exp, imgs)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setRunning(null)
    }
  }

  const runs = activeExperiment?.runs || []
  const findRun = (btype: string): BenchmarkRun | undefined =>
    runs.filter((r) => r.backend_type === btype).slice(-1)[0]

  const mpiAvail = sysInfo?.backends.mpi.available ?? false
  const ompMax = sysInfo?.backends.openmp.max_threads || 8

  const serialRun = findRun('serial')
  const ompRun = findRun('openmp')
  const mpiRun = findRun('mpi')
  const hybridRun = findRun('hybrid_mpi_openmp')

  return (
    <div className="space-y-5">
      {/* Lab Control Bar */}
      <div className="orbital-panel rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-[#91A3BA]">
            Workload Resolution
            <select value={targetSize} onChange={(e) => setTargetSize(Number(e.target.value))}
              className="rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]">
              <option value={256}>256×256</option>
              <option value={512}>512×512</option>
              <option value={1024}>1024×1024</option>
              <option value={2048}>2048×2048</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-[#91A3BA]">
            Measured Repeats
            <input type="number" min={1} max={25} value={repeats} onChange={(e) => setRepeats(Number(e.target.value))}
              className="w-16 rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1.5 font-mono text-[#EDF4FF]" />
          </label>
        </div>

        <button
          onClick={() => runEngine('all')}
          disabled={running !== null || !workspace}
          className="inline-flex items-center gap-2 rounded-md bg-[#59D5FF] hover:bg-[#7DE0FF] disabled:opacity-50 text-[#080D16] font-semibold px-4 py-2 text-xs transition"
        >
          <Play className="w-3.5 h-3.5" />
          {running === 'all' ? 'Executing All Available Engines...' : 'Run All Available Engines'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-[#FF6B79]/10 border border-[#FF6B79]/30 px-4 py-2.5 text-xs text-[#FF6B79]">
          {error}
        </div>
      )}

      {/* 6 Signature Architecture Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. SERIAL CPU */}
        <div className="orbital-panel rounded-lg p-5 flex flex-col justify-between" style={{ borderLeft: `3px solid ${ENGINE_COLORS.serial}` }}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#59D5FF]" />
                <span className="font-display text-sm font-bold text-[#EDF4FF]">SERIAL CPU</span>
              </div>
              <span className="font-mono text-[11px] text-[#4BE3A1]">REFERENCE BASELINE</span>
            </div>

            {/* Single Execution Lane Visual */}
            <div className="mt-4 rounded bg-[#080D16] border border-[rgba(145,163,186,0.12)] p-3">
              <div className="text-[10px] font-mono text-[#91A3BA] mb-2">1 Execution Lane (Sequential Loop)</div>
              <div className={`h-4 rounded bg-[#59D5FF]/25 border border-[#59D5FF]/60 flex items-center px-2 text-[10px] font-mono text-[#EDF4FF] ${running === 'serial' ? 'animate-pulse' : ''}`}>
                Core 0: Rows 0 → {targetSize - 1}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[rgba(145,163,186,0.12)] flex items-center justify-between">
            <div className="text-xs font-mono">
              <span className="text-[#91A3BA]">Time: </span>
              <span className="text-[#EDF4FF] font-semibold">{serialRun ? `${serialRun.total_ms.toFixed(3)} ms` : '—'}</span>
            </div>
            <button onClick={() => runEngine('serial')} disabled={running !== null || !workspace}
              className="rounded bg-[#172438] hover:bg-[#1E304B] border border-[#59D5FF]/40 text-[#59D5FF] px-3 py-1.5 text-xs font-semibold">
              {running === 'serial' ? 'Running...' : 'Run Serial'}
            </button>
          </div>
        </div>

        {/* 2. OPENMP */}
        <div className="orbital-panel rounded-lg p-5 flex flex-col justify-between" style={{ borderLeft: `3px solid ${ENGINE_COLORS.openmp}` }}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#3B82F6]" />
                <span className="font-display text-sm font-bold text-[#EDF4FF]">OPENMP MULTICORE</span>
              </div>
              <span className="font-mono text-[11px] text-[#4BE3A1]">SHARED MEMORY</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <label className="text-[#91A3BA]">
                Threads
                <select value={threads} onChange={(e) => setThreads(Number(e.target.value))}
                  className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 font-mono text-[#EDF4FF]">
                  {[1, 2, 4, 8, ompMax].filter((v, i, a) => a.indexOf(v) === i).map((t) => (
                    <option key={t} value={t}>{t} Threads</option>
                  ))}
                </select>
              </label>
              <label className="text-[#91A3BA]">
                Schedule
                <select value={schedule} onChange={(e) => setSchedule(e.target.value as any)}
                  className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 font-mono text-[#EDF4FF]">
                  <option value="static">static</option>
                  <option value="dynamic">dynamic</option>
                  <option value="guided">guided</option>
                </select>
              </label>
            </div>

            {/* Multiple Thread Lanes */}
            <div className="mt-3 rounded bg-[#080D16] border border-[rgba(145,163,186,0.12)] p-2.5 space-y-1">
              {Array.from({ length: Math.min(threads, 6) }).map((_, i) => (
                <div key={i} className={`h-2.5 rounded bg-[#3B82F6]/30 border border-[#3B82F6]/50 ${running === 'openmp' ? 'animate-pulse' : ''}`} />
              ))}
              {threads > 6 && <div className="text-[10px] font-mono text-[#91A3BA]">+ {threads - 6} more worker lanes ({schedule})</div>}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[rgba(145,163,186,0.12)] flex items-center justify-between">
            <div className="text-xs font-mono">
              <span className="text-[#EDF4FF] font-semibold">{ompRun ? `${ompRun.total_ms.toFixed(3)} ms` : '—'}</span>
              {ompRun && <span className="ml-2 text-[#4BE3A1]">({ompRun.speedup.toFixed(2)}×)</span>}
            </div>
            <button onClick={() => runEngine('openmp')} disabled={running !== null || !workspace}
              className="rounded bg-[#3B82F6]/20 hover:bg-[#3B82F6]/30 border border-[#3B82F6]/40 text-[#EDF4FF] px-3 py-1.5 text-xs font-semibold">
              {running === 'openmp' ? 'Running...' : 'Run OpenMP'}
            </button>
          </div>
        </div>

        {/* 3. MPI DISTRIBUTED */}
        <div className="orbital-panel rounded-lg p-5 flex flex-col justify-between" style={{ borderLeft: `3px solid ${ENGINE_COLORS.mpi}` }}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-[#A855F7]" />
                <span className="font-display text-sm font-bold text-[#EDF4FF]">MPI DISTRIBUTED</span>
              </div>
              <span className={`font-mono text-[11px] ${mpiAvail ? 'text-[#4BE3A1]' : 'text-[#FFBF69]'}`}>
                {mpiAvail ? 'WSL2 OPENMPI READY' : 'UNAVAILABLE'}
              </span>
            </div>

            <div className="mt-3 text-xs">
              <label className="text-[#91A3BA]">
                MPI Processes
                <select value={mpiProcs} onChange={(e) => setMpiProcs(Number(e.target.value))}
                  className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 font-mono text-[#EDF4FF]">
                  <option value={1}>1 Process</option>
                  <option value={2}>2 Processes</option>
                  <option value={4}>4 Processes</option>
                  <option value={8}>8 Processes</option>
                </select>
              </label>
            </div>

            {/* Distributed Network Topology */}
            <div className="mt-3 rounded bg-[#080D16] border border-[rgba(145,163,186,0.12)] p-3 text-[10px] font-mono">
              <div className="text-center text-[#A855F7] mb-1.5">Rank 0 (Master) ── Scatterv / Gatherv</div>
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: Math.min(mpiProcs, 4) }).map((_, i) => (
                  <div key={i} className="rounded bg-[#A855F7]/15 border border-[#A855F7]/40 py-1 text-center text-[#EDF4FF]">
                    P{i}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[rgba(145,163,186,0.12)] flex items-center justify-between">
            <div className="text-xs font-mono">
              <span className="text-[#EDF4FF] font-semibold">{mpiRun ? `${mpiRun.total_ms.toFixed(3)} ms` : '—'}</span>
              {mpiRun && <span className="ml-2 text-[#91A3BA]">comm {mpiRun.comm_ms.toFixed(2)} ms</span>}
            </div>
            <button onClick={() => runEngine('mpi')} disabled={!mpiAvail || running !== null || !workspace}
              className="rounded bg-[#A855F7]/20 hover:bg-[#A855F7]/30 disabled:opacity-40 border border-[#A855F7]/40 text-[#EDF4FF] px-3 py-1.5 text-xs font-semibold">
              {running === 'mpi' ? 'Running...' : 'Run MPI'}
            </button>
          </div>
        </div>

        {/* 4. HYBRID MPI + OPENMP */}
        <div className="orbital-panel rounded-lg p-5 flex flex-col justify-between" style={{ borderLeft: `3px solid ${ENGINE_COLORS.hybrid_mpi_openmp}` }}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#2DD4BF]" />
                <span className="font-display text-sm font-bold text-[#EDF4FF]">HYBRID MPI + OPENMP</span>
              </div>
              <span className={`font-mono text-[11px] ${mpiAvail ? 'text-[#4BE3A1]' : 'text-[#FFBF69]'}`}>
                {mpiAvail ? `${hybridProcs * hybridThreads} TOTAL WORKERS` : 'NEEDS MPI'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <label className="text-[#91A3BA]">
                MPI Ranks
                <select value={hybridProcs} onChange={(e) => setHybridProcs(Number(e.target.value))}
                  className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 font-mono text-[#EDF4FF]">
                  <option value={2}>2 Ranks</option>
                  <option value={4}>4 Ranks</option>
                </select>
              </label>
              <label className="text-[#91A3BA]">
                OMP Threads / Rank
                <select value={hybridThreads} onChange={(e) => setHybridThreads(Number(e.target.value))}
                  className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 font-mono text-[#EDF4FF]">
                  <option value={2}>2 Threads</option>
                  <option value={4}>4 Threads</option>
                </select>
              </label>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[rgba(145,163,186,0.12)] flex items-center justify-between">
            <div className="text-xs font-mono">
              <span className="text-[#EDF4FF] font-semibold">{hybridRun ? `${hybridRun.total_ms.toFixed(3)} ms` : '—'}</span>
            </div>
            <button
              onClick={() => runEngine('hybrid_mpi_openmp', { mpi_procs: hybridProcs, threads: hybridThreads })}
              disabled={!mpiAvail || running !== null || !workspace}
              className="rounded bg-[#2DD4BF]/20 hover:bg-[#2DD4BF]/30 disabled:opacity-40 border border-[#2DD4BF]/40 text-[#EDF4FF] px-3 py-1.5 text-xs font-semibold"
            >
              {running === 'hybrid_mpi_openmp' ? 'Running...' : 'Run Hybrid'}
            </button>
          </div>
        </div>

      </div>

      {/* Measured Comparison Table */}
      {runs.length > 0 && (
        <div className="orbital-panel rounded-lg p-5">
          <div className="font-display text-sm font-semibold text-[#EDF4FF] mb-3">
            Verified Execution Matrix (Experiment {activeExperiment?.id})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#91A3BA] border-b border-[rgba(145,163,186,0.15)]">
                <tr>
                  <th className="py-2 pr-4">Engine</th>
                  <th className="py-2 pr-4">Config</th>
                  <th className="py-2 pr-4">Compute (ms)</th>
                  <th className="py-2 pr-4">Comm (ms)</th>
                  <th className="py-2 pr-4">Total Median (ms)</th>
                  <th className="py-2 pr-4">Speedup</th>
                  <th className="py-2 pr-4">Efficiency</th>
                  <th className="py-2">Correctness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(145,163,186,0.1)] font-mono">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-4 font-semibold" style={{ color: ENGINE_COLORS[r.backend_type] || '#59D5FF' }}>
                      {r.method}
                    </td>
                    <td className="py-2 pr-4 text-[#EDF4FF]">{r.mpi_procs}P × {r.threads}T</td>
                    <td className="py-2 pr-4 text-[#EDF4FF]">{r.compute_ms.toFixed(3)}</td>
                    <td className="py-2 pr-4 text-[#91A3BA]">{r.comm_ms.toFixed(3)}</td>
                    <td className="py-2 pr-4 font-bold text-[#EDF4FF]">{r.total_ms.toFixed(3)}</td>
                    <td className="py-2 pr-4 text-[#4BE3A1]">{r.speedup.toFixed(2)}×</td>
                    <td className="py-2 pr-4 text-[#EDF4FF]">{(r.efficiency * 100).toFixed(1)}%</td>
                    <td className="py-2">
                      {r.exact_match ? (
                        <span className="inline-flex items-center gap-1 text-[#4BE3A1]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Exact Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#FF6B79]">
                          <XCircle className="w-3.5 h-3.5" /> {r.mismatched_pixels} diff
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
