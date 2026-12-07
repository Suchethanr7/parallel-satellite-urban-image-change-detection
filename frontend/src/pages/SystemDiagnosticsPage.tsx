import React from 'react'
import { Terminal, CheckCircle2, AlertCircle } from 'lucide-react'
import { SystemInfo } from '../types'

interface Props {
  sysInfo: SystemInfo | null
}

export const SystemDiagnosticsPage: React.FC<Props> = ({ sysInfo }) => {
  if (!sysInfo) {
    return <div className="text-xs text-[#91A3BA]">Probing system hardware and toolchain...</div>
  }

  const specs = [
    ['Operating System', sysInfo.os],
    ['CPU Model', sysInfo.cpu_model],
    ['Physical Cores / Logical Threads', `${sysInfo.physical_cores} / ${sysInfo.logical_processors}`],
    ['System Memory (RAM)', `${sysInfo.ram_gb} GB`],
    ['Display GPU', sysInfo.display_gpu],
    ['C++ Compiler', sysInfo.compiler],
    ['OpenCV Version', sysInfo.opencv_version],
    ['OpenMP Support', sysInfo.backends.openmp.status || 'Unavailable'],
    ['MPI Implementation', sysInfo.backends.mpi.version || 'Unavailable'],
    ['Hybrid MPI + OpenMP', sysInfo.backends.hybrid_mpi_openmp.status || 'Unavailable'],
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 orbital-panel rounded-lg p-5">
        <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] flex items-center gap-2 mb-4">
          <Terminal className="w-4 h-4 text-[#59D5FF]" /> Workstation Hardware &amp; Toolchain
        </div>
        <div className="divide-y divide-[rgba(145,163,186,0.1)] text-xs">
          {specs.map(([k, v]) => (
            <div key={k} className="py-2.5 flex justify-between gap-4">
              <span className="text-[#91A3BA]">{k}</span>
              <span className="font-mono text-[#EDF4FF] text-right">{v}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5 orbital-panel rounded-lg p-5 space-y-3">
        <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">
          Backend Initialization Diagnostics
        </div>
        {Object.entries(sysInfo.backends).map(([name, info]) => (
          <div key={name} className="rounded bg-[#0D1421] border border-[rgba(145,163,186,0.15)] px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="font-mono uppercase text-[#EDF4FF]">{name.replace(/_/g, ' ')}</span>
            <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${info.available ? 'text-[#4BE3A1]' : 'text-[#FFBF69]'}`}>
              {info.available ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
              {info.status || info.version || (info.available ? 'Ready' : 'Unavailable')}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
