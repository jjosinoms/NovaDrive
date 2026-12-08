import JSZip from 'jszip'
import { createDemoFile, createDemoFolder, getDemoBody, patchDemo } from './demoDrive'
import { createDriveFolder, moveDriveFiles } from './driveUpload'
import { renameDriveFile } from './driveOs'
import { downloadSelectionAsZip, triggerBlobDownload } from './driveTools'
import { writeDriveFolderFile } from './driveWorkspace'
import type { ExpenseRow, MagicMode, MagicPlan } from './magicRules'
import {
  buildExpensePlan,
  buildJunkPlan,
  buildOrganizePlan,
  buildPackPlan,
  categoryFor as magicCategoryFor,
  suggestName as magicSuggestName,
} from './magicRules'

export type { ExpenseRow, MagicMode, MagicPlan }

export type OrganizeItem = {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime?: string
  dir: boolean
  parents?: string[]
}

export type OrganizeChange = {
  id: string
  fromName: string
  toName: string
  destFolder: string | null
  reason: string
}

export type DuplicateHint = {
  label: string
  keepId: string
  extras: { id: string, name: string }[]
}

export type OrganizePlan = {
  folderId: string
  folderName: string
  summary: string
  note: string
  folders: string[]
  changes: OrganizeChange[]
  duplicates: DuplicateHint[]
  mode?: MagicMode
  expenseRows?: ExpenseRow[]
  createFile?: { name: string, text: string } | null
  zipIds?: string[]
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'

export function isFolderMime(mimeType: string) {
  return (mimeType || '').endsWith('folder') || mimeType === FOLDER_MIME
}

export function toOrganizeItem(f: {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime?: string
  parents?: string[]
}): OrganizeItem {
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    size: f.size,
    modifiedTime: f.modifiedTime,
    dir: isFolderMime(f.mimeType),
    parents: f.parents,
  }
}

