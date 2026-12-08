'use client'

import { useEffect, useState } from 'react'
import { listChildren } from '../../lib/driveTools'

type Folder = { id: string, name: string }

type Props = {
  token: string
  title?: string
  confirmLabel?: string
  startId?: string
  startName?: string
  onCancel: () => void
  onPick: (folderId: string, name: string) => void
}

export function MoveDialog({
  token,
  title = 'Mover para…',
  confirmLabel = 'Mover para aqui',
  startId = 'root',
  startName = 'Meu Drive',
  onCancel,
  onPick,
}: Props) {
  const root: Folder = { id: startId || 'root', name: startName || (startId === 'root' ? 'Meu Drive' : 'Pasta') }
  const [cwd, setCwd] = useState<Folder>(root)
  const [trail, setTrail] = useState<Folder[]>(
    root.id === 'root' ? [root] : [{ id: 'root', name: 'Meu Drive' }, root],
  )
  const [folders, setFolders] = useState<Folder[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = async (id: string) => {
    setBusy(true)
    setError('')
    try {
      const kids = await listChildren(token, id, { foldersOnly: true, maxItems: 2000 })
      setFolders(kids.map(k => ({ id: k.id, name: k.name })))
    } catch (e: any) {
      setError(e?.message || 'Falha ao listar pastas')
    }
    setBusy(false)
  }

  useEffect(() => { void load(cwd.id) }, [cwd.id, token])

  const enter = (f: Folder) => {
    setTrail(prev => [...prev, f])
    setCwd(f)
  }

  const go = (index: number) => {
    const next = trail.slice(0, index + 1)
    setTrail(next)
    setCwd(next[next.length - 1])
  }

  return (
    <div className="fixed inset-0 z-[110] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={onCancel}>
      <div className="w-full max-w-[440px] xp-window text-black" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
          <span>{title}</span>
          <button type="button" onClick={onCancel} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]">X</button>
        </div>
        <div className="p-2 text-[12px] space-y-2">
          <div className="flex flex-wrap gap-1">
            {trail.map((b, i) => (
              <span key={b.id} className="flex items-center gap-1">
                <button type="button" className="underline" onClick={() => go(i)}>{b.name}</button>
                {i < trail.length - 1 && <span>/</span>}
              </span>
            ))}
          </div>
          {error && <div className="text-red-700">{error}</div>}
          <div className="win-inset bg-white h-[220px] overflow-auto">
            {busy && <div className="p-2 opacity-60">Carregando...</div>}
            {!busy && folders.map(f => (
              <button key={f.id} type="button" className="w-full text-left px-2 py-0.5 hover:bg-[#000080] hover:text-white" onDoubleClick={() => enter(f)} onClick={() => enter(f)}>
                📁 {f.name}
              </button>
            ))}
            {!busy && !folders.length && <div className="p-2 opacity-50">Nenhuma subpasta</div>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="win-outset px-3 py-1" onClick={onCancel}>Cancelar</button>
            <button type="button" className="win-outset px-3 py-1" onClick={() => onPick(cwd.id, cwd.name)}>{confirmLabel}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
