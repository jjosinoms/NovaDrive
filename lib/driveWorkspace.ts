import { createDemoFile, getDemoBody, isDemoFileId, setDemoBody } from './demoDrive'
import { createDriveTextFile, getDriveMediaText } from './driveDocs'
import { listDriveFolderEntries } from './driveOs'
import { mimeForFilename } from './codeLang'

const WORK_FILE = /\.(txt|md|markdown|csv|tsv|json|ya?ml|xml|html?|css|jsx?|mjs|cjs|tsx?|py|sql|log|env|ini|toml|svg)$/i
const SKIP = /\.(mp4|m4v|mov|webm|mkv|avi|mp3|wav|zip|rar|7z)$/i
const MAX_BYTES = 1_500_000
const MAX_FILES = 40

export type WorkspaceFile = {
  id: string
  name: string
  dir: boolean
  text?: string
}

export function isWorkspaceTextFile(name: string) {
  return WORK_FILE.test(name) && !SKIP.test(name)
}

export async function loadDriveWorkspace(token: string, folderId: string): Promise<WorkspaceFile[]> {
  const entries = await listDriveFolderEntries(token, folderId)
  const files = entries.filter(e => !e.dir && isWorkspaceTextFile(e.name)).slice(0, MAX_FILES)
  const out: WorkspaceFile[] = entries.filter(e => e.dir).map(e => ({ id: e.id, name: e.name, dir: true }))
  for (const file of files) {
    try {
      const text = isDemoFileId(file.id) || !token
        ? getDemoBody(file.id)
        : await getDriveMediaText(token, file.id)
      if (text.length > MAX_BYTES) continue
      out.push({ id: file.id, name: file.name, dir: false, text })
    } catch {
      out.push({ id: file.id, name: file.name, dir: false, text: '' })
    }
  }
  return out
}

export async function writeDriveFolderFile(opts: {
  token: string
  folderId: string
  name: string
  text: string
  existingId?: string
}) {
  const mime = mimeForFilename(opts.name) || 'text/plain'
  if (!opts.token || isDemoFileId(opts.folderId) || (opts.existingId && isDemoFileId(opts.existingId))) {
    if (opts.existingId && isDemoFileId(opts.existingId)) {
      setDemoBody(opts.existingId, opts.text)
      return opts.existingId
    }
    return createDemoFile(opts.name, mime, opts.folderId || 'root', opts.text).id
  }
  if (opts.existingId) {
    const r = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(opts.existingId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${opts.token}`, 'Content-Type': mime },
        body: opts.text,
      },
    )
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      throw new Error((j as { error?: { message?: string } })?.error?.message || 'Falha ao gravar no Drive')
    }
    return opts.existingId
  }
  const created = await createDriveTextFile(opts.token, opts.name, opts.folderId, opts.text, mime)
  return created.id
}

export async function syncWorkspaceWrites(opts: {
  token: string
  folderId: string
  known: { id: string, name: string }[]
  files: { name: string, text: string, size: number }[]
  skipNames?: string[]
}) {
  const skip = new Set(opts.skipNames || [])
  const byName = new Map(opts.known.map(f => [f.name, f.id]))
  let saved = 0
  for (const file of opts.files) {
    if (!file.name || skip.has(file.name) || file.name.startsWith('.')) continue
    if (!isWorkspaceTextFile(file.name)) continue
    await writeDriveFolderFile({
      token: opts.token,
      folderId: opts.folderId,
      name: file.name,
      text: file.text,
      existingId: byName.get(file.name),
    })
    saved += 1
  }
  return saved
}
