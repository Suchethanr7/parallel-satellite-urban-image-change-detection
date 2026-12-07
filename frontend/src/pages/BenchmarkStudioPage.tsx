import React, { useState } from 'react'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell
} from 'recharts'
import { Play, Gauge } from 'lucide-react'
import { api } from '../api/client'
import { ActiveWorkspace, BenchmarkRun, Experiment, SystemInfo } from '../types'
import { ENGINE_COLORS } from '../constants/engines'

interface Props {
  sysInfo: SystemInfo | null
  workspace: ActiveWorkspace | null
  allRuns: BenchmarkRun[]
  experiments: Experiment[]
  onSuiteComplete: (expId: string) => void
}

export const BenchmarkStudioPage: React.FC<Props> = ({
  sysInfo,
  workspace,
  allRuns,
  experiments,
  onSuiteComplete,
}) => {
  const mpiAvail = sysInfo?.backends.mpi.available ?? false
  const [selectedBackends, setSelectedBackends] = useState<string[]>(['serial', 'openmp'])
  const [resolutions, setResolutions] = useState<number[]>([256, 512, 1024])
  const [warmup, setWarmup] = useState(2)
  const [repeats, setRepeats] = useState(5)
  const [filterExp, setFilterExp] = useState('all')
  const [filterSize, setFilterSize] = useState('all')
  const [progress, setProgress] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const toggleItem = <T,>(list: T[], item: T, setter: (v: T[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item])
  }

  const runSuite = async () => {
    if (!workspace) {
      setError('Select an image pair in Image Workspace first.')
      return
    }
    setError('')
    setProgress(5)
    setMsg('Initializing Benchmark Suite...')
    try {
      const job = await api.startBenchmarkSuite({
        image_a_path: workspace.image_a_path,
        image_b_path: workspace.image_b_path,
        gt_path: workspace.gt_path,
        backends: selectedBackends,
        resolutions: resolutions.sort((a, b) => a - b),
        thread_counts: [1, 2, 4, 8],
        mpi_proc_counts: [1, 2, 4],
        warmup_runs: warmup,
        repeats,
      })
      const poll = setInterval(async () => {
        try {
          const st = await api.getJobStatus(job.job_id)
          setProgress(st.progress)
          setMsg(st.message)
          if (st.status === 'completed' && st.experiment_id) {
            clearInterval(poll)
            setProgress(null)
            setFilterExp(st.experiment_id)
            onSuiteComplete(st.experiment_id)
          } else if (st.status === 'failed') {
            clearInterval(poll)
            setProgress(null)
            setError(st.error || 'Benchmark failed')
          }
        } catch (err: any) {
          clearInterval(poll)
          setProgress(null)
          setError(err.message)
        }
      }, 1000)
    } catch (e: any) {
      setProgress(null)
      setError(e.message)
    }
  }

  const filtered = allRuns.filter((r) => {
    if (filterExp !== 'all' && r.experiment_id !== filterExp) return false
    if (filterSize !== 'all' && String(r.width) !== filterSize) return false
    return true
  })

  const byMethod = Object.values(
    filtered.reduce<Record<string, any>>((acc, r) => {
      if (!acc[r.method]) {
        const commPct = r.total_ms > 0 ? (r.comm_ms / r.total_ms) * 100 : 0
        acc[r.method] = {
          method: r.method,
          backend_type: r.backend_type,
          total_ms: Number(r.total_ms.toFixed(3)),
          speedup: Number(r.speedup.toFixed(2)),
          efficiency: Number((r.efficiency * 100).toFixed(1)),
          comm_pct: Number(commPct.toFixed(1)),
        }
      }
      return acc
    }, {})
  )

  const ompScaling = filtered
    .filter((r) => r.backend_type === 'openmp')
    .sort((a, b) => a.threads - b.threads)
    .map((r) => ({
      threads: `${r.threads}T`,
      time_ms: Number(r.total_ms.toFixed(3)),
      speedup: Number(r.speedup.toFixed(2)),
    }))

  // Resolution scaling
  const resMap: Record<number, any> = {}
  filtered.forEach((r) => {
    if (!resMap[r.width]) resMap[r.width] = { resolution: `${r.width}×${r.width}` }
    resMap[r.width][r.method] = Number(r.total_ms.toFixed(3))
  })
  const resData = Object.entries(resMap).sort(([a], [b]) => Number(a) - Number(b)).map(([, v]) => v)
  const resMethods = Array.from(new Set(filtered.map((r) => r.method))).slice(0, 6)
  const resPalette = [ENGINE_COLORS.serial, ENGINE_COLORS.openmp, ENGINE_COLORS.mpi, ENGINE_COLORS.hybrid_mpi_openmp, '#4BE3A1', '#FFBF69']

  // Communication overhead %
  const commData = Object.values(
    filtered.filter((r) => r.comm_ms > 0).reduce<Record<string, any>>((acc, r) => {
      if (!acc[r.method]) {
        const commPct = r.total_ms > 0 ? (r.comm_ms / r.total_ms) * 100 : 0
        acc[r.method] = {
          method: r.method,
          compute_pct: Number((100 - commPct).toFixed(1)),
          comm_pct: Number(commPct.toFixed(1)),
        }
      }
      return acc
    }, {})
  )

  return (
    <div className="space-y-5">
      {/* Studio Config Panel */}
      <div className="orbital-panel rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#59D5FF]" />
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#EDF4FF]">
              Benchmark Configuration
            </h2>
          </div>
          <button
            onClick={runSuite}
            disabled={progress !== null || !workspace || selectedBackends.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-[#59D5FF] hover:bg-[#7DE0FF] disabled:opacity-50 text-[#080D16] font-semibold px-4 py-2 text-xs transition"
          >
            <Play className="w-3.5 h-3.5" />
            Launch Benchmark Suite
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-[#91A3BA] mb-1.5">Backends</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['serial', 'Serial', true],
                ['openmp', 'OpenMP', true],
                ['mpi', 'MPI', mpiAvail],
                ['hybrid_mpi_openmp', 'MPI+OMP', mpiAvail],
              ].map(([id, lbl, avail]) => (
                <button
                  key={String(id)}
                  disabled={!avail}
                  onClick={() => toggleItem(selectedBackends, String(id), setSelectedBackends)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-mono ${
                    selectedBackends.includes(String(id))
                      ? 'bg-[#59D5FF]/15 border-[#59D5FF] text-[#59D5FF]'
                      : 'bg-[#0D1421] border-[rgba(145,163,186,0.2)] text-[#91A3BA] disabled:opacity-40'
                  }`}
                >
                  {String(lbl)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[#91A3BA] mb-1.5">Resolutions</div>
            <div className="flex flex-wrap gap-1.5">
              {[256, 512, 1024].map((sz) => (
                <button
                  key={sz}
                  onClick={() => toggleItem(resolutions, sz, setResolutions)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-mono ${
                    resolutions.includes(sz)
                      ? 'bg-[#59D5FF]/15 border-[#59D5FF] text-[#59D5FF]'
                      : 'bg-[#0D1421] border-[rgba(145,163,186,0.2)] text-[#91A3BA]'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <label className="text-[#91A3BA]">
            Warm-up Runs
            <input type="number" min={0} max={10} value={warmup} onChange={(e) => setWarmup(Number(e.target.value))}
              className="mt-1.5 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]" />
          </label>

          <label className="text-[#91A3BA]">
            Benchmark Repetitions
            <input type="number" min={1} max={30} value={repeats} onChange={(e) => setRepeats(Number(e.target.value))}
              className="mt-1.5 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]" />
          </label>
        </div>

        {progress !== null && (
          <div className="pt-2">
            <div className="flex justify-between text-xs font-mono text-[#59D5FF] mb-1">
              <span>{msg}</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full bg-[#080D16] rounded h-2">
              <div className="bg-[#59D5FF] h-2 rounded transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
        {error && <div className="text-xs text-[#FF6B79]">{error}</div>}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="text-[#91A3BA]">Filter Results:</span>
        <select value={filterExp} onChange={(e) => setFilterExp(e.target.value)}
          className="rounded bg-[#111B2B] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]">
          <option value="all">All Experiments</option>
          {experiments.map((ex) => (
            <option key={ex.id} value={ex.id}>{ex.id} — {ex.mode}</option>
          ))}
        </select>
        <select value={filterSize} onChange={(e) => setFilterSize(e.target.value)}
          className="rounded bg-[#111B2B] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 font-mono text-[#EDF4FF]">
          <option value="all">All Resolutions</option>
          {[256, 512, 1024].map((s) => <option key={s} value={String(s)}>{s}×{s}</option>)}
        </select>
      </div>

      {/* Editorial Charts */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="orbital-panel rounded-lg p-4">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
              Execution Time Comparison (ms)
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMethod}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                  <XAxis dataKey="method" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                  <Bar dataKey="total_ms" name="Median Time (ms)" radius={[4, 4, 0, 0]}>
                    {byMethod.map((b: any) => (
                      <Cell key={b.method} fill={ENGINE_COLORS[b.backend_type] || '#59D5FF'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="orbital-panel rounded-lg p-4">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
              Speedup vs Serial Baseline (×)
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMethod}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                  <XAxis dataKey="method" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                  <Bar dataKey="speedup" name="Speedup (×)" fill="#4BE3A1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="orbital-panel rounded-lg p-4">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
              Parallel Efficiency (%)
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMethod}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                  <XAxis dataKey="method" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                  <Bar dataKey="efficiency" name="Efficiency (%)" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="orbital-panel rounded-lg p-4">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
              OpenMP Thread Scaling
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ompScaling}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                  <XAxis dataKey="threads" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                  <Legend />
                  <Line type="monotone" dataKey="speedup" name="Speedup (×)" stroke="#4BE3A1" strokeWidth={2} />
                  <Line type="monotone" dataKey="time_ms" name="Time (ms)" stroke="#59D5FF" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="orbital-panel rounded-lg p-4">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
              Resolution Scaling Analysis (256² → 1024²)
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={resData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                  <XAxis dataKey="resolution" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                  <Legend />
                  {resMethods.map((m, i) => (
                    <Line key={m} type="monotone" dataKey={m} stroke={resPalette[i % resPalette.length]} strokeWidth={2} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {commData.length > 0 && (
            <div className="orbital-panel rounded-lg p-4">
              <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-3">
                MPI Communication Overhead (%)
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={commData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                    <XAxis dataKey="method" stroke="#91A3BA" fontSize={10} />
                    <YAxis domain={[0, 100]} stroke="#91A3BA" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                    <Legend />
                    <Bar dataKey="compute_pct" name="Local Compute (%)" stackId="a" fill="#59D5FF" />
                    <Bar dataKey="comm_pct" name="MPI Comm (%)" stackId="a" fill="#A855F7" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="orbital-panel rounded-lg p-10 text-center text-xs text-[#91A3BA]">
          No benchmark records match the current filter. Launch a Benchmark Suite above.
        </div>
      )}
    </div>
  )
}
