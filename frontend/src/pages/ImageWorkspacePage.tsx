import React, { useState } from 'react'
import { Upload, FolderOpen, ZoomIn, ZoomOut, RotateCcw, Grid, Columns, SplitSquareHorizontal } from 'lucide-react'
import { api } from '../api/client'
import { ActiveWorkspace, DatasetSample, ExperimentImages } from '../types'
import { PageId } from '../constants/engines'

interface Props {
  samples: DatasetSample[]
  workspace: ActiveWorkspace | null
  activeImages: ExperimentImages | null
  onSelectWorkspace: (ws: ActiveWorkspace) => void
  onNavigate: (p: PageId) => void
}

type ViewMode = 'a' | 'b' | 'side' | 'swipe' | 'diff' | 'overlay'

export const ImageWorkspacePage: React.FC<Props> = ({
  samples,
  workspace,
  activeImages,
  onSelectWorkspace,
  onNavigate,
}) => {
  const [fileA, setFileA] = useState<File | null>(null)
  const [fileB, setFileB] = useState<File | null>(null)
  const [fileGt, setFileGt] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const [viewMode, setViewMode] = useState<ViewMode>('side')
  const [zoom, setZoom] = useState(1)
  const [swipePct, setSwipePct] = useState(50)
  const [showGrid, setShowGrid] = useState(false)
  const [overlayOpacity, setOverlayOpacity] = useState(0.85)

  // Preprocessing config
  const [targetSize, setTargetSize] = useState(0)
  const [gaussian, setGaussian] = useState(0)
  const [cropW, setCropW] = useState(0)
  const [cropH, setCropH] = useState(0)
  const [previewUrls, setPreviewUrls] = useState<{ a: string; b: string; w: number; h: number } | null>(null)

  const handleUpload = async () => {
    if (!fileA || !fileB) {
      setError('Please select both Image A and Image B.')
      return
    }
    setError('')
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('image_a', fileA)
      fd.append('image_b', fileB)
      if (fileGt) fd.append('ground_truth', fileGt)
      const res = await api.uploadImages(fd)
      onSelectWorkspace({
        name: `${fileA.name} vs ${fileB.name}`,
        image_a_path: res.image_a_path,
        image_b_path: res.image_b_path,
        gt_path: res.gt_path,
        image_a_url: res.image_a_url,
        image_b_url: res.image_b_url,
        gt_url: res.gt_url,
        width: res.width_a,
        height: res.height_a,
        dimension_mismatch: res.dimension_mismatch,
      })
      setPreviewUrls(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setUploading(false)
    }
  }

  const handlePreview = async () => {
    if (!workspace) return
    try {
      const res = await api.preprocessPreview({
        image_a_path: workspace.image_a_path,
        image_b_path: workspace.image_b_path,
        target_size: targetSize,
        crop_w: cropW,
        crop_h: cropH,
        gaussian_ksize: gaussian,
      })
      setPreviewUrls({
        a: `${res.preview_a_url}?t=${Date.now()}`,
        b: `${res.preview_b_url}?t=${Date.now()}`,
        w: res.width,
        h: res.height,
      })
    } catch (e: any) {
      setError(e.message)
    }
  }

  const imgA = previewUrls ? previewUrls.a : workspace?.image_a_url || ''
  const imgB = previewUrls ? previewUrls.b : workspace?.image_b_url || ''

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left GIS Panel: Dataset Browser + Upload */}
      <div className="xl:col-span-3 space-y-4">
        <div className="orbital-panel rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] flex items-center gap-2 mb-3">
            <FolderOpen className="w-4 h-4 text-[#59D5FF]" /> Dataset Browser
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {samples.map((s) => {
              const active = workspace?.image_a_path === s.image_a_path
              return (
                <button
                  key={s.name}
                  onClick={() => {
                    setPreviewUrls(null)
                    onSelectWorkspace({
                      name: s.name,
                      image_a_path: s.image_a_path,
                      image_b_path: s.image_b_path,
                      gt_path: s.gt_path,
                      image_a_url: s.image_a_url,
                      image_b_url: s.image_b_url,
                      gt_url: s.gt_url,
                      width: s.width,
                      height: s.height,
                    })
                  }}
                  className={`w-full text-left rounded px-3 py-2 text-xs border transition ${
                    active
                      ? 'bg-[#172438] border-[#59D5FF]/50 text-[#EDF4FF]'
                      : 'bg-[#0D1421] border-transparent hover:border-[rgba(145,163,186,0.2)] text-[#91A3BA]'
                  }`}
                >
                  <div className="font-medium text-[#EDF4FF] truncate">{s.name}</div>
                  <div className="text-[10px] font-mono mt-0.5">
                    {s.width}×{s.height} • {s.has_gt ? 'GT Ready' : 'No GT'}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="orbital-panel rounded-lg p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#EDF4FF] flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#4BE3A1]" /> Custom Upload
          </div>
          <div className="space-y-2 text-[11px]">
            <label className="block rounded bg-[#0D1421] border border-dashed border-[rgba(145,163,186,0.25)] p-2 cursor-pointer">
              <span className="text-[#EDF4FF] font-medium">Image A (T1)</span>
              <input type="file" accept="image/*" onChange={(e) => setFileA(e.target.files?.[0] || null)} className="mt-1 w-full text-[10px] text-[#91A3BA]" />
            </label>
            <label className="block rounded bg-[#0D1421] border border-dashed border-[rgba(145,163,186,0.25)] p-2 cursor-pointer">
              <span className="text-[#EDF4FF] font-medium">Image B (T2)</span>
              <input type="file" accept="image/*" onChange={(e) => setFileB(e.target.files?.[0] || null)} className="mt-1 w-full text-[10px] text-[#91A3BA]" />
            </label>
            <label className="block rounded bg-[#0D1421] border border-dashed border-[rgba(145,163,186,0.25)] p-2 cursor-pointer">
              <span className="text-[#EDF4FF] font-medium">Ground Truth (Opt.)</span>
              <input type="file" accept="image/*" onChange={(e) => setFileGt(e.target.files?.[0] || null)} className="mt-1 w-full text-[10px] text-[#91A3BA]" />
            </label>
          </div>
          {error && <div className="text-[11px] text-[#FF6B79]">{error}</div>}
          <button
            onClick={handleUpload}
            disabled={uploading}
            className="w-full rounded bg-[#4BE3A1] hover:bg-[#66ECB2] text-[#080D16] font-semibold py-2 text-xs transition"
          >
            {uploading ? 'Uploading...' : 'Load Custom Pair'}
          </button>
        </div>
      </div>

      {/* Centre Interactive Geospatial Canvas */}
      <div className="xl:col-span-6 orbital-panel rounded-lg p-4 flex flex-col">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[rgba(145,163,186,0.12)]">
          <div className="flex flex-wrap gap-1">
            {[
              ['a', 'Image A'],
              ['b', 'Image B'],
              ['side', 'Side-by-Side'],
              ['swipe', 'Swipe'],
              ['diff', 'Difference'],
              ['overlay', 'Overlay'],
            ].map(([m, lbl]) => (
              <button
                key={m}
                onClick={() => setViewMode(m as ViewMode)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                  viewMode === m
                    ? 'bg-[#59D5FF] text-[#080D16] font-semibold'
                    : 'bg-[#0D1421] text-[#91A3BA] hover:text-[#EDF4FF]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Pixel Grid"
              className={`p-1.5 rounded ${showGrid ? 'bg-[#59D5FF]/20 text-[#59D5FF]' : 'bg-[#0D1421] text-[#91A3BA]'}`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="p-1.5 rounded bg-[#0D1421] text-[#91A3BA] hover:text-[#EDF4FF]">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono w-10 text-center text-[#EDF4FF]">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(3, z + 0.25))} className="p-1.5 rounded bg-[#0D1421] text-[#91A3BA] hover:text-[#EDF4FF]">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setZoom(1)} className="p-1.5 rounded bg-[#0D1421] text-[#91A3BA] hover:text-[#EDF4FF]">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Canvas */}
        {!workspace ? (
          <div className="flex-1 min-h-[420px] flex items-center justify-center text-xs text-[#91A3BA]">
            Select or upload a satellite pair to open the GIS canvas.
          </div>
        ) : (
          <div className="relative mt-3 flex-1 min-h-[420px] max-h-[540px] overflow-auto rounded bg-[#080D16] border border-[rgba(145,163,186,0.12)] p-3">
            {showGrid && (
              <div
                className="pointer-events-none absolute inset-0 z-20 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #59D5FF 1px, transparent 1px), linear-gradient(to bottom, #59D5FF 1px, transparent 1px)',
                  backgroundSize: '48px 48px',
                }}
              />
            )}

            {viewMode === 'a' && (
              <img src={imgA} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded" />
            )}
            {viewMode === 'b' && (
              <img src={imgB} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded" />
            )}
            {viewMode === 'side' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono text-[#91A3BA] mb-1 flex items-center gap-1">
                    <Columns className="w-3 h-3" /> T1: Image A
                  </div>
                  <img src={imgA} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded w-full" />
                </div>
                <div>
                  <div className="text-[10px] font-mono text-[#91A3BA] mb-1 flex items-center gap-1">
                    <Columns className="w-3 h-3" /> T2: Image B
                  </div>
                  <img src={imgB} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded w-full" />
                </div>
              </div>
            )}
            {viewMode === 'swipe' && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-[11px] font-mono text-[#91A3BA]">
                  <SplitSquareHorizontal className="w-3.5 h-3.5 text-[#59D5FF]" />
                  <span>Swipe Split: {swipePct}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={swipePct}
                    onChange={(e) => setSwipePct(Number(e.target.value))}
                    className="flex-1 accent-[#59D5FF]"
                  />
                </div>
                <div className="relative overflow-hidden rounded border border-[rgba(145,163,186,0.2)]">
                  <img src={imgB} className="w-full block" />
                  <div
                    className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-[#59D5FF]"
                    style={{ width: `${swipePct}%` }}
                  >
                    <img src={imgA} className="max-w-none w-full" style={{ width: '100vw', maxWidth: 'none' }} />
                  </div>
                </div>
              </div>
            )}
            {viewMode === 'diff' && (
              activeImages?.difference ? (
                <img src={activeImages.difference} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded" />
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-[#91A3BA]">
                  Run Change Detection first to view the difference map.
                </div>
              )
            )}
            {viewMode === 'overlay' && (
              activeImages?.overlay ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-[11px] text-[#91A3BA]">
                    <span>Overlay Opacity</span>
                    <input type="range" min={0.2} max={1} step={0.05} value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))} className="w-32 accent-[#59D5FF]" />
                  </div>
                  <img src={activeImages.overlay} style={{ opacity: overlayOpacity, transform: `scale(${zoom})`, transformOrigin: 'top left' }} className="rounded" />
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-[#91A3BA]">
                  Run Change Detection first to view the overlay.
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Right Panel: Properties & Preprocessing */}
      <div className="xl:col-span-3 space-y-4">
        <div className="orbital-panel rounded-lg p-4 space-y-2.5 text-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">Image Metadata</div>
          <div className="flex justify-between py-1 border-b border-[rgba(145,163,186,0.1)]">
            <span className="text-[#91A3BA]">Pair</span>
            <span className="font-mono text-[#EDF4FF] truncate max-w-[140px]">{workspace?.name || '—'}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-[rgba(145,163,186,0.1)]">
            <span className="text-[#91A3BA]">Dimensions</span>
            <span className="font-mono text-[#59D5FF]">
              {workspace ? `${previewUrls ? previewUrls.w : workspace.width}×${previewUrls ? previewUrls.h : workspace.height}` : '—'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[rgba(145,163,186,0.1)]">
            <span className="text-[#91A3BA]">Channels</span>
            <span className="font-mono text-[#EDF4FF]">3 (BGR/RGB)</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-[#91A3BA]">Ground Truth</span>
            <span className={`font-mono ${workspace?.gt_path ? 'text-[#4BE3A1]' : 'text-[#91A3BA]'}`}>
              {workspace?.gt_path ? 'SUPPLIED' : 'NONE'}
            </span>
          </div>
          {workspace?.dimension_mismatch && (
            <div className="rounded bg-[#FFBF69]/10 border border-[#FFBF69]/30 p-2 text-[11px] text-[#FFBF69]">
              Image A &amp; B dimensions differ; B will be resized to match A.
            </div>
          )}
        </div>

        <div className="orbital-panel rounded-lg p-4 space-y-3 text-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#EDF4FF]">Preprocessing Config</div>
          <label className="block text-[#91A3BA]">
            Target Resolution
            <select value={targetSize} onChange={(e) => setTargetSize(Number(e.target.value))}
              className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
              <option value={0}>Original</option>
              <option value={256}>256×256</option>
              <option value={512}>512×512</option>
              <option value={1024}>1024×1024</option>
            </select>
          </label>
          <label className="block text-[#91A3BA]">
            Gaussian Noise Filter
            <select value={gaussian} onChange={(e) => setGaussian(Number(e.target.value))}
              className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2.5 py-1.5 text-[#EDF4FF]">
              <option value={0}>Disabled</option>
              <option value={3}>3×3 Kernel</option>
              <option value={5}>5×5 Kernel</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[#91A3BA]">
              Crop W
              <input type="number" min={0} value={cropW || ''} onChange={(e) => setCropW(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]" />
            </label>
            <label className="text-[#91A3BA]">
              Crop H
              <input type="number" min={0} value={cropH || ''} onChange={(e) => setCropH(Number(e.target.value))}
                className="mt-1 w-full rounded bg-[#0D1421] border border-[rgba(145,163,186,0.2)] px-2 py-1 text-[#EDF4FF]" />
            </label>
          </div>
          <button onClick={handlePreview} disabled={!workspace}
            className="w-full rounded bg-[#172438] hover:bg-[#1E304B] border border-[rgba(89,213,255,0.3)] text-[#EDF4FF] py-2 font-medium transition">
            Apply Preview
          </button>
          <button onClick={() => onNavigate('detection')} disabled={!workspace}
            className="w-full rounded bg-[#59D5FF] hover:bg-[#7DE0FF] text-[#080D16] py-2 font-semibold transition">
            Open Change Detection Lab →
          </button>
        </div>
      </div>
    </div>
  )
}
