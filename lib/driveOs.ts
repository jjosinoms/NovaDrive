import { isDemoFileId, listDemo, patchDemo } from './demoDrive'
import { listChildren } from './driveTools'

export type DriveFolderEntry = { id: string, name: string, dir: boolean, size?: number }

export async function listDriveFolderEntries(token: string, folderId: string): Promise<DriveFolderEntry[]> {
  if (!token || isDemoFileId(folderId)) {
    return listDemo(folderId).map(f => ({
      id: f.id,
      name: f.name,
      dir: (f.mimeType || '').endsWith('folder'),
      size: Number(f.size || 0) || 0,
    }))
  }
  const kids = await listChildren(token, folderId)
  return kids.map(f => ({
    id: f.id,
    name: f.name,
    dir: (f.mimeType || '').endsWith('folder'),
    size: Number(f.size || 0) || 0,
  }))
}

export async function renameDriveFile(token: string, fileId: string, name: string) {
  const next = name.trim()
  if (!next) throw new Error('Nome vazio')
  if (!token || isDemoFileId(fileId)) {
    patchDemo(fileId, { name: next })
    return
  }
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: next }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: { message?: string } })?.error?.message || 'Não foi possível renomear no Drive')
}

export async function applyDriveRenames(
  token: string,
  folderId: string,
  pairs: { from: string, to: string }[],
) {
  let entries = await listDriveFolderEntries(token, folderId)
  let done = 0
  for (const pair of pairs) {
    const from = pair.from
    const to = pair.to
    if (!from || !to || from === to) continue
    const hit = entries.find(e => !e.dir && e.name === from)
    if (!hit) throw new Error(`Não achei “${from}” na pasta do Drive`)
    if (entries.some(e => e.name === to && e.id !== hit.id)) {
      throw new Error(`Já existe “${to}” nesta pasta`)
    }
    await renameDriveFile(token, hit.id, to)
    entries = entries.map(e => e.id === hit.id ? { ...e, name: to } : e)
    done += 1
  }
  return done
}

export function planNumberedRenames(fileNames: string[], skipName = '') {
  const arquivos = fileNames.filter(name => name && name !== skipName).sort()
  const pairs: { from: string, to: string }[] = []
  arquivos.forEach((nomeAntigo, indice) => {
    const partes = nomeAntigo.split(' - ')
    if (partes[0] && /^\d+$/.test(partes[0])) return
    pairs.push({ from: nomeAntigo, to: `${indice} - ${nomeAntigo}` })
  })
  return pairs
}
