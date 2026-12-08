export type DriveItem = {
  id: string
  name: string
  mimeType: string
  size: number
  md5Checksum?: string
  parents?: string[]
  modifiedTime?: string
}

const FIELDS = 'nextPageToken,files(id,name,mimeType,size,md5Checksum,parents,modifiedTime)'
const PAGE = 1000

export function isCompressiblePhoto(item: DriveItem) {
  if (item.size <= 0) return false
  if (/\.(webp|avif)$/i.test(item.name) || item.mimeType === 'image/webp' || item.mimeType === 'image/avif') return false
  if (item.mimeType.includes('svg') || /\.svg$/i.test(item.name)) return false
  if (item.mimeType.includes('gif') || /\.gif$/i.test(item.name)) return false
  return item.mimeType.startsWith('image/') || /\.(png|jpe?g|bmp|tiff?)$/i.test(item.name)
}

export function isCompressibleVideo(item: DriveItem) {
  if (item.size <= 0) return false
  return item.mimeType.startsWith('video/') || /\.(mov|mp4|m4v|mkv|avi|webm|3gp|mts|m2ts)$/i.test(item.name)
}

export function isPdfOrScan(item: DriveItem) {
  return item.mimeType.includes('pdf') || /\.pdf$/i.test(item.name) ||
    (item.mimeType.startsWith('image/') && item.size > 400_000)
}

export function isArchive(item: DriveItem) {
  const n = item.name.toLowerCase()
  return n.endsWith('.zip') || n.endsWith('.rar') || item.mimeType.includes('zip') || item.mimeType.includes('rar')
}

/** Estimativa conservadora só para o dashboard (antes de comprimir de verdade). */
/** JPEG/PNG → AVIF (ou WebP) em qualidade alta; AVIF costuma ficar menor que WebP 0.92. */
export const PHOTO_KEEP_RATIO = 0.48
/** Mesma resolução (teto 4K), AV1 CRF 32 — menos agressivo que downscale 1080p. */
export const VIDEO_KEEP_RATIO = 0.52

export async function listDriveCandidates(
  token: string,
  onPage?: (count: number) => void,
): Promise<DriveItem[]> {
  const items: DriveItem[] = []
  let pageToken = ''
  const q = "trashed=false and mimeType!='application/vnd.google-apps.folder' and mimeType!='application/vnd.google-apps.document' and mimeType!='application/vnd.google-apps.spreadsheet' and mimeType!='application/vnd.google-apps.presentation'"
  for (;;) {
    const url = new URL('https://www.googleapis.com/drive/v3/files')
    url.searchParams.set('q', q)
    url.searchParams.set('fields', FIELDS)
    url.searchParams.set('pageSize', String(PAGE))
    url.searchParams.set('spaces', 'drive')
    url.searchParams.set('includeItemsFromAllDrives', 'true')
    url.searchParams.set('supportsAllDrives', 'true')
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const r = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j?.error?.message || 'Falha ao listar o Drive')
    for (const f of j.files || []) {
      items.push({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        size: Number(f.size || 0),
        md5Checksum: f.md5Checksum,
        parents: f.parents,
        modifiedTime: f.modifiedTime,
      })
    }
    onPage?.(items.length)
    pageToken = j.nextPageToken || ''
    if (!pageToken) break
  }
  return items
}

export type ScanEstimate = {
  photos: DriveItem[]
  videos: DriveItem[]
  pdfs: DriveItem[]
  archives: DriveItem[]
  photoBytes: number
  videoBytes: number
  photoSave: number
  videoSave: number
}

export function estimateSavings(items: DriveItem[]): ScanEstimate {
  const photos = items.filter(isCompressiblePhoto)
  const videos = items.filter(isCompressibleVideo)
  const pdfs = items.filter(isPdfOrScan)
  const archives = items.filter(isArchive)
  const photoBytes = photos.reduce((a, f) => a + f.size, 0)
  const videoBytes = videos.reduce((a, f) => a + f.size, 0)
  return {
    photos,
    videos,
    pdfs,
    archives,
    photoBytes,
    videoBytes,
    photoSave: Math.round(photoBytes * (1 - PHOTO_KEEP_RATIO)),
    videoSave: Math.round(videoBytes * (1 - VIDEO_KEEP_RATIO)),
  }
}
