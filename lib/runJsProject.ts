import { parseJsImports, resolveProjectPath, type ProjectFile, type RunLine } from './codeRun'

function workerSource() {
  return `
self.onmessage = async (event) => {
  const { files, entry, dirname, folderFiles } = event.data || {}
  const map = {}
  for (const file of files || []) map[file.path] = file.text
  const paths = Object.keys(map)
  const folderDir = String(dirname || '')
  const folderMap = Object.create(null)
  for (const file of folderFiles || []) folderMap[file.name] = file.text
  const writes = []

  const post = (msg) => self.postMessage(msg)
  const write = (stream, args) => post({ stream, text: args.map(fmt).join(' ') })
  const fakeConsole = {
    log: (...a) => write('stdout', a),
    info: (...a) => write('stdout', a),
    debug: (...a) => write('stdout', a),
    warn: (...a) => write('stderr', a),
    error: (...a) => write('stderr', a),
  }

  function isFolderPath(raw) {
    const n = String(raw || '').replace(/\\\\/g, '/')
    return !n || n === '.' || n === folderDir || n === folderDir + '/'
  }

  function fileName(raw) {
    const n = String(raw || '').replace(/\\\\/g, '/')
    if (folderDir && (n === folderDir || n.startsWith(folderDir + '/'))) return n.slice(folderDir.length).replace(/^\\/+/, '')
    const i = n.lastIndexOf('/')
    return i < 0 ? n : n.slice(i + 1)
  }

  const pathApi = {
    join: function() {
      const parts = Array.prototype.slice.call(arguments).filter(function(p) { return p !== '' && p != null })
      return parts.join('/').replace(/\\/+/g, '/')
    },
    basename: function(p) { return String(p).split('/').filter(Boolean).pop() || '' },
    dirname: function(p) {
      const n = String(p).replace(/\\\\/g, '/')
      const i = n.lastIndexOf('/')
      return i < 0 ? '.' : (n.slice(0, i) || '.')
    },
  }

  const fsApi = {
    readdirSync: function(dir) {
      if (isFolderPath(dir)) return Object.keys(folderMap)
      throw new Error('ENOENT: ' + dir)
    },
    readFileSync: function(p) {
      const name = fileName(p)
      if (!(name in folderMap)) throw new Error('ENOENT: ' + p)
      return folderMap[name]
    },
    writeFileSync: function(p, data) {
      const name = fileName(p)
      const text = String(data)
      folderMap[name] = text
      writes.push({ name: name, text: text })
    },
  }

  function nodeBuiltin(spec) {
    if (spec === 'fs' || spec === 'node:fs') return fsApi
    if (spec === 'path' || spec === 'node:path') return pathApi
    return null
  }

  function fmt(value) {
    if (typeof value === 'string') return value
    if (value === undefined) return 'undefined'
    try { return JSON.stringify(value) } catch { return String(value) }
  }

  function norm(raw) {
    const parts = []
    for (const part of String(raw || '').replace(/\\\\/g, '/').split('/')) {
      if (!part || part === '.') continue
      if (part === '..') parts.pop()
      else parts.push(part)
    }
    return parts.join('/')
  }

  function dirName(path) {
    const n = norm(path)
    const i = n.lastIndexOf('/')
    return i < 0 ? '' : n.slice(0, i)
  }

  function stem(path) {
    const base = norm(path).split('/').pop() || ''
    return base.replace(/\\.(jsx?|mjs|cjs|tsx?|py|json)$/i, '')
  }

  function pick(base) {
    const n = norm(base)
    if (map[n] != null) return n
    for (const extra of ['', '.js', '.mjs', '.cjs', '.json', '/index.js', '/index.mjs']) {
      const hit = norm(n + extra)
      if (map[hit] != null) return hit
    }
    return null
  }

  function resolve(from, spec) {
    if (spec.startsWith('.')) return pick((dirName(from) ? dirName(from) + '/' : '') + spec)
    const local = pick((dirName(from) ? dirName(from) + '/' : '') + spec)
    if (local) return local
    const want = String(spec).replace(/^\\/+/, '').replace(/\\.(jsx?|mjs|cjs|tsx?|py|json)$/i, '')
    const hits = paths.filter(p => stem(p) === want || (p.split('/').pop() === spec))
    if (!hits.length) return null
    if (hits.length === 1) return hits[0]
    const fromDir = dirName(from)
    hits.sort((a, b) => (dirName(a) === fromDir ? 0 : 1) - (dirName(b) === fromDir ? 0 : 1) || a.length - b.length)
    return hits[0]
  }

  const cache = Object.create(null)

  function req(from, spec) {
    const builtin = nodeBuiltin(spec)
    if (builtin) return builtin
    const path = resolve(from, spec)
    if (!path) throw new Error('Módulo não encontrado: ' + spec + ' (a partir de ' + from + ')')
    if (cache[path]) return cache[path].exports
    if (/\\.json$/i.test(path)) {
      const data = JSON.parse(map[path] || 'null')
      cache[path] = { exports: data }
      return data
    }
    const module = { exports: {} }
    cache[path] = module
    const source = map[path] || ''
    const fn = new Function('exports', 'require', 'module', 'console', '__dirname', '__filename', source)
    fn(module.exports, (next) => req(path, next), module, fakeConsole, (path === entry && folderDir) ? folderDir : dirName(path), path)
    return module.exports
  }

  try {
    const src = map[entry] || ''
    const esm = /^\\s*(import\\s|export\\s)/m.test(src)
    if (esm) {
      const blobs = Object.create(null)
      const visiting = new Set()
      const blobFor = (path) => {
        if (blobs[path]) return blobs[path]
        if (visiting.has(path)) return blobs[path] || 'data:text/javascript,'
        visiting.add(path)
        let code = map[path] || ''
        code = code.replace(/((?:import|export)\\s[\\s\\S]*?from\\s+|import\\s*\\(\\s*)['"]([^'"]+)['"]/g, (all, prefix, spec) => {
          const hit = resolve(path, spec)
          if (!hit) throw new Error('Módulo não encontrado: ' + spec + ' (a partir de ' + path + ')')
          return prefix + JSON.stringify(blobFor(hit))
        })
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
        blobs[path] = url
        return url
      }
      const original = self.console
      self.console = fakeConsole
      try {
        await import(blobFor(entry))
      } finally {
        self.console = original
      }
    } else {
      req(entry, './' + (entry.split('/').pop() || entry))
    }
    post({ done: true, writes })
  } catch (err) {
    post({ stream: 'stderr', text: (err && (err.stack || err.message)) || String(err) })
    post({ done: false, writes })
  }
}
`
}

