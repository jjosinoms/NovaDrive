'use client'

import type { PointerEvent } from 'react'
import type { ResizeEdge } from '../../lib/xpShell'

const HANDLES: { edge: ResizeEdge, className: string, title: string }[] = [
  { edge: 'n', className: 'xp-resize xp-resize-n', title: 'Redimensionar' },
  { edge: 's', className: 'xp-resize xp-resize-s', title: 'Redimensionar' },
  { edge: 'e', className: 'xp-resize xp-resize-e', title: 'Redimensionar' },
  { edge: 'w', className: 'xp-resize xp-resize-w', title: 'Redimensionar' },
  { edge: 'ne', className: 'xp-resize xp-resize-ne', title: 'Redimensionar pela quina' },
  { edge: 'nw', className: 'xp-resize xp-resize-nw', title: 'Redimensionar pela quina' },
  { edge: 'se', className: 'xp-resize xp-resize-se', title: 'Redimensionar pela quina' },
  { edge: 'sw', className: 'xp-resize xp-resize-sw', title: 'Redimensionar pela quina' },
]

type Props = {
  onStart: (e: PointerEvent<HTMLDivElement>, edge: ResizeEdge) => void
}

export function WindowResizeHandles({ onStart }: Props) {
  return (
    <>
      {HANDLES.map(h => (
        <div
          key={h.edge}
          className={h.className}
          title={h.title}
          onPointerDown={e => onStart(e, h.edge)}
        />
      ))}
    </>
  )
}
