import JSZip from 'jszip'
import { getDriveMediaBlob } from './driveApi'
import { createDriveFolder, ensureFolderPath, resumableUpload } from './driveUpload'

export type ArchiveEntry = { path: string, dir: boolean, size: number }

export function isRarFile(name: string, mimeType = '') {
  return name.toLowerCase().endsWith('.rar') || mimeType.includes('rar')
}

export async function listArchive(token: string, fileId: string, name: string, mimeType: string): Promise<ArchiveEntry[]> {
  const blob = await getDriveMediaBlob(token, fileId)
  if (isRarFile(name, mimeType)) {
    const { createExtractorFromData } = await import('node-unrar-js')
    const extractor = await createExtractorFromData({ data: new Uint8Array(await blob.arrayBuffer()) })
    const files = Array.from(extractor.getFileList().fileHeaders)
    return files.map(f => ({ path: f.name, dir: Boolean(f.flags?.directory), size: f.unpSize || 0 }))
  }
  const zip = await JSZip.loadAsync(blob)
  const entries: ArchiveEntry[] = []
  zip.forEach((path, entry) => {
    entries.push({ path, dir: entry.dir, size: 0 })
  })
  return entries.sort((a, b) => Number(b.dir) - Number(a.dir) || a.path.localeCompare(b.path, 'pt-BR'))
}

export async function extractArchiveToDrive(
  token: string,
  file: { id: string, name: string, mimeType: string, parents?: string[] },
  onProgress?: (message: string, pct: number) => void,
): Promise<string> {
  const parent = file.parents?.[0] || 'root'
  const destName = file.name.replace(/\.(zip|rar)$/i, '') || 'arquivo'
  const destId = await createDriveFolder(token, destName, parent)
  const blob = await getDriveMediaBlob(token, file.id)
  const cache = new Map<string, string>()

  if (isRarFile(file.name, file.mimeType)) {
    const { createExtractorFromData } = await import('node-unrar-js')
    const extractor = await createExtractorFromData({ data: new Uint8Array(await blob.arrayBuffer()) })
    const list = Array.from(extractor.getFileList().fileHeaders).filter(f => !f.flags?.directory)
    const extracted = extractor.extract({ files: list.map(f => f.name) })
    const files = Array.from(extracted.files)
    let i = 0
    for (const item of files) {
      if (item.fileHeader.flags?.directory || !item.extraction) continue
      const path = item.fileHeader.name.replace(/\\/g, '/')
      const parts = path.split('/').filter(Boolean)
      const name = parts.pop() || 'arquivo'
      onProgress?.(`Extraindo ${path}`, Math.round((i / Math.max(files.length, 1)) * 100))
      const folder = parts.length ? await ensureFolderPath(token, destId, parts, cache) : destId
      await resumableUpload(token, new File([item.extraction], name), { name, parents: [folder] })
      i++
    }
    return destId
  }

  const zip = await JSZip.loadAsync(blob)
  const files = Object.values(zip.files).filter(e => !e.dir)
  let i = 0
  for (const entry of files) {
    const parts = entry.name.replace(/\\/g, '/').split('/').filter(Boolean)
    const name = parts.pop() || 'arquivo'
    onProgress?.(`Extraindo ${entry.name}`, Math.round((i / Math.max(files.length, 1)) * 100))
    const folder = parts.length ? await ensureFolderPath(token, destId, parts, cache) : destId
    const content = await entry.async('blob')
    await resumableUpload(token, new File([content], name, { type: content.type }), {
      name,
      parents: [folder],
      mimeType: content.type,
    })
    i++
  }
  return destId
}