export type JsWrite = { name: string, text: string }

export function runJavaScriptProject(opts: {
  files: ProjectFile[]
  entry: string
  onLine: (line: RunLine) => void
  dirname?: string
  folderFiles?: { name: string, text: string }[]
}): { stop: () => void, done: Promise<{ ok: boolean, writes: JsWrite[] }> } {
  const blob = new Blob([workerSource()], { type: 'text/javascript' })
  const url = URL.createObjectURL(blob)
  const worker = new Worker(url)
  let settle: (result: { ok: boolean, writes: JsWrite[] }) => void = () => {}
  const done = new Promise<{ ok: boolean, writes: JsWrite[] }>(resolve => { settle = resolve })
  let finished = false
  let writes: JsWrite[] = []
  const finish = (ok: boolean) => {
    if (finished) return
    finished = true
    worker.terminate()
    URL.revokeObjectURL(url)
    settle({ ok, writes })
  }
  worker.onmessage = (ev: MessageEvent<{ stream?: RunLine['stream'], text?: string, done?: boolean, writes?: JsWrite[] }>) => {
    const data = ev.data || {}
    if (data.writes) writes = data.writes
    if (data.text) opts.onLine({ stream: data.stream || 'stdout', text: data.text })
    if (typeof data.done === 'boolean') finish(data.done)
  }
  worker.onerror = ev => {
    opts.onLine({ stream: 'stderr', text: ev.message || 'Erro ao executar JavaScript' })
    finish(false)
  }
  worker.postMessage({
    files: opts.files.map(f => ({ path: f.path, text: f.text })),
    entry: opts.entry,
    dirname: opts.dirname || '',
    folderFiles: opts.folderFiles || [],
  })
  return {
    stop: () => {
      opts.onLine({ stream: 'info', text: 'Execução interrompida.' })
      finish(false)
    },
    done,
  }
}

export function describeJsMissing(entry: string, files: ProjectFile[]) {
  const main = files.find(f => f.path === entry)
  if (!main) return ''
  const missing = parseJsImports(main.text).filter(spec => {
    if (spec.startsWith('.')) return false
    if (spec === 'fs' || spec === 'path' || spec === 'node:fs' || spec === 'node:path') return false
    return !resolveProjectPath(entry, spec, files.map(f => f.path))
  })
  if (!missing.length) return ''
  return `Pacote npm não vem no browser: ${missing.join(', ')}. Usa arquivos do projeto (mesmo em outras pastas).`
}
