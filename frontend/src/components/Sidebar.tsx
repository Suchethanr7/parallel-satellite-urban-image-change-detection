import React from 'react'
import {
  Compass,
  Image as ImageIcon,
  ScanSearch,
  Cpu,
  Gauge,
  Network,
  Target,
  Archive,
  Terminal,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { NAV_ITEMS, PageId } from '../constants/engines'
import { OrbitalLogo } from './OrbitalLogo'

const ICONS: Record<PageId, React.ComponentType<{ className?: string }>> = {
  overview: Compass,
  workspace: ImageIcon,
  detection: ScanSearch,
  parallel: Cpu,
  benchmark: Gauge,
  distributed: Network,
  accuracy: Target,
  archive: Archive,
  diagnostics: Terminal,
}

interface Props {
  activePage: PageId
  collapsed: boolean
  onToggleCollapse: () => void
  onSelectPage: (p: PageId) => void
  workspaceName?: string
}

export const Sidebar: React.FC<Props> = ({
  activePage,
  collapsed,
  onToggleCollapse,
  onSelectPage,
  workspaceName,
}) => {
  return (
    <aside
      className={`${
        collapsed ? 'w-[68px]' : 'w-[232px]'
      } shrink-0 bg-[#0D1421] border-r border-[rgba(145,163,186,0.14)] flex flex-col transition-all duration-200 select-none`}
    >
      {/* Brand Header */}
      <div className="h-14 px-3.5 border-b border-[rgba(145,163,186,0.12)] flex items-center justify-between">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <OrbitalLogo size={28} />
          {!collapsed && (
            <div className="leading-tight">
              <div className="font-display text-sm font-bold tracking-wider text-[#EDF4FF]">ORBITAL</div>
              <div className="text-[10px] tracking-widest uppercase text-[#59D5FF]">HPC Earth Lab</div>
            </div>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded hover:bg-[#172438] text-[#91A3BA] hover:text-[#EDF4FF] transition"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.id]
          const active = activePage === item.id
          return (
            <button
              key={item.id}
              onClick={() => onSelectPage(item.id)}
              title={collapsed ? item.label : undefined}
              className={`relative w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-xs font-medium transition ${
                active
                  ? 'bg-[#172438] text-[#EDF4FF]'
                  : 'text-[#91A3BA] hover:text-[#EDF4FF] hover:bg-[#111B2B]'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#59D5FF]" />
              )}
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#59D5FF]' : ''}`} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          )
        })}
      </nav>

      {/* Active Dataset Footer */}
      {!collapsed && (
        <div className="p-3 border-t border-[rgba(145,163,186,0.12)] text-[11px]">
          <div className="text-[10px] uppercase tracking-wider text-[#91A3BA]">Active Target</div>
          <div className="mt-0.5 font-mono text-[#EDF4FF] truncate">
            {workspaceName || 'No pair loaded'}
          </div>
        </div>
      )}
    </aside>
  )
}
