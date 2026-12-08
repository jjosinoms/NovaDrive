import { isJsFile, isPyFile } from './codeLang'
import { getDemoBody, getDemoFile, isDemoFileId, listDemo } from './demoDrive'
import { getDriveMediaBlob, loadEditableText, type DriveDocRef } from './driveDocs'
import { listChildren } from './driveTools'
import { baseName, normPath, parseJsImports, parsePyImports, type ProjectFile } from './codeRun'

const FOLDER = 'application/vnd.google-apps.folder'
const MARKERS = /^(package\.json|requirements\.txt|pyproject\.toml|setup\.py|pipfile|tsconfig\.json)$/i
const NESTED = /^(src|lib|app|js|ts|py|python|scripts|utils|helpers|modules|pkg|source|backend|frontend|tests?)$/i
const PROJECT_FILE = /\.(jsx?|mjs|cjs|tsx?|py|json)$/i
export const SITE_FILE = /\.(html?|xhtml|css|jsx?|mjs|cjs|json|svg|txt|xml|ico|png|jpe?g|gif|webp|avif|woff2?|ttf|map)$/i
export const SITE_BINARY = /\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf)$/i
const MAX_FILES = 80
const MAX_DEPTH = 3
const MAX_UP = 4

type DriveKid = { id: string, name: string, mimeType: string, parents?: string[] }

async function driveMeta(token: string, id: string): Promise<DriveKid | null> {
  if (!id || id === 'root') return { id: 'root', name: 'Meu Drive', mimeType: FOLDER }
  if (!token || isDemoFileId(id)) {
    const demo = getDemoFile(id)
    return demo ? { id: demo.id, name: demo.name, mimeType: demo.mimeType, parents: demo.parents } : null
  }
  const r = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,parents&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return null
  return j as DriveKid
}

async function kids(token: string, folderId: string): Promise<DriveKid[]> {
  if (!token || isDemoFileId(folderId)) {
    return listDemo(folderId).map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents }))
  }
  return listChildren(token, folderId)
}

function isFolder(item: DriveKid) {
  return (item.mimeType || '').endsWith('folder')
}

export type WalkedFile = {
  id: string
  name: string
  path: string
  mimeType: string
}

export async function walkDriveProject(opts: {
  token: string
  startFolderId: string
  startFolderName?: string
  accept?: (name: string) => boolean
}): Promise<{ rootName: string, rootId: string, files: WalkedFile[] }> {
  const accept = opts.accept || ((name: string) => PROJECT_FILE.test(name))
  const startId = opts.startFolderId || 'root'
  let cursor = startId
  let rootId = startId
  let rootName = opts.startFolderName || 'Projeto'
  const seenFolders = new Set<string>()

  const startMeta = await driveMeta(opts.token, startId)
  if (startMeta?.name) rootName = startMeta.name
  if (startMeta?.name && NESTED.test(startMeta.name) && startMeta.parents?.[0]) {
    cursor = startMeta.parents[0]
    rootId = cursor
    const parent = await driveMeta(opts.token, cursor)
    if (parent?.name) rootName = parent.name
  }

  for (let i = 0; i < MAX_UP && cursor; i++) {
    if (seenFolders.has(cursor)) break
    seenFolders.add(cursor)
    const meta = await driveMeta(opts.token, cursor)
    const children = await kids(opts.token, cursor).catch(() => [] as DriveKid[])
    if (children.some(c => MARKERS.test(c.name))) {
      rootId = cursor
      rootName = meta?.name || rootName
      break
    }
    const parentId = meta?.parents?.[0]
    if (!parentId || parentId === cursor) break
    if (parentId === 'root' && !children.some(c => MARKERS.test(c.name))) break
    cursor = parentId
  }

  const files: WalkedFile[] = []
  const queued: { id: string, prefix: string, depth: number }[] = [{ id: rootId, prefix: '', depth: 0 }]
  const walked = new Set<string>()

  while (queued.length && files.length < MAX_FILES) {
    const next = queued.shift()!
    if (walked.has(next.id)) continue
    walked.add(next.id)
    const children = await kids(opts.token, next.id).catch(() => [] as DriveKid[])
    for (const child of children) {
      if (isFolder(child)) {
        if (next.depth < MAX_DEPTH) queued.push({ id: child.id, prefix: next.prefix + child.name + '/', depth: next.depth + 1 })
        continue
      }
      if (!accept(child.name)) continue
      files.push({
        id: child.id,
        name: child.name,
        path: normPath(next.prefix + child.name),
        mimeType: child.mimeType,
      })
      if (files.length >= MAX_FILES) break
    }
  }

  return { rootName, rootId, files }
}

