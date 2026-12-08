'use client'

import { SystemCatalog } from '../SystemCatalog'

type Props = {
  open: boolean
  onClose: () => void
}

export function SystemCatalogDialog({ open, onClose }: Props) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[120] bg-black/40 flex items-end md:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nv-catalog-title"
      onClick={onClose}
    >
      <div className="w-full max-w-[820px] max-h-[92vh] xp-window text-[var(--nv-ink)] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold shrink-0">
          <h2 id="nv-catalog-title">O que o sistema faz</h2>
          <button type="button" className="xp-caption xp-caption-close" onClick={onClose} aria-label="Fechar">×</button>
        </div>
        <div className="p-4 overflow-auto min-h-0">
          <p className="text-[14px] leading-relaxed mb-4">
            Lista completa do que está no ar hoje. Sem IA. Sem prometer o que o Drive não consegue.
          </p>
          <SystemCatalog tone="window" />
        </div>
        <div className="p-3 flex justify-end border-t border-[var(--nv-line)] shrink-0">
          <button type="button" className="win-outset nv-btn px-3" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  )
}
