'use client'

import { type DragEvent, type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { XpIcon, iconForDriveFile } from './XpIcon'
import { isPhone } from '../../lib/xpShell'
import { VIRTUAL_MIN, windowSlice } from '../../lib/fileVirtual'

export type TreeFile = {
  id: string
  name: string
  mimeType: string
  parents?: string[]
  starred?: boolean
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'
const ROW_H = 24

function isFolder(f: TreeFile) {
  return f.mimeType === FOLDER_MIME
}

type Place = { id: string, label: string, icon: 'starred' | 'recent' | 'trash' }

const PLACES: Place[] = [
  { id: 'starred', label: 'Favoritos', icon: 'starred' },
  { id: 'recent', label: 'Recentes', icon: 'recent' },
  { id: 'trash', label: 'Lixeira', icon: 'trash' },
]

type Props = {
  currentFolder: string
  selectedIds: string[]
  treeChildren: Record<string, TreeFile[]>
  expanded: Record<string, boolean>
  treeLoading?: Record<string, boolean>
  dropTarget: string
  onGoFolder: (id: string, name?: string) => void
  onToggle: (id: string, e: MouseEvent) => void
  onOpenFile?: (file: TreeFile, parentId: string) => void
  onSelectFile?: (file: TreeFile, parentId: string) => void
  onContextMenu?: (e: MouseEvent, file: TreeFile | null) => void
  onFolderDragOver: (e: DragEvent, id: string) => void
  onFolderDrop: (e: DragEvent, id: string) => void
  onFolderDragLeave: (id: string) => void
  onCollapseAll?: () => void
  onItemDragStart?: (e: DragEvent, file: TreeFile) => void
  drives?: { id: string, name: string }[]
}

function matchesQuery(f: TreeFile, q: string) {
  return !q || f.name.toLowerCase().includes(q)
}

function branchMatches(
  id: string,
  q: string,
  treeChildren: Record<string, TreeFile[]>,
): boolean {
  if (!q) return true
  const kids = treeChildren[id] || []
  return kids.some(k => matchesQuery(k, q) || (isFolder(k) && branchMatches(k.id, q, treeChildren)))
}

type FlatRow =
  | { key: string, kind: 'label', text: string }
  | { key: string, kind: 'place', id: string, label: string, icon: Place['icon'] }
  | { key: string, kind: 'root' }
  | { key: string, kind: 'drive', id: string, name: string }
  | { key: string, kind: 'hint', text: string }
  | { key: string, kind: 'item', file: TreeFile, parentId: string, depth: number }

export function FolderTree({
  currentFolder,
  selectedIds,
  treeChildren,
  expanded,
  treeLoading = {},
  dropTarget,
  onGoFolder,
  onToggle,
  onOpenFile,
  onSelectFile,
  onContextMenu,
  onFolderDragOver,
  onFolderDrop,
  onFolderDragLeave,
  onCollapseAll,
  onItemDragStart,
  drives = [],
}: Props) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [metrics, setMetrics] = useState({ top: 0, h: 400 })

  const rootKids = treeChildren.root || []
  const folderCount = useMemo(() => rootKids.filter(isFolder).length, [rootKids])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const tick = () => setMetrics({ top: el.scrollTop, h: el.clientHeight })
    tick()
    el.addEventListener('scroll', tick, { passive: true })
    const ro = new ResizeObserver(tick)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', tick)
      ro.disconnect()
    }
  }, [])

  const rows = useMemo(() => {
    const out: FlatRow[] = [
      { key: 'lab-locais', kind: 'label', text: 'Locais' },
      ...PLACES.map(p => ({ key: `place-${p.id}`, kind: 'place' as const, id: p.id, label: p.label, icon: p.icon })),
      { key: 'lab-drive', kind: 'label', text: 'Meu Drive' },
      { key: 'root', kind: 'root' },
    ]
    const walk = (parentId: string, depth: number) => {
      const kids = (treeChildren[parentId] || []).filter(f => {
        if (!q) return true
        return matchesQuery(f, q) || (isFolder(f) && branchMatches(f.id, q, treeChildren))
      })
      if (treeLoading[parentId] && !(treeChildren[parentId] || []).length) {
        out.push({ key: `load-${parentId}`, kind: 'hint', text: 'carregando...' })
        return
      }
      if ((expanded[parentId] || q) && treeChildren[parentId] && !kids.length) {
        out.push({ key: `empty-${parentId}`, kind: 'hint', text: '(vazia)' })
        return
      }
      kids.forEach(f => {
        out.push({ key: f.id, kind: 'item', file: f, parentId, depth })
        const folder = isFolder(f)
        const open = Boolean(expanded[f.id] || (q && folder && branchMatches(f.id, q, treeChildren)))
        if (folder && open) walk(f.id, depth + 1)
      })
    }
    if (expanded.root || q) {
      if (!rootKids.length && !treeLoading.root) {
        out.push({ key: 'empty-root', kind: 'hint', text: 'Nenhuma pasta na raiz' })
      } else {
        walk('root', 0)
      }
    }
    if (drives.length) {
      out.push({ key: 'lab-shared', kind: 'label', text: 'Drives compartilhados' })
      drives.forEach(d => {
        out.push({ key: `drive-${d.id}`, kind: 'drive', id: d.id, name: d.name })
        if (expanded[d.id]) walk(d.id, 0)
      })
    }
    return out
  }, [treeChildren, expanded, treeLoading, q, drives, rootKids.length])

  const virt = rows.length > VIRTUAL_MIN
    ? windowSlice({ count: rows.length, scrollTop: metrics.top, viewHeight: metrics.h, rowHeight: ROW_H, columns: 1, overscan: 10 })
    : { start: 0, end: rows.length, padTop: 0, padBottom: 0, totalHeight: rows.length * ROW_H }
  const shown = rows.slice(virt.start, virt.end)

  const rowClass = (id: string, extra = '') => {
    const active = currentFolder === id || selectedIds.includes(id)
    return `flex items-center gap-0.5 cursor-pointer pr-1 min-w-0 rounded-md ${active ? 'file-selected' : 'file-hover'}${dropTarget === id ? ' outline outline-1 outline-[var(--win-accent)]' : ''} ${extra}`
  }

  const renderRow = (row: FlatRow): ReactNode => {
    if (row.kind === 'label') {
      return <div className="px-1 pt-1 font-bold text-[11px] opacity-80 h-6 flex items-end">{row.text}</div>
    }
    if (row.kind === 'hint') {
      return <div className="text-[11px] opacity-50 px-2 italic h-6 flex items-center">{row.text}</div>
    }
    if (row.kind === 'place') {
      return (
        <div
          className={rowClass(row.id, 'px-1 h-6')}
          onClick={() => onGoFolder(row.id)}
          onDragOver={e => onFolderDragOver(e, row.id)}
          onDrop={e => onFolderDrop(e, row.id)}
          onDragLeave={() => onFolderDragLeave(row.id)}
        >
          <span className="w-[11px] shrink-0 mr-[3px]" />
          <XpIcon name={row.icon} size={16} />
          <span className="truncate">{row.label}</span>
        </div>
      )
    }
    if (row.kind === 'root') {
      return (
        <div
          className={rowClass('root', 'px-1 h-6 font-bold')}
          onClick={() => onGoFolder('root')}
          onContextMenu={e => onContextMenu?.(e, null)}
          onDragOver={e => onFolderDragOver(e, 'root')}
          onDrop={e => onFolderDrop(e, 'root')}
          onDragLeave={() => onFolderDragLeave('root')}
        >
          <button type="button" className="tree-twist" onClick={e => onToggle('root', e)}>
            {expanded.root || q ? '−' : '+'}
          </button>
          <XpIcon name="drive" size={16} />
          <span className="truncate">Meu Drive</span>
        </div>
      )
    }
    if (row.kind === 'drive') {
      return (
        <div
          className={rowClass(row.id, 'px-1 h-6')}
          onClick={() => onGoFolder(row.id, row.name)}
          onDragOver={e => onFolderDragOver(e, row.id)}
          onDrop={e => onFolderDrop(e, row.id)}
          onDragLeave={() => onFolderDragLeave(row.id)}
        >
          <button type="button" className="tree-twist" onClick={e => onToggle(row.id, e)}>{expanded[row.id] ? '−' : '+'}</button>
          <XpIcon name="computer" size={16} />
          <span className="truncate">{row.name}</span>
        </div>
      )
    }
    const f = row.file
    const folder = isFolder(f)
    const open = Boolean(expanded[f.id] || (q && folder && branchMatches(f.id, q, treeChildren)))
    const loaded = Array.isArray(treeChildren[f.id])
    const leaf = !folder || (loaded && !(treeChildren[f.id] || []).length && !treeLoading[f.id])
    return (
      <div
        className={rowClass(f.id, 'h-6')}
        style={{ paddingLeft: 4 + row.depth * 12 }}
        title={f.name}
        onClick={() => {
          if (folder) onGoFolder(f.id, f.name)
          else if (isPhone()) onOpenFile?.(f, row.parentId)
          else onSelectFile?.(f, row.parentId)
        }}
        onDoubleClick={() => { if (!folder) onOpenFile?.(f, row.parentId) }}
        onContextMenu={e => onContextMenu?.(e, f)}
        onDragStart={onItemDragStart ? e => { e.stopPropagation(); onItemDragStart(e, f) } : undefined}
        draggable={Boolean(onItemDragStart)}
        onDragOver={folder ? e => onFolderDragOver(e, f.id) : undefined}
        onDrop={folder ? e => onFolderDrop(e, f.id) : undefined}
        onDragLeave={() => { if (folder) onFolderDragLeave(f.id) }}
      >
        {leaf ? (
          <span className="w-[11px] h-[11px] shrink-0 mr-[3px]" />
        ) : (
          <button
            type="button"
            className="tree-twist"
            onClick={e => onToggle(f.id, e)}
            aria-label={open ? 'Recolher' : 'Expandir'}
          >
            {open ? '−' : '+'}
          </button>
        )}
        <span className="shrink-0 leading-none"><XpIcon name={iconForDriveFile(f.name, f.mimeType, open)} size={16} /></span>
        <span className="truncate ml-0.5">
          {f.starred ? '★ ' : ''}{f.name}
        </span>
      </div>
    )
  }

  return (
    <div className="h-full min-h-0 flex flex-col text-[12px]">
      <div className="px-1 pb-1 space-y-1 shrink-0">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Filtrar árvore..."
          className="win-inset px-1 py-0.5 text-[11px] w-full bg-white"
        />
        <div className="flex items-center justify-between text-[10px] px-0.5 opacity-80">
          <span>{folderCount} pasta(s) na raiz</span>
          {onCollapseAll && (
            <button
              type="button"
              className="win-outset px-1.5 py-0.5 text-[10px]"
              onClick={e => {
                e.preventDefault()
                e.stopPropagation()
                setQuery('')
                onCollapseAll()
              }}
            >
              Recolher
            </button>
          )}
        </div>
      </div>

      <div ref={scrollerRef} className="flex-1 overflow-auto min-h-0">
        <div style={{ height: virt.totalHeight, position: 'relative' }}>
          <div style={{ transform: `translateY(${virt.padTop}px)` }}>
            {shown.map(row => (
              <div key={row.key}>{renderRow(row)}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
