import { copyDemoFile, createDemoFile, getDemoBody, getDemoFile, isDemoFileId, patchDemo, setDemoBody } from './demoDrive'
import { decodeTextBytes } from './textDecode'

export const DOC_MIME = 'application/vnd.google-apps.document'
export const SHEET_MIME = 'application/vnd.google-apps.spreadsheet'
export const SLIDE_MIME = 'application/vnd.google-apps.presentation'
export const FOLDER_MIME = 'application/vnd.google-apps.folder'

export type DriveNativeKind = 'document' | 'spreadsheet'

export type DriveDocRef = {
  id: string
  name: string
  mimeType: string
  modifiedTime?: string
  webViewLink?: string
  webContentLink?: string
  parents?: string[]
  iconLink?: string
  thumbnailLink?: string
}

const FILE_FIELDS = 'id,name,mimeType,modifiedTime,webViewLink,webContentLink,parents,iconLink,thumbnailLink'

export function isGoogleDocument(mimeType: string) {
  return mimeType === DOC_MIME
}

export function isGoogleSpreadsheet(mimeType: string) {
  return mimeType === SHEET_MIME
}

export function isGoogleWorkspaceFile(mimeType: string) {
  return mimeType === DOC_MIME || mimeType === SHEET_MIME || mimeType === SLIDE_MIME
}

export function isVideoFile(file: { mimeType?: string, name?: string }) {
  const mime = file.mimeType || ''
  const name = file.name || ''
  return mime.startsWith('video/') || mime.includes('video') || /\.(mp4|m4v|mov|webm|mkv|avi|3gp|mts|m2ts|ogv)$/i.test(name)
}

export function isOfficeWord(mimeType: string, name = '') {
  const n = name.toLowerCase()
  return (
    mimeType.includes('word') ||
    mimeType.includes('msword') ||
    mimeType.includes('wordprocessingml') ||
    n.endsWith('.doc') ||
    n.endsWith('.docx') ||
    n.endsWith('.odt')
  )
}

export function isOfficeSheet(mimeType: string, name = '') {
  const n = name.toLowerCase()
  return (
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    mimeType.includes('spreadsheetml') ||
    n.endsWith('.xls') ||
    n.endsWith('.xlsx') ||
    n.endsWith('.ods') ||
    n.endsWith('.csv')
  )
}

export function officeTargetMime(file: { name: string, type?: string }): string | null {
  if (isOfficeWord(file.type || '', file.name)) return DOC_MIME
  if (isOfficeSheet(file.type || '', file.name)) return SHEET_MIME
  return null
}

export function defaultNativeName(kind: DriveNativeKind) {
  return kind === 'spreadsheet' ? 'Planilha sem título' : 'Documento sem título'
}

export function nativeMime(kind: DriveNativeKind) {
  return kind === 'spreadsheet' ? SHEET_MIME : DOC_MIME
}

export function drivePreviewUrl(id: string, mimeType: string) {
  if (mimeType === DOC_MIME) return `https://docs.google.com/document/d/${id}/preview`
  if (mimeType === SHEET_MIME) return `https://docs.google.com/spreadsheets/d/${id}/preview`
  if (mimeType === SLIDE_MIME) return `https://docs.google.com/presentation/d/${id}/preview`
  return `https://drive.google.com/file/d/${id}/preview`
}

export function driveEditUrl(id: string, mimeType: string, webViewLink?: string) {
  if (mimeType === DOC_MIME) return `https://docs.google.com/document/d/${id}/edit`
  if (mimeType === SHEET_MIME) return `https://docs.google.com/spreadsheets/d/${id}/edit`
  if (mimeType === SLIDE_MIME) return `https://docs.google.com/presentation/d/${id}/edit`
  return webViewLink || `https://drive.google.com/file/d/${id}/view`
}

function driveError(payload: any, status: number, fallback: string) {
  const message = payload?.error?.message || ''
  if (status === 401) return 'Sessão expirou, conecte novamente'
  return message || `${fallback} (${status})`
}

