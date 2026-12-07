import React from 'react'
import { Cpu, Layers, Network, Server, ArrowRight, CheckCircle2, XCircle } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { BenchmarkRun, Experiment, SystemInfo } from '../types'
import { ENGINE_COLORS, PageId } from '../constants/engines'

interface Props {
  sysInfo: SystemInfo | null
  experiments: Experiment[]
  allRuns: BenchmarkRun[]
  onNavigate: (p: PageId) => void
}

export const OverviewPage: React.FC<Props> = ({ sysInfo, experiments, allRuns, onNavigate }) => {
  const latest = experiments[0]
  const backends = sysInfo?.backends

  const lastTimeFor = (btype: string) => {
    const match = allRuns.find((r) => r.backend_type === btype)
    return match ? `${match.total_ms.toFixed(3)} ms` : '—'
  }

  const engines = [
    {
      id: 'serial',
      name: 'SERIAL CPU',
      arch: 'Single-Thread Baseline',
      desc: 'Deterministic C++17 pixel loop reference.',
      avail: backends?.serial.available ?? false,
      color: ENGINE_COLORS.serial,
      icon: Cpu,
      time: lastTimeFor('serial'),
    },
    {
      id: 'openmp',
      name: 'OPENMP',
      arch: 'Shared-Memory Multicore',
      desc: `Row-parallel threads (up to ${backends?.openmp.max_threads || 1}T).`,
      avail: backends?.openmp.available ?? false,
      color: ENGINE_COLORS.openmp,
      icon: Layers,
      time: lastTimeFor('openmp'),
    },
    {
      id: 'mpi',
      name: 'MPI',
      arch: 'Distributed-Memory',
      desc: 'Scatterv/Gatherv + Sendrecv halo exchange.',
      avail: backends?.mpi.available ?? false,
      color: ENGINE_COLORS.mpi,
      icon: Network,
      time: lastTimeFor('mpi'),
    },
    {
      id: 'hybrid_mpi_openmp',
      name: 'MPI + OPENMP',
      arch: 'Hybrid Cluster + Threads',
      desc: 'MPI ranks spawning OpenMP worker threads.',
      avail: backends?.hybrid_mpi_openmp.available ?? false,
      color: ENGINE_COLORS.hybrid_mpi_openmp,
      icon: Server,
      time: lastTimeFor('hybrid_mpi_openmp'),
    },
  ]

  // Quick snapshot chart from latest runs
  const snapshotData = Object.values(
    allRuns.slice(0, 12).reduce<Record<string, { method: string; total_ms: number; backend_type: string }>>((acc, r) => {
      if (!acc[r.method]) {
        acc[r.method] = {
          method: r.method,
          total_ms: Number(r.total_ms.toFixed(3)),
          backend_type: r.backend_type,
        }
      }
      return acc
    }, {})
  )

  return (
    <div className="space-y-6">
      {/* Immersive Earth-from-Orbit Hero */}
      <div className="relative rounded-xl overflow-hidden border border-[rgba(89,213,255,0.2)] min-h-[260px] flex items-end">
        <img
          src="/orbital-earth.jpg"
          alt="Earth from low Earth orbit"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080D16]/95 via-[#080D16]/80 to-[#080D16]/45" />
        <div className="relative z-10 p-6 lg:p-8 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded bg-[#59D5FF]/10 border border-[#59D5FF]/30 px-2.5 py-1 text-[11px] font-mono tracking-widest uppercase text-[#59D5FF]">
            ORBITAL SATELLITE INTELLIGENCE PLATFORM
          </div>
          <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-[#EDF4FF] tracking-tight">
            Observe Earth. Detect Change. Accelerate Discovery.
          </h2>
          <p className="mt-2 text-sm text-[#91A3BA] max-w-2xl">
            Transforming Earth observation into computational insight across Sequential CPU, OpenMP Multicore,
            MPI Distributed-Memory, and Hybrid parallel computing architectures.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-2 rounded-md bg-[#59D5FF] hover:bg-[#7DE0FF] text-[#080D16] font-semibold px-4 py-2 text-xs transition"
            >
              Open Image Workspace <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onNavigate('benchmark')}
              className="inline-flex items-center gap-2 rounded-md bg-[#111B2B]/90 hover:bg-[#172438] text-[#EDF4FF] border border-[rgba(145,163,186,0.25)] font-medium px-4 py-2 text-xs transition"
            >
              Launch Benchmark Studio
            </button>
          </div>
        </div>
      </div>

      {/* Hardware Status Strip */}
      <div className="orbital-panel rounded-lg px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">CPU Model</div>
          <div className="mt-0.5 font-mono text-[#EDF4FF] truncate" title={sysInfo?.cpu_model}>
            {sysInfo?.cpu_model || '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">CPU Threads</div>
          <div className="mt-0.5 font-mono text-[#59D5FF]">
            {sysInfo ? `${sysInfo.physical_cores}C / ${sysInfo.logical_processors}T` : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">GPU Adapter</div>
          <div className="mt-0.5 font-mono text-[#EDF4FF] truncate" title={sysInfo?.display_gpu}>
            {sysInfo?.display_gpu || '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">OpenMP</div>
          <div className={`mt-0.5 font-mono ${backends?.openmp.available ? 'text-[#4BE3A1]' : 'text-[#FF6B79]'}`}>
            {backends?.openmp.available ? 'AVAILABLE' : 'UNAVAILABLE'}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">MPI Distributed</div>
          <div className={`mt-0.5 font-mono ${backends?.mpi.available ? 'text-[#4BE3A1]' : 'text-[#FFBF69]'}`}>
            {backends?.mpi.available ? 'AVAILABLE' : 'UNAVAILABLE'}
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">Hybrid MPI+OMP</div>
          <div className={`mt-0.5 font-mono ${backends?.hybrid_mpi_openmp.available ? 'text-[#4BE3A1]' : 'text-[#FFBF69]'}`}>
            {backends?.hybrid_mpi_openmp.available ? 'AVAILABLE' : 'UNAVAILABLE'}
          </div>
        </div>
      </div>

      {/* Four Computational Engine Tiles */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#EDF4FF]">
            Computational Engines
          </h3>
          <button onClick={() => onNavigate('parallel')} className="text-xs text-[#59D5FF] hover:underline">
            Open Parallel Lab →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {engines.map((eng) => {
            const Icon = eng.icon
            return (
              <div
                key={eng.id}
                className="orbital-panel rounded-lg p-3.5 flex flex-col justify-between hover:border-[rgba(89,213,255,0.35)] transition"
                style={{ borderTop: `2px solid ${eng.color}` }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4" style={{ color: eng.color }} />
                    {eng.avail ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4BE3A1]" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#91A3BA]" />
                    )}
                  </div>
                  <div className="mt-2 font-display text-xs font-bold text-[#EDF4FF]">{eng.name}</div>
                  <div className="text-[10px] text-[#91A3BA]">{eng.arch}</div>
                  <p className="mt-1.5 text-[11px] text-[#91A3BA] leading-snug">{eng.desc}</p>
                </div>
                <div className="mt-3 pt-2 border-t border-[rgba(145,163,186,0.1)] flex items-center justify-between text-[11px]">
                  <span className="text-[#91A3BA]">Last Run</span>
                  <span className="font-mono font-semibold text-[#EDF4FF]">{eng.time}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Bottom Asymmetric Row: Recent Experiment + Quick Performance Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 orbital-panel rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#EDF4FF]">
              Recent Experiment
            </h3>
            {latest ? (
              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
                  <span className="text-[#91A3BA]">Experiment ID</span>
                  <span className="font-mono text-[#59D5FF]">{latest.id}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
                  <span className="text-[#91A3BA]">Input Imagery</span>
                  <span className="font-mono text-[#EDF4FF]">{latest.image_a_name} ({latest.width}×{latest.height})</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
                  <span className="text-[#91A3BA]">Selected Mode</span>
                  <span className="font-mono text-[#EDF4FF]">{latest.mode}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
                  <span className="text-[#91A3BA]">Fastest Execution</span>
                  <span className="font-mono font-semibold text-[#EDF4FF]">
                    {latest.fastest_ms ? `${latest.fastest_ms.toFixed(3)} ms` : '—'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-[#91A3BA]">Peak Speedup</span>
                  <span className="font-mono font-semibold text-[#4BE3A1]">
                    {latest.max_speedup ? `${latest.max_speedup.toFixed(2)}×` : '—'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-6 text-xs text-[#91A3BA]">
                No experiments recorded yet. Run a benchmark in Parallel Lab or Benchmark Studio.
              </div>
            )}
          </div>
          <button
            onClick={() => onNavigate('archive')}
            className="mt-4 text-xs text-[#59D5FF] hover:underline text-left"
          >
            Browse Experiment Archive →
          </button>
        </div>

        <div className="lg:col-span-7 orbital-panel rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#EDF4FF]">
              Quick Performance Snapshot (Measured Execution Time)
            </h3>
            <span className="text-[11px] font-mono text-[#91A3BA]">ms (lower is faster)</span>
          </div>
          {snapshotData.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={snapshotData}>
                  <XAxis dataKey="method" stroke="#91A3BA" fontSize={10} />
                  <YAxis stroke="#91A3BA" fontSize={10} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)', fontSize: '12px' }}
                  />
                  <Bar dataKey="total_ms" name="Time (ms)" radius={[4, 4, 0, 0]}>
                    {snapshotData.map((entry) => (
                      <Cell
                        key={entry.method}
                        fill={ENGINE_COLORS[entry.backend_type] || '#59D5FF'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-[#91A3BA]">
              Execute a multi-backend run to populate live performance telemetry.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
