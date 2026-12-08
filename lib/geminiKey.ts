const KEY = 'novadrive_gemini_key'

export function readGeminiKey() {
  try {
    return (localStorage.getItem(KEY) || '').trim()
  } catch {
    return ''
  }
}

export function writeGeminiKey(value: string) {
  const next = value.trim()
  try {
    if (next) localStorage.setItem(KEY, next)
    else localStorage.removeItem(KEY)
  } catch {}
}