export async function createDriveNativeFile(
  token: string,
  name: string,
  mimeType: string,
  parentId: string,
): Promise<DriveDocRef> {
  if (!token || isDemoFileId(parentId)) {
    const body = mimeType === SHEET_MIME ? ',,\n' : '<p></p>'
    return createDemoFile(name, mimeType, parentId || 'root', body)
  }
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType,
      parents: [parentId],
    }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(driveError(j, r.status, 'Falha ao criar o arquivo'))
  return j as DriveDocRef
}

export async function copyDriveFile(
  token: string,
  fileId: string,
  parentId: string,
  name?: string,
): Promise<DriveDocRef> {
  if (!token || isDemoFileId(fileId) || isDemoFileId(parentId)) {
    const copied = copyDemoFile(fileId, parentId, name)
    if (!copied) throw new Error('Arquivo de demonstração não encontrado')
    return copied
  }
  const body: { parents: string[], name?: string } = { parents: [parentId] }
  if (name) body.name = name
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/copy?fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(driveError(j, r.status, 'Falha ao importar o arquivo'))
  return j as DriveDocRef
}

export type ImportableKind = 'all' | 'document' | 'spreadsheet'

function importMimeClause(kind: ImportableKind) {
  const docs = [
    `mimeType='${DOC_MIME}'`,
    "mimeType contains 'word'",
    "mimeType contains 'msword'",
    "mimeType contains 'wordprocessingml'",
  ].join(' or ')
  const sheets = [
    `mimeType='${SHEET_MIME}'`,
    "mimeType contains 'spreadsheet'",
    "mimeType contains 'excel'",
    "mimeType contains 'spreadsheetml'",
    "mimeType='text/csv'",
  ].join(' or ')
  if (kind === 'document') return `(${docs})`
  if (kind === 'spreadsheet') return `(${sheets})`
  return `((${docs}) or (${sheets}))`
}

function driveQueryEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

export function isPlainTextFile(mimeType: string, name = '') {
  const n = name.toLowerCase()
  return (
    mimeType === 'text/plain' ||
    mimeType === 'text/csv' ||
    mimeType === 'text/html' ||
    mimeType.startsWith('text/') ||
    n.endsWith('.txt') ||
    n.endsWith('.csv') ||
    n.endsWith('.md')
  )
}

export function isInAppEditable(mimeType: string, name = '') {
  return isGoogleDocument(mimeType) || isGoogleSpreadsheet(mimeType) || isPlainTextFile(mimeType, name)
}

export async function exportDriveText(token: string, fileId: string, exportMime: string): Promise<string> {
  if (isDemoFileId(fileId)) return getDemoBody(fileId)
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(exportMime)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (r.status === 401) throw new Error('Sessão expirou, conecte novamente')
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(driveError(j, r.status, 'Falha ao abrir o arquivo'))
  }
  return r.text()
}

export async function getDriveMediaText(token: string, fileId: string): Promise<string> {
  if (isDemoFileId(fileId)) return getDemoBody(fileId)
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (r.status === 401) throw new Error('Sessão expirou, conecte novamente')
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(driveError(j, r.status, 'Falha ao abrir o arquivo'))
  }
  return decodeTextBytes(await r.arrayBuffer())
}

export async function getDriveMediaBlob(
  token: string,
  fileId: string,
  onProgress?: (ratio: number, received: number, total: number) => void,
): Promise<Blob> {
  if (isDemoFileId(fileId)) {
    const item = getDemoFile(fileId)
    const blob = new Blob([getDemoBody(fileId)], { type: item?.mimeType || 'text/plain' })
    onProgress?.(1, blob.size, blob.size)
    return blob
  }
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (r.status === 401) throw new Error('Sessão expirou, conecte novamente')
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(driveError(j, r.status, 'Falha ao abrir o arquivo'))
  }
  const total = Number(r.headers.get('content-length') || 0)
  if (!onProgress || !r.body) {
    const blob = await r.blob()
    onProgress?.(1, blob.size, total || blob.size)
    return blob
  }
  const reader = r.body.getReader()
  const chunks: BlobPart[] = []
  let received = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    onProgress(total ? received / total : 0, received, total)
  }
  const type = r.headers.get('content-type') || undefined
  const blob = new Blob(chunks, type ? { type } : undefined)
  onProgress(1, blob.size, total || blob.size)
  return blob
}