export async function collectDriveProject(opts: {
  token: string
  startFolderId: string
  startFolderName?: string
  main: { id?: string, name: string, text: string }
  extras?: { id?: string, name: string, text: string }[]
}): Promise<{ rootName: string, files: ProjectFile[], note: string }> {
  const walked = await walkDriveProject({
    token: opts.token,
    startFolderId: opts.startFolderId,
    startFolderName: opts.startFolderName,
  })
  const files: ProjectFile[] = walked.files.map(f => ({ ...f, text: '' }))
  const rootName = walked.rootName

  const byId = new Map(files.map(f => [f.id, f]))
  const addExtra = (item: { id?: string, name: string, text: string }) => {
    if (item.id && byId.has(item.id)) {
      const hit = byId.get(item.id)!
      hit.text = item.text
      return
    }
    const sameName = files.find(f => !f.text && f.name === item.name)
    if (sameName) {
      sameName.text = item.text
      if (item.id) sameName.id = item.id
      return
    }
    const path = files.some(f => f.path === item.name) ? `_abertos/${item.name}` : item.name
    const extra: ProjectFile = { id: item.id, name: item.name, path, text: item.text }
    files.push(extra)
    if (item.id) byId.set(item.id, extra)
  }

  addExtra(opts.main)
  for (const extra of opts.extras || []) addExtra(extra)

  const needLoad = files.filter(f => !f.text && f.id)
  await Promise.all(needLoad.map(async f => {
    try {
      if (isDemoFileId(f.id)) f.text = getDemoBody(f.id!)
      else if (opts.token) f.text = await loadEditableText(opts.token, f as DriveDocRef)
    } catch {
      f.text = ''
    }
  }))

  const usable = files.filter(f => f.text != null)
  const main = usable.find(f => f.id && f.id === opts.main.id) || usable.find(f => f.name === opts.main.name) || usable[0]
  if (main) main.text = opts.main.text

  const imports = isPyFile(opts.main.name)
    ? parsePyImports(opts.main.text)
    : isJsFile(opts.main.name)
      ? parseJsImports(opts.main.text)
      : []
  const linked = imports.filter(name => usable.some(f => f.name === `${name}.py` || f.name === `${name}.js` || f.name.startsWith(`${name}.`) || baseName(f.path).replace(/\.[^.]+$/, '') === name))
  const folders = Array.from(new Set(usable.map(f => f.path.includes('/') ? f.path.split('/')[0] : '.')))
  const note = folders.length > 1
    ? `Projeto “${rootName}” · ${usable.length} arquivos em pastas diferentes (${folders.filter(f => f !== '.').join(', ')})`
    : `Projeto “${rootName}” · ${usable.length} arquivo${usable.length === 1 ? '' : 's'}`
  const extra = linked.length ? ` · liga ${linked.join(', ')}` : ''

  return { rootName, files: usable, note: note + extra }
}

export type SiteAsset = {
  path: string
  type: string
  text?: string
  buffer?: ArrayBuffer
}

