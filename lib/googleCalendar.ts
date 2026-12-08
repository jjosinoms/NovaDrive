export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'

export type CalendarEvent = {
  id: string
  summary: string
  start: string
  end: string
  allDay: boolean
  htmlLink?: string
  location?: string
}

function calendarError(json: any, status: number, fallback: string) {
  const reason = json?.error?.errors?.[0]?.reason || json?.error?.status || ''
  if (status === 401) return 'Sessão expirou. Conecte de novo para ver a Agenda.'
  if (status === 403 && /accessNotConfigured|service_disabled/i.test(JSON.stringify(json))) {
    return 'Ative a Google Calendar API no Google Cloud deste site e volte a conectar a conta.'
  }
  if (status === 403 || /insufficient|ACCESS_TOKEN_SCOPE/i.test(reason + JSON.stringify(json))) {
    return 'Falta permissão da Agenda. Desconecte e conecte de novo para autorizar o Google Agenda.'
  }
  return json?.error?.message || fallback
}

function mapEvent(raw: any): CalendarEvent | null {
  if (!raw?.id) return null
  const start = raw.start?.dateTime || raw.start?.date || ''
  const end = raw.end?.dateTime || raw.end?.date || start
  if (!start) return null
  return {
    id: raw.id,
    summary: raw.summary || '(sem título)',
    start,
    end,
    allDay: Boolean(raw.start?.date && !raw.start?.dateTime),
    htmlLink: raw.htmlLink,
    location: raw.location,
  }
}

export async function listCalendarEvents(token: string, timeMin: Date, timeMax: Date): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '100',
  })
  const r = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(calendarError(j, r.status, 'Não foi possível ler a Agenda'))
  }
  const j = await r.json()
  return (Array.isArray(j.items) ? j.items : []).map(mapEvent).filter(Boolean) as CalendarEvent[]
}

export async function listTodaysEvents(token: string): Promise<CalendarEvent[]> {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return listCalendarEvents(token, start, end)
}

export async function listUpcomingEvents(token: string, withinMinutes: number): Promise<CalendarEvent[]> {
  const now = new Date()
  const until = new Date(now.getTime() + Math.max(1, withinMinutes) * 60 * 1000)
  const events = await listCalendarEvents(token, now, until)
  return events.filter(ev => {
    if (ev.allDay) return false
    const t = new Date(ev.start).getTime()
    return Number.isFinite(t) && t >= now.getTime() - 30_000 && t <= until.getTime()
  })
}

export async function createCalendarEvent(token: string, opts: {
  summary: string
  date: string
  startTime?: string
  endTime?: string
  description?: string
}): Promise<CalendarEvent> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
  const summary = opts.summary.trim()
  if (!summary) throw new Error('Escreva um título para o compromisso')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) throw new Error('Data inválida')

  let body: Record<string, unknown>
  if (opts.startTime) {
    const start = `${opts.date}T${opts.startTime.length === 5 ? `${opts.startTime}:00` : opts.startTime}`
    const endClock = opts.endTime || opts.startTime
    let endDate = opts.date
    if (endClock <= opts.startTime) {
      const next = new Date(`${opts.date}T00:00:00`)
      next.setDate(next.getDate() + 1)
      endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
    }
    const end = `${endDate}T${endClock.length === 5 ? `${endClock}:00` : endClock}`
    body = {
      summary,
      description: opts.description || undefined,
      start: { dateTime: start, timeZone: tz },
      end: { dateTime: end, timeZone: tz },
    }
  } else {
    const next = new Date(`${opts.date}T00:00:00`)
    next.setDate(next.getDate() + 1)
    const endDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
    body = {
      summary,
      description: opts.description || undefined,
      start: { date: opts.date },
      end: { date: endDate },
    }
  }

  const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(calendarError(j, r.status, 'Não foi possível criar o compromisso'))
  }
  const mapped = mapEvent(await r.json())
  if (!mapped) throw new Error('A Agenda não devolveu o evento')
  return mapped
}

export function eventDayKey(ev: CalendarEvent) {
  if (ev.allDay && /^\d{4}-\d{2}-\d{2}$/.test(ev.start)) return ev.start
  const d = new Date(ev.start)
  if (!Number.isFinite(d.getTime())) return ev.start.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function formatEventTime(ev: CalendarEvent) {
  if (ev.allDay) return 'Dia inteiro'
  const d = new Date(ev.start)
  if (!Number.isFinite(d.getTime())) return ev.start
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}
