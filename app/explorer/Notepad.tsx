'use client'

import { useEffect, useRef, useState } from 'react'
import { loadEditableText, saveEditableFile, type DriveDocRef } from '../../lib/driveDocs'
import type { EditorFile } from './NativeEditor'

type Props = {
  token: string
  file: EditorFile
  compact?: boolean
  active?: boolean
  onReplaced?: (next: DriveDocRef) => void
  onToast?: (message: string, opts?: { tone?: 'info' | 'error' | 'success', title?: string }) => void
}

export function Notepad({ token, file, compact, active = true, onReplaced, onToast }: Props) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    loadEditableText(token, file)
      .then(body => {
        if (cancelled) return
        setText(body)
        setDirty(false)
        setStatus('')
      })
      .catch(e => { if (!cancelled) setError(e?.message || 'Falha ao abrir') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [token, file.id, file.mimeType])

  useEffect(() => {
    if (loading || compact) return
    areaRef.current?.focus()
  }, [loading, compact, file.id])

  const save = async () => {
    if (saving || !dirty) return
    setSaving(true)
    setError('')
    try {
      const result = await saveEditableFile(token, file, text)
      setDirty(false)
      setStatus('Salvo')
      onToast?.(`“${file.name}” salvo.`, { tone: 'success', title: 'Bloco de notas' })
      if (result.replaced) onReplaced?.(result.file)
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  useEffect(() => {
    if (compact) return
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (loading) {
    return <div className="h-full p-3 text-[13px] bg-[#f7f7f2]">Abrindo o bloco de notas...</div>
  }

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#f7f7f2]">
      {!compact && (
        <div className="flex items-center gap-2 px-2 py-1 text-[12px] border-b border-[var(--nv-line)] bg-[#ecebe4]">
          <span className="font-semibold truncate">Bloco de notas</span>
          <button type="button" className="win-outset px-2 py-0.5" disabled={saving || !dirty} onClick={() => { void save() }}>Salvar</button>
          <span className="opacity-70 truncate">{dirty ? 'modificado' : status || file.name}</span>
          {error && <span className="text-red-700">{error}</span>}
        </div>
      )}
      <textarea
        ref={areaRef}
        value={text}
        readOnly={compact}
        spellCheck={false}
        aria-label={file.name}
        onChange={e => {
          setText(e.target.value)
          setDirty(true)
          setStatus('')
        }}
        className="flex-1 min-h-0 w-full resize-none border-0 outline-none p-3 text-[14px] leading-relaxed bg-[#f7f7f2] font-[Tahoma,Segoe_UI,sans-serif]"
      />
    </div>
  )
}
