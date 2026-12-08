'use client'

import { useEffect, useRef, useState } from 'react'
import { createDriveTextFile, loadEditableText, saveEditableFile, type DriveDocRef } from '../../lib/driveDocs'
import { codeLanguage, isHtmlFile, mimeForFilename, monacoModelPath } from '../../lib/codeLang'
import { formatHtml, looksMinifiedHtml } from '../../lib/htmlPreview'
import type { EditorFile } from './NativeEditor'
import { SaveAsDialog } from './SaveAsDialog'
import { HtmlLivePreview, HtmlViewButtons } from './HtmlLivePreview'
import { MonacoField } from './MonacoField'

type Props = {
  token: string
  file: EditorFile
  compact?: boolean
  active?: boolean
  onReplaced?: (next: DriveDocRef) => void
}

type HtmlView = 'code' | 'preview' | 'split'

export function CodeEditor({ token, file, compact, active = true, onReplaced }: Props) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saveAs, setSaveAs] = useState(false)
  const html = isHtmlFile(file.name, file.mimeType)
  const [view, setView] = useState<HtmlView>(compact && html ? 'preview' : html ? 'split' : 'code')
  const editorRef = useRef<{ getAction: (id: string) => { run: () => Promise<void> } | null, focus?: () => void } | null>(null)
  const activeRef = useRef(active)
  activeRef.current = active
  const lang = codeLanguage(file.name, file.mimeType) || 'plaintext'

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    loadEditableText(token, file)
      .then(body => {
        if (cancelled) return
        const next = html && looksMinifiedHtml(body) ? formatHtml(body) : body
        setText(next)
        setDirty(false)
        if (html && next !== body) setStatus('HTML formatado para leitura')
      })
      .catch(e => { if (!cancelled) setError(e?.message || 'Falha ao abrir') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [token, file.id, file.mimeType, html])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const result = await saveEditableFile(token, file, text)
      setDirty(false)
      setStatus('Salvo no Drive')
      if (result.replaced) onReplaced?.(result.file)
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  const saveAsToFolder = async (folderId: string, folderName: string, fileName: string) => {
    setSaving(true)
    setError('')
    try {
      const created = await createDriveTextFile(token, fileName, folderId, text, mimeForFilename(fileName))
      setDirty(false)
      setSaveAs(false)
      setStatus(`Salvo em ${folderName}/${created.name}`)
      onReplaced?.(created)
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  const pretty = async () => {
    try {
      const action = editorRef.current?.getAction('editor.action.formatDocument')
      if (action) {
        await action.run()
        setStatus('HTML formatado')
        return
      }
    } catch { /* fallback below */ }
    setText(formatHtml(text))
    setDirty(true)
    setStatus('HTML formatado')
  }

  useEffect(() => {
    if (compact) return
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('[role="dialog"]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (e.shiftKey) {
          setSaveAs(true)
          return
        }
        if (!saving && dirty) void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (loading) return <div className="h-full p-3 text-[12px] bg-[#1e1e1e] text-[#ccc]">Abrindo {file.name}...</div>

  const showCode = !html || view === 'code' || view === 'split'
  const showPreview = html && (view === 'preview' || view === 'split' || compact)
  const codeOnly = !html || view === 'code'

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#c0c0c0]">
      {!compact && (
        <div className="flex items-center gap-2 px-2 py-0.5 text-[11px] border-b border-[#808080] flex-wrap">
          <button type="button" onClick={save} className="win-outset px-2 py-0.5" disabled={saving || !dirty}>💾 Salvar</button>
          <button type="button" onClick={() => setSaveAs(true)} className="win-outset px-2 py-0.5" disabled={saving}>Salvar como…</button>
          {html && (
            <>
              <HtmlViewButtons view={view} onChange={setView} />
              <button type="button" onClick={() => { void pretty() }} className="win-outset px-2 py-0.5">Formatar</button>
            </>
          )}
          <span>{lang}</span>
          <span className="opacity-70">{dirty ? 'modificado' : status || 'Editor'}</span>
          {error && <span className="text-red-700">{error}</span>}
        </div>
      )}
      <div className={`flex-1 min-h-0 flex ${html && view === 'split' && !compact ? 'flex-row' : 'flex-col'}`}>
        {showCode && !compact && (
          <div className={`min-h-0 ${html && view === 'split' ? 'w-1/2 border-r border-[#808080]' : 'flex-1'} h-full`}>
            <MonacoField
              height="100%"
              language={lang}
              value={text}
              path={monacoModelPath(file.id, file.name)}
              readOnly={compact}
              fontSize={compact ? 11 : 13}
              minimap={!compact && codeOnly}
              wordWrap={html ? 'off' : 'on'}
              extraOptions={{
                formatOnPaste: html,
                linkedEditing: html,
              }}
              onMount={editor => {
                editorRef.current = editor
                editor.focus?.()
              }}
              onChange={v => {
                setText(v)
                setDirty(true)
                setStatus('')
              }}
            />
          </div>
        )}
        {showPreview && (
          <div className={`min-h-0 ${html && view === 'split' && !compact ? 'w-1/2' : 'flex-1'} h-full`}>
            <HtmlLivePreview html={text} title={file.name} token={token} folderId={file.parents?.[0]} />
          </div>
        )}
      </div>
      {saveAs && (
        <SaveAsDialog
          token={token}
          fileName={file.name}
          startId={file.parents?.[0] || 'root'}
          startName={file.parents?.[0] ? 'Pasta do arquivo' : 'Meu Drive'}
          busy={saving}
          onCancel={() => { if (!saving) setSaveAs(false) }}
          onSave={(id, folder, name) => { void saveAsToFolder(id, folder, name) }}
        />
      )}
    </div>
  )
}
