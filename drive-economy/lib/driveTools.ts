import { getDriveMediaBlob } from './driveApi'
import { resumableUpload } from './driveUpload'

const DOC_MIME = 'application/vnd.google-apps.document'

/** OCR via Google Drive (ocrLanguage=pt). Não usa Tesseract nem servidor próprio. */
export async function ocrToGoogleDoc(
  token: string,
  source: { id?: string, name: string, mimeType: string, blob?: Blob },
  parentId: string,
): Promise<{ id: string, name: string }> {
  const blob = source.blob || (source.id ? await getDriveMediaBlob(token, source.id) : null)
  if (!blob) throw new Error('Arquivo indisponível para OCR')
  const name = source.name.replace(/\.[^.]+$/, '') + ' (texto)'
  const meta = JSON.stringify({ name, mimeType: DOC_MIME, parents: [parentId] })
  const boundary = '-------driveeconomyocr'
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${source.mimeType || blob.type || 'application/pdf'}\r\n\r\n`
  const tail = `\r\n--${boundary}--`
  const body = new Blob([head, blob, tail], { type: `multipart/related; boundary=${boundary}` })
  const r = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=pt&fields=id,name,mimeType',
    { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body },
  )
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || 'Falha no OCR do Drive')
  return j
}

export async function imagesToPdf(
  token: string,
  images: { id: string, name: string, mimeType: string }[],
  parentId: string,
  onProgress?: (message: string, pct: number) => void,
): Promise<{ id: string, name: string }> {
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  for (let i = 0; i < images.length; i++) {
    const img = images[i]
    onProgress?.(`Adicionando ${img.name}`, Math.round((i / images.length) * 80))
    const blob = await getDriveMediaBlob(token, img.id)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const n = img.name.toLowerCase()
    let embedded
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
          canvas.toBlob(b => (b ? b.arrayBuffer().then(resolve) : reject(new Error('Falha ao converter'))), 'image/png')
        })
        embedded = await pdf.embedPng(new Uint8Array(png))
      }
    } catch {
      throw new Error(`Não foi possível incluir ${img.name} no PDF`)
    }
    const page = pdf.addPage([embedded.width, embedded.height])
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height })
  }
  onProgress?.('Enviando PDF ao Drive...', 90)
  const bytes = await pdf.save()
  const name = images.length === 1
    ? images[0].name.replace(/\.[^.]+$/, '') + '.pdf'
    : `Imagens-${new Date().toISOString().slice(0, 10)}.pdf`
  const file = new File([bytes], name, { type: 'application/pdf' })
  const saved = await resumableUpload(token, file, { name, parents: [parentId], mimeType: 'application/pdf' })
  onProgress?.('PDF salvo no Drive', 100)
  return saved
}
