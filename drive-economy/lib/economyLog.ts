/** Log local de economia. Troque por Supabase/Firebase quando houver projeto. */
export type EconomyEvent = {
  at: string
  kind: 'scan' | 'compress' | 'ocr' | 'pdf' | 'extract' | 'trash-duplicate'
  files: number
  savedBytes: number
  note?: string
}

const KEY = 'drive_economy_log'

export function loadLog(): EconomyEvent[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as EconomyEvent[]
  } catch {
    return []
  }
}

export function appendLog(event: Omit<EconomyEvent, 'at'>) {
  const next = [{ ...event, at: new Date().toISOString() }, ...loadLog()].slice(0, 200)
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}
