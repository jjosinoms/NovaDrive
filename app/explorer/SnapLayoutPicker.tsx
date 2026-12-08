'use client'

import { useState } from 'react'
import { SNAP_LAYOUTS } from '../../lib/snapLayouts'

type Props = {
  onPick: (layoutId: string, cellIndex: number) => void
}

export function SnapLayoutPicker({ onPick }: Props) {
  const [hover, setHover] = useState<{ layout: string, cell: number } | null>(null)

  return (
    <div className="nv-snap" role="menu" aria-label="Organizar janelas">
      <p className="nv-snap-title">Encaixar nesta zona</p>
      <div className="nv-snap-grid">
        {SNAP_LAYOUTS.map(layout => (
          <div key={layout.id} className="nv-snap-layout" title={layout.label}>
            {layout.cells.map((cell, i) => {
              const on = hover?.layout === layout.id && hover.cell === i
              return (
                <button
                  key={i}
                  type="button"
                  className={on ? 'nv-snap-cell nv-snap-cell-on' : 'nv-snap-cell'}
                  style={{
                    left: `${cell.x * 100}%`,
                    top: `${cell.y * 100}%`,
                    width: `${cell.w * 100}%`,
                    height: `${cell.h * 100}%`,
                  }}
                  aria-label={`${layout.label}, zona ${i + 1}`}
                  onMouseEnter={() => setHover({ layout: layout.id, cell: i })}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => onPick(layout.id, i)}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