function fold(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function extOf(name: string) {
  const i = name.lastIndexOf('.')
  if (i <= 0 || i === name.length - 1) return ''
  return name.slice(i)
}

export function categoryFor(item: OrganizeItem): string | null {
  return magicCategoryFor(item)
}

export function sanitizeFolderName(raw: string | null | undefined) {
  const clean = String(raw || '')
    .replace(/[\\/]/g, '')
    .replace(/[<>:"|?*]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40)
  return clean || null
}

export function sanitizeFileName(wanted: string, original: string) {
  const ext = extOf(original)
  let stem = ext ? original.slice(0, -ext.length) : original
  stem = String(wanted || original).replace(/[\\/]/g, '')
  if (ext && stem.toLowerCase().endsWith(ext.toLowerCase())) stem = stem.slice(0, -ext.length)
  stem = stem.replace(/[<>:"|?*]/g, '').replace(/\s+/g, ' ').trim() || (ext ? original.slice(0, -ext.length) : original)
  return `${stem}${ext}`
}

export function suggestName(item: OrganizeItem) {
  return magicSuggestName(item)
}

function similarNameKey(name: string) {
  return fold(name)
    .replace(/\(\d+\)/g, '')
    .replace(/copia|copy/g, '')
    .replace(/[^a-z0-9.]/g, '')
}

export function findDuplicateHints(items: OrganizeItem[]): DuplicateHint[] {
  const groups = new Map<string, OrganizeItem[]>()
  for (const item of items) {
    if (item.dir) continue
    const size = item.size && item.size !== '0' ? item.size : ''
    const key = size ? `${size}:${similarNameKey(item.name)}` : `name:${similarNameKey(item.name)}`
    if (!size && similarNameKey(item.name).length < 6) continue
    const list = groups.get(key) || []
    list.push(item)
    groups.set(key, list)
  }
  const hints: DuplicateHint[] = []
  Array.from(groups.values()).forEach(list => {
    if (list.length < 2) return
    const keep = list[0]
    const extras = list.slice(1)
    hints.push({
      label: keep.name,
      keepId: keep.id,
      extras: extras.map((file: OrganizeItem) => ({ id: file.id, name: file.name })),
    })
  })
  return hints.slice(0, 20)
}

function withDuplicates(plan: MagicPlan, items: OrganizeItem[]): MagicPlan {
  return { ...plan, duplicates: findDuplicateHints(items) }
}

export function buildLocalPlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  return withDuplicates(buildOrganizePlan(items, folderId, folderName), items)
}

export function buildDuplicatesPlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  const duplicates = findDuplicateHints(items)
  const extra = duplicates.reduce((n, group) => n + group.extras.length, 0)
  return {
    folderId,
    folderName,
    summary: extra
      ? `Achei ${extra} cópia${extra === 1 ? '' : 's'} extra${extra === 1 ? '' : 's'} (mesmo tamanho ou nome quase igual).`
      : 'Não achei arquivos repetidos nesta pasta.',
    note: 'Só o extra vai para a Lixeira. O original fica. Nada some sem o teu OK.',
    folders: [],
    changes: [],
    duplicates,
    mode: 'duplicates',
    expenseRows: [],
    createFile: null,
    zipIds: [],
  }
}

export function buildMagicPlan(
  items: OrganizeItem[],
  folderId: string,
  folderName: string,
  mode: MagicMode,
): MagicPlan {
  if (mode === 'duplicates') return buildDuplicatesPlan(items, folderId, folderName)
  if (mode === 'junk') return buildJunkPlan(items, folderId, folderName)
  if (mode === 'expenses') return buildExpensePlan(items, folderId, folderName)
  if (mode === 'pack') return buildPackPlan(items, folderId, folderName)
  return withDuplicates(buildOrganizePlan(items, folderId, folderName), items)
}

const STOP = new Set([
  'onde', 'esta', 'este', 'essa', 'esse', 'aquele', 'aquela', 'meu', 'minha', 'meus', 'minhas',
  'o', 'a', 'os', 'as', 'de', 'da', 'do', 'das', 'dos', 'um', 'uma', 'para', 'por', 'com', 'que',
  'qual', 'acha', 'ache', 'encontrar', 'encontra', 'procura', 'procurar', 'arquivo', 'ficheiros',
  'pasta', 'aquele', 'aquela', 'nao',
])

const SYNONYMS: Record<string, string[]> = {
  comprovante: ['comprovante', 'recibo', 'boleto', 'pagamento', 'pix'],
  luz: ['luz', 'energia', 'enel', 'cemig', 'light', 'cpfl', 'elektro'],
  agua: ['agua', 'saneamento', 'cedae', 'sabesp'],
  aluguel: ['aluguel', 'renda', 'locacao', 'contrato'],
  planilha: ['xlsx', 'xls', 'csv', 'planilha', 'excel', 'ods'],
  foto: ['png', 'jpg', 'jpeg', 'webp', 'imagem', 'foto', 'screenshot', 'captura', 'print'],
  pdf: ['pdf', 'documento'],
  video: ['mp4', 'mov', 'mkv', 'webm', 'video'],
  contrato: ['contrato', 'aditivo'],
  print: ['screenshot', 'captura', 'print', 'tela'],
}

function monthShift(base: Date, months: number) {
  return new Date(base.getFullYear(), base.getMonth() + months, 1)
}

function dateFilter(question: string): { from: Date, to: Date } | null {
  const q = fold(question)
  const now = new Date()
  if (/mes passado|ultimo mes/.test(q)) {
    const from = monthShift(now, -1)
    const to = monthShift(now, 0)
    return { from, to }
  }
  if (/este mes|nesse mes|neste mes/.test(q)) {
    return { from: monthShift(now, 0), to: monthShift(now, 1) }
  }
  if (/ano passado/.test(q)) {
    return { from: new Date(now.getFullYear() - 1, 0, 1), to: new Date(now.getFullYear(), 0, 1) }
  }
  if (/este ano|neste ano/.test(q)) {
    return { from: new Date(now.getFullYear(), 0, 1), to: new Date(now.getFullYear() + 1, 0, 1) }
  }
  const year = q.match(/\b(20\d{2})\b/)
  if (year) {
    const y = Number(year[1])
    return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) }
  }
  return null
}

function searchNeedles(question: string) {
  const words = fold(question).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w))
  const needles = new Set<string>()
  words.forEach(word => {
    needles.add(word)
    const extras = SYNONYMS[word]
    if (extras) extras.forEach(extra => needles.add(extra))
  })
  return Array.from(needles)
}

