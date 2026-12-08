export const TASKBAR_H = 56

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export type WinBox = { x: number; y: number; w: number; h: number }

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

export function applyWindowResize(
  start: WinBox,
  edge: ResizeEdge,
  pointerX: number,
  pointerY: number,
  originX: number,
  originY: number,
  bounds?: { minW?: number; minH?: number; maxX?: number; maxY?: number }
): WinBox {
  const dx = pointerX - originX
  const dy = pointerY - originY
  const minW = bounds?.minW ?? 360
  const minH = bounds?.minH ?? 240
  const minX = 0
  const minY = 0
  const maxX = bounds?.maxX ?? (typeof window !== 'undefined' ? window.innerWidth : 1920)
  const maxY = bounds?.maxY ?? (typeof window !== 'undefined' ? window.innerHeight - TASKBAR_H : 1080)
  const right = start.x + start.w
  const bottom = start.y + start.h
  let { x, y, w, h } = start
  const east = edge === 'e' || edge === 'ne' || edge === 'se'
  const west = edge === 'w' || edge === 'nw' || edge === 'sw'
  const south = edge === 's' || edge === 'se' || edge === 'sw'
  const north = edge === 'n' || edge === 'ne' || edge === 'nw'
  if (east) w = clamp(start.w + dx, minW, maxX - start.x)
  if (south) h = clamp(start.h + dy, minH, maxY - start.y)
  if (west) {
    x = clamp(start.x + dx, minX, right - minW)
    w = right - x
  }
  if (north) {
    y = clamp(start.y + dy, minY, bottom - minH)
    h = bottom - y
  }
  return { x, y, w, h }
}

export function isPhone() {
  return typeof window !== 'undefined' && window.innerWidth < 768
}

export function desktopExplorerBox() {
  if (typeof window === 'undefined') return { x: 108, y: 24, w: 920, h: 560 }
  return {
    x: 108,
    y: 24,
    w: Math.min(980, Math.max(640, window.innerWidth - 140)),
    h: Math.min(620, Math.max(420, window.innerHeight - 80)),
  }
}

export function fileWindowGeom(index: number, size: { w: number, h: number }) {
  if (isPhone()) {
    return {
      x: 0,
      y: 0,
      w: window.innerWidth,
      h: Math.max(240, window.innerHeight - TASKBAR_H),
      maximized: true,
      rx: 40,
      ry: 36,
      rw: size.w,
      rh: size.h,
    }
  }
  const sw = window.innerWidth
  const sh = Math.max(280, window.innerHeight - TASKBAR_H)
  const w = Math.min(size.w, Math.max(360, sw - 64))
  const h = Math.min(size.h, Math.max(260, sh - 48))
  const shift = (index % 5) * 18
  const x = Math.max(12, Math.round((sw - w) / 2) + shift)
  const y = Math.max(12, Math.round((sh - h) / 2) + shift)
  return {
    x,
    y,
    w,
    h,
    maximized: false,
    rx: x,
    ry: y,
    rw: w,
    rh: h,
  }
}
