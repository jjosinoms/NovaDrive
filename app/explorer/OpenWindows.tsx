'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { driveEditUrl, isInAppEditable, type DriveDocRef } from '../../lib/driveDocs'
import { isDemoFileId } from '../../lib/demoDrive'
import { isCodeFile } from '../../lib/codeLang'
import { FilePreview } from './FilePreview'
import { Calculator } from './Calculator'
import { Calendar95 } from './Calendar95'
import { DosPrompt } from './DosPrompt'
import { ArchiveViewer } from './ArchiveViewer'
import { VsCodeApp } from './VsCodeApp'
import { XpIcon, type XpIconName } from './XpIcon'
import { applyWindowResize, isPhone, type ResizeEdge } from '../../lib/xpShell'
import { SNAP_LAYOUTS, cellToBox, snapWorkspace } from '../../lib/snapLayouts'
import { SnapLayoutPicker } from './SnapLayoutPicker'
import { WindowResizeHandles } from './WindowResizeHandles'

export type AppKind = 'calc' | 'calendar' | 'dos' | 'vscode'
export type WinKind = 'file' | AppKind | 'archive'

export type DocWindow = {
  id: string
  kind?: WinKind
  folderId?: string
  folderName?: string
  seedFile?: DriveDocRef
  seedFiles?: DriveDocRef[]
  seedNonce?: number
  name: string
  mimeType: string
  webViewLink: string
  webContentLink?: string
  thumbnailLink?: string
  size?: string
  parents?: string[]
  x: number
  y: number
  w: number
  h: number
  minimized: boolean
  maximized: boolean
  rx: number
  ry: number
  rw: number
  rh: number
  z: number
}

type Props = {
  token: string
  windows: DocWindow[]
  setWindows: (update: DocWindow[] | ((prev: DocWindow[]) => DocWindow[])) => void
  onReplaced?: (oldId: string, next: DriveDocRef) => void
  onOpenFile?: (next: DriveDocRef) => void
  onExtractArchive?: (win: DocWindow) => void
  onDriveChanged?: () => void
  onToast?: (message: string, opts?: { tone?: 'info' | 'error' | 'success', title?: string }) => void
}

const STRIP = 72

function windowIcon(win: DocWindow): XpIconName {
  if (win.kind === 'vscode') return 'vscode'
  if (win.kind === 'dos') return 'dos'
  if (win.kind === 'calc') return 'calc'
  if (win.kind === 'calendar') return 'calendar'
  if (win.kind === 'archive') return 'archive'
  return 'file'
}

function workspaceBox() {
  return snapWorkspace()
}

