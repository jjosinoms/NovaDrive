import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { createDriveFolder, ensureFolderPath, resumableUpload } from './driveUpload'
import { DOC_MIME, exportDriveText, getDriveMediaBlob, isGoogleDocument, isGoogleSpreadsheet, isGoogleWorkspaceFile } from './driveDocs'
import { listDrivePages } from './drivePager'

const FOLDER_MIME = 'application/vnd.google-apps.folder'
const LIST_FIELDS = 'files(id,name,mimeType,size,parents,modifiedTime)'

export type ArchiveEntry = { path: string, dir: boolean, size: number }

export function isArchiveFile(name: string, mimeType = '') {
  const n = name.toLowerCase()
  return n.endsWith('.zip') || n.endsWith('.rar') || mimeType.includes('zip') || mimeType.includes('rar') || mimeType === 'application/x-zip-compressed'
}

export function isRarFile(name: string, mimeType = '') {
  return name.toLowerCase().endsWith('.rar') || mimeType.includes('rar')
}

export function isPdfFile(name: string, mimeType = '') {
  return name.toLowerCase().endsWith('.pdf') || mimeType.includes('pdf')
}

export function isOcrSource(name: string, mimeType = '') {
  return isPdfFile(name, mimeType) || mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|tif{1,2}|bmp)$/i.test(name)
}

export async function listChildren(
  token: string,
  folderId: string,
  opts?: { foldersOnly?: boolean, maxItems?: number },
) {
  const page = await listDrivePages({
    token,
    folderId,
    foldersOnly: opts?.foldersOnly,
    maxItems: opts?.maxItems ?? 4000,
    pageSize: 300,
    fields: `nextPageToken,${LIST_FIELDS}`,
    orderBy: 'folder,name',
  })
  return page.files as { id: string, name: string, mimeType: string, size?: string, parents?: string[], modifiedTime?: string }[]
}

async function loadZip(blob: Blob) {
  return JSZip.loadAsync(blob)
}

async function listRar(data: ArrayBuffer): Promise<ArchiveEntry[]> {
  const { createExtractorFromData } = await import('node-unrar-js')
  const extractor = await createExtractorFromData({ data: new Uint8Array(data) })
  const list = extractor.getFileList()
  const files = Array.from(list.fileHeaders)
  return files.map(f => ({ path: f.name, dir: Boolean(f.flags?.directory), size: f.unpSize || 0 }))
}

export async function listArchive(token: string, fileId: string, name: string, mimeType: string): Promise<ArchiveEntry[]> {
  const blob = await getDriveMediaBlob(token, fileId)
  if (isRarFile(name, mimeType)) {
    return listRar(await blob.arrayBuffer())
  }
  const zip = await loadZip(blob)
  const entries: ArchiveEntry[] = []
  zip.forEach((path, entry) => {
    entries.push({ path, dir: entry.dir, size: (entry as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0 })
  })
  return entries.sort((a, b) => Number(b.dir) - Number(a.dir) || a.path.localeCompare(b.path, 'pt-BR'))
}

export async function extractArchiveToDrive(
  token: string,
  file: { id: string, name: string, mimeType: string, parents?: string[] },
  onProgress?: (p: { message: string, pct: number, index: number, total: number }) => void,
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
      const dirs = parts
      onProgress?.({ message: `Extraindo ${path}`, pct: Math.round((i / Math.max(files.length, 1)) * 100), index: i, total: files.length })
      const folder = dirs.length ? await ensureFolderPath(token, destId, dirs, cache) : destId
      const bytes = item.extraction
      const fileObj = new File([bytes], name)
      await resumableUpload(token, fileObj, { name, parents: [folder], mimeType: fileObj.type })
      i++
    }
    onProgress?.({ message: 'Extração concluída', pct: 100, index: i, total: i })
    return destId
  }

  const zip = await loadZip(blob)
  const files = Object.values(zip.files).filter(e => !e.dir)
  let i = 0
  for (const entry of files) {
    const parts = entry.name.replace(/\\/g, '/').split('/').filter(Boolean)
    const name = parts.pop() || 'arquivo'
    const dirs = parts
    onProgress?.({ message: `Extraindo ${entry.name}`, pct: Math.round((i / Math.max(files.length, 1)) * 100), index: i, total: files.length })
    const folder = dirs.length ? await ensureFolderPath(token, destId, dirs, cache) : destId
    const content = await entry.async('blob')
    const fileObj = new File([content], name, { type: content.type })
    await resumableUpload(token, fileObj, { name, parents: [folder], mimeType: fileObj.type || content.type })
    i++
  }
  onProgress?.({ message: 'Extração concluída', pct: 100, index: i, total: files.length })
  return destId
}

async function fileBytesForZip(token: string, file: { id: string, name: string, mimeType: string }): Promise<{ name: string, bytes: Uint8Array }> {
  if (isGoogleDocument(file.mimeType)) {
    const text = await exportDriveText(token, file.id, 'text/plain')
    return { name: `${file.name}.txt`, bytes: new TextEncoder().encode(text) }
  }
  if (isGoogleSpreadsheet(file.mimeType)) {
    const text = await exportDriveText(token, file.id, 'text/csv')
    return { name: `${file.name}.csv`, bytes: new TextEncoder().encode(text) }
  }
  if (isGoogleWorkspaceFile(file.mimeType)) {
    throw new Error(`Não dá para baixar “${file.name}” neste formato`)
  }
  const blob = await getDriveMediaBlob(token, file.id)
  return { name: file.name, bytes: new Uint8Array(await blob.arrayBuffer()) }
}

