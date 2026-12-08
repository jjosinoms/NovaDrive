'use client'

import { useEffect, useState } from 'react'
import { listArchive, type ArchiveEntry } from '../../lib/driveTools'

type Props = {
  token: string
  file: { id: string, name: string, mimeType: string }
  onExtract: () => void
}

export function ArchiveViewer({ token, file, onExtract }: Props) {
  const [entries, setEntries] = useState<ArchiveEntry[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listArchive(token, file.id, file.name, file.mimeType)
      .then(list => { if (!cancelled) setEntries(list) })
      .catch(e => { if (!cancelled) setError(e?.message || 'Não foi possível ler o arquivo') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [token, file.id, file.name, file.mimeType])

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#c0c0c0] text-[12px]">
      <div className="flex items-center gap-2 px-2 py-1 border-b border-[#808080]">
        <button type="button" onClick={onExtract} className="win-outset px-2 py-0.5">Extrair para o Drive</button>
        <span className="opacity-70">Lista o conteúdo sem salvar no computador. A extração sobe as pastas direto no Drive.</span>
      </div>
      <div className="flex-1 min-h-0 win-inset bg-white overflow-auto">
        {loading && <div className="p-3">Lendo arquivo...</div>}
        {error && <div className="p-3 text-red-700">{error}</div>}
        {!loading && !error && (
          <table className="w-full text-[12px] border-collapse">
            <thead className="bg-[#c0c0c0] sticky top-0">
              <tr>
                <th className="text-left p-1 border border-[#808080]">Nome</th>
                <th className="text-left p-1 border border-[#808080] w-[90px]">Tamanho</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(e => (
                <tr key={e.path}>
                  <td className="p-1 border-b border-[#ddd]">{e.dir ? '📁' : '📄'} {e.path}</td>
                  <td className="p-1 border-b border-[#ddd]">{e.dir ? '' : e.size}</td>
                </tr>
              ))}
              {!entries.length && <tr><td className="p-4 opacity-50" colSpan={2}>Arquivo vazio</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
