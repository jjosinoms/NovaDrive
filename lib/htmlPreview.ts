import { getDriveMediaBlob, getDriveMediaText } from './driveDocs'
import { listChildren } from './driveTools'

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i
const BOOTSTRAP_CSS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css'
const BOOTSTRAP_JS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js'
const MAX_REMOTE = 1_500_000

export function prepareHtmlDocument(source: string) {
  let html = source.replace(/^\uFEFF/, '').trim()
  if (!html) {
    html = '<p></p>'
  }
  const hasHtml = /<html[\s>]/i.test(html)
  const hasBody = /<body[\s>]/i.test(html)
  if (!hasHtml) {
    const inner = hasBody ? html : `<body>${html}</body>`
    html = `<!doctype html><html lang="pt-BR"><head></head>${inner}</html>`
  }
  if (!/<meta[^>]+charset=/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1><meta charset="utf-8">')
  }
  if (!/<meta[^>]+viewport/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1><meta name="viewport" content="width=device-width, initial-scale=1">')
  }
  return html
}

export function starterHtml(title = 'Página'): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { font-family: Tahoma, Geneva, sans-serif; margin: 2rem; line-height: 1.45; color: #222; }
    h1 { font-size: 1.6rem; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p>Edite este HTML. A prévia ao lado atualiza sozinha.</p>
</body>
</html>
`
}

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : ''
}

function isRelativeAsset(url: string) {
  if (!url) return false
  if (/^(https?:|data:|blob:|mailto:|javascript:|#|\/\/)/i.test(url)) return false
  return true
}

function fileNameOf(url: string) {
  return decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || '').trim()
}

function isHttpUrl(url: string) {
  return /^(https?:)?\/\//i.test(url)
}

function absoluteHttp(url: string) {
  if (url.startsWith('//')) return `https:${url}`
  return url
}

function isBareCdnHome(url: string) {
  try {
    const u = new URL(absoluteHttp(url))
    const host = u.hostname.replace(/^www\./, '')
    const path = (u.pathname || '/').replace(/\/+$/, '') || '/'
    if (path !== '/') return false
    return (
      host === 'jsdelivr.net' ||
      host === 'cdn.jsdelivr.net' ||
      host === 'unpkg.com' ||
      host === 'cdnjs.cloudflare.com' ||
      host === 'stackpath.bootstrapcdn.com' ||
      host === 'maxcdn.bootstrapcdn.com'
    )
  } catch {
    return false
  }
}

export function resolvePreviewAssetUrl(url: string, kind: 'css' | 'js') {
  const trimmed = (url || '').trim()
  if (!trimmed) return trimmed
  if (isBareCdnHome(trimmed)) return kind === 'css' ? BOOTSTRAP_CSS : BOOTSTRAP_JS
  return absoluteHttp(trimmed)
}

async function fetchText(url: string) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : 0
  try {
    const r = await fetch(url, {
      signal: ctrl?.signal,
      mode: 'cors',
    })
    if (!r.ok) return null
    const text = await r.text()
    if (text.length > MAX_REMOTE) return null
    if (/<html[\s>]/i.test(text) && /<body[\s>]/i.test(text)) return null
    return text
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function inlineRemoteAssets(html: string) {
  let out = html
  const links = Array.from(out.matchAll(/<link\b[^>]*>/gi))
  for (const match of links) {
    const tag = match[0]
    if (!/\bstylesheet\b/i.test(tag)) continue
    const href = attr(tag, 'href')
    if (!href || (!isHttpUrl(href) && !isBareCdnHome(href))) continue
    const url = resolvePreviewAssetUrl(href, 'css')
    const css = await fetchText(url)
    if (css != null) out = out.replace(tag, `<style data-preview-cdn="${url}">\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`)
    else if (url !== href) out = out.replace(href, url)
  }
  const scripts = Array.from(out.matchAll(/<script\b[^>]*src=['"][^'"]+['"][^>]*>\s*<\/script>/gi))
  for (const match of scripts) {
    const tag = match[0]
    const src = attr(tag, 'src')
    if (!src || (!isHttpUrl(src) && !isBareCdnHome(src))) continue
    const url = resolvePreviewAssetUrl(src, 'js')
    const js = await fetchText(url)
    if (js != null) out = out.replace(tag, `<script data-preview-cdn="${url}">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`)
    else if (url !== src) out = out.replace(src, url)
  }
  return out
}

async function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function enrichHtmlPreview(
  source: string,
  opts: { token?: string, folderId?: string },
): Promise<string> {
  let html = await inlineRemoteAssets(prepareHtmlDocument(source))
  if (!opts.token || !opts.folderId || opts.folderId === 'starred' || opts.folderId === 'recent' || opts.folderId === 'trash') {
    return html
  }
  try {
    const kids = await listChildren(opts.token, opts.folderId)
    const byName = new Map(kids.filter(k => !k.mimeType.endsWith('folder')).map(k => [k.name.toLowerCase(), k]))

    const replaceCss = async (url: string) => {
      if (!isRelativeAsset(url)) return null
      const file = byName.get(fileNameOf(url).toLowerCase())
      if (!file) return null
      return getDriveMediaText(opts.token!, file.id)
    }

    const replaceBinary = async (url: string) => {
      if (!isRelativeAsset(url)) return null
      const file = byName.get(fileNameOf(url).toLowerCase())
      if (!file) return null
      return blobToDataUrl(await getDriveMediaBlob(opts.token!, file.id))
    }

    const links = Array.from(html.matchAll(/<link\b[^>]*>/gi))
    for (const match of links) {
      const tag = match[0]
      if (!/\bstylesheet\b/i.test(tag)) continue
      const css = await replaceCss(attr(tag, 'href'))
      if (css != null) html = html.replace(tag, `<style>\n${css}\n</style>`)
    }

    const scripts = Array.from(html.matchAll(/<script\b[^>]*src=['"][^'"]+['"][^>]*>\s*<\/script>/gi))
    for (const match of scripts) {
      const tag = match[0]
      const src = attr(tag, 'src')
      const file = byName.get(fileNameOf(src).toLowerCase())
      if (!file || !isRelativeAsset(src)) continue
      const js = await getDriveMediaText(opts.token!, file.id)
      html = html.replace(tag, `<script>\n${js}\n</script>`)
    }

    const imgs = Array.from(html.matchAll(/<img\b[^>]*>/gi))
    for (const match of imgs) {
      const tag = match[0]
      const src = attr(tag, 'src')
      const data = await replaceBinary(src)
      if (data) html = html.replace(src, data)
    }
  } catch {
    return html
  }
  return html
}

export function looksMinifiedHtml(source: string) {
  if (/<script[\s>]/i.test(source)) return false
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  return lines.length <= 3 && source.length > 240 && /<[a-z][\s\S]*>/i.test(source)
}

export function formatHtml(source: string) {
  const raw = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
  if (!raw) return starterHtml()
  const tokens = raw.split(/(<[^>]+>)/g).filter(t => t.length)
  let indent = 0
  const out: string[] = []
  for (const token of tokens) {
    if (!token.trim()) continue
    if (token.startsWith('<')) {
      const isClose = /^<\//.test(token)
      const isComment = /^<!--/.test(token)
      const name = token.match(/^<\/?([a-zA-Z0-9:-]+)/)?.[1] || ''
      const self = /\/>$/.test(token) || VOID.test(name) || isComment || /^<!/.test(token)
      if (isClose) indent = Math.max(0, indent - 1)
      out.push(`${'  '.repeat(indent)}${token.trim()}`)
      if (!isClose && !self) indent += 1
      continue
    }
    const text = token.replace(/\s+/g, ' ').trim()
    if (text) out.push(`${'  '.repeat(indent)}${text}`)
  }
  return out.join('\n') + '\n'
}
