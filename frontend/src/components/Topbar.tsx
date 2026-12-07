import React from 'react'
import { Bell, Cpu, Radio, User } from 'lucide-react'
import { NAV_ITEMS, PageId } from '../constants/engines'
import { SystemInfo } from '../types'

interface Props {
  activePage: PageId
  backendConnected: boolean
  sysInfo: SystemInfo | null
  notification: string | null
  onClearNotification: () => void
}

export const Topbar: React.FC<Props> = ({
  activePage,
  backendConnected,
  sysInfo,
  notification,
  onClearNotification,
}) => {
  const current = NAV_ITEMS.find((n) => n.id === activePage)

  return (
    <header className="h-14 shrink-0 bg-[#0D1421] border-b border-[rgba(145,163,186,0.14)] px-5 flex items-center justify-between gap-4">
      {/* Left: Breadcrumbs & Title */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#91A3BA] hidden sm:inline">
          ORBITAL / {current?.section} /
        </span>
        <h1 className="font-display text-base font-semibold text-[#EDF4FF] truncate">
          {current?.label}
        </h1>
      </div>

      {/* Right: Live Connectivity, Hardware, Notification, Profile */}
      <div className="flex items-center gap-3">
        {notification && (
          <button
            onClick={onClearNotification}
            className="hidden md:flex items-center gap-1.5 rounded bg-[#172438] border border-[rgba(89,213,255,0.25)] px-2.5 py-1 text-[11px] text-[#59D5FF]"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="max-w-[220px] truncate">{notification}</span>
          </button>
        )}

        <div className="hidden lg:flex items-center gap-1.5 rounded bg-[#111B2B] border border-[rgba(145,163,186,0.14)] px-2.5 py-1 text-[11px] font-mono text-[#91A3BA]">
          <Cpu className="w-3.5 h-3.5 text-[#59D5FF]" />
          <span>
            {sysInfo
              ? `${sysInfo.physical_cores}C/${sysInfo.logical_processors}T • MPI:${sysInfo.backends.mpi.available ? 'ON' : 'OFF'}`
              : 'Probing hardware...'}
          </span>
        </div>

        <div
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-mono border ${
            backendConnected
              ? 'bg-[#4BE3A1]/10 border-[#4BE3A1]/30 text-[#4BE3A1]'
              : 'bg-[#FF6B79]/10 border-[#FF6B79]/30 text-[#FF6B79]'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{backendConnected ? 'API ONLINE' : 'API OFFLINE'}</span>
        </div>

        <div className="flex items-center gap-2 pl-2 border-l border-[rgba(145,163,186,0.14)]">
          <div className="w-7 h-7 rounded bg-[#172438] border border-[rgba(145,163,186,0.2)] flex items-center justify-center text-[#59D5FF]">
            <User className="w-3.5 h-3.5" />
          </div>
          <div className="hidden sm:block leading-tight">
            <div className="text-[11px] font-medium text-[#EDF4FF]">PAGP Lab</div>
            <div className="text-[10px] text-[#91A3BA]">4-Member Team</div>
          </div>
        </div>
      </div>
    </header>
  )
}
