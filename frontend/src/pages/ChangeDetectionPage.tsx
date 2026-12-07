import React, { useState } from 'react'
import { Play, ArrowRight, CheckCircle2 } from 'lucide-react'
import { api } from '../api/client'
import { ActiveWorkspace, Experiment, ExperimentImages } from '../types'

interface Props {
  workspace: ActiveWorkspace | null
  activeExperiment: Experiment | null
  activeImages: ExperimentImages | null
  onExperimentComplete: (exp: Experiment, imgs: ExperimentImages) => void
}

const PIPELINE_STAGES = [
  'INPUT',
  'PREPROCESSING',
  'DIFFERENCE',
  'THRESHOLD',
  'MORPHOLOGY',
  'REGION DETECTION',
  'OUTPUT',
]

export const ChangeDetectionPage: React.FC<Props> = ({
  workspace,
  activeExperiment,
  activeImages,
  onExperimentComplete,
}) => {
  const [threshold, setThreshold] = useState(30)
  const [threshMode, setThreshMode] = useState<'manual' | 'otsu'>('manual')
  const [diffMode, setDiffMode] = useState<'grayscale' | 'color_l1' | 'color_euclidean'>('grayscale')
  const [gaussian, setGaussian] = useState(0)
  const [openK, setOpenK] = useState(3)
  const [closeK, setCloseK] = useState(5)
  const [minArea, setMinArea] = useState(25)
  const [targetSize, setTargetSize] = useState(0)
  const [view, setView] = useState<'grid' | 'diff' | 'binary' | 'overlay' | 'regions'>('grid')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const handleRun = async () => {
    if (!workspace) return
    setError('')
    setRunning(true)
    try {
      const exp = await api.runDetection({
        image_a_path: workspace.image_a_path,
        image_b_path: workspace.image_b_path,
        gt_path: workspace.gt_path,
        backend: 'openmp',
        target_size: targetSize,
        diff_mode: diffMode,
        thresh_mode: threshMode,
        threshold,
        gaussian_ksize: gaussian,
        open_ksize: openK,
        close_ksize: closeK,
        min_area: minArea,
        threads: 4,
      })
      const imgs = await api.getExperimentImages(exp.id)
      onExperimentComplete(exp, imgs)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  if (!workspace) {
    return (
      <div className="orbital-panel rounded-lg p-10 text-center text-sm text-[#91A3BA]">
        Load or select a satellite pair in <strong>Image Workspace</strong> first.
      </div>
    )
  }

  const regions = activeExperiment?.regions || []
  const totalChangedArea = regions.reduce((sum, r) => sum + r.area, 0)
  const largestRegion = regions.length > 0 ? Math.max(...regions.map((r) => r.area)) : 0
  const primaryRun = activeExperiment?.runs?.[0]

  return (
    <div className="space-y-4">
      {/* Horizontal Pipeline Sequence */}
      <div className="orbital-panel rounded-lg px-4 py-3 flex flex-wrap items-center gap-2">
        {PIPELINE_STAGES.map((st, i) => {
          const active = running ? i <= 3 : Boolean(activeExperiment)
          return (
            <React.Fragment key={st}>
              <div
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-mono border transition ${
                  running && i === 2
                    ? 'bg-[#59D5FF]/20 border-[#59D5FF] text-[#59D5FF]'
                    : active
                    ? 'bg-[#4BE3A1]/10 border-[#4BE3A1]/30 text-[#4BE3A1]'
                    : 'bg-[#0D1421] border-[rgba(145,163,186,0.15)] text-[#91A3BA]'
                }`}
              >
                {active && !running && <CheckCircle2 className="w-3 h-3" />}
                {st}
              </div>
              {i < PIPELINE_STAGES.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-[#91A3BA]/50 hidden sm:block" />}
            </React.Fragment>
          )
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left Config Panel */}
        <div className="xl:col-span-3 orbital-panel rounded-lg p-4 space-y-3 text-xs h-fit">
          <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">
            Detection Parameters
          </div>

          <label className="block text-[#91A3BA]">
            Difference Mode
            <select value={diffMode} onChange={(e) => setDiffMode(e.target.value as any)}
              className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
              <option value="grayscale">Grayscale |A - B|</option>
              <option value="color_l1">Colour L1</option>
              <option value="color_euclidean">Colour Euclidean</option>
            </select>
          </label>

          <label className="block text-[#91A3BA]">
            Threshold Mode
            <select value={threshMode} onChange={(e) => setThreshMode(e.target.value as any)}
              className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
              <option value="manual">Manual Threshold</option>
              <option value="otsu">Automatic Otsu</option>
            </select>
          </label>

          {threshMode === 'manual' && (
            <div>
              <div className="flex justify-between text-[#91A3BA] mb-1">
                <span>Threshold (T)</span>
                <span className="font-mono text-[#59D5FF]">{threshold}</span>
              </div>
              <input type="range" min={5} max={120} value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))} className="w-full accent-[#59D5FF]" />
            </div>
          )}

          <label className="block text-[#91A3BA]">
            Resolution
            <select value={targetSize} onChange={(e) => setTargetSize(Number(e.target.value))}
              className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
              <option value={0}>Original ({workspace.width}×{workspace.height})</option>
              <option value={256}>256×256</option>
              <option value={512}>512×512</option>
              <option value={1024}>1024×1024</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-[#91A3BA]">
              Gaussian
              <select value={gaussian} onChange={(e) => setGaussian(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]">
                <option value={0}>Off</option>
                <option value={3}>3×3</option>
                <option value={5}>5×5</option>
              </select>
            </label>
            <label className="text-[#91A3BA]">
              Min Area (px)
              <input type="number" min={0} value={minArea} onChange={(e) => setMinArea(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-[#91A3BA]">
              Open Kernel
              <input type="number" min={0} max={15} step={2} value={openK} onChange={(e) => setOpenK(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]" />
            </label>
            <label className="text-[#91A3BA]">
              Close Kernel
              <input type="number" min={0} max={15} step={2} value={closeK} onChange={(e) => setCloseK(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]" />
            </label>
          </div>

          {error && <div className="text-[#FF6B79]">{error}</div>}

          <button
            onClick={handleRun}
            disabled={running}
            className="w-full flex items-center justify-center gap-2 rounded bg-[#59D5FF] hover:bg-[#7DE0FF] disabled:opacity-50 text-[#080D16] font-semibold py-2 text-xs transition"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Processing...' : 'Run Change Detection'}
          </button>
        </div>

        {/* Central Workspace */}
        <div className="xl:col-span-6 orbital-panel rounded-lg p-4">
          <div className="flex flex-wrap gap-1.5 pb-3 border-b border-[rgba(145,163,186,0.12)]">
            {[
              ['grid', 'All Stages'],
              ['diff', 'Difference Map'],
              ['binary', 'Binary Mask'],
              ['overlay', 'Final Overlay'],
              ['regions', 'Connected Regions'],
            ].map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setView(k as any)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                  view === k ? 'bg-[#59D5FF] text-[#080D16] font-semibold' : 'bg-[#0D1421] text-[#91A3BA] hover:text-[#EDF4FF]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {!activeImages ? (
            <div className="h-80 flex items-center justify-center text-xs text-[#91A3BA]">
              Click <strong>Run Change Detection</strong> to compute masks and regions.
            </div>
          ) : (
            <div className="mt-3">
              {view === 'grid' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Original A</div>
                    <img src={activeImages.image_a || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Original B</div>
                    <img src={activeImages.image_b || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Difference Map</div>
                    <img src={activeImages.difference || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Binary Mask</div>
                    <img src={activeImages.binary_mask || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Final Overlay</div>
                    <img src={activeImages.overlay || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#91A3BA] mb-1">Detected Regions</div>
                    <img src={activeImages.regions_overlay || ''} className="rounded border border-[rgba(145,163,186,0.15)] w-full" />
                  </div>
                </div>
              )}
              {view === 'diff' && <img src={activeImages.difference || ''} className="rounded max-h-[480px] mx-auto" />}
              {view === 'binary' && <img src={activeImages.refined_mask || ''} className="rounded max-h-[480px] mx-auto" />}
              {view === 'overlay' && <img src={activeImages.overlay || ''} className="rounded max-h-[480px] mx-auto" />}
              {view === 'regions' && <img src={activeImages.regions_overlay || ''} className="rounded max-h-[480px] mx-auto" />}
            </div>
          )}
        </div>

        {/* Right Results Panel */}
        <div className="xl:col-span-3 space-y-4">
          <div className="orbital-panel rounded-lg p-4 space-y-2.5 text-xs">
            <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">
              Detection Telemetry
            </div>
            <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
              <span className="text-[#91A3BA]">Changed Area</span>
              <span className="font-mono font-semibold text-[#59D5FF]">{totalChangedArea.toLocaleString()} px</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
              <span className="text-[#91A3BA]">Detected Regions</span>
              <span className="font-mono font-semibold text-[#EDF4FF]">{regions.length}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
              <span className="text-[#91A3BA]">Largest Region</span>
              <span className="font-mono text-[#4BE3A1]">{largestRegion.toLocaleString()} px</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[rgba(145,163,186,0.1)]">
              <span className="text-[#91A3BA]">Used Threshold</span>
              <span className="font-mono text-[#EDF4FF]">{primaryRun ? primaryRun.used_threshold : '—'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#91A3BA]">Compute Duration</span>
              <span className="font-mono font-semibold text-[#EDF4FF]">
                {primaryRun ? `${primaryRun.total_ms.toFixed(3)} ms` : '—'}
              </span>
            </div>
          </div>

          {regions.length > 0 && (
            <div className="orbital-panel rounded-lg p-4">
              <div className="font-display text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] mb-2">
                Top Changed Regions
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5 text-[11px]">
                {regions.slice(0, 15).map((r) => (
                  <div key={r.id} className="rounded bg-[#0D1421] px-2.5 py-1.5 flex justify-between font-mono">
                    <span className="text-[#59D5FF]">#{r.id} ({r.width}×{r.height})</span>
                    <span className="text-[#EDF4FF]">{r.area} px</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
