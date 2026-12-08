const CHUNK = 8 * 256 * 1024

export type UploadBytes = { sent: number, total: number }

export async function resumableUpload(
  token: string,
  file: File,
  metadata: { name: string, parents?: string[], mimeType?: string },
  onProgress?: (p: UploadBytes) => void,
): Promise<{ id: string, name: string }> {
  const start = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': file.type || 'application/octet-stream',
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify({
      name: metadata.name,
      parents: metadata.parents,
      mimeType: metadata.mimeType || file.type || undefined,
    }),
  })
  if (!start.ok) {
    const j = await start.json().catch(() => ({}))
    throw new Error(j?.error?.message || `Falha ao iniciar upload (${start.status})`)
  }
  const location = start.headers.get('Location')
  if (!location) throw new Error('Drive não devolveu URL resumable')

  let offset = 0
  while (offset < file.size) {
    const end = Math.min(offset + CHUNK, file.size)
    const chunk = file.slice(offset, end)
    const r = await fetch(location, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'Content-Range': `bytes ${offset}-${end - 1}/${file.size}`,
      },
      body: chunk,
    })
    if (r.status === 200 || r.status === 201) {
      onProgress?.({ sent: file.size, total: file.size })
      return r.json()
    }
    if (r.status === 308) {
      const range = r.headers.get('Range')
      if (range) {
        const last = parseInt(range.split('-').pop() || '', 10)
        offset = Number.isFinite(last) ? last + 1 : end
      } else {
        offset = end
      }
      onProgress?.({ sent: offset, total: file.size })
      continue
    }
    const errText = await r.text().catch(() => '')
    throw new Error(`Upload falhou (${r.status}) ${errText}`.trim())
  }
  throw new Error('Upload incompleto')
}

export async function createDriveFolder(token: string, name: string, parentId: string): Promise<string> {
  const r = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j?.error?.message || 'Falha ao criar pasta')
  return j.id as string
}

export async function ensureFolderPath(
  token: string,
  rootId: string,
  parts: string[],
  cache: Map<string, string>,
): Promise<string> {
  let current = rootId
  let acc = ''
  for (const part of parts) {
    if (!part) continue
    acc = acc ? `${acc}/${part}` : part
    const hit = cache.get(acc)
    if (hit) {
      current = hit
      continue
    }
    const id = await createDriveFolder(token, part, current)
    cache.set(acc, id)
    current = id
  }
  return current
}

export async function moveDriveFiles(
  token: string,
  fileIds: string[],
  destFolderId: string,
  known: { id: string, parents?: string[] }[],
): Promise<void> {
  for (const id of fileIds) {
    if (id === destFolderId) continue
    const knownFile = known.find(f => f.id === id)
    let remove = knownFile?.parents?.[0]
    if (!remove) {
      const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=parents`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const mj = await meta.json()
      remove = mj.parents?.[0]
    }
    if (remove === destFolderId) continue
    const params = new URLSearchParams({ addParents: destFolderId, fields: 'id,parents' })
    if (remove) params.set('removeParents', remove)
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?${params.toString()}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      throw new Error(j?.error?.message || `Não foi possível mover o arquivo`)
    }
  }
}

export { shareAnyoneWithLink } from './driveShare'

export function relativeDir(file: File) {
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || ''
  if (!path || !path.includes('/')) return []
  return path.split('/').slice(0, -1).filter(Boolean)
}
