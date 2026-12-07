import { useEffect, useState } from 'react'
import { api } from './api/client'
import { ActiveWorkspace, BenchmarkRun, DatasetSample, Experiment, ExperimentImages, SystemInfo } from './types'
import { PageId } from './constants/engines'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { OverviewPage } from './pages/OverviewPage'
import { ImageWorkspacePage } from './pages/ImageWorkspacePage'
import { ChangeDetectionPage } from './pages/ChangeDetectionPage'
import { ParallelLabPage } from './pages/ParallelLabPage'
import { BenchmarkStudioPage } from './pages/BenchmarkStudioPage'
import { DistributedVisualizerPage } from './pages/DistributedVisualizerPage'
import { AccuracyAnalysisPage } from './pages/AccuracyAnalysisPage'
import { ExperimentArchivePage } from './pages/ExperimentArchivePage'
import { SystemDiagnosticsPage } from './pages/SystemDiagnosticsPage'

export function App() {
  const [page, setPage] = useState<PageId>('overview')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [backendConnected, setBackendConnected] = useState(false)
  const [notification, setNotification] = useState<string | null>(null)

  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null)
  const [samples, setSamples] = useState<DatasetSample[]>([])
  const [workspace, setWorkspace] = useState<ActiveWorkspace | null>(null)
  const [experiments, setExperiments] = useState<Experiment[]>([])
  const [allRuns, setAllRuns] = useState<BenchmarkRun[]>([])
  const [activeExperiment, setActiveExperiment] = useState<Experiment | null>(null)
  const [activeImages, setActiveImages] = useState<ExperimentImages | null>(null)

  const refreshHistory = async () => {
    const [h, r] = await Promise.all([api.getHistory(), api.getAllRuns()])
    setExperiments(h.experiments)
    setAllRuns(r.runs)
  }

  useEffect(() => {
    api.getSystemInfo()
      .then((info) => {
        setSysInfo(info)
        setBackendConnected(true)
      })
      .catch(() => setBackendConnected(false))

    api.getSamples()
      .then((res) => {
        setSamples(res.samples)
        if (res.samples.length > 0 && !workspace) {
          const s = res.samples[0]
          setWorkspace({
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
        }
      })
      .catch(() => {})

    refreshHistory().catch(() => {})
  }, [])

  const handleExperimentComplete = async (exp: Experiment, imgs: ExperimentImages) => {
    setActiveExperiment(exp)
    setActiveImages(imgs)
    setNotification(`Experiment ${exp.id} completed`)
    await refreshHistory()
  }

  const handleSuiteComplete = async (expId: string) => {
    await refreshHistory()
    const [exp, imgs] = await Promise.all([api.getExperiment(expId), api.getExperimentImages(expId)])
    setActiveExperiment(exp)
    setActiveImages(imgs)
    setNotification(`Benchmark suite ${expId} completed`)
  }

  return (
    <div className="min-h-screen flex bg-[#080D16] text-[#EDF4FF]">
      <Sidebar
        activePage={page}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectPage={setPage}
        workspaceName={workspace?.name}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          activePage={page}
          backendConnected={backendConnected}
          sysInfo={sysInfo}
          notification={notification}
          onClearNotification={() => setNotification(null)}
        />

        <main className="flex-1 overflow-y-auto p-5 lg:p-6">
          <div className="max-w-[1600px] mx-auto">
            {page === 'overview' && (
              <OverviewPage sysInfo={sysInfo} experiments={experiments} allRuns={allRuns} onNavigate={setPage} />
            )}
            {page === 'workspace' && (
              <ImageWorkspacePage
                samples={samples}
                workspace={workspace}
                activeImages={activeImages}
                onSelectWorkspace={setWorkspace}
                onNavigate={setPage}
              />
            )}
            {page === 'detection' && (
              <ChangeDetectionPage
                workspace={workspace}
                activeExperiment={activeExperiment}
                activeImages={activeImages}
                onExperimentComplete={handleExperimentComplete}
              />
            )}
            {page === 'parallel' && (
              <ParallelLabPage
                sysInfo={sysInfo}
                workspace={workspace}
                activeExperiment={activeExperiment}
                onExperimentComplete={handleExperimentComplete}
              />
            )}
            {page === 'benchmark' && (
              <BenchmarkStudioPage
                sysInfo={sysInfo}
                workspace={workspace}
                allRuns={allRuns}
                experiments={experiments}
                onSuiteComplete={handleSuiteComplete}
              />
            )}
            {page === 'distributed' && (
              <DistributedVisualizerPage
                sysInfo={sysInfo}
                workspace={workspace}
                activeExperiment={activeExperiment}
                activeImages={activeImages}
                onExperimentComplete={handleExperimentComplete}
              />
            )}
            {page === 'accuracy' && (
              <AccuracyAnalysisPage activeExperiment={activeExperiment} activeImages={activeImages} />
            )}
            {page === 'archive' && (
              <ExperimentArchivePage
                experiments={experiments}
                onLoadExperiment={(exp, imgs) => {
                  setActiveExperiment(exp)
                  setActiveImages(imgs)
                  setPage('parallel')
                }}
              />
            )}
            {page === 'diagnostics' && <SystemDiagnosticsPage sysInfo={sysInfo} />}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
