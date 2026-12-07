import React, { useState } from 'react'
import { Download, Eye, Search, Printer } from 'lucide-react'
import { api } from '../api/client'
import { Experiment, ExperimentImages } from '../types'

interface Props {
  experiments: Experiment[]
  onLoadExperiment: (exp: Experiment, imgs: ExperimentImages) => void
}

export const ExperimentArchivePage: React.FC<Props> = ({ experiments, onLoadExperiment }) => {
  const [query, setQuery] = useState('')
  const [modeFilter, setModeFilter] = useState('all')

  const filtered = experiments.filter((e) => {
    if (modeFilter !== 'all' && e.mode !== modeFilter) return false
    if (query.trim()) {
      const q = query.toLowerCase()
      return (
        e.id.toLowerCase().includes(q) ||
        e.image_a_name.toLowerCase().includes(q) ||
        e.mode.toLowerCase().includes(q)
      )
    }
    return true
  })

  const modes = Array.from(new Set(experiments.map((e) => e.mode)))

  const handleOpen = async (id: string) => {
    const [exp, imgs] = await Promise.all([api.getExperiment(id), api.getExperimentImages(id)])
    onLoadExperiment(exp, imgs)
  }

  return (
    <div className="orbital-panel rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-display text-sm font-semibold uppercase tracking-wider text-[#EDF4FF]">
          Experiment Registry ({filtered.length})
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#91A3BA] absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search ID, image, mode..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] text-[#EDF4FF]"
            />
          </div>
          <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}
            className="rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
            <option value="all">All Modes</option>
            {modes.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded bg-[#172438] hover:bg-[#1E304B] border border-[rgba(89,213,255,0.25)] px-3 py-1.5 text-[#EDF4FF]"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#91A3BA]">No matching experiments in archive.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#91A3BA] border-b border-[rgba(145,163,186,0.15)]">
              <tr>
                <th className="py-2 pr-4">Exp ID</th>
                <th className="py-2 pr-4">Timestamp</th>
                <th className="py-2 pr-4">Image Pair</th>
                <th className="py-2 pr-4">Resolution</th>
                <th className="py-2 pr-4">Backend</th>
                <th className="py-2 pr-4">Fastest (ms)</th>
                <th className="py-2 pr-4">Speedup</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(145,163,186,0.1)] font-mono">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-[#172438]/50 transition">
                  <td className="py-2.5 pr-4 text-[#59D5FF]">{e.id}</td>
                  <td className="py-2.5 pr-4 text-[#91A3BA]">{new Date(e.created_at).toLocaleString()}</td>
                  <td className="py-2.5 pr-4 text-[#EDF4FF]">{e.image_a_name}</td>
                  <td className="py-2.5 pr-4 text-[#EDF4FF]">{e.width}×{e.height}</td>
                  <td className="py-2.5 pr-4 text-[#EDF4FF]">{e.mode}</td>
                  <td className="py-2.5 pr-4 text-[#EDF4FF]">{e.fastest_ms ? e.fastest_ms.toFixed(3) : '—'}</td>
                  <td className="py-2.5 pr-4 text-[#4BE3A1]">{e.max_speedup ? `${e.max_speedup.toFixed(2)}×` : '—'}</td>
                  <td className="py-2.5 flex items-center gap-2">
                    <button
                      onClick={() => handleOpen(e.id)}
                      className="inline-flex items-center gap-1 rounded bg-[#59D5FF]/15 hover:bg-[#59D5FF]/25 border border-[#59D5FF]/30 px-2.5 py-1 text-[#59D5FF]"
                    >
                      <Eye className="w-3 h-3" /> Open
                    </button>
                    <a
                      href={`/api/benchmark/${e.id}/export?fmt=csv`}
                      className="inline-flex items-center gap-1 rounded bg-[#0D1421] hover:bg-[#172438] border border-[rgba(145,163,186,0.2)] px-2.5 py-1 text-[#EDF4FF]"
                    >
                      <Download className="w-3 h-3" /> CSV
                    </a>
                    <a
                      href={`/api/benchmark/${e.id}/export?fmt=json`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded bg-[#0D1421] hover:bg-[#172438] border border-[rgba(145,163,186,0.2)] px-2.5 py-1 text-[#EDF4FF]"
                    >
                      JSON
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
