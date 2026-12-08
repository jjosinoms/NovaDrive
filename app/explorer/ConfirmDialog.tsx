'use client'

type Props = {
  title: string
  body: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel = 'OK',
  cancelLabel = 'Cancelar',
  danger,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <div
      className="fixed inset-0 z-[130] bg-black/40 flex items-end md:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nv-confirm-title"
      onClick={onCancel}
    >
      <div className="w-full max-w-[400px] xp-window text-[var(--nv-ink)]" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
          <h2 id="nv-confirm-title">{title}</h2>
          <button type="button" className="xp-caption xp-caption-close" onClick={onCancel} aria-label="Fechar">×</button>
        </div>
        <div className="p-4 text-[14px] leading-relaxed space-y-4">
          <p>{body}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="win-outset nv-btn px-3" onClick={onCancel}>{cancelLabel}</button>
            <button
              type="button"
              className={danger ? 'nv-btn px-3 rounded-xl bg-[#e81123] text-white' : 'btn-accent !py-2'}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