function mimeForSite(name: string, fallback = '') {
  const n = name.toLowerCase()
  if (n.endsWith('.html') || n.endsWith('.htm') || n.endsWith('.xhtml')) return 'text/html; charset=utf-8'
  if (n.endsWith('.css')) return 'text/css; charset=utf-8'
  if (n.endsWith('.js') || n.endsWith('.mjs') || n.endsWith('.cjs')) return 'text/javascript; charset=utf-8'
  if (n.endsWith('.json')) return 'application/json; charset=utf-8'
  if (n.endsWith('.svg')) return 'image/svg+xml'
  if (n.endsWith('.png')) return 'image/png'
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg'
  if (n.endsWith('.gif')) return 'image/gif'
  if (n.endsWith('.webp')) return 'image/webp'
  if (n.endsWith('.avif')) return 'image/avif'
  if (n.endsWith('.ico')) return 'image/x-icon'
  if (n.endsWith('.woff2')) return 'font/woff2'
  if (n.endsWith('.woff')) return 'font/woff'
  if (n.endsWith('.txt')) return 'text/plain; charset=utf-8'
  return fallback || 'application/octet-stream'
}

export function pickSiteEntry(files: { path: string }[], preferred?: string) {
  const paths = files.map(f => f.path)
  if (preferred && paths.includes(preferred)) return preferred
  const preferredName = preferred ? preferred.split('/').pop() : ''
  if (preferredName) {
    const hit = paths.find(p => p.split('/').pop() === preferredName && /\.html?$/i.test(p))
    if (hit) return hit
  }
  return paths.find(p => /(^|\/)index\.html?$/i.test(p))
    || paths.find(p => /\.html?$/i.test(p))
    || ''
}

export function looksLikeHttpServer(name: string, text: string) {
  const src = text || ''
  if (/\.py$/i.test(name)) {
    return /Flask\(|FastAPI\(|BaseHTTPRequestHandler|http\.server|uvicorn|django/i.test(src)
  }
  if (/\.(jsx?|mjs|cjs)$/i.test(name)) {
    return /createServer\(|app\.listen\(|express\(|http\.Server|next\s*\(/i.test(src)
  }
  return false
}

export async function collectDriveSite(opts: {
  token: string
  startFolderId: string
  startFolderName?: string
  extras?: { id?: string, name: string, text: string }[]
}): Promise<{ rootName: string, files: SiteAsset[], note: string }> {
  const walked = await walkDriveProject({
    token: opts.token,
    startFolderId: opts.startFolderId,
    startFolderName: opts.startFolderName,
    accept: name => SITE_FILE.test(name),
  })
  const items = walked.files.slice()
  for (const extra of opts.extras || []) {
    if (extra.id && items.some(f => f.id === extra.id)) continue
    if (!SITE_FILE.test(extra.name) || SITE_BINARY.test(extra.name)) continue
    items.push({
      id: extra.id || extra.name,
      name: extra.name,
      path: items.some(f => f.path === extra.name) ? extra.name : extra.name,
      mimeType: mimeForSite(extra.name),
    })
  }

  const files: SiteAsset[] = []
  await Promise.all(items.map(async item => {
    const extra = (opts.extras || []).find(e => (e.id && e.id === item.id) || e.name === item.name)
    const type = mimeForSite(item.name, item.mimeType)
    if (SITE_BINARY.test(item.name)) {
      try {
        if (!item.id) return
        const blob = await getDriveMediaBlob(opts.token, item.id)
        if (blob.size > 1_500_000) return
        files.push({ path: item.path, type, buffer: await blob.arrayBuffer() })
      } catch { /* skip */ }
      return
    }
    let text = extra?.text
    if (text == null) {
      try {
        if (isDemoFileId(item.id)) text = getDemoBody(item.id)
        else if (opts.token) text = await loadEditableText(opts.token, item as DriveDocRef)
        else text = ''
      } catch {
        text = ''
      }
    }
    files.push({ path: item.path, type, text: text || '' })
  }))

  const folders = Array.from(new Set(files.map(f => f.path.includes('/') ? f.path.split('/')[0] : '.')))
  const note = folders.length > 1
    ? `Servidor “${walked.rootName}” · ${files.length} arquivos em ${folders.filter(f => f !== '.').join(', ')}`
    : `Servidor “${walked.rootName}” · ${files.length} arquivo${files.length === 1 ? '' : 's'}`
  return { rootName: walked.rootName, files, note }
}
