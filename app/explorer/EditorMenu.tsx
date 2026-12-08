'use client'

import { useEffect, useRef, useState } from 'react'

export type MenuEntry =
  | { sep: true }
  | { header: string }
  | { label: string, shortcut?: string, disabled?: boolean, checked?: boolean, title?: string, onClick: () => void }

export type MenuGroup = {
  id: string
  label: string
  items: MenuEntry[]
}

type Props = {
  menus: MenuGroup[]
  className?: string
}

export function EditorMenu({ menus, className = '' }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className={`relative flex bg-[var(--win-face)] text-[12px] border-b border-[var(--win-border)] px-1 select-none ${className}`}>
      {menus.map(menu => {
        const isOpen = open === menu.id
        return (
          <div key={menu.id} className="relative">
            <button
              type="button"
              className={`px-2.5 py-1.5 rounded-md ${isOpen ? 'file-selected' : 'file-hover'}`}
              onMouseDown={e => e.preventDefault()}
              onClick={() => setOpen(isOpen ? null : menu.id)}
              onMouseEnter={() => { if (open) setOpen(menu.id) }}
            >
              {menu.label}
            </button>
            {isOpen && (
              <div className="absolute left-0 top-full z-[120] min-w-[260px] max-w-[360px] bg-white win-outset py-1.5 shadow-[0_16px_40px_rgba(3,8,20,0.22)] rounded-xl">
                {menu.items.map((item, i) => {
                  if ('sep' in item) {
                    return <div key={`sep-${menu.id}-${i}`} className="h-px bg-[var(--win-border)] my-1 mx-2" />
                  }
                  if ('header' in item) {
                    return (
                      <div key={`hdr-${menu.id}-${i}`} className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide opacity-55">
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
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-left ${item.disabled ? 'opacity-40' : 'file-hover'}`}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        if (item.disabled) return
                        item.onClick()
                        setOpen(null)
                      }}
                    >
                      <span>{item.checked ? '✓ ' : ''}{item.label}</span>
                      {item.shortcut && <span className="ml-8 opacity-80">{item.shortcut}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
