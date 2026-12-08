'use client'

import { useEffect, useRef, useState } from 'react'
import { getDemoBody, isDemoFileId } from '../../lib/demoDrive'
import { loadEditableText } from '../../lib/driveDocs'
import type { DriveDocRef } from '../../lib/driveDocs'
import { readGeminiKey, writeGeminiKey } from '../../lib/geminiKey'
import { GEMINI_QUOTA_MSG, isGeminiQuotaError, readSseJson } from '../../lib/geminiStream'

type ChatTurn = { role: 'user' | 'model', text: string }

type Props = {
  token: string
  files: DriveDocRef[]
  compact?: boolean
  tone?: 'light' | 'dark'
  inlineContext?: { name: string, text: string }
}

const SUGGESTIONS = [
  'Resuma como o Gemini faria: pontos, decisões e o que falta',
  'Analise o conteúdo e proponha o próximo passo',
  'Explique isto como se eu não conhecesse o assunto',
]

const FILE_SLICE = 80_000
const FILE_LIMIT = 8
const OFFICIAL_GEMINI = 'https://gemini.google.com/app'

export function GeminiChat({ token, files, compact, tone = 'light', inlineContext }: Props) {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [contextNote, setContextNote] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [siteReady, setSiteReady] = useState<boolean | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const saved = readGeminiKey()
    setApiKey(saved)
    setHasKey(Boolean(saved))
    fetch('/api/gemini')
      .then(r => r.json())
      .then(j => setSiteReady(Boolean(j?.configured)))
      .catch(() => setSiteReady(false))
  }, [])

  useEffect(() => {
    const names = [
      ...(inlineContext?.name ? [inlineContext.name] : []),
      ...files.map(f => f.name).filter(Boolean),
    ]
    const unique = names.filter((name, i) => names.indexOf(name) === i)
    setContextNote(unique.length ? `Contexto: ${unique.join(', ')}` : 'Nenhum arquivo selecionado — pergunte de forma geral ou abra um documento.')
  }, [files, inlineContext])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [turns, busy, reading])

  const saveKey = () => {
    writeGeminiKey(apiKey)
    setHasKey(Boolean(apiKey.trim()))
    setError('')
  }

  const fileHeader = (name: string, file?: { id?: string, mimeType?: string, modifiedTime?: string, webViewLink?: string }) => {
    const lines = [`### ${name}`]
    if (file?.id) lines.push(`id: ${file.id}`)
    if (file?.mimeType) lines.push(`tipo: ${file.mimeType}`)
    if (file?.modifiedTime) lines.push(`alterado: ${file.modifiedTime}`)
    if (file?.webViewLink) lines.push(`link: ${file.webViewLink}`)
    return lines.join('\n')
  }

  const collectContext = async () => {
    if (inlineContext?.text != null) {
      return `${fileHeader(inlineContext.name)}\n${inlineContext.text.slice(0, FILE_SLICE)}`
    }
    const chunks: string[] = []
    for (const file of files.slice(0, FILE_LIMIT)) {
      if ((file.mimeType || '').endsWith('folder')) continue
      try {
        let text = ''
        if (isDemoFileId(file.id)) text = getDemoBody(file.id)
        else if (token) {
          try {
            text = await loadEditableText(token, file)
          } catch {
            text = `(sem texto extraído · ${file.mimeType || 'tipo desconhecido'})`
          }
        } else {
          text = `(sem texto extraído · ${file.mimeType || 'tipo desconhecido'})`
        }
        chunks.push(`${fileHeader(file.name, file)}\n${text.slice(0, FILE_SLICE)}`)
      } catch (e: any) {
        chunks.push(`${fileHeader(file.name, file)}\n(não foi possível ler: ${e?.message || 'erro'})`)
      }
    }
    return chunks.join('\n\n')
  }

  const appendDelta = (delta: string) => {
    setTurns(prev => {
      const last = prev[prev.length - 1]
      if (!last || last.role !== 'model') return [...prev, { role: 'model', text: delta }]
      return prev.map((t, i) => i === prev.length - 1 ? { ...t, text: t.text + delta } : t)
    })
  }

  const ask = async (text?: string) => {
    const q = (text || question).trim()
    if (!q || busy) return
    const ownKey = readGeminiKey() || apiKey.trim()
    if (siteReady === false && !ownKey) {
      setError('O modo IA ainda não está ligado neste site.')
      return
    }
    if (ownKey && siteReady === false) {
      writeGeminiKey(ownKey)
      setHasKey(true)
    }
    setBusy(true)
    setReading(true)
    setError('')
    setQuestion('')
    setTurns(prev => [...prev, { role: 'user', text: q }])
    try {
      const context = await collectContext()
      setReading(false)
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (siteReady === false && ownKey) headers['x-gemini-key'] = ownKey
      const r = await fetch('/api/gemini', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: q,
          context,
          history: turns.map(t => ({ role: t.role, text: t.text })),
        }),
      })
      const type = r.headers.get('content-type') || ''
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}))
        throw new Error(j?.error || 'Falha ao consultar o Gemini')
      }
      if (!type.includes('text/event-stream')) {
        const j = await r.json().catch(() => ({}))
        if (j?.text) {
          setTurns(prev => [...prev, { role: 'model', text: j.text }])
        } else {
          throw new Error(j?.error || 'Falha ao consultar o Gemini')
        }
        return
      }
      setTurns(prev => [...prev, { role: 'model', text: '' }])
      for await (const json of readSseJson(r.body)) {
        if (json.error) throw new Error(String(json.error))
        if (typeof json.delta === 'string') appendDelta(json.delta)
      }
    } catch (e: any) {
      const raw = String(e?.message || 'Falha ao consultar o Gemini')
      setError(isGeminiQuotaError(0, raw) ? GEMINI_QUOTA_MSG : raw)
    }
    setReading(false)
    setBusy(false)
  }

  const dark = tone === 'dark'
  const shell = dark
    ? 'h-full min-h-0 flex flex-col bg-[#1e1e1e] text-[#cccccc] text-[12px]'
    : 'h-full min-h-0 flex flex-col bg-[#f7f9fc] text-[13px]'
  const head = dark ? 'px-3 py-2 border-b border-black/50 bg-[#252526]' : 'px-3 py-2 border-b border-[var(--nv-line)] bg-white'
  const muted = dark ? 'text-[#9d9d9d]' : 'text-[var(--nv-muted)]'
  const userBubble = dark ? 'bg-[#0e639c] text-white ml-6' : 'bg-[#d9e7ff] ml-8'
  const botBubble = dark ? 'bg-[#2d2d2d] border border-black/40 mr-6' : 'bg-white border border-[var(--nv-line)] mr-8'
  const foot = dark ? 'p-2 border-t border-black/50 bg-[#252526] flex gap-2' : 'p-2 border-t border-[var(--nv-line)] bg-white flex gap-2'
  const field = dark ? 'flex-1 px-2 py-1.5 min-h-[36px] bg-[#3c3c3c] border border-black/40 text-white' : 'win-inset flex-1 px-2 py-1.5 min-h-[36px]'
  const last = turns[turns.length - 1]
  const typing = busy && last?.role === 'model'

  return (
    <div className={shell}>
      <div className={head}>
        <div className="flex items-start justify-between gap-2">
          <div className={`font-semibold ${compact ? 'text-[13px]' : 'text-[14px]'}`}>
            Gemini 2.5
          </div>
          <a
            href={OFFICIAL_GEMINI}
            target="_blank"
            rel="noreferrer"
            className={`shrink-0 text-[11px] underline underline-offset-2 ${muted}`}
          >
            Abrir o Gemini oficial
          </a>
        </div>
        <p className={`text-[12px] ${muted} leading-relaxed mt-0.5`}>
          Clica e pergunta — como no Google. Os arquivos abertos entram no contexto.
        </p>
        <p className={`text-[12px] mt-1 truncate ${muted}`} title={contextNote}>{contextNote}</p>
        {siteReady === false && (
          <div className="mt-2 flex gap-1">
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder="Chave Gemini do site (só se a Vercel ainda não tiver)"
              className={field}
              autoComplete="off"
            />
            <button type="button" className={dark ? 'px-2 bg-[#3c3c3c]' : 'win-outset px-2'} onClick={saveKey}>
              {hasKey ? 'Guardada' : 'Guardar'}
            </button>
          </div>
        )}
      </div>
      <div ref={listRef} className="flex-1 min-h-0 overflow-auto p-3 space-y-2">
        {turns.length === 0 && (
          <div className={`${muted} space-y-2`}>
            <p>Olá. Sou o Gemini — posso analisar os arquivos abertos, pesquisar na web e responder como no app oficial.</p>
            <div className="flex flex-wrap gap-1">
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  type="button"
                  className={dark ? 'px-2 py-1 bg-[#3c3c3c] hover:bg-[#505050] text-left' : 'win-outset px-2 py-1 text-left'}
                  onClick={() => { void ask(s) }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`rounded-xl px-3 py-2 whitespace-pre-wrap ${t.role === 'user' ? userBubble : botBubble}`}>
            {t.text}
            {typing && i === turns.length - 1 ? <span className="inline-block w-1.5 h-3 ml-0.5 align-middle bg-current animate-pulse" /> : null}
          </div>
        ))}
        {reading && <div className={muted}>A ler o arquivo…</div>}
        {busy && !reading && last?.role !== 'model' && <div className={muted}>Gemini a responder…</div>}
        {error && <div className={dark ? 'text-red-300' : 'text-red-700'}>{error}</div>}
      </div>
      <form className={foot} onSubmit={e => { e.preventDefault(); void ask() }}>
        <input
          value={question}
          onChange={e => setQuestion(e.target.value)}
          placeholder="Pergunte ao Gemini..."
          className={field}
          disabled={busy}
        />
        <button
          type="submit"
          className={dark ? 'px-3 bg-[#0e639c] hover:bg-[#1177bb] text-white disabled:opacity-50' : 'btn-accent !py-1.5'}
          disabled={busy || !question.trim()}
        >
          Enviar
        </button>
      </form>
    </div>
  )
}
