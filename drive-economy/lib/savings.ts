export const GOOGLE_ONE_100GB_BRL = 9.99

export type SavingsStats = {
  originalBytes: number
  storedBytes: number
  files: number
  lastAt: string
}

const KEY = 'drive_economy_savings'

export function emptySavings(): SavingsStats {
  return { originalBytes: 0, storedBytes: 0, files: 0, lastAt: '' }
}

export function loadSavings(): SavingsStats {
  if (typeof localStorage === 'undefined') return emptySavings()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptySavings()
    return { ...emptySavings(), ...(JSON.parse(raw) as Partial<SavingsStats>) }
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

export function brlPerYearFromGb(gb: number) {
  return brlPerMonthFromGb(gb) * 12
}

export function formatBrl(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
