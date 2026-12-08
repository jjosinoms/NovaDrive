export function colLabel(index: number) {
  let n = index + 1
  let s = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    s = String.fromCharCode(65 + rem) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

export function parseA1(ref: string): { r: number, c: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/)
  if (!m) return null
  let c = 0
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  return { r: parseInt(m[2], 10) - 1, c: c - 1 }
}

function num(v: string) {
  const n = Number(String(v || '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.').replace(/[R$%]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function cellsInRange(grid: string[][], a: string, b: string) {
  const start = parseA1(a)
  const end = parseA1(b)
  if (!start || !end) return []
  const out: string[] = []
  for (let r = Math.min(start.r, end.r); r <= Math.max(start.r, end.r); r++) {
    for (let c = Math.min(start.c, end.c); c <= Math.max(start.c, end.c); c++) {
      out.push(grid[r]?.[c] || '')
    }
  }
  return out
}

function evalRef(grid: string[][], ref: string, seen: Set<string>): number {
  const cell = parseA1(ref)
  if (!cell) return num(ref)
  const key = `${cell.r},${cell.c}`
  if (seen.has(key)) return 0
  seen.add(key)
  return num(evalCellRaw(grid, cell.r, cell.c, seen))
}

function applyFn(name: string, values: number[], raw: string[]) {
  const n = name.toUpperCase()
  if (n === 'SOMA' || n === 'SUM') return values.reduce((a, b) => a + b, 0)
  if (n === 'MÉDIA' || n === 'MEDIA' || n === 'AVERAGE') return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
  if (n === 'CONT.NÚM' || n === 'CONT.NUM' || n === 'COUNT') return raw.filter(v => String(v || '').trim() !== '').length
  if (n === 'MÍN' || n === 'MIN') return values.length ? Math.min(...values) : 0
  if (n === 'MÁX' || n === 'MAX') return values.length ? Math.max(...values) : 0
  return 0
}

function evalCellRaw(grid: string[][], r: number, c: number, seen: Set<string>): string {
  const raw = String(grid[r]?.[c] ?? '')
  if (!raw.startsWith('=')) return raw
  const expr = raw.slice(1).trim()
  const fn = expr.match(/^(SOMA|SUM|MÉDIA|MEDIA|AVERAGE|CONT\.NÚM|CONT\.NUM|COUNT|MÍN|MIN|MÁX|MAX)\(([^)]+)\)$/i)
  if (fn) {
    const args = fn[2].split(',').flatMap(part => {
      const range = part.split(':').map(s => s.trim())
      if (range.length === 2) return cellsInRange(grid, range[0], range[1])
      const a1 = parseA1(range[0])
      if (a1) return [evalCellRaw(grid, a1.r, a1.c, new Set(seen))]
      return [range[0]]
    })
    const numbers = args.map(v => num(v))
    return String(applyFn(fn[1], numbers, args))
  }
  const simple = expr.replace(/([A-Z]+\d+)/gi, (m) => String(evalRef(grid, m, new Set(seen))))
  if (!/^[-+*/().\d\s]+$/.test(simple)) return raw
  try {
    const v = Function(`"use strict"; return (${simple})`)()
    return Number.isFinite(v) ? String(v) : raw
  } catch {
    return raw
  }
}

export function displayCell(grid: string[][], r: number, c: number) {
  const raw = grid[r]?.[c] || ''
  if (!raw.startsWith('=')) return raw
  try {
    return evalCellRaw(grid, r, c, new Set())
  } catch {
    return raw
  }
}

export function formatNumber(value: string, kind: 'currency' | 'percent' | 'decimal') {
  const n = num(value)
  if (kind === 'currency') return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  if (kind === 'percent') return `${(n * (Math.abs(n) <= 1 ? 100 : 1)).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