export async function loadEditableText(token: string, file: { id: string, mimeType: string }): Promise<string> {
  if (isDemoFileId(file.id)) return getDemoBody(file.id)
  if (isGoogleDocument(file.mimeType)) return exportDriveText(token, file.id, 'text/plain')
  if (isGoogleSpreadsheet(file.mimeType)) return exportDriveText(token, file.id, 'text/csv')
  return getDriveMediaText(token, file.id)
}

export async function loadPreviewHtml(token: string, file: { id: string, mimeType: string }): Promise<string | null> {
  if (isDemoFileId(file.id)) return isGoogleDocument(file.mimeType) ? getDemoBody(file.id) : null
  if (isGoogleDocument(file.mimeType)) return exportDriveText(token, file.id, 'text/html')
  return null
}

function colLetters(index: number) {
  let n = index + 1
  let s = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    s = String.fromCharCode(65 + rem) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      quoted = true
      continue
    }
    if (ch === ',') {
      row.push(cell)
      cell = ''
      continue
    }
    if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r, i) => i < rows.length - 1 || r.some(c => c !== ''))
}

export function toCsv(rows: string[][]): string {
  return rows.map(row => row.map(cell => {
    const v = cell ?? ''
    if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`
    return v
  }).join(',')).join('\n')
}

export function normalizeGrid(rows: string[][], minRows = 12, minCols = 8): string[][] {
  const cols = Math.max(minCols, ...rows.map(r => r.length), 1)
  const out = rows.map(r => {
    const next = r.slice(0, cols)
    while (next.length < cols) next.push('')
    return next
  })
  while (out.length < minRows) out.push(Array.from({ length: cols }, () => ''))
  return out
}

function trimGrid(rows: string[][]): string[][] {
  let maxR = rows.length - 1
  let maxC = 0
  rows.forEach((r, i) => {
    r.forEach((c, j) => {
      if ((c || '').trim()) {
        maxR = Math.max(maxR, i)
        maxC = Math.max(maxC, j)
      }
    })
  })
  if (maxR < 0) return [['']]
  return rows.slice(0, maxR + 1).map(r => {
    const next = r.slice(0, maxC + 1)
    while (next.length < maxC + 1) next.push('')
    return next
  })
}

async function firstSheetTitle(token: string, fileId: string): Promise<string | null> {
  const r = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(fileId)}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!r.ok) return null
  const j = await r.json().catch(() => ({}))
  return j.sheets?.[0]?.properties?.title || null
}

async function saveSheetViaApi(token: string, fileId: string, rows: string[][]): Promise<boolean> {
  const title = await firstSheetTitle(token, fileId)
  if (!title) return false
  const grid = normalizeGrid(rows, Math.max(rows.length, 1), Math.max(rows[0]?.length || 1, 1))
  const range = `'${title.replace(/'/g, "''")}'!A1:${colLetters(grid[0].length - 1)}${grid.length}`
  const r = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(fileId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ range, majorDimension: 'ROWS', values: grid }),
    },
  )
  return r.ok
}

async function saveDocViaApi(token: string, fileId: string, text: string): Promise<boolean> {
  const doc = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}?fields=body.content(endIndex)`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!doc.ok) return false
  const j = await doc.json().catch(() => ({}))
  const content = j.body?.content || []
  const endIndex = content[content.length - 1]?.endIndex || 2
  const requests: object[] = []
  if (endIndex > 2) {
    requests.push({ deleteContentRange: { range: { startIndex: 1, endIndex: endIndex - 1 } } })
  }
  if (text) requests.push({ insertText: { location: { index: 1 }, text } })
  if (!requests.length) return true
  const r = await fetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(fileId)}:batchUpdate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests }),
  })
  return r.ok
}

async function updateMediaText(token: string, fileId: string, content: string, mimeType: string): Promise<boolean> {
  const r = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': mimeType || 'text/plain' },
      body: content,
    },
  )
  return r.ok
}

export async function createConvertedNative(
  token: string,
  name: string,
  parentId: string,
  targetMime: string,
  content: string,
  sourceMime: string,
): Promise<DriveDocRef> {
  if (!token || isDemoFileId(parentId)) {
    return createDemoFile(name, targetMime, parentId || 'root', content)
  }
  const meta = JSON.stringify({ name, mimeType: targetMime, parents: [parentId] })
  const boundary = '-------visualxpdrive'
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${meta}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${sourceMime}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`
  const r = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(driveError(j, r.status, 'Falha ao salvar o arquivo'))
  return j as DriveDocRef
}

