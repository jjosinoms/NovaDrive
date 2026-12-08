export type RunStream = 'stdout' | 'stderr' | 'info'

export type RunLine = { stream: RunStream, text: string }

export type ProjectFile = {
  id?: string
  name: string
  path: string
  mimeType?: string
  text: string
}

export function normPath(raw: string) {
  const parts: string[] = []
  for (const part of String(raw || '').replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return parts.join('/')
}

export function dirName(path: string) {
  const n = normPath(path)
  const i = n.lastIndexOf('/')
  return i < 0 ? '' : n.slice(0, i)
}

export function baseName(path: string) {
  const n = normPath(path)
  const i = n.lastIndexOf('/')
  return i < 0 ? n : n.slice(i + 1)
}

export function stemName(path: string) {
  return baseName(path).replace(/\.(jsx?|mjs|cjs|tsx?|py|json)$/i, '')
}

const JS_TRY = ['', '.js', '.mjs', '.cjs', '.json', '/index.js', '/index.mjs']

export function resolveProjectPath(from: string, spec: string, paths: string[]) {
  const set = new Set(paths.map(normPath))
  const pick = (base: string) => {
    const n = normPath(base)
    if (set.has(n)) return n
    for (const extra of JS_TRY) {
      const hit = normPath(n + extra)
      if (set.has(hit)) return hit
    }
    return null
  }

  if (spec.startsWith('.')) {
    return pick((dirName(from) ? `${dirName(from)}/` : '') + spec)
  }

  const local = pick((dirName(from) ? `${dirName(from)}/` : '') + spec)
  if (local) return local

  const want = spec.replace(/^\/+/, '').replace(/\.(jsx?|mjs|cjs|tsx?|py|json)$/i, '')
  const hits = paths.map(normPath).filter(p => stemName(p) === want || baseName(p) === spec)
  if (!hits.length) return null
  if (hits.length === 1) return hits[0]
  const fromDir = dirName(from)
  hits.sort((a, b) => {
    const da = dirName(a) === fromDir ? 0 : 1
    const db = dirName(b) === fromDir ? 0 : 1
    if (da !== db) return da - db
    return a.length - b.length
  })
  return hits[0]
}

export function parseJsImports(source: string) {
  const specs = new Set<string>()
  const re = /(?:import\s*(?:[\s\S]*?\sfrom\s*)?|export\s+[\s\S]*?\sfrom\s+|require\s*\()\s*['"]([^'"]+)['"]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source))) specs.add(m[1])
  return Array.from(specs)
}

export function parsePyImports(source: string) {
  const names = new Set<string>()
  for (const line of source.split(/\r?\n/)) {
    const from = line.match(/^\s*from\s+([.\w]+)\s+import\b/)
    if (from) {
      const mod = from[1].replace(/^\.+/, '').split('.')[0]
      if (mod) names.add(mod)
      continue
    }
    const imp = line.match(/^\s*import\s+([.\w]+(?:\s*,\s*[.\w]+)*)/)
    if (imp) {
      for (const part of imp[1].split(',')) {
        const mod = part.trim().split('.')[0]
        if (mod) names.add(mod)
      }
    }
  }
  return Array.from(names)
}

export function formatRunValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'undefined') return 'undefined'
  if (typeof value === 'symbol') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}
