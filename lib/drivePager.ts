const FOLDER = 'application/vnd.google-apps.folder'

export type DriveListItem = {
  id: string
  name: string
  mimeType: string
  size?: string
  parents?: string[]
  modifiedTime?: string
  webViewLink?: string
  webContentLink?: string
  thumbnailLink?: string
  iconLink?: string
  starred?: boolean
  trashed?: boolean
  shortcutDetails?: { targetId?: string, targetMimeType?: string }
}

export type DriveListPage = {
  files: DriveListItem[]
  nextPageToken?: string
  truncated?: boolean
}

const DEFAULT_FIELDS = 'nextPageToken,files(id,name,mimeType,size,parents,modifiedTime,starred,trashed,thumbnailLink,iconLink,webViewLink,webContentLink,shortcutDetails)'

export async function fetchDrivePage(opts: {
  token: string
  q: string
  pageSize?: number
  pageToken?: string
  orderBy?: string
  fields?: string
}): Promise<DriveListPage> {
  const pageSize = Math.min(Math.max(opts.pageSize || 200, 1), 1000)
  const params = new URLSearchParams({
    q: opts.q,
    fields: opts.fields || DEFAULT_FIELDS,
    pageSize: String(pageSize),
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  })
  if (opts.orderBy) params.set('orderBy', opts.orderBy)
  if (opts.pageToken) params.set('pageToken', opts.pageToken)
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
    headers: { Authorization: `Bearer ${opts.token}` },
  })
  const j = await r.json().catch(() => ({})) as { files?: DriveListItem[], nextPageToken?: string, error?: { message?: string } }
  if (!r.ok) throw new Error(j.error?.message || 'Falha ao listar o Drive')
  return { files: j.files || [], nextPageToken: j.nextPageToken }
}

export async function listDrivePages(opts: {
  token: string
  folderId: string
  foldersOnly?: boolean
  maxItems?: number
  pageSize?: number
  fields?: string
  orderBy?: string
}): Promise<DriveListPage> {
  const maxItems = opts.maxItems ?? 4000
  let q = `'${opts.folderId}' in parents and trashed=false`
  if (opts.foldersOnly) q += ` and mimeType='${FOLDER}'`
  const files: DriveListItem[] = []
  let pageToken: string | undefined
  let truncated = false
  do {
    const page = await fetchDrivePage({
      token: opts.token,
      q,
      pageSize: opts.pageSize || 300,
      pageToken,
      orderBy: opts.orderBy || 'folder,name',
      fields: opts.fields,
    })
    files.push(...page.files)
    pageToken = page.nextPageToken
    if (files.length >= maxItems) {
      truncated = Boolean(pageToken) || files.length > maxItems
      break
    }
  } while (pageToken)
  return { files: files.slice(0, maxItems), truncated }
}
