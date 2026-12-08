export type SavingsStats = {
  originalBytes: number
  storedBytes: number
  files: number
  lastAt: string
}

const KEY = 'drivexp_savings'
export const GOOGLE_ONE_100GB_BRL = 9.99

export function emptySavings(): SavingsStats {
  return { originalBytes: 0, storedBytes: 0, files: 0, lastAt: '' }
}

export function loadSavings(): SavingsStats {
  if (typeof localStorage === 'undefined') return emptySavings()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptySavings()
    const parsed = JSON.parse(raw) as Partial<SavingsStats>
    return { ...emptySavings(), ...parsed }
  } catch {
    return emptySavings()
  }
}

export function addSavings(originalBytes: number, storedBytes: number, files = 1) {
  const current = loadSavings()
  const next: SavingsStats = {
    originalBytes: current.originalBytes + Math.max(0, originalBytes),
    storedBytes: current.storedBytes + Math.max(0, storedBytes),
    files: current.files + Math.max(0, files),
    lastAt: new Date().toISOString(),
  }
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function savedBytesOf(s: SavingsStats) {
  return Math.max(0, s.originalBytes - s.storedBytes)
}

export function bytesToGb(n: number) {
  return n / (1024 * 1024 * 1024)
}

export function brlPerMonthFromGb(gb: number) {
  return (gb / 100) * GOOGLE_ONE_100GB_BRL
}

export function formatBrl(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
