'use client'

import { useEffect, useState } from 'react'
import {
  DOC_MIME,
  SHEET_MIME,
  listImportableDriveFiles,
  type DriveDocRef,
  type ImportableKind,
} from '../../lib/driveDocs'

type Props = {
  token: string
  title?: string
  hint?: string
  confirmLabel?: string
  single?: boolean
  kind?: ImportableKind
  busy?: boolean
  onCancel: () => void
  onImport: (files: DriveDocRef[]) => void
}

const FILTERS: { id: ImportableKind, label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'document', label: 'Word / Docs' },
  { id: 'spreadsheet', label: 'Planilhas' },
]

function iconFor(f: DriveDocRef) {
  if (f.mimeType === SHEET_MIME || f.mimeType.includes('spreadsheet') || f.mimeType.includes('excel')) return '📊'
  if (f.mimeType === DOC_MIME || f.mimeType.includes('word') || f.mimeType.includes('msword')) return '📝'
  return '📄'
}

function kindLabel(f: DriveDocRef) {
  if (f.mimeType === SHEET_MIME) return 'Planilha Google'
  if (f.mimeType === DOC_MIME) return 'Documento Google'
  if (f.mimeType.includes('spreadsheet') || f.mimeType.includes('excel') || f.mimeType === 'text/csv') return 'Excel / CSV'
  if (f.mimeType.includes('word') || f.mimeType.includes('msword')) return 'Word'
  return f.mimeType
}

export function DriveImportDialog({
  token,
  title = 'Importar do Drive',
  hint = 'Copia documentos e planilhas já existentes no seu Drive para a pasta atual, como modelo do projeto.',
  confirmLabel = 'Importar para esta pasta',
  single,
  kind: lockedKind,
  busy,
  onCancel,
  onImport,
}: Props) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<ImportableKind>(lockedKind || 'all')
  const [items, setItems] = useState<DriveDocRef[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const t = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const files = await listImportableDriveFiles(token, query, lockedKind || kind)
        if (!cancelled) {
          setItems(files)
          setSelected(prev => prev.filter(id => files.some(f => f.id === id)))
        }
      } catch (e: any) {
        if (!cancelled) {
          setItems([])
          setError(e?.message || 'Não foi possível listar o Drive')
        }
      }
      if (!cancelled) setLoading(false)
    }, query.trim() ? 350 : 0)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [token, query, kind, lockedKind])

  const toggle = (id: string) => {
    if (single) {
      setSelected([id])
      return
    }
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const chosen = items.filter(f => selected.includes(f.id))

  return (
    <div className="fixed inset-0 z-[110] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => { if (!busy) onCancel() }}>
      <div className="w-full max-w-[560px] xp-window text-black" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
          <span>{title}</span>
          <button type="button" onClick={onCancel} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]" disabled={busy}>X</button>
        </div>
        <div className="p-3 text-[12px] space-y-2">
          <p>{hint}</p>
          <div className="flex flex-wrap gap-2 items-center">
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar no Drive..."
              className="win-inset px-2 py-1 flex-1 min-w-[160px]"
              disabled={busy}
            />
            {!lockedKind && FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKind(f.id)}
                className={`${kind === f.id ? 'win-inset bg-[#e0e0e0]' : 'win-outset'} px-2 py-1`}
                disabled={busy}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="win-inset bg-white h-[240px] overflow-auto">
            {loading && <div className="p-3 opacity-70">Procurando no Drive...</div>}
            {!loading && error && <div className="p-3 text-red-700 whitespace-pre-wrap">{error}</div>}
            {!loading && !error && items.length === 0 && (
              <div className="p-3 opacity-60">Nenhum documento ou planilha encontrado.</div>
            )}
            {!loading && items.map(f => {
              const on = selected.includes(f.id)
              return (
                <label
                  key={f.id}
                  className={`flex items-start gap-2 px-2 py-1 cursor-pointer ${on ? 'bg-[#000080] text-white' : 'hover:bg-[#000080] hover:text-white'}`}
                >
                  <input
                    type={single ? 'radio' : 'checkbox'}
                    name="drive-import"
                    checked={on}
                    onChange={() => toggle(f.id)}
                    className="mt-0.5"
                    disabled={busy}
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{iconFor(f)} {f.name}</span>
                    <span className={`block text-[10px] ${on ? 'opacity-80' : 'opacity-60'}`}>
                      {kindLabel(f)}
                      {f.modifiedTime ? ` · ${new Date(f.modifiedTime).toLocaleString()}` : ''}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="opacity-70">{chosen.length ? `${chosen.length} selecionado(s)` : 'Selecione um arquivo do Drive'}</span>
            <span className="flex gap-2">
              <button type="button" onClick={onCancel} className="win-outset px-4 py-1" disabled={busy}>Cancelar</button>
              <button
                type="button"
                onClick={() => chosen.length && onImport(chosen)}
                className="win-outset px-4 py-1"
                disabled={busy || !chosen.length}
              >
                {busy ? 'Importando...' : confirmLabel}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
