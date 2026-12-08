/** Max bytes proxied per request through the serverless/edge route. */
export const DRIVE_MEDIA_MAX_CHUNK = 1024 * 1024
export const DRIVE_MEDIA_COOKIE = 'nv_drive_at'

export function isDriveFileId(id: string) {
  return /^[a-zA-Z0-9_-]+$/.test(id)
}

export function clampDriveMediaRange(header: string | null, maxChunk = DRIVE_MEDIA_MAX_CHUNK): string {
  const fallback = `bytes=0-${maxChunk - 1}`
  if (!header) return fallback
  const match = /bytes=(\d+)-(\d*)/i.exec(header.trim())
  if (!match) return fallback
  const start = Number(match[1])
  if (!Number.isFinite(start) || start < 0) return fallback
  const rawEnd = match[2]
  const end = rawEnd === '' || rawEnd == null ? start + maxChunk - 1 : Number(rawEnd)
  if (!Number.isFinite(end) || end < start) return `bytes=${start}-${start + maxChunk - 1}`
  return `bytes=${start}-${Math.min(end, start + maxChunk - 1)}`
}
