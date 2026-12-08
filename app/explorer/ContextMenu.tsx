'use client'

import { useEffect, useRef } from 'react'

export type ContextMenuItem =
  | { sep: true }
  | { label: string, shortcut?: string, disabled?: boolean, onClick: () => void }

type Props = {
  x: number
  y: number
  items: ContextMenuItem[]
  onClose: () => void
}

export function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const phone = typeof window !== 'undefined' && window.innerWidth < 768

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return
      onCloseRef.current()
      if (e.button === 0) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const body = items.map((item, i) => {
    if ('sep' in item) {
      return <div key={`sep-${i}`} className="h-px bg-[var(--nv-line)] my-1 mx-2" />
    }
    return (
      <button
        key={item.label + i}
        type="button"
        disabled={item.disabled}
        className={`w-full flex items-center justify-between px-4 text-left rounded-xl ${item.disabled ? 'opacity-40' : 'file-hover'} ${phone ? 'min-h-[48px] text-[15px]' : 'px-3 py-1.5 text-[13px]'}`}
        onClick={() => {
          if (item.disabled) return
          item.onClick()
          onClose()
        }}
      >
        <span>{item.label}</span>
        {item.shortcut && !phone && <span className="ml-6 opacity-60">{item.shortcut}</span>}
      </button>
    )
  })

  if (phone) {
    return (
      <div className="fixed inset-0 z-[100] bg-black/40 flex items-end" role="dialog" aria-modal="true">
        <div ref={ref} className="w-full rounded-t-3xl bg-[var(--nv-surface)] text-[var(--nv-ink)] p-2 pb-[max(16px,env(safe-area-inset-bottom))] max-h-[75vh] overflow-auto shadow-[0_-12px_40px_rgba(0,0,0,.25)]">
          <div className="w-10 h-1 rounded-full bg-[var(--nv-line)] mx-auto my-2" />
          {body}
        </div>
      </div>
    )
  }

  const left = Math.min(x, typeof window !== 'undefined' ? window.innerWidth - 240 : x)
  const top = Math.min(y, typeof window !== 'undefined' ? window.innerHeight - 360 : y)

  return (
    <div
      ref={ref}
      role="menu"
      className="fixed z-[100] min-w-[220px] bg-[var(--nv-surface)] text-[var(--nv-ink)] win-outset py-1.5 rounded-xl shadow-[0_16px_40px_rgba(3,8,20,0.22)]"
      style={{ left, top }}
    >
      {body}
    </div>
  )
}
