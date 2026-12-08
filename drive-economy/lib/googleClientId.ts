export function normalizeGoogleClientId(raw: string): string {
  const text = (raw || '').trim().replace(/^['"]+|['"]+$/g, '')
  const match = text.match(/[a-z0-9-]+\.apps\.googleusercontent\.com/i)
  return match ? match[0] : text.replace(/^https?:\/\//i, '').replace(/\/+$/g, '')
}
