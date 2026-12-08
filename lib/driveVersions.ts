export type DriveRevision = {
  id: string
  modifiedTime?: string
  keepForever?: boolean
  originalFilename?: string
  size?: string
  lastModifyingUser?: { displayName?: string, emailAddress?: string }
}

export async function listFileRevisions(token: string, fileId: string): Promise<DriveRevision[]> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/revisions?fields=revisions(id,modifiedTime,keepForever,originalFilename,size,lastModifyingUser)&pageSize=25`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Não foi possível listar versões')
  return (j.revisions || []) as DriveRevision[]
}

export async function restoreRevision(token: string, fileId: string, revisionId: string, mimeType: string): Promise<void> {
  const media = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/revisions/${encodeURIComponent(revisionId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!media.ok) {
    const j = await media.json().catch(() => ({}))
    throw new Error(j?.error?.message || 'Não foi possível baixar essa versão (Docs nativos restauram no Google).')
  }
  const blob = await media.blob()
  const r = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': mimeType || blob.type || 'application/octet-stream',
      },
      body: blob,
    },
  )
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j?.error?.message || 'Não foi possível restaurar a versão')
  }
}

export async function resolveShortcut(
  token: string,
  fileId: string,
): Promise<{ id: string, name: string, mimeType: string, webViewLink?: string, parents?: string[] } | null> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,shortcutDetails,webViewLink,parents&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return null
  const targetId = j.shortcutDetails?.targetId
  if (!targetId) return j
  const t = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetId)}?fields=id,name,mimeType,webViewLink,parents&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!t.ok) return j
  return t.json()
}

export async function listSharedDrives(token: string): Promise<{ id: string, name: string }[]> {
  const r = await fetch(
    'https://www.googleapis.com/drive/v3/drives?pageSize=20&fields=drives(id,name)',
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return []
  return (j.drives || []) as { id: string, name: string }[]
}