export function findFilesLocally(question: string, items: OrganizeItem[]) {
  const needles = searchNeedles(question)
  const dates = dateFilter(question)
  const scored = items.map(item => {
    const hay = fold(`${item.name} ${item.mimeType} ${categoryFor(item) || ''} ${extOf(item.name)}`)
    let score = 0
    needles.forEach(needle => {
      if (hay.includes(needle)) score += needle.length > 4 ? 3 : 2
    })
    if (dates && item.modifiedTime && score > 0) {
      const t = new Date(item.modifiedTime).getTime()
      if (t >= dates.from.getTime() && t < dates.to.getTime()) score += 4
      else score -= 2
    }
    return { id: item.id, score }
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score)

  const ids = scored.map(row => row.id)
  const note = ids.length
    ? `Encontrei ${ids.length} arquivo${ids.length === 1 ? '' : 's'} nesta pasta pelos nomes, tipos e datas.`
    : 'Não achei nada nesta pasta. A busca não lê o conteúdo dos PDFs nem outras pastas.'
  return { ids, note }
}

async function zipPackFiles(
  token: string | null,
  items: OrganizeItem[],
  changes: OrganizeChange[],
  zipIds: string[],
) {
  const chosen = zipIds
    .map(id => {
      const item = items.find(file => file.id === id)
      const change = changes.find(row => row.id === id)
      if (!item) return null
      return { ...item, name: change?.toName || item.name }
    })
    .filter((file): file is OrganizeItem => Boolean(file))
  if (!chosen.length) return 0
  if (token) {
    await downloadSelectionAsZip(token, chosen, undefined, 'documentos_prontos.zip')
    return chosen.length
  }
  const zip = new JSZip()
  chosen.forEach(file => {
    zip.file(file.name, getDemoBody(file.id) || '')
  })
  const blob = await zip.generateAsync({ type: 'blob' })
  triggerBlobDownload('documentos_prontos.zip', blob)
  return chosen.length
}

export async function applyOrganizePlan(opts: {
  token: string | null
  demo: boolean
  parentId: string
  items: OrganizeItem[]
  changes: OrganizeChange[]
  trashIds: string[]
  createFile?: { name: string, text: string } | null
  zipIds?: string[]
}) {
  const folderIds = new Map<string, string>()
  for (const item of opts.items) {
    if (item.dir) folderIds.set(item.name, item.id)
  }
  let folders = 0
  let renamed = 0
  let moved = 0
  let trashed = 0
  let created = 0
  let zipped = 0

  const needed = Array.from(new Set(opts.changes.map(c => c.destFolder).filter(Boolean))) as string[]
  for (const name of needed) {
    if (folderIds.has(name)) continue
    if (opts.demo && !opts.token) {
      const createdFolder = createDemoFolder(name, opts.parentId)
      folderIds.set(name, createdFolder.id)
      folders += 1
      continue
    }
    if (!opts.token) throw new Error('Liga o Drive para aplicar a organização')
    const id = await createDriveFolder(opts.token, name, opts.parentId)
    folderIds.set(name, id)
    folders += 1
  }

  for (const change of opts.changes) {
    if (change.toName && change.toName !== change.fromName) {
      if (opts.demo && !opts.token) patchDemo(change.id, { name: change.toName })
      else if (opts.token) await renameDriveFile(opts.token, change.id, change.toName)
      renamed += 1
    }
  }

  const byDest = new Map<string, string[]>()
  for (const change of opts.changes) {
    if (!change.destFolder) continue
    const destId = folderIds.get(change.destFolder)
    if (!destId || destId === opts.parentId) continue
    const list = byDest.get(destId) || []
    list.push(change.id)
    byDest.set(destId, list)
  }
  const destMoves = Array.from(byDest.entries())
  for (let i = 0; i < destMoves.length; i++) {
    const destId = destMoves[i][0]
    const ids = destMoves[i][1]
    if (opts.demo && !opts.token) {
      for (let j = 0; j < ids.length; j++) patchDemo(ids[j], { parents: [destId] })
      moved += ids.length
      continue
    }
    if (!opts.token) throw new Error('Liga o Drive para aplicar a organização')
    await moveDriveFiles(opts.token, ids, destId, opts.items)
    moved += ids.length
  }

  for (const id of opts.trashIds) {
    if (opts.demo && !opts.token) patchDemo(id, { trashed: true })
    else if (opts.token) {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${opts.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => ({})) as { error?: { message?: string } }
        throw new Error(j.error?.message || 'Não foi possível enviar o arquivo à lixeira')
      }
    }
    trashed += 1
  }

  if (opts.createFile?.name && opts.createFile.text != null) {
    if (opts.demo && !opts.token) {
      createDemoFile(opts.createFile.name, 'text/csv', opts.parentId, opts.createFile.text)
    } else if (opts.token) {
      await writeDriveFolderFile({
        token: opts.token,
        folderId: opts.parentId,
        name: opts.createFile.name,
        text: opts.createFile.text,
      })
    } else {
      throw new Error('Liga o Drive para criar a planilha')
    }
    created += 1
  }

  if (opts.zipIds?.length) {
    zipped = await zipPackFiles(opts.token, opts.items, opts.changes, opts.zipIds)
  }

  return { folders, renamed, moved, trashed, created, zipped }
}
