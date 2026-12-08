export type DrivePermission = {
  id: string
  type?: string
  role?: string
  emailAddress?: string
  displayName?: string
  allowFileDiscovery?: boolean
}

export async function listFilePermissions(token: string, fileId: string): Promise<DrivePermission[]> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?fields=permissions(id,type,role,emailAddress,displayName,allowFileDiscovery)&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Não foi possível listar permissões')
  return (j.permissions || []) as DrivePermission[]
}

export async function updatePermissionRole(
  token: string,
  fileId: string,
  permissionId: string,
  role: 'reader' | 'commenter' | 'writer',
): Promise<void> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions/${encodeURIComponent(permissionId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    },
  )
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j?.error?.message || 'Não foi possível atualizar a permissão')
  }
}

export async function shareAnyoneWithLink(
  token: string,
  fileId: string,
  role: 'reader' | 'commenter' | 'writer' = 'reader',
): Promise<string> {
  const perm = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'anyone', role }),
    },
  )
  if (perm.ok) return getFileLink(token, fileId)
  const j = await perm.json().catch(() => ({}))
  const already = /already|exists|duplicate|already exists/i.test(j?.error?.message || '')
  if (perm.status === 400 || perm.status === 409 || already) {
    const list = await listFilePermissions(token, fileId)
    const anyone = list.find(p => p.type === 'anyone')
    if (anyone) {
      if (anyone.role !== role) await updatePermissionRole(token, fileId, anyone.id, role)
      return getFileLink(token, fileId)
    }
  }
  throw new Error(j?.error?.message || 'Não foi possível criar o link')
}

export async function shareWithEmail(
  token: string,
  fileId: string,
  email: string,
  role: 'reader' | 'commenter' | 'writer' = 'reader',
  notify = true,
): Promise<void> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?sendNotificationEmail=${notify ? 'true' : 'false'}&supportsAllDrives=true`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'user', role, emailAddress: email.trim() }),
    },
  )
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j?.error?.message || 'Não foi possível compartilhar com este e-mail')
  }
}

export async function copyTextToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    throw new Error('Não foi possível copiar. Permita a área de transferência neste site.')
  }
}

export async function revokePermission(token: string, fileId: string, permissionId: string): Promise<void> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions/${encodeURIComponent(permissionId)}?supportsAllDrives=true`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
  )
  if (!r.ok && r.status !== 404) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j?.error?.message || 'Não foi possível remover a permissão')
  }
}

export async function getFileLink(token: string, fileId: string): Promise<string> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=webViewLink,webContentLink&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.webViewLink) throw new Error(j?.error?.message || 'Drive não devolveu o link')
  return j.webViewLink as string
}

export function permissionLabel(p: DrivePermission) {
  if (p.type === 'anyone') return 'Qualquer pessoa com o link'
  return p.emailAddress || p.displayName || p.id
}

export function roleLabel(role?: string) {
  if (role === 'owner') return 'Proprietário'
  if (role === 'writer') return 'Editor'
  if (role === 'commenter') return 'Comentarista'
  if (role === 'reader') return 'Leitor'
  return role || ''
}
