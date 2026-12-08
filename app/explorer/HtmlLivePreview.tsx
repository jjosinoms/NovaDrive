'use client'

import { useEffect, useState } from 'react'
import { enrichHtmlPreview } from '../../lib/htmlPreview'

type Props = {
  html: string
  title?: string
  token?: string
  folderId?: string
}

export function HtmlLivePreview({ html, title = 'Prévia HTML', token, folderId }: Props) {
  const [srcDoc, setSrcDoc] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      setStatus('Carregando CSS/JS da CDN...')
      void enrichHtmlPreview(html, { token, folderId })
        .then(doc => {
          if (cancelled) return
          setSrcDoc(doc)
          setStatus('')
        })
        .catch(() => {
          if (!cancelled) setStatus('Prévia simples')
        })
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [html, token, folderId])

  return (
    <div className="h-full min-h-0 flex flex-col bg-white text-black">
      {status && <div className="px-2 py-0.5 text-[10px] bg-[#ffffcc] border-b border-[#c0c0c0]">{status}</div>}
      <iframe
        title={title}
        sandbox="allow-scripts allow-forms allow-modals allow-popups"
        srcDoc={srcDoc || '<!doctype html><meta charset="utf-8"><body></body>'}
        className="w-full flex-1 min-h-0 border-0 bg-white"
      />
    </div>
  )
}

export function HtmlViewButtons({
  view,
  onChange,
}: {
  view: 'code' | 'preview' | 'split'
  onChange: (view: 'code' | 'preview' | 'split') => void
}) {
  const btn = (id: 'code' | 'preview' | 'split', label: string) => (
    <button
      type="button"
      onClick={() => onChange(id)}
      className={`win-outset px-2 py-0.5 ${view === id ? 'bg-[#d4d0c8]' : ''}`}
    >
      {label}
    </button>
  )
  return (
    <span className="inline-flex items-center gap-1">
      {btn('code', 'Código')}
      {btn('preview', 'Prévia')}
      {btn('split', 'Dividido')}
    </span>
  )
}
