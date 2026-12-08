'use client'

import { useEffect, useState } from 'react'
import { getDriveMediaBlob, isGoogleWorkspaceFile, isInAppEditable, isVideoFile, type DriveDocRef } from '../../lib/driveDocs'
import { isCodeFile, isNotepadFile } from '../../lib/codeLang'
import { NativeEditor, type EditorFile } from './NativeEditor'
import { CodeEditor } from './CodeEditor'
import { Notepad } from './Notepad'
import { DriveVideo } from './DriveVideo'

type Props = {
  token: string
  file: EditorFile & { mimeType: string, size?: string, thumbnailLink?: string }
  compact?: boolean
  active?: boolean
  onReplaced?: (next: DriveDocRef) => void
  onOpenFile?: (next: DriveDocRef) => void
  onToast?: (message: string, opts?: { tone?: 'info' | 'error' | 'success', title?: string }) => void
  onAskGemini?: (files: DriveDocRef[]) => void
}

export function FilePreview({ token, file, compact, active = true, onReplaced, onOpenFile, onToast, onAskGemini }: Props) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const notepad = isNotepadFile(file.name, file.mimeType)
  const code = !notepad && isCodeFile(file.name, file.mimeType)
  const editable = !notepad && !code && isInAppEditable(file.mimeType, file.name)
  const video = !notepad && !code && !editable && isVideoFile(file)

  useEffect(() => {
    if (editable || code || notepad || video) return
    let objectUrl = ''
    let cancelled = false
    setUrl('')
    setError('')
    getDriveMediaBlob(token, file.id)
      .then(blob => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(e => {
        if (!cancelled) setError(e?.message || 'Não foi possível abrir o arquivo')
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [token, file.id, file.mimeType, editable, code, notepad, video])

  if (notepad) {
    return (
      <div className="h-full min-h-0">
        <Notepad key={file.id} token={token} file={file} compact={compact} active={active} onReplaced={onReplaced} onToast={onToast} />
      </div>
    )
  }
  if (code) {
    return (
      <div className="h-full min-h-0">
        <CodeEditor key={file.id} token={token} file={file} compact={compact} active={active} onReplaced={onReplaced} />
      </div>
    )
  }
  if (editable) {
    return (
      <div className="h-full min-h-0">
        <NativeEditor token={token} file={file} compact={compact} active={active} onReplaced={onReplaced} onOpenFile={onOpenFile} onToast={onToast} onAskGemini={onAskGemini} />
      </div>
    )
  }
  if (video) {
    return <DriveVideo token={token} file={file} compact={compact} autoPlay={!compact} />
  }
  if (isGoogleWorkspaceFile(file.mimeType)) {
    return (
      <div className="h-full p-3 text-[12px] bg-white">
        Este tipo abre melhor no Google. Use <b>Abrir no Google</b> na barra da janela.
      </div>
    )
  }
  if (error) {
    return <div className="h-full p-3 text-[12px] bg-white text-red-700">{error}</div>
  }
  if (!url) {
    return <div className="h-full p-3 text-[12px] bg-white">Carregando com a sessão do Drive...</div>
  }
  if (file.mimeType.startsWith('image/')) {
    return <img src={url} alt={file.name} className="w-full h-full object-contain bg-[#808080]" />
  }
  if (file.mimeType.startsWith('audio/')) {
    return <div className="p-3 bg-white"><audio src={url} controls className="w-full" /></div>
  }
  return <iframe src={url} title={file.name} className="w-full h-full border-0 bg-white" />
}
