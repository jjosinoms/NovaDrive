'use client'

import { useEffect, useRef } from 'react'

type Props = {
  title: string
  label?: string
  value: string
  placeholder?: string
  confirmLabel?: string
  busy?: boolean
  onChange: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
}

export function AskPrompt({ title, label = 'Pedido', value, placeholder, confirmLabel = 'Gerar', busy, onChange, onCancel, onConfirm }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <div className="fixed inset-0 z-[110] bg-black/40 flex items-end md:items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => { if (!busy) onCancel() }}>
      <div className="w-full max-w-[480px] xp-window text-[var(--nv-ink)]" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
          <h2>{title}</h2>
          <button type="button" onClick={onCancel} className="xp-caption xp-caption-close" aria-label="Fechar" disabled={busy}>×</button>
        </div>
        <form
          className="p-4 text-[14px] space-y-3"
          onSubmit={e => {
            e.preventDefault()
            if (!busy && value.trim()) onConfirm()
          }}
        >
          <label className="block">
            {label}
            <textarea
              ref={ref}
              value={value}
              onChange={e => onChange(e.target.value)}
              placeholder={placeholder}
              rows={5}
              className="win-inset w-full px-3 py-2 mt-1 min-h-[120px]"
              disabled={busy}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="win-outset nv-btn px-3" disabled={busy}>Cancelar</button>
            <button type="submit" className="btn-accent !py-2" disabled={busy || !value.trim()}>
              {busy ? 'A gerar…' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
