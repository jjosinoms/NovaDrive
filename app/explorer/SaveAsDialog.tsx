'use client'

import { useEffect, useRef, useState } from 'react'
import { listChildren } from '../../lib/driveTools'

type Folder = { id: string, name: string }

type Props = {
  token: string
  title?: string
  fileName: string
  startId?: string
  startName?: string
  busy?: boolean
  onCancel: () => void
  onSave: (folderId: string, folderName: string, fileName: string) => void
}

export function SaveAsDialog({
  token,
  title = 'Salvar como…',
  fileName,
  startId = 'root',
  startName = 'Meu Drive',
  busy,
  onCancel,
  onSave,
}: Props) {
  const root: Folder = { id: startId || 'root', name: startName || (startId === 'root' ? 'Meu Drive' : 'Pasta') }
  const [cwd, setCwd] = useState<Folder>(root)
  const [trail, setTrail] = useState<Folder[]>(
    root.id === 'root' ? [root] : [{ id: 'root', name: 'Meu Drive' }, root],
  )
  const [folders, setFolders] = useState<Folder[]>([])
  const [name, setName] = useState(fileName)
  const [listing, setListing] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const load = async (id: string) => {
    setListing(true)
    setError('')
    try {
      const kids = await listChildren(token, id, { foldersOnly: true, maxItems: 2000 })
      setFolders(kids.map(k => ({ id: k.id, name: k.name })))
    } catch (e: any) {
      setError(e?.message || 'Falha ao listar pastas')
    }
    setListing(false)
  }

  useEffect(() => { void load(cwd.id) }, [cwd.id, token])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.focus()
    const dot = el.value.lastIndexOf('.')
    el.setSelectionRange(0, dot > 0 ? dot : el.value.length)
  }, [])

  const enter = (f: Folder) => {
    setTrail(prev => [...prev, f])
    setCwd(f)
  }

  const go = (index: number) => {
    const next = trail.slice(0, index + 1)
    setTrail(next)
    setCwd(next[next.length - 1])
  }

  const confirm = () => {
    const trimmed = name.trim()
    if (!trimmed || busy) return
    onSave(cwd.id, cwd.name, trimmed)
  }

  return (
    <div className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => { if (!busy) onCancel() }}>
      <div className="w-full max-w-[460px] xp-window text-black" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
          <span>{title}</span>
          <button type="button" onClick={onCancel} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]" disabled={busy}>X</button>
        </div>
        <form
          className="p-2 text-[12px] space-y-2"
          onSubmit={e => {
            e.preventDefault()
            confirm()
          }}
        >
          <div className="flex flex-wrap gap-1">
            {trail.map((b, i) => (
              <span key={b.id} className="flex items-center gap-1">
                <button type="button" className="underline" onClick={() => go(i)} disabled={busy}>{b.name}</button>
                {i < trail.length - 1 && <span>/</span>}
              </span>
            ))}
          </div>
          {error && <div className="text-red-700">{error}</div>}
          <div className="win-inset bg-white h-[200px] overflow-auto">
            {listing && <div className="p-2 opacity-60">Carregando...</div>}
            {!listing && folders.map(f => (
              <button
                key={f.id}
                type="button"
                className="w-full text-left px-2 py-0.5 hover:bg-[#000080] hover:text-white"
                onClick={() => enter(f)}
                disabled={busy}
              >
                📁 {f.name}
              </button>
            ))}
            {!listing && !folders.length && <div className="p-2 opacity-50">Nenhuma subpasta — o arquivo vai nesta pasta</div>}
          </div>
          <label className="block">
            Nome do arquivo
            <input
              ref={inputRef}
              value={name}
              onChange={e => setName(e.target.value)}
              className="win-inset w-full px-2 py-1 mt-1"
              disabled={busy}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="win-outset px-3 py-1" onClick={onCancel} disabled={busy}>Cancelar</button>
            <button type="submit" className="win-outset px-3 py-1" disabled={busy || !name.trim()}>
              {busy ? 'Salvando...' : 'Salvar nesta pasta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
