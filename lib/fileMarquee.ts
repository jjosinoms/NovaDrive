export type MarqueeRect = {
  left: number
  top: number
  right: number
  bottom: number
  w: number
  h: number
}

export const MARQUEE_THRESHOLD = 4
export const MARQUEE_SCROLL_EDGE = 28
export const MARQUEE_SCROLL_STEP = 16

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): MarqueeRect {
  const left = Math.min(x1, x2)
  const top = Math.min(y1, y2)
  const right = Math.max(x1, x2)
  const bottom = Math.max(y1, y2)
  return { left, top, right, bottom, w: right - left, h: bottom - top }
}

export function rectsIntersect(a: MarqueeRect | DOMRect, b: MarqueeRect | DOMRect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

export function clientToContent(el: HTMLElement, clientX: number, clientY: number) {
  const r = el.getBoundingClientRect()
  return {
    x: clamp(clientX - r.left, 0, el.offsetWidth),
    y: clamp(clientY - r.top, 0, el.offsetHeight),
  }
}

export function contentRectToClient(el: HTMLElement, box: MarqueeRect): MarqueeRect {
  const r = el.getBoundingClientRect()
  return {
    left: r.left + box.left,
    top: r.top + box.top,
    right: r.left + box.right,
    bottom: r.top + box.bottom,
    w: box.w,
    h: box.h,
  }
}

export function canStartFileMarquee(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  if (target.closest('button, a, input, textarea, select, label, [data-no-marquee]')) return false
  if (target.closest('th')) return false
  if (target.closest('[data-file-id]')) return false
  return true
}

export function idsIntersectingMarquee(root: HTMLElement, clientRect: MarqueeRect) {
  const ids: string[] = []
  root.querySelectorAll<HTMLElement>('[data-file-id]').forEach(node => {
    const id = node.getAttribute('data-file-id')
    if (!id) return
    if (rectsIntersect(node.getBoundingClientRect(), clientRect)) ids.push(id)
  })
  return ids
}

export function autoScrollByPointer(
  scroller: HTMLElement,
  clientX: number,
  clientY: number,
  edge = MARQUEE_SCROLL_EDGE,
  step = MARQUEE_SCROLL_STEP,
) {
  const r = scroller.getBoundingClientRect()
  let dx = 0
  let dy = 0
  if (clientY < r.top + edge) dy = -step
  else if (clientY > r.bottom - edge) dy = step
  if (clientX < r.left + edge) dx = -step
  else if (clientX > r.right - edge) dx = step
  if (!dx && !dy) return false
  const prevL = scroller.scrollLeft
  const prevT = scroller.scrollTop
  scroller.scrollLeft += dx
  scroller.scrollTop += dy
  return scroller.scrollLeft !== prevL || scroller.scrollTop !== prevT
}
