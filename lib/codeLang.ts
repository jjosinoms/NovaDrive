const LANGS: { test: RegExp, lang: string }[] = [
  { test: /\.(html?|xhtml)$/i, lang: 'html' },
  { test: /\.css$/i, lang: 'css' },
  { test: /\.s[ac]ss$/i, lang: 'scss' },
  { test: /\.jsx?$/i, lang: 'javascript' },
  { test: /\.tsx?$/i, lang: 'typescript' },
  { test: /\.json$/i, lang: 'json' },
  { test: /\.csv$/i, lang: 'plaintext' },
  { test: /\.mdx?$/i, lang: 'markdown' },
  { test: /\.ya?ml$/i, lang: 'yaml' },
  { test: /\.xml$/i, lang: 'xml' },
  { test: /\.svg$/i, lang: 'xml' },
  { test: /\.py$/i, lang: 'python' },
  { test: /\.(sh|bash|zsh)$/i, lang: 'shell' },
  { test: /\.sql$/i, lang: 'sql' },
  { test: /\.php$/i, lang: 'php' },
  { test: /\.go$/i, lang: 'go' },
  { test: /\.rs$/i, lang: 'rust' },
  { test: /\.rb$/i, lang: 'ruby' },
  { test: /\.java$/i, lang: 'java' },
  { test: /\.(c|h)$/i, lang: 'c' },
  { test: /\.(cpp|cc|cxx|hpp)$/i, lang: 'cpp' },
  { test: /\.vue$/i, lang: 'html' },
  { test: /\.toml$/i, lang: 'ini' },
  { test: /\.(ini|cfg|conf|env)$/i, lang: 'ini' },
]

const MIME_BY_LANG: Record<string, string> = {
  html: 'text/html',
  css: 'text/css',
  scss: 'text/css',
  javascript: 'text/javascript',
  typescript: 'text/plain',
  json: 'application/json',
  csv: 'text/csv',
  markdown: 'text/markdown',
  yaml: 'text/yaml',
  xml: 'application/xml',
  python: 'text/x-python',
  shell: 'text/x-sh',
  sql: 'text/x-sql',
  php: 'text/x-php',
  go: 'text/x-go',
  rust: 'text/x-rust',
  ruby: 'text/x-ruby',
  java: 'text/x-java',
  c: 'text/x-c',
  cpp: 'text/x-c++',
  ini: 'text/plain',
  plaintext: 'text/plain',
}

export function codeLanguage(name: string, mimeType = '') {
  const hit = LANGS.find(l => l.test.test(name))
  if (hit) return hit.lang
  if (mimeType === 'application/json') return 'json'
  if (mimeType === 'text/html' || mimeType === 'application/xhtml+xml' || mimeType.includes('text/html')) return 'html'
  if (mimeType === 'text/css') return 'css'
  if (mimeType.includes('javascript')) return 'javascript'
  if (mimeType === 'text/markdown') return 'markdown'
  return ''
}

export function isCodeFile(name: string, mimeType = '') {
  return Boolean(codeLanguage(name, mimeType))
}

export function isNotepadFile(name: string, mimeType = '') {
  if (isCodeFile(name, mimeType)) return false
  const n = name.toLowerCase()
  if (n.endsWith('.csv')) return false
  return (
    mimeType === 'text/plain' ||
    n.endsWith('.txt') ||
    n.endsWith('.log')
  )
}

export function isIdeFile(name: string, mimeType = '') {
  if (isNotepadFile(name, mimeType)) return false
  if (isCodeFile(name, mimeType)) return true
  if (mimeType.startsWith('text/')) return true
  if (mimeType === 'application/json' || mimeType === 'application/xml' || mimeType === 'application/javascript') return true
  return /\.(log|env|ini|toml|cfg|conf|gitignore|dockerignore|editorconfig)$/i.test(name)
}

export function isHtmlFile(name: string, mimeType = '') {
  if (/\.(html?|xhtml)$/i.test(name)) return true
  return mimeType === 'text/html' || mimeType === 'application/xhtml+xml'
}

export function isJsFile(name: string) {
  return /\.(jsx?|mjs|cjs)$/i.test(name)
}

export function isPyFile(name: string) {
  return /\.py$/i.test(name)
}

export function isRunnableFile(name: string) {
  return isJsFile(name) || isPyFile(name)
}

export function monacoModelPath(id: string, fileName: string) {
  const safe = (fileName || 'file.txt').replace(/[^\w.\-]+/g, '_')
  return `inmemory://${id}/${safe}`
}

export function mimeForFilename(name: string) {
  if (/\.csv$/i.test(name)) return 'text/csv'
  if (/\.mdx?$/i.test(name)) return 'text/markdown'
  const lang = codeLanguage(name)
  if (lang && MIME_BY_LANG[lang]) return MIME_BY_LANG[lang]
  return 'text/plain'
}
