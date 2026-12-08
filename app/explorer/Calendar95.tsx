'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  createCalendarEvent,
  eventDayKey,
  formatEventTime,
  listCalendarEvents,
  type CalendarEvent,
} from '../../lib/googleCalendar'

type Props = {
  token: string
  folderId: string
  onToast?: (message: string, opts?: { tone?: 'info' | 'error' | 'success', title?: string }) => void
}

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function Calendar95({ token, onToast }: Props) {
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState(() => ymd(new Date()))
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [status, setStatus] = useState('A ler a Agenda…')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const grid = useMemo(() => {
    const first = new Date(year, month, 1)
    const start = first.getDay()
    const days = new Date(year, month + 1, 0).getDate()
    const cells: (number | null)[] = Array.from({ length: start }, () => null)
    for (let d = 1; d <= days; d++) cells.push(d)
    while (cells.length % 7) cells.push(null)
    return cells
  }, [year, month])

  const load = async () => {
    setError('')
    setStatus('A ler a Agenda…')
    const from = new Date(year, month, 1)
    const to = new Date(year, month + 1, 1)
    try {
      const items = await listCalendarEvents(token, from, to)
      setEvents(items)
      setStatus(items.length ? `${items.length} compromisso(s) neste mês` : 'Nada marcado neste mês')
    } catch (e: any) {
      setEvents([])
      const message = e?.message || 'Não foi possível ler a Agenda'
      setError(message)
      setStatus('')
      onToast?.(message, { tone: 'error', title: 'Agenda' })
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, year, month])

  const byDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {}
    for (const ev of events) {
      const key = eventDayKey(ev)
      if (!map[key]) map[key] = []
      map[key].push(ev)
    }
    return map
  }, [events])

  const dayEvents = byDay[selected] || []

  const save = async () => {
    if (!title.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      await createCalendarEvent(token, {
        summary: title,
        date: selected,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
      })
      setTitle('')
      setStartTime('')
      setEndTime('')
      onToast?.(`“${title.trim()}” entrou na Agenda de ${selected}.`, { tone: 'success', title: 'Agenda' })
      await load()
    } catch (e: any) {
      const message = e?.message || 'Falha ao guardar na Agenda'
      setError(message)
      onToast?.(message, { tone: 'error', title: 'Agenda' })
    }
    setSaving(false)
  }

  const monthLabel = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#c0c0c0] text-[12px]">
      <div className="flex items-center justify-between px-2 py-1">
        <button type="button" className="win-outset px-2" onClick={() => setCursor(new Date(year, month - 1, 1))}>◀</button>
        <span className="font-bold capitalize">{monthLabel}</span>
        <button type="button" className="win-outset px-2" onClick={() => setCursor(new Date(year, month + 1, 1))}>▶</button>
      </div>
      <div className="grid grid-cols-7 px-2 text-center font-bold">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-0.5 px-2 pb-2">
        {grid.map((d, i) => {
          const iso = d ? `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''
          const on = iso === selected
          const has = iso && byDay[iso]?.length
          return (
            <button
              key={i}
              type="button"
              disabled={!d}
              onClick={() => d && setSelected(iso)}
              className={`h-8 relative ${d ? 'win-outset' : ''} ${on ? 'bg-[#000080] text-white' : ''}`}
            >
              {d || ''}
              {has ? <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full ${on ? 'bg-white' : 'bg-[#000080]'}`} /> : null}
            </button>
          )
        })}
      </div>
      <div className="px-2 font-bold">Agenda · {selected}</div>
      <div className="mx-2 mb-1 flex-1 min-h-[72px] win-inset bg-white p-1 overflow-auto">
        {dayEvents.length === 0 && !error && <div className="opacity-60 p-1">Nenhum compromisso neste dia.</div>}
        {dayEvents.map(ev => (
          <div key={ev.id} className="px-1 py-0.5 flex items-start gap-2">
            <span className="shrink-0 font-semibold w-[72px]">{formatEventTime(ev)}</span>
            <span className="flex-1 min-w-0">
              {ev.htmlLink ? (
                <a className="underline break-words" href={ev.htmlLink} target="_blank" rel="noreferrer">{ev.summary}</a>
              ) : ev.summary}
              {ev.location ? <div className="opacity-70">{ev.location}</div> : null}
            </span>
          </div>
        ))}
      </div>
      <div className="px-2 pb-1 grid grid-cols-[1fr_72px_72px] gap-1">
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Novo compromisso"
          className="win-inset px-1 py-1 bg-white"
        />
        <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="win-inset px-1 py-1 bg-white" title="Início (vazio = dia inteiro)" />
        <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="win-inset px-1 py-1 bg-white" title="Fim" />
      </div>
      <div className="flex items-center justify-between px-2 pb-2 gap-2">
        <button type="button" className="win-outset px-3 py-0.5" disabled={saving || !title.trim()} onClick={() => { void save() }}>
          Guardar na Agenda
        </button>
        <a className="underline opacity-80" href="https://calendar.google.com" target="_blank" rel="noreferrer">Abrir no Google</a>
      </div>
      {(status || error) && (
        <div className={`px-2 pb-2 ${error ? 'text-red-800' : 'opacity-70'}`}>{error || status}</div>
      )}
    </div>
  )
}
