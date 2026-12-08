'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

export type XpToastState = {
  id: number
  message: string
  title?: string
  undo?: () => void | Promise<void>
  tone?: 'info' | 'error' | 'success'
}

type Props = {
  toast: XpToastState | null
  onClose: () => void
}

export function XpToast({ toast, onClose }: Props) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  if (!toast || !mounted || typeof document === 'undefined') return null
  const error = toast.tone === 'error'
  const success = toast.tone === 'success'
  const title = toast.title || (error ? 'Aviso' : success ? 'Pronto' : 'Meu Drive')
  const ring = error ? 'ring-1 ring-[#e81123]/50' : success ? 'ring-1 ring-[#188038]/40' : 'ring-1 ring-[#4f8cff]/35'
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className={`nv-toast fixed bottom-[calc(88px+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 z-[9999] -translate-x-1/2 min-w-[280px] max-w-[min(520px,92vw)] rounded-[14px] border border-[var(--nv-line)] bg-[var(--nv-surface)] text-[var(--nv-ink)] shadow-[0_18px_50px_rgba(3,8,20,0.35)] pointer-events-auto ${ring}`}
    >
      <div className="flex items-center justify-between px-3 h-10 border-b border-[var(--nv-line)] text-[12px] font-semibold">
        <span>{title}</span>
        <button type="button" className="xp-caption xp-caption-close" onClick={onClose} title="Fechar">×</button>
      </div>
      <div className="px-3 py-2.5 text-[13px] flex items-start gap-3">
        <span className="flex-1 whitespace-pre-wrap break-words max-h-[40vh] overflow-auto leading-relaxed">{toast.message}</span>
        {toast.undo && (
          <button
            type="button"
            className="win-outset px-3 py-0.5 shrink-0"
            onClick={async () => {
              await toast.undo?.()
              onClose()
            }}
          >
            Desfazer
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