export async function createDriveTextFile(
  token: string,
  name: string,
  parentId: string,
  content: string,
  mimeType = 'text/plain',
): Promise<DriveDocRef> {
  return createConvertedNative(token, name, parentId, mimeType, content, mimeType)
}

export async function replaceNativeFile(
  token: string,
  existing: { id: string, name: string, mimeType: string, parents?: string[] },
  content: string,
  sourceMime: string,
): Promise<DriveDocRef> {
  let parent = existing.parents?.[0]
  if (!parent) {
    const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}?fields=parents`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const mj = await meta.json().catch(() => ({}))
    parent = mj.parents?.[0] || 'root'
  }
  const created = await createConvertedNative(token, existing.name, parent || 'root', existing.mimeType, content, sourceMime)
  await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  })
  return created
}

export async function saveEditableFile(
  token: string,
  file: { id: string, name: string, mimeType: string, parents?: string[] },
  text: string,
): Promise<{ file: DriveDocRef, replaced: boolean }> {
  if (isDemoFileId(file.id)) {
    setDemoBody(file.id, text)
    patchDemo(file.id, { name: file.name })
    return { file: { ...file, mimeType: file.mimeType }, replaced: false }
  }
  if (isGoogleSpreadsheet(file.mimeType)) {
    const rows = trimGrid(normalizeGrid(parseCsv(text), 1, 1))
    if (await saveSheetViaApi(token, file.id, rows)) {
      return { file: { ...file, mimeType: file.mimeType }, replaced: false }
    }
    throw new Error('Não foi possível salvar a planilha no Drive. Tente de novo ou abra no Google.')
  }
  if (isGoogleDocument(file.mimeType)) {
    const isHtml = /<[a-z][\s\S]*>/i.test(text)
    if (isHtml) {
      const wrapped = /<html/i.test(text) ? text : `<!doctype html><html><head><meta charset="utf-8"></head><body>${text}</body></html>`
      try {
        const next = await replaceNativeFile(token, file, wrapped, 'text/html')
        return { file: next, replaced: true }
      } catch {
        /* cai no texto puro */
      }
    }
    const plain = isHtml ? text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : text
    if (await saveDocViaApi(token, file.id, plain)) {
      return { file: { ...file, mimeType: file.mimeType }, replaced: false }
    }
    throw new Error('Não foi possível salvar o documento no Drive. Tente de novo ou abra no Google.')
  }
  const ok = await updateMediaText(token, file.id, text, file.mimeType.startsWith('text/') ? file.mimeType : 'text/plain')
  if (!ok) throw new Error('Não foi possível salvar o arquivo de texto')
  return { file: { ...file, mimeType: file.mimeType }, replaced: false }
}

export async function listImportableDriveFiles(
  token: string,
  queryText: string,
  kind: ImportableKind,
): Promise<DriveDocRef[]> {
  const qText = queryText.trim()
  let q = `${importMimeClause(kind)} and trashed=false`
  if (qText) {
    const s = driveQueryEscape(qText)
    q += ` and (name contains '${s}' or fullText contains '${s}')`
  }
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(${FILE_FIELDS})&pageSize=50&orderBy=${encodeURIComponent('modifiedTime desc')}`
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(driveError(j, r.status, 'Falha ao listar documentos do Drive'))
  return (j.files || []) as DriveDocRef[]
}
