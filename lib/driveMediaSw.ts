import { DRIVE_MEDIA_COOKIE, isDriveFileId } from './driveMediaRange'

export const DRIVE_MEDIA_PREFIX = '/__nv-drive-media/'
export const DRIVE_MEDIA_API_PREFIX = '/api/drive-media/'

export { DRIVE_MEDIA_COOKIE, isDriveFileId }

export function driveMediaStreamUrl(fileId: string, mimeType?: string) {
  const q = mimeType ? `?type=${encodeURIComponent(mimeType)}` : ''
  return `${DRIVE_MEDIA_PREFIX}${encodeURIComponent(fileId)}${q}`
}

export function driveMediaApiUrl(fileId: string, mimeType?: string) {
  const q = mimeType ? `?type=${encodeURIComponent(mimeType)}` : ''
  return `${DRIVE_MEDIA_API_PREFIX}${encodeURIComponent(fileId)}${q}`
}

export function setDriveMediaCookie(token: string) {
  if (typeof document === 'undefined') return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${DRIVE_MEDIA_COOKIE}=${encodeURIComponent(token)}; Path=${DRIVE_MEDIA_API_PREFIX.slice(0, -1)}; SameSite=Lax; Max-Age=3600${secure}`
}

export function clearDriveMediaAuth() {
  if (typeof document === 'undefined') return
  document.cookie = `${DRIVE_MEDIA_COOKIE}=; Path=${DRIVE_MEDIA_API_PREFIX.slice(0, -1)}; Max-Age=0`
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: 'NV_DRIVE_TOKEN', token: '' })
  }
}

function postToken(token: string) {
  const worker = navigator.serviceWorker?.controller
  worker?.postMessage({ type: 'NV_DRIVE_TOKEN', token })
}

export async function swCanProxyDriveMedia(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false
  const worker = navigator.serviceWorker.controller
  if (!worker) return false
  return new Promise(resolve => {
    const ch = new MessageChannel()
    const timer = setTimeout(() => resolve(false), 400)
    ch.port1.onmessage = event => {
      if (event.data?.type === 'NV_MEDIA_PONG') {
        clearTimeout(timer)
        resolve(true)
      }
    }
    try {
      worker.postMessage({ type: 'NV_MEDIA_PING' }, [ch.port2])
    } catch {
      clearTimeout(timer)
      resolve(false)
    }
  })
}

export async function syncDriveMediaToken(token: string): Promise<boolean> {
  if (!token || typeof navigator === 'undefined') return false
  setDriveMediaCookie(token)
  if (!('serviceWorker' in navigator)) return false
  try {
    const reg = await navigator.serviceWorker.register('/sw.js')
    if (reg.waiting) reg.waiting.postMessage({ type: 'NV_SKIP_WAITING' })
    await navigator.serviceWorker.ready
    postToken(token)
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(() => resolve(), 1200)
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timer)
          resolve()
        }, { once: true })
      })
      postToken(token)
    }
    return swCanProxyDriveMedia()
  } catch {
    return false
  }
}

export function listenDriveMediaTokenRequests(getToken: () => string) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {}
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type !== 'NV_NEED_TOKEN') return
    const token = getToken()
    if (token) {
      setDriveMediaCookie(token)
      navigator.serviceWorker.controller?.postMessage({ type: 'NV_DRIVE_TOKEN', token })
    }
  }
  navigator.serviceWorker.addEventListener('message', onMessage)
  return () => navigator.serviceWorker.removeEventListener('message', onMessage)
}