export function OpenWindows({ token, windows, setWindows, onReplaced, onOpenFile, onExtractArchive, onDriveChanged, onToast }: Props) {
  const drag = useRef<{
    id: string
    ox: number
    oy: number
    mode: 'move' | 'resize'
    edge?: ResizeEdge
    startX?: number
    startY?: number
    startW?: number
    startH?: number
  } | null>(null)
  const [phone, setPhone] = useState(false)
  const [snapFor, setSnapFor] = useState<string | null>(null)
  const snapTimer = useRef<number>(0)

  useEffect(() => {
    const apply = () => setPhone(isPhone())
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [])

  const ordered = [...windows].sort((a, b) => a.z - b.z)
  const visible = windows.filter(w => !w.minimized)
  const visibleOrdered = ordered.filter(w => !w.minimized)
  const active = visibleOrdered[visibleOrdered.length - 1] || ordered[ordered.length - 1]
  const maxZ = windows.reduce((m, w) => Math.max(m, w.z), 0)

  const focus = (id: string) => {
    setWindows(prev => {
      const z = prev.reduce((m, w) => Math.max(m, w.z), 0)
      return prev.map(w => w.id === id ? { ...w, z: z + 1, minimized: false } : w)
    })
  }

  const close = (id: string) => setWindows(prev => prev.filter(w => w.id !== id))
  const closeAll = () => setWindows([])
  const minimize = (id: string) => setWindows(prev => prev.map(w => w.id === id ? { ...w, minimized: true } : w))

  const toggleMaximize = (id: string) => {
    setWindows(prev => {
      const z = prev.reduce((m, w) => Math.max(m, w.z), 0)
      const box = workspaceBox()
      return prev.map(w => {
        if (w.id !== id) return w
        if (w.maximized) {
          return { ...w, maximized: false, minimized: false, z: z + 1, x: w.rx, y: w.ry, w: w.rw, h: w.rh }
        }
        return {
          ...w,
          maximized: true,
          minimized: false,
          z: z + 1,
          rx: w.x, ry: w.y, rw: w.w, rh: w.h,
          ...box,
        }
      })
    })
  }

  const openSnap = (id: string) => {
    window.clearTimeout(snapTimer.current)
    setSnapFor(id)
  }
  const hideSnapSoon = () => {
    window.clearTimeout(snapTimer.current)
    snapTimer.current = window.setTimeout(() => setSnapFor(null), 180)
  }

  const applySnap = (winId: string, layoutId: string, cellIndex: number) => {
    const layout = SNAP_LAYOUTS.find(item => item.id === layoutId)
    if (!layout) return
    const others = windows
      .filter(w => !w.minimized && w.id !== winId)
      .sort((a, b) => a.z - b.z)
      .map(w => w.id)
    const rest = layout.cells.map((_, i) => i).filter(i => i !== cellIndex)
    setWindows(prev => prev.map(w => {
      if (w.id === winId) {
        return { ...w, maximized: false, minimized: false, ...cellToBox(layout.cells[cellIndex]) }
      }
      const slot = rest[others.indexOf(w.id)]
      if (slot == null) return w
      return { ...w, maximized: false, minimized: false, ...cellToBox(layout.cells[slot]) }
    }))
    setSnapFor(null)
  }

  useEffect(() => {
    if (!phone || !windows.length) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return
      e.preventDefault()
      setWindows(prev => {
        if (!prev.length) return prev
        const top = prev.reduce((a, b) => (a.z >= b.z ? a : b))
        return prev.filter(w => w.id !== top.id)
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phone, windows.length, setWindows])

  useEffect(() => {
    const onResize = () => {
      const box = workspaceBox()
      setWindows(prev => prev.map(w => w.maximized && !w.minimized ? { ...w, ...box } : w))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [setWindows])

  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => {
      if (!drag.current) return
      const { id, ox, oy, mode } = drag.current
      setWindows(prev => prev.map(w => {
        if (w.id !== id || w.maximized) return w
        if (mode === 'move') {
          return {
            ...w,
            x: Math.max(0, Math.min(window.innerWidth - 96, e.clientX - ox)),
            y: Math.max(0, Math.min(window.innerHeight - STRIP - 40, e.clientY - oy)),
          }
        }
        if (!drag.current?.edge) return w
        const next = applyWindowResize(
          {
            x: drag.current.startX ?? w.x,
            y: drag.current.startY ?? w.y,
            w: drag.current.startW ?? w.w,
            h: drag.current.startH ?? w.h,
          },
          drag.current.edge,
          e.clientX,
          e.clientY,
          ox,
          oy,
          { minW: 280, minH: 200, maxX: window.innerWidth, maxY: window.innerHeight - STRIP }
        )
        return { ...w, ...next }
      }))
    }
    const up = () => { drag.current = null }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [setWindows])

  const onPointerDown = (e: PointerEvent, id: string, mode: 'move' | 'resize', edge?: ResizeEdge) => {
    const win = windows.find(w => w.id === id)
    if (!win || win.maximized) return
    e.preventDefault()
    e.stopPropagation()
    focus(id)
    drag.current = {
      id,
      ox: mode === 'move' ? e.clientX - win.x : e.clientX,
      oy: mode === 'move' ? e.clientY - win.y : e.clientY,
      mode,
      edge,
      startX: win.x,
      startY: win.y,
      startW: win.w,
      startH: win.h,
    }
  }

  const renderBody = (win: DocWindow, compactCalc: boolean): ReactNode => {
    if (win.kind === 'calc') {
      if (!compactCalc) return <Calculator />
      return (
        <div className="w-[min(100%,320px)] rounded-2xl overflow-hidden border border-[var(--nv-line)] shadow-[0_18px_50px_rgba(3,8,20,.18)]">
          <Calculator />
        </div>
      )
    }
    if (win.kind === 'calendar') {
      return <Calendar95 token={token} folderId={win.folderId || 'root'} onToast={onToast} />
    }
    if (win.kind === 'dos') {
      return (
        <DosPrompt
          token={token}
          start={{ id: win.folderId || 'root', name: win.folderId === 'root' ? 'C:' : win.name.replace(/^(MS-DOS|Prompt de comando|terminal) — /, '') }}
          onExit={() => close(win.id)}
          onChanged={onDriveChanged}
        />
      )
    }
    if (win.kind === 'archive' && token) {
      return <ArchiveViewer token={token} file={win} onExtract={() => onExtractArchive?.(win)} />
    }
    if (win.kind === 'vscode' && token) {
      return (
        <VsCodeApp
          token={token}
          folderId={win.folderId || 'root'}
          folderName={win.folderName}
          openFile={win.seedFile}
          openNonce={win.seedNonce}
          windowActive={win.id === active?.id}
          onDriveChanged={onDriveChanged}
        />
      )
    }
    if (!win.kind || win.kind === 'file') {
      if (!token && !isDemoFileId(win.id)) return <div className="p-6 text-[14px] text-[var(--nv-muted)]">Conecte ao Drive para abrir este arquivo.</div>
      return (
        <FilePreview
          token={token}
          file={win}
          active={win.id === active?.id}
          onReplaced={next => onReplaced?.(win.id, next)}
          onOpenFile={onOpenFile}
          onToast={onToast}
        />
      )
    }
    return null
  }

  const driveActions = (win: DocWindow) => {
    const show = (!win.kind || win.kind === 'file')
      && !isInAppEditable(win.mimeType, win.name)
      && !isCodeFile(win.name, win.mimeType)
      && !isDemoFileId(win.id)
    if (!show) return null
    return (
      <div className="nv-overlay-actions">
        <a href={driveEditUrl(win.id, win.mimeType, win.webViewLink)} target="_blank" rel="noreferrer" className="win-outset px-3 py-1.5">Abrir no Google</a>
        {win.webContentLink && <a href={win.webContentLink} target="_blank" rel="noreferrer" className="win-outset px-3 py-1.5">Download</a>}
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(driveEditUrl(win.id, win.mimeType, win.webViewLink))
              onToast?.(`Link de “${win.name}” copiado.`, { tone: 'success', title: 'Link' })
            } catch {
              onToast?.('Não foi possível copiar o link. Permita a área de transferência.', { tone: 'error' })
            }
          }}
          className="win-outset px-3 py-1.5"
        >
          Copiar link
        </button>
      </div>
    )
  }

  if (!windows.length) return null

  if (phone) {
    if (!active) return null
    const compact = active.kind === 'calc'
    return (
      <div className={`nv-overlay${active.kind === 'dos' ? ' nv-overlay-term' : ''}`} role="dialog" aria-modal="true" aria-label={active.name}>
        <header className="nv-overlay-bar">
          <button type="button" className="nv-overlay-back" onClick={closeAll} aria-label="Voltar ao Drive">
            <span aria-hidden="true">←</span>
            Drive
          </button>
          {windows.length > 1 ? (
            <div className="nv-tabs" role="tablist" aria-label="Arquivos abertos">
              {ordered.map(win => {
                const on = win.id === active.id
                return (
                  <div key={win.id} className={on ? 'nv-tab nv-tab-on' : 'nv-tab'}>
                    <button type="button" role="tab" aria-selected={on} className="nv-tab-main" title={win.name} onClick={() => focus(win.id)}>
                      <XpIcon name={windowIcon(win)} size={16} />
                      <span className="truncate">{win.name}</span>
                    </button>
                    <button type="button" className="nv-tab-x" aria-label={`Fechar ${win.name}`} onClick={() => close(win.id)}>×</button>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <XpIcon name={windowIcon(active)} size={18} />
              <h2 className="truncate text-[15px] font-semibold">{active.name}</h2>
            </div>
          )}
          <button type="button" className="nv-overlay-close" onClick={() => close(active.id)} aria-label="Fechar">×</button>
        </header>
        {driveActions(active)}
        <div className={compact ? 'nv-overlay-body nv-overlay-center' : 'nv-overlay-body'}>
          <div className={compact ? '' : 'flex-1 min-h-0 h-full flex flex-col'}>
            {renderBody(active, true)}
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {visible.map(win => (
        <div
          key={win.id}
          className={`nv-float${win.kind === 'dos' ? ' nv-float-term' : ''}`}
          style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: 40 + win.z }}
          onMouseDown={() => focus(win.id)}
        >
          <header
            className={`nv-float-bar ${win.maximized ? '' : 'cursor-move'}`}
            onPointerDown={e => onPointerDown(e, win.id, 'move')}
            onDoubleClick={() => toggleMaximize(win.id)}
          >
            <XpIcon name={windowIcon(win)} size={16} />
            <span className="truncate flex-1 min-w-0 font-semibold text-[13px]">{win.name}</span>
            <span className="flex items-center gap-0.5 relative" onPointerDown={e => e.stopPropagation()}>
              <button
                type="button"
                className="nv-float-split"
                title="Organizar janelas"
                onClick={() => setSnapFor(snapFor === win.id ? null : win.id)}
              >
                Organizar
              </button>
              <button type="button" className="nv-float-btn" title="Minimizar" aria-label="Minimizar" onClick={() => minimize(win.id)}>—</button>
              <span
                className="relative"
                onMouseEnter={() => openSnap(win.id)}
                onMouseLeave={hideSnapSoon}
              >
                <button type="button" className="nv-float-btn" title={win.maximized ? 'Restaurar' : 'Maximizar'} aria-label={win.maximized ? 'Restaurar' : 'Maximizar'} onClick={() => toggleMaximize(win.id)}>{win.maximized ? '❐' : '□'}</button>
                {snapFor === win.id && (
                  <div className="nv-snap-pop" onMouseEnter={() => openSnap(win.id)} onMouseLeave={hideSnapSoon}>
                    <SnapLayoutPicker onPick={(layoutId, cell) => applySnap(win.id, layoutId, cell)} />
                  </div>
                )}
              </span>
              <button type="button" className="nv-float-btn nv-float-close" title="Fechar" aria-label="Fechar" onClick={() => close(win.id)}>×</button>
            </span>
          </header>
          {driveActions(win)}
          <div className="nv-float-body">
            {renderBody(win, false)}
          </div>
          {!win.maximized && (
            <WindowResizeHandles onStart={(e, edge) => onPointerDown(e, win.id, 'resize', edge)} />
          )}
        </div>
      ))}

      <nav className="nv-winstrip" aria-label="Janelas abertas">
        {windows.map(win => {
          const on = !win.minimized && win.z === maxZ
          return (
            <button
              key={win.id}
              type="button"
              className={on ? 'nv-chip nv-chip-on' : 'nv-chip'}
              title={win.minimized ? `Restaurar ${win.name}` : win.name}
              onClick={() => win.minimized || !on ? focus(win.id) : minimize(win.id)}
            >
              <XpIcon name={windowIcon(win)} size={16} />
              <span className="truncate">{win.name}</span>
            </button>
          )
        })}
        {visible.length >= 1 && active && (
          <button
            type="button"
            className="nv-chip nv-chip-split"
            onClick={() => setSnapFor(snapFor === active.id ? null : active.id)}
            title="Escolher como encaixar as janelas"
          >
            Organizar
          </button>
        )}
        {windows.length >= 2 && (
          <button type="button" className="nv-chip nv-chip-action" onClick={closeAll} title="Fechar todas as janelas">
            Fechar todas
          </button>
        )}
      </nav>
    </>
  )
}
