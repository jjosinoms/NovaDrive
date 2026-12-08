export async function getDriveMediaBlob(token: string, fileId: string): Promise<Blob> {
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (r.status === 401) throw new Error('Sessão expirou, conecte novamente')
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j?.error?.message || `Falha ao baixar o arquivo (${r.status})`)
  }
  return r.blob()
}

export async function patchDriveFile(token: string, fileId: string, body: Record<string, unknown>) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Falha ao atualizar o arquivo')
  return j as { id: string, name: string }
}

export async function trashDriveFile(token: string, fileId: string) {
  return patchDriveFile(token, fileId, { trashed: true })
}

export async function fetchQuota(token: string) {
  const r = await fetch('https://www.googleapis.com/drive/v3/about?fields=user,storageQuota', {
    headers: { Authorization: `Bearer ${token}` },
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Falha ao ler a cota')
  return {
    email: j.user?.emailAddress as string | undefined,
    usage: Number(j.storageQuota?.usage || 0),
    limit: Number(j.storageQuota?.limit || 0),
  }
}
