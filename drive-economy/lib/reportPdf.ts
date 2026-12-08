import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formatBytes } from './formatBytes'
import { brlPerYearFromGb, bytesToGb, formatBrl } from './savings'
import { APP_NAME } from './product'

export type ReportData = {
  email?: string
  usedBytes: number
  estimatedSaveBytes: number
  realizedSaveBytes: number
  photos: number
  videos: number
  pdfs: number
  duplicates: number
  filesCompressed: number
}

export async function buildEconomyReport(data: ReportData): Promise<Blob> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.09, 0.13, 0.2)
  const muted = rgb(0.35, 0.4, 0.48)
  const accent = rgb(0.06, 0.62, 0.45)
  let y = 780

  const line = (text: string, size = 12, face = font, color = ink) => {
    page.drawText(text, { x: 48, y, size, font: face, color })
    y -= size + 10
  }

  line(`Relatório de Economia — ${APP_NAME}`, 18, bold)
  line(new Date().toLocaleString('pt-BR'), 10, font, muted)
  if (data.email) line(`Conta: ${data.email}`, 11)
  y -= 8
  line('Resumo', 14, bold, accent)
  line(`Uso no Drive: ${formatBytes(data.usedBytes)}`)
  line(`Economia estimada: ${formatBytes(data.estimatedSaveBytes)} (${formatBrl(brlPerYearFromGb(bytesToGb(data.estimatedSaveBytes)))} / ano vs Google One)`)
  line(`Economia realizada neste app: ${formatBytes(data.realizedSaveBytes)}`, 12, bold)
  y -= 6
  line('Oportunidades encontradas', 14, bold, accent)
  line(`Fotos compactáveis (PNG/JPG → AVIF/WebP): ${data.photos}`)
  line(`Vídeos compactáveis (AV1 mesma resolução / H.264): ${data.videos}`)
  line(`PDFs/imagens para OCR: ${data.pdfs}`)
  line(`Grupos de duplicados (hash ou nome similar): ${data.duplicates}`)
  line(`Arquivos comprimidos neste relatório: ${data.filesCompressed}`)
  y -= 10
  line('Como funciona', 14, bold, accent)
  line('Nada é apagado automaticamente. O original vai para a Lixeira')
  line('do Google Drive (ou vira .backup). A compressão roda no navegador.')
  line('O conteúdo do Drive não é enviado para servidor nosso.')

  const bytes = await pdf.save()
  return new Blob([bytes], { type: 'application/pdf' })
}

export function downloadBlob(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
