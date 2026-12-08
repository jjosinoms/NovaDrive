import { prepareHtmlDocument } from './htmlPreview'

export type SitePreviewFile = {
  path: string
  type: string
  text?: string
  buffer?: ArrayBuffer
}

export type BuiltSitePreview = {
  html: string
  displayUrl: string
}

const ATTR = /(?:\s(?:href|src|poster|data)\s*=\s*)("([^"]*)"|'([^']*)'|([^\s>]+))/gi
const SRCSET = /(?:\s(?:srcset)\s*=\s*)("([^"]*)"|'([^']*)')/gi
const CSS_URL = /url\(\s*(['"]?)(.*?)\1\s*\)/gi
const CSS_IMPORT = /@import\s+(?:url\(\s*(['"]?)(.*?)\1\s*\)|(['"])(.*?)\3)/gi
const LINK_CSS = /<link\b[^>]*>/gi
const SCRIPT_SRC = /<script\b[^>]*\bsrc=['"][^'"]+['"][^>]*>\s*<\/script>/gi

function normPath(path: string) {
  return path.replace(/\\/g, '/').replace(/^\/+/, '')
}

function stripQuery(url: string) {
  return url.split(/[?#]/)[0]
}

function isRewritable(url: string) {
  if (!url) return false
  return !/^(https?:|data:|blob:|mailto:|javascript:|#|\/\/)/i.test(url)
}

function resolveFrom(filePath: string, rel: string) {
  const clean = stripQuery(rel.trim())
  if (!clean) return ''
  if (clean.startsWith('/')) return normPath(clean)
  const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/') + 1) : ''
  const out: string[] = []
  for (const part of `${dir}${clean}`.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

function lookup(files: Map<string, SitePreviewFile>, path: string) {
  if (files.has(path)) return path
  if (files.has(`${path}.html`)) return `${path}.html`
  if (files.has(`${path}/index.html`)) return `${path}/index.html`
  const name = path.split('/').pop() || ''
  if (!name) return ''
  const hits = Array.from(files.keys()).filter(p => p === name || p.endsWith(`/${name}`))
  return hits.length === 1 ? hits[0] : ''
}

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : ''
}

function bytesToBase64(bytes: Uint8Array) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    let part = ''
    for (let j = 0; j < slice.length; j++) part += String.fromCharCode(slice[j])
    bin += part
  }
  return btoa(bin)
}

function dataUrl(file: SitePreviewFile) {
  const type = file.type || 'application/octet-stream'
  if (file.buffer) return `data:${type};base64,${bytesToBase64(new Uint8Array(file.buffer))}`
  const text = file.text || ''
  return `data:${type},${encodeURIComponent(text)}`
}

function rewriteCss(css: string, filePath: string, assets: Map<string, string>, files: Map<string, SitePreviewFile>) {
  const swap = (raw: string) => {
    if (!isRewritable(raw)) return raw
    const hit = lookup(files, resolveFrom(filePath, raw))
    return hit && assets.has(hit) ? assets.get(hit)! : raw
  }
  return css
    .replace(CSS_URL, (all, _q, value: string) => {
      const next = swap(value)
      return next === value ? all : `url("${next}")`
    })
    .replace(CSS_IMPORT, (all, _q1, url1: string, _q2, url2: string) => {
      const value = url1 || url2
      const next = swap(value)
      return next === value ? all : `@import "${next}"`
    })
}

function rewriteSrcset(value: string, filePath: string, assets: Map<string, string>, files: Map<string, SitePreviewFile>) {
  return value.split(',').map(part => {
    const trimmed = part.trim()
    if (!trimmed) return part
    const bits = trimmed.split(/\s+/)
    const src = bits[0]
    if (!isRewritable(src)) return part
    const hit = lookup(files, resolveFrom(filePath, src))
    if (!hit || !assets.has(hit)) return part
    return [assets.get(hit)!, ...bits.slice(1)].join(' ')
  }).join(', ')
}

function rewriteHtml(html: string, filePath: string, assets: Map<string, string>, files: Map<string, SitePreviewFile>) {
  const swap = (raw: string) => {
    if (!isRewritable(raw)) return raw
    const hit = lookup(files, resolveFrom(filePath, raw))
    return hit && assets.has(hit) ? assets.get(hit)! : raw
  }
  let out = html.replace(LINK_CSS, tag => {
    if (!/\bstylesheet\b/i.test(tag)) return tag
    const href = attr(tag, 'href')
    if (!isRewritable(href)) return tag
    const hit = lookup(files, resolveFrom(filePath, href))
    const css = hit ? files.get(hit)?.text : ''
    if (css == null || !hit) return tag
    const rewritten = rewriteCss(css, hit, assets, files).replace(/<\/style/gi, '<\\/style')
    return `<style data-nv-site="${hit}">\n${rewritten}\n</style>`
  })
  out = out.replace(SCRIPT_SRC, tag => {
    const src = attr(tag, 'src')
    if (!isRewritable(src)) return tag
    const hit = lookup(files, resolveFrom(filePath, src))
    const js = hit ? files.get(hit)?.text : ''
    if (js == null || !hit) return tag
    return `<script data-nv-site="${hit}">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`
  })
  out = out.replace(ATTR, (all, quoted: string, d?: string, s?: string, b?: string) => {
    const value = d ?? s ?? b ?? ''
    const next = swap(value)
    if (next === value) return all
    const q = d != null ? '"' : s != null ? "'" : ''
    return all.slice(0, all.length - quoted.length) + q + next + q
  })
  return out.replace(SRCSET, (all, quoted: string, d?: string, s?: string) => {
    const value = d ?? s ?? ''
    const next = rewriteSrcset(value, filePath, assets, files)
    if (next === value) return all
    const q = d != null ? '"' : "'"
    return all.slice(0, all.length - quoted.length) + q + next + q
  })
}

export function buildSitePreview(opts: { files: SitePreviewFile[], entry: string }): BuiltSitePreview {
  const files = new Map<string, SitePreviewFile>()
  for (const file of opts.files) {
    const path = normPath(file.path)
    if (path) files.set(path, { ...file, path })
  }
  const entry = lookup(files, normPath(opts.entry)) || normPath(opts.entry)
  const page = files.get(entry)
  if (!page) throw new Error('Não encontrei a página inicial deste projeto.')

  const assets = new Map<string, string>()
  files.forEach((file, path) => {
    if (/\.html?$/i.test(path) || /\.css$/i.test(path) || /\.(jsx?|mjs|cjs)$/i.test(path)) return
    assets.set(path, dataUrl(file))
  })

  return {
    html: prepareHtmlDocument(rewriteHtml(page.text || '', entry, assets, files)),
    displayUrl: `/${entry}`,
  }
}
