'use client'

import { useEffect, useRef, useState } from 'react'
import type { MenuEntry } from './EditorMenu'
import { XpIcon, type XpIconName } from './XpIcon'

type Props = {
  label: string
  title?: string
  icon?: XpIconName
  items: MenuEntry[]
  disabled?: boolean
}

export function ToolMenu({ label, title, icon = 'view', items, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={`xp-tool ${open ? 'nv-on' : ''}`}
        title={title || label}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => { if (!disabled) setOpen(v => !v) }}
      >
        <XpIcon name={icon} size={22} />
        <span>{label}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-[120] min-w-[260px] max-w-[360px] bg-white win-outset py-1.5 shadow-[0_16px_40px_rgba(3,8,20,0.22)] rounded-xl" role="menu">
          {items.map((item, i) => {
            if ('sep' in item) {
              return <div key={`sep-${i}`} className="h-px bg-[var(--win-border)] my-1 mx-2" />
            }
            if ('header' in item) {
              return (
                <div key={`hdr-${i}`} className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide opacity-55">
                  {item.header}
                </div>
              )
            }
            return (
              <button
                key={item.label + i}
                type="button"
                disabled={item.disabled}
                title={item.title}
                className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-[13px] ${item.disabled ? 'opacity-40' : 'file-hover'}`}
                onClick={() => {
                  if (item.disabled) return
                  item.onClick()
                  setOpen(false)
                }}
              >
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
