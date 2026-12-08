import { NextRequest } from 'next/server'
import { clampDriveMediaRange, DRIVE_MEDIA_COOKIE, isDriveFileId } from '../../../../lib/driveMediaRange'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function cookieToken(req: NextRequest) {
  const raw = req.cookies.get(DRIVE_MEDIA_COOKIE)?.value || ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

async function proxy(req: NextRequest, fileId: string, method: 'GET' | 'HEAD') {
  if (!isDriveFileId(fileId)) return new Response('ID inválido', { status: 400 })
  const token = cookieToken(req)
  if (!token) return new Response('Sessão ausente', { status: 401 })

  const range = clampDriveMediaRange(req.headers.get('range'))
  const upstream = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Range: range,
      },
    },
  )

  const headers = new Headers()
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(key)
    if (value) headers.set(key, value)
  }
  const forcedType = req.nextUrl.searchParams.get('type')
  const currentType = headers.get('content-type') || ''
  if (forcedType && (!currentType || currentType === 'application/octet-stream')) {
    headers.set('content-type', forcedType)
  }
  if (!headers.get('accept-ranges')) headers.set('Accept-Ranges', 'bytes')
  headers.set('Cache-Control', 'no-store')

  if (method === 'HEAD') {
    return new Response(null, { status: upstream.status, headers })
  }
  return new Response(upstream.body, { status: upstream.status, headers })
}

export async function GET(req: NextRequest, ctx: { params: { id: string } }) {
  return proxy(req, ctx.params.id, 'GET')
}

export async function HEAD(req: NextRequest, ctx: { params: { id: string } }) {
  return proxy(req, ctx.params.id, 'HEAD')
}
