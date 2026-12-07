import { DatasetSample, Experiment, ExperimentImages, SystemInfo, BenchmarkRun } from '../types'

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || `HTTP ${res.status}`)
  }
  return res.json()
}

export const api = {
  getSystemInfo: () => req<SystemInfo>('/api/system/info'),
  getSamples: () => req<{ samples: DatasetSample[] }>('/api/datasets/samples'),

  uploadImages: async (formData: FormData) => {
    const res = await fetch('/api/images/upload', { method: 'POST', body: formData })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  },

  preprocessPreview: (payload: Record<string, any>) =>
    req<{ width: number; height: number; preview_a_url: string; preview_b_url: string }>(
      '/api/images/preprocess',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  runDetection: (payload: Record<string, any>) =>
    req<Experiment>('/api/detection/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  startBenchmarkSuite: (payload: Record<string, any>) =>
    req<{ job_id: string; status: string; progress: number; message: string }>(
      '/api/benchmark/run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  getJobStatus: (jobId: string) =>
    req<{ job_id: string; status: string; progress: number; message: string; experiment_id?: string; error?: string }>(
      `/api/jobs/${jobId}`
    ),

  getHistory: () => req<{ experiments: Experiment[] }>('/api/benchmark/history'),
  getExperiment: (id: string) => req<Experiment>(`/api/benchmark/${id}`),
  getAllRuns: () => req<{ runs: BenchmarkRun[] }>('/api/benchmark/results'),
  getExperimentImages: (id: string) => req<ExperimentImages>(`/api/results/${id}/images`),
}
