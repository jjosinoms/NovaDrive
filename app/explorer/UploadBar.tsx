'use client'

import { formatBytes, savingsLabel } from '../../lib/formatBytes'

export type UploadState = {
  visible: boolean
  title?: string
  phase: 'compress' | 'upload' | 'done' | 'error'
  fileName: string
  fileIndex: number
  fileCount: number
  pct: number
  originalBytes: number
  outputBytes: number
  savedBytes: number
  message: string
}

export function UploadBar({ state, onClose }: { state: UploadState, onClose: () => void }) {
  if (!state.visible) return null
  const overall = state.fileCount ? Math.round(((state.fileIndex + state.pct / 100) / state.fileCount) * 100) : 0
  const bar = Math.max(0, Math.min(100, Math.round(state.pct)))
  return (
    <div className="fixed right-3 bottom-[calc(80px+env(safe-area-inset-bottom))] md:bottom-4 z-[90] w-[min(420px,calc(100vw-24px))] xp-window bg-white">
      <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
        <span>{state.title || 'Enviando para o Drive'}</span>
        {state.phase === 'done' || state.phase === 'error' ? (
          <button type="button" onClick={onClose} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]">X</button>
        ) : null}
      </div>
      <div className="p-2 text-[12px]">
        <div className="truncate font-bold">{state.fileName || 'Arquivo'}</div>
        <div className="mt-1">{state.message}</div>
        <div className="win-inset bg-white h-[18px] mt-2 relative overflow-hidden">
          <div className="h-full bg-[var(--win-accent)]" style={{ width: `${bar}%` }} />
          <div className="absolute inset-0 flex items-center justify-center text-[11px] mix-blend-difference text-white">{bar}%</div>
        </div>
        <div className="mt-1 flex justify-between text-[11px]">
          <span>Arquivo {Math.min(state.fileIndex + 1, state.fileCount)} / {state.fileCount}</span>
          <span>Total {overall}%</span>
        </div>
        <div className="mt-1 text-[11px]">
          Neste arquivo: {state.originalBytes ? savingsLabel(state.originalBytes, state.outputBytes || state.originalBytes) : '—'}
        </div>
        {state.savedBytes > 0 && (
          <div className="mt-0.5 font-bold text-[11px]">Economizado no lote: {formatBytes(state.savedBytes)}</div>
        )}
      </div>
    </div>
  )
}
