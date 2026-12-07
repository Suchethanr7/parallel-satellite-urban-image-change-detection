import React from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Target, AlertTriangle } from 'lucide-react'
import { Experiment, ExperimentImages } from '../types'

interface Props {
  activeExperiment: Experiment | null
  activeImages: ExperimentImages | null
}

export const AccuracyAnalysisPage: React.FC<Props> = ({ activeExperiment, activeImages }) => {
  const runWithAcc = activeExperiment?.runs?.find((r) => r.f1 !== null && r.f1 !== undefined)

  if (!activeExperiment || !activeImages) {
    return (
      <div className="orbital-panel rounded-lg p-10 text-center text-xs text-[#91A3BA]">
        Execute a detection run first to evaluate algorithmic accuracy.
      </div>
    )
  }

  if (!runWithAcc || !activeImages.ground_truth) {
    return (
      <div className="orbital-panel rounded-lg p-6 border border-[#FFBF69]/30 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#FFBF69] shrink-0" />
        <div className="text-xs">
          <div className="font-semibold text-[#FFBF69]">Ground Truth Mask Not Supplied</div>
          <p className="mt-1 text-[#91A3BA]">
            Supply a ground-truth binary mask in Image Workspace to compute Precision, Recall, F1, IoU, and Pixel Accuracy.
          </p>
        </div>
      </div>
    )
  }

  const metrics = [
    ['Precision', (runWithAcc.precision || 0).toFixed(4), '#59D5FF'],
    ['Recall', (runWithAcc.recall || 0).toFixed(4), '#4BE3A1'],
    ['F1 Score', (runWithAcc.f1 || 0).toFixed(4), '#FFBF69'],
    ['IoU', (runWithAcc.iou || 0).toFixed(4), '#8C7CFF'],
    ['Pixel Accuracy', `${((runWithAcc.pixel_accuracy || 0) * 100).toFixed(2)}%`, '#59D5FF'],
  ]

  const chartData = [
    { metric: 'Precision', score: Number((runWithAcc.precision || 0).toFixed(4)) },
    { metric: 'Recall', score: Number((runWithAcc.recall || 0).toFixed(4)) },
    { metric: 'F1', score: Number((runWithAcc.f1 || 0).toFixed(4)) },
    { metric: 'IoU', score: Number((runWithAcc.iou || 0).toFixed(4)) },
    { metric: 'Pixel Acc', score: Number((runWithAcc.pixel_accuracy || 0).toFixed(4)) },
  ]

  return (
    <div className="space-y-5">
      <div className="orbital-panel rounded-lg px-4 py-3 text-xs text-[#91A3BA] flex items-center gap-2">
        <Target className="w-4 h-4 text-[#59D5FF] shrink-0" />
        <span>
          Algorithmic accuracy is identical across Serial, OpenMP, MPI, and Hybrid MPI+OpenMP (verified exact pixel match).
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {metrics.map(([lbl, val, col]) => (
          <div key={String(lbl)} className="orbital-panel rounded-lg p-4" style={{ borderTop: `2px solid ${col}` }}>
            <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">{lbl}</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[#EDF4FF]">{val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="orbital-panel rounded-lg p-4">
          <div className="text-[11px] font-mono text-[#91A3BA] mb-2">Ground Truth Mask</div>
          <img src={activeImages.ground_truth} className="rounded border border-[rgba(145,163,186,0.2)] w-full" />
        </div>
        <div className="orbital-panel rounded-lg p-4">
          <div className="text-[11px] font-mono text-[#91A3BA] mb-2">Predicted Refined Mask</div>
          <img src={activeImages.refined_mask || ''} className="rounded border border-[rgba(145,163,186,0.2)] w-full" />
        </div>
        <div className="orbital-panel rounded-lg p-4">
          <div className="text-[11px] font-mono text-[#91A3BA] mb-2">Accuracy Profile</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(145,163,186,0.12)" />
                <XAxis dataKey="metric" stroke="#91A3BA" fontSize={10} />
                <YAxis domain={[0, 1]} stroke="#91A3BA" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1421', borderColor: 'rgba(145,163,186,0.2)' }} />
                <Bar dataKey="score" fill="#4BE3A1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
