'use client'

import { useEffect, useRef } from 'react'

type Props = {
  title: string
  label?: string
  value: string
  confirmLabel?: string
  extraLabel?: string
  busy?: boolean
  onChange: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
  onExtra?: () => void
}

export function NamePrompt({
  title,
  label = 'Nome',
  value,
  confirmLabel = 'Criar',
  extraLabel,
  busy,
  onChange,
  onCancel,
  onConfirm,
  onExtra,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    el.select()
  }, [])

  return (
    <div className="fixed inset-0 z-[110] bg-black/40 flex items-end md:items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="nv-name-title" onClick={() => { if (!busy) onCancel() }}>
      <div className="w-full max-w-[380px] xp-window text-[var(--nv-ink)]" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
          <h2 id="nv-name-title">{title}</h2>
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
            <input
              ref={inputRef}
              value={value}
              onChange={e => onChange(e.target.value)}
              className="win-inset w-full px-3 py-2 mt-1 min-h-[40px]"
              disabled={busy}
            />
          </label>
          {extraLabel && (
            <p className="opacity-70">
              Criar em branco ou usar um documento/planilha já existente no Drive como modelo.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" onClick={onCancel} className="win-outset nv-btn px-3" disabled={busy}>Cancelar</button>
            {extraLabel && onExtra && (
              <button type="button" onClick={onExtra} className="win-outset nv-btn px-3" disabled={busy || !value.trim()}>
                {extraLabel}
              </button>
            )}
            <button type="submit" className="btn-accent !py-2" disabled={busy || !value.trim()}>
              {busy ? 'Aguarde...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