export async function downloadSelectionAsZip(
  token: string,
  items: { id: string, name: string, mimeType: string }[],
  onProgress?: (p: { message: string, pct: number }) => void,
  zipName?: string,
): Promise<void> {
  const zip = new JSZip()
  const files: { id: string, name: string, mimeType: string, path: string }[] = []

  const walk = async (item: { id: string, name: string, mimeType: string }, prefix: string) => {
    if (item.mimeType === FOLDER_MIME) {
      const kids = await listChildren(token, item.id)
      if (!kids.length) zip.folder(prefix + item.name)
      for (const kid of kids) await walk(kid, `${prefix}${item.name}/`)
      return
    }
    files.push({ ...item, path: prefix + item.name })
  }

  for (const item of items) await walk(item, '')
  for (let i = 0; i < files.length; i++) {
    const f = files[i]
    onProgress?.({ message: `Empacotando ${f.path}`, pct: Math.round((i / Math.max(files.length, 1)) * 90) })
    try {
      const got = await fileBytesForZip(token, f)
      const folder = f.path.split('/').slice(0, -1).join('/')
      const dest = folder ? `${folder}/${got.name}` : got.name
      zip.file(dest, got.bytes)
    } catch (e: any) {
      zip.file(`${f.path}.erro.txt`, e?.message || 'Falha ao baixar')
    }
  }
  onProgress?.({ message: 'Gerando ZIP...', pct: 95 })
  const blob = await zip.generateAsync({ type: 'blob' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = zipName || ((items.length === 1 ? items[0].name : 'Drive') + '.zip')
  a.click()
  URL.revokeObjectURL(a.href)
  onProgress?.({ message: 'Download pronto', pct: 100 })
}

export async function imagesToPdf(
  token: string,
  images: { id: string, name: string, mimeType: string }[],
  parentId: string,
  onProgress?: (p: { message: string, pct: number }) => void,
): Promise<{ id: string, name: string }> {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    onProgress?.({ message: `Adicionando ${img.name}`, pct: Math.round((i / images.length) * 80) })
    const blob = await getDriveMediaBlob(token, img.id)
    let bytes = new Uint8Array(await blob.arrayBuffer())
    let embedded
    const n = img.name.toLowerCase()
    try {
      if (n.endsWith('.png') || img.mimeType.includes('png')) embedded = await pdf.embedPng(bytes)
      else if (n.endsWith('.jpg') || n.endsWith('.jpeg') || img.mimeType.includes('jpeg')) embedded = await pdf.embedJpg(bytes)
      else {
        const bitmap = await createImageBitmap(new Blob([bytes]))
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas indisponível')
        ctx.drawImage(bitmap, 0, 0)
        const png = await new Promise<ArrayBuffer>((resolve, reject) => {
          canvas.toBlob(b => b ? b.arrayBuffer().then(resolve) : reject(new Error('Falha ao converter imagem')), 'image/png')
        })
        embedded = await pdf.embedPng(new Uint8Array(png))
      }
    } catch {
      throw new Error(`Não foi possível incluir ${img.name} no PDF`)
    }
    const page = pdf.addPage([embedded.width, embedded.height])
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height })
  }
  onProgress?.({ message: 'Enviando PDF ao Drive...', pct: 90 })
  const bytes = await pdf.save()
  const name = images.length === 1 ? images[0].name.replace(/\.[^.]+$/, '') + '.pdf' : `Imagens-${new Date().toISOString().slice(0, 10)}.pdf`
  const file = new File([bytes], name, { type: 'application/pdf' })
  const saved = await resumableUpload(token, file, { name, parents: [parentId], mimeType: 'application/pdf' })
  onProgress?.({ message: 'PDF salvo no Drive', pct: 100 })
  return saved
}

export async function ocrToGoogleDoc(
  token: string,
  source: { id?: string, name: string, mimeType: string, blob?: Blob, parents?: string[] },
  parentId: string,
): Promise<{ id: string, name: string }> {
  const blob = source.blob || (source.id ? await getDriveMediaBlob(token, source.id) : null)
  if (!blob) throw new Error('Arquivo indisponível para OCR')
  const name = source.name.replace(/\.[^.]+$/, '') + ' (texto)'
  const meta = JSON.stringify({
    name,
    mimeType: DOC_MIME,
    parents: [parentId],
  })
  const boundary = '-------visualxpocr'
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${source.mimeType || blob.type || 'application/pdf'}\r\n\r\n`
  const tail = `\r\n--${boundary}--`
  const body = new Blob([head, blob, tail], { type: `multipart/related; boundary=${boundary}` })
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=pt&fields=id,name,mimeType,webViewLink', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Falha no OCR do Drive')
  return j
}

export function triggerBlobDownload(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
