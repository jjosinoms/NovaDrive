import type { MarqueeRect } from './fileMarquee'
import { rectsIntersect } from './fileMarquee'

export const VIRTUAL_MIN = 72

export function gridColumns(width: number, minItem: number, gap: number) {
  const inner = Math.max(120, width)
  return Math.max(1, Math.floor((inner + gap) / (minItem + gap)))
}

export function viewLayout(mode: 'list' | 'details' | 'icons' | 'thumbs', width: number) {
  if (mode === 'details') return { columns: 1, rowHeight: 40 }
  if (mode === 'list') return { columns: width >= 1024 ? 3 : width >= 640 ? 2 : 1, rowHeight: 36 }
  if (mode === 'icons') return { columns: gridColumns(width, 96, 8), rowHeight: 92 }
  return { columns: gridColumns(width, 140, 8), rowHeight: 128 }
}

export function windowSlice(opts: {
  count: number
  scrollTop: number
  viewHeight: number
  rowHeight: number
  columns: number
  overscan?: number
}) {
  const cols = Math.max(1, opts.columns)
  const rowH = Math.max(1, opts.rowHeight)
  const rows = Math.ceil(opts.count / cols) || 0
  const overscan = opts.overscan ?? 8
  const startRow = Math.max(0, Math.floor(opts.scrollTop / rowH) - overscan)
  const endRow = Math.min(rows, Math.ceil((opts.scrollTop + opts.viewHeight) / rowH) + overscan)
  return {
    start: Math.min(opts.count, startRow * cols),
    end: Math.min(opts.count, endRow * cols),
    padTop: startRow * rowH,
    padBottom: Math.max(0, (rows - endRow) * rowH),
    totalHeight: rows * rowH,
  }
}

export function idsInLayoutRect(
  ids: string[],
  box: MarqueeRect,
  layout: { offsetTop: number, columns: number, rowHeight: number, width: number },
) {
  const cols = Math.max(1, layout.columns)
  const rowH = Math.max(1, layout.rowHeight)
  const width = Math.max(1, layout.width)
  const colW = width / cols
  const rows = Math.ceil(ids.length / cols)
  const first = Math.max(0, Math.floor((box.top - layout.offsetTop) / rowH))
  const last = Math.min(rows - 1, Math.floor((box.bottom - layout.offsetTop) / rowH))
  const hits: string[] = []
  for (let r = first; r <= last; r++) {
    if (r < 0) continue
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (i >= ids.length) break
      const left = c * colW
      const top = layout.offsetTop + r * rowH
      if (rectsIntersect(box, { left, top, right: left + colW, bottom: top + rowH, w: colW, h: rowH })) {
        hits.push(ids[i])
      }
    }
  }
  return hits
}
