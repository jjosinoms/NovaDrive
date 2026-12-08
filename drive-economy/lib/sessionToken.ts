const TOKEN_KEY = 'drive_economy_token'

export type SessionToken = {
  token: string
  expiresAt: number
}

export function readSessionToken(): SessionToken | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SessionToken>
    if (parsed && typeof parsed.token === 'string' && parsed.token) {
      return { token: parsed.token, expiresAt: Number(parsed.expiresAt) || 0 }
    }
  } catch {}
  return null
}

export function writeSessionToken(token: string, expiresInSec = 3600) {
  const expiresAt = Date.now() + Math.max(60, expiresInSec) * 1000
  try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt })) } catch {}
}

export function clearSessionToken() {
  try { sessionStorage.removeItem(TOKEN_KEY) } catch {}
}
