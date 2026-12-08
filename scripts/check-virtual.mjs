function windowSlice({ count, scrollTop, viewHeight, rowHeight, columns, overscan = 8 }) {
  const cols = Math.max(1, columns)
  const rowH = Math.max(1, rowHeight)
  const rows = Math.ceil(count / cols) || 0
  const startRow = Math.max(0, Math.floor(scrollTop / rowH) - overscan)
  const endRow = Math.min(rows, Math.ceil((scrollTop + viewHeight) / rowH) + overscan)
  return {
    start: Math.min(count, startRow * cols),
    end: Math.min(count, endRow * cols),
  }
}

const s = windowSlice({ count: 2000, scrollTop: 800, viewHeight: 640, rowHeight: 40, columns: 1 })
if (s.end - s.start > 80) throw new Error('details window too wide ' + (s.end - s.start))
const g = windowSlice({ count: 2000, scrollTop: 400, viewHeight: 600, rowHeight: 128, columns: 6 })
if (g.start % 6 !== 0) throw new Error('grid start not aligned')
if (g.end - g.start > 200) throw new Error('thumbs window too wide')
console.log('virtual window ok', s.end - s.start, g.end - g.start)
