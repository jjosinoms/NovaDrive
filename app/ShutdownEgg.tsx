'use client'

import { useEffect } from 'react'
import { APP_NAME } from '../lib/product'

export default function ShutdownEgg({ open, onClose }: { open: boolean, onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center cursor-pointer"
      style={{ background: 'linear-gradient(#07111f,#152048 40%,#0c1833)' }}
      onClick={onClose}
    >
      <div className="xp-window w-[min(420px,92vw)] text-black">
        <div className="win-title flex items-center px-3 text-[12px] font-bold">Desligar</div>
        <div className="p-6 text-center bg-[var(--win-face)]">
          <div className="text-[18px] font-semibold mb-2">{APP_NAME}</div>
          <p className="text-[13px] mb-4">É seguro fechar o explorador agora.</p>
          <div className="flex justify-center gap-3">
            <span className="xp-caption xp-caption-close w-10 h-10 text-[18px] leading-[38px]">⏻</span>
          </div>
          <div className="mt-4 text-[11px] opacity-70">Clique ou pressione Esc — easter egg</div>
        </div>
      </div>
    </div>
  )
}
