const TOKEN_KEY = 'drivexp_token'

export type SessionToken = {
  token: string
  expiresAt: number
}

export function wipeLegacyToken() {
  try { localStorage.removeItem(TOKEN_KEY) } catch {}
}

export function readSessionToken(): SessionToken | null {
  wipeLegacyToken()
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as Partial<SessionToken>
      if (parsed && typeof parsed.token === 'string' && parsed.token) {
        return { token: parsed.token, expiresAt: Number(parsed.expiresAt) || 0 }
      }
    } catch {
      return { token: raw, expiresAt: 0 }
    }
  } catch {}
  return null
}

export function writeSessionToken(token: string, expiresInSec = 3600) {
  wipeLegacyToken()
  const expiresAt = Date.now() + Math.max(60, expiresInSec) * 1000
  try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt })) } catch {}
}

export function clearSessionToken() {
  wipeLegacyToken()
  try { sessionStorage.removeItem(TOKEN_KEY) } catch {}
}

export function tokenSecondsLeft(expiresAt: number) {
  if (!expiresAt) return 0
  return Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
}
