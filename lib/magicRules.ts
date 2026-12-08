import type { OrganizeChange, OrganizeItem, OrganizePlan } from './organizeFolder'

export type MagicMode = 'organize' | 'duplicates' | 'junk' | 'expenses' | 'pack'

export type ExpenseRow = {
  id: string
  arquivo: string
  data: string
  local: string
  valor: string
}

export type MagicPlan = OrganizePlan & {
  mode: MagicMode
  expenseRows: ExpenseRow[]
  createFile: { name: string, text: string } | null
  zipIds: string[]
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

function stemOf(name: string) {
  const ext = extOf(name)
  return ext ? name.slice(0, -ext.length) : name
}

const LABELS: { label: string, words: string[] }[] = [
  { label: 'Conta_Luz', words: ['luz', 'energia', 'enel', 'cemig', 'cpfl', 'elektro', 'light'] },
  { label: 'Conta_Agua', words: ['agua', 'cedae', 'sabesp'] },
  { label: 'Conta_Internet', words: ['internet', 'vivo', 'claro', 'net_combo'] },
  { label: 'Pix', words: ['pix'] },
  { label: 'Boleto', words: ['boleto'] },
  { label: 'Nota_Fiscal', words: ['notafiscal', 'nota_fiscal', 'nfe'] },
  { label: 'RG', words: ['rg', 'identidade'] },
  { label: 'CPF', words: ['cpf'] },
  { label: 'Residencia', words: ['residencia', 'endereco'] },
  { label: 'Renda', words: ['renda', 'holerite', 'contracheque'] },
  { label: 'Contrato_Aluguel', words: ['aluguel', 'locacao'] },
  { label: 'Contrato', words: ['contrato'] },
  { label: 'Comprovante', words: ['comprovante', 'recibo', 'pagamento'] },
  { label: 'Print', words: ['screenshot', 'captura', 'print'] },
  { label: 'Foto', words: ['img_', 'dsc', 'dcim', 'foto'] },
]

const CATEGORY_WORDS: { folder: string, words: string[] }[] = [
  { folder: 'Comprovantes', words: ['comprovante', 'recibo', 'boleto', 'pagamento', 'pix', 'nf', 'notafiscal', 'nota_fiscal', 'conta_luz', 'conta_agua', 'enel', 'cedae'] },
  { folder: 'Contratos', words: ['contrato', 'aditivo', 'procuracao'] },
  { folder: 'Fotos', words: ['screenshot', 'captura', 'print', 'tela'] },
  { folder: 'Instaladores', words: ['setup', 'installer', 'instalador'] },
]

export function categoryFor(item: OrganizeItem): string | null {
  if (item.dir) return null
  const mime = item.mimeType || ''
  const name = fold(item.name)
  const keyHit = CATEGORY_WORDS.find(row => row.words.some(w => name.includes(w)))
  if (keyHit) return keyHit.folder
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|bmp|svg)$/i.test(item.name)) return 'Fotos'
  if (mime.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(item.name)) return 'Videos'
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(item.name)) return 'Audio'
  if (/spreadsheet|excel|\.xlsx?$|\.ods$|\.csv$/i.test(`${mime} ${item.name}`)) return 'Planilhas'
  if (/presentation|powerpoint|\.pptx?$|\.odp$/i.test(`${mime} ${item.name}`)) return 'Apresentacoes'
  if (/pdf|document|msword|text\/|markdown|\.(pdf|docx?|odt|txt|md|rtf)$/i.test(`${mime} ${item.name}`)) return 'Documentos'
  if (/\.(zip|rar|7z|tar|gz)$/i.test(item.name)) return 'Compactados'
  if (/\.(exe|msi|dmg|apk|pkg)$/i.test(item.name)) return 'Instaladores'
  return 'Outros'
}

export function semanticLabel(item: OrganizeItem) {
  const n = fold(item.name)
  const hit = LABELS.find(row => row.words.some(w => n.includes(w)))
  return hit?.label || null
}

export function suggestName(item: OrganizeItem) {
  const date = (item.modifiedTime || '').slice(0, 10)
  const ext = extOf(item.name)
  const label = semanticLabel(item)
  if (date && label) return `${date}_${label}${ext}`
  let stem = stemOf(item.name)
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/_?\(\d+\)$/g, '')
    .replace(/_?(copia|copy|final|editado)$/gi, '')
    .replace(/^_+|_+$/g, '')
  const generic = /^(img|image|foto|scan|scanner|screenshot|captura|documento|sem_?titulo|untitled|novo|new|download|arquivo|file|imagem)[_-]?\d*$/i
  const camera = /^(IMG|DSC|DCIM|Screenshot|Captura|Scan)[_-]?\d+/i
  if (date && (generic.test(stem) || camera.test(stem))) return `${date}_${stem}${ext}`
  if (date && /sem_?nome|sem_?titulo|untitled|copia|\(\d+\)/i.test(item.name) && !stem.startsWith(date)) {
    return `${date}_${stem}${ext}`
  }
  const next = `${stem}${ext}`
  return next === item.name ? item.name : next
}

function uniqueNames(changes: OrganizeChange[], items: OrganizeItem[]) {
  const used = new Set(items.map(i => i.name))
  return changes.map(change => {
    if (change.toName === change.fromName) return change
    let name = change.toName
    if (!used.has(name) || items.some(i => i.id === change.id && i.name === name)) {
      used.delete(change.fromName)
      used.add(name)
      return change
    }
    const ext = extOf(name)
    const stem = stemOf(name)
    let n = 2
    while (used.has(`${stem}_${n}${ext}`)) n += 1
    name = `${stem}_${n}${ext}`
    used.delete(change.fromName)
    used.add(name)
    return { ...change, toName: name }
  })
}

function emptyPlan(folderId: string, folderName: string, mode: MagicMode, summary: string, note: string): MagicPlan {
  return {
    folderId,
    folderName,
    summary,
    note,
    folders: [],
    changes: [],
    duplicates: [],
    mode,
    expenseRows: [],
    createFile: null,
    zipIds: [],
  }
}

export function buildOrganizePlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  const loose = items.filter(i => !i.dir)
  const counts = new Map<string, number>()
  const tagged = loose.map(item => {
    const cat = categoryFor(item)
    if (cat) counts.set(cat, (counts.get(cat) || 0) + 1)
    return { item, cat }
  })
  const changes: OrganizeChange[] = []
  for (const { item, cat } of tagged) {
    const toName = suggestName(item)
    const dest = cat && (counts.get(cat) || 0) >= 2 ? cat : null
    if (toName === item.name && !dest) continue
    changes.push({
      id: item.id,
      fromName: item.name,
      toName,
      destFolder: dest,
      reason: dest && toName !== item.name
        ? `Pasta ${dest} e nome no padrão data + tipo`
        : dest ? `Juntar em ${dest}` : 'Nome no padrão data + tipo',
    })
  }
  const next = uniqueNames(changes, items)
  const folders = Array.from(new Set(next.map(c => c.destFolder).filter(Boolean))) as string[]
  return {
    ...emptyPlan(
      folderId,
      folderName,
      'organize',
      next.length
        ? `Sugerimos organizar ${next.length} arquivo${next.length === 1 ? '' : 's'}${folders.length ? ` em ${folders.length} pasta${folders.length === 1 ? '' : 's'}` : ''}.`
        : 'Esta pasta já parece arrumada pelos nomes e tipos.',
      'Faxina por tipo, data e palavras no nome. Não abrimos o conteúdo dos PDFs.',
    ),
    folders,
    changes: next,
  }
}

function ageDays(item: OrganizeItem) {
  if (!item.modifiedTime) return 0
  const t = new Date(item.modifiedTime).getTime()
  if (!Number.isFinite(t)) return 0
  return (Date.now() - t) / 86400000
}

export function buildJunkPlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  const changes: OrganizeChange[] = []
  for (const item of items) {
    if (item.dir) continue
    const name = fold(item.name)
    const days = ageDays(item)
    let reason = ''
    if (/\.(exe|msi|dmg|apk|pkg)$/i.test(item.name) || /setup|installer|instalador/.test(name)) {
      reason = 'Instalador — costuma sobrar depois de usar'
    } else if ((/screenshot|captura|print|tela/.test(name) || /^screenshot/i.test(item.name)) && days >= 180) {
      reason = `Print com ${Math.max(1, Math.floor(days / 30))} meses — provavelmente já não serve`
    } else if (/pix/.test(name) && (/temp|tmp|whatsapp|print|captura/.test(name) || days >= 90)) {
      reason = days >= 90 ? `Pix com mais de ${Math.floor(days / 30)} meses` : 'Pix com cara de comprovante temporário'
    } else if ((/comprovante|recibo/.test(name)) && days >= 180) {
      reason = 'Comprovante com mais de 6 meses — podes arquivar'
    }
    if (!reason) continue
    changes.push({
      id: item.id,
      fromName: item.name,
      toName: item.name,
      destFolder: 'Arquivo_Morto',
      reason,
    })
  }
  return {
    ...emptyPlan(
      folderId,
      folderName,
      'junk',
      changes.length
        ? `Achei ${changes.length} arquivo${changes.length === 1 ? '' : 's'} que parecem entulho.`
        : 'Não achei instaladores, prints velhos nem Pix antigos nesta pasta.',
      'Podes arquivar em Arquivo_Morto ou mandar à Lixeira. Nada some sem confirmares.',
    ),
    folders: changes.length ? ['Arquivo_Morto'] : [],
    changes,
  }
}

function dateFromName(name: string, fallback?: string) {
  const iso = name.match(/(20\d{2})[-_.](\d{2})[-_.](\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const br = name.match(/(\d{2})[-_.](\d{2})[-_.](20\d{2})/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  return (fallback || '').slice(0, 10)
}

function moneyFromName(name: string) {
  const folded = fold(name).replace(',', '.')
  const real = folded.match(/r\$\s*(\d+(?:\.\d{2})?)/)
  if (real) return real[1].includes('.') ? real[1] : `${real[1]}.00`
  const cents = folded.match(/(\d+\.\d{2})/)
  return cents ? cents[1] : ''
}

function placeFromName(name: string) {
  const n = fold(stemOf(name))
    .replace(/comprovante|recibo|boleto|pagamento|pix|nota|fiscal|conta/g, ' ')
    .replace(/luz|energia|agua|internet/g, ' ')
    .replace(/20\d{2}|r\$|\d+[._]\d{2}|\d{2}[._]\d{2}/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (!n) {
    if (/luz|energia|enel|cemig/.test(fold(name))) return 'Luz'
    if (/agua|cedae/.test(fold(name))) return 'Água'
    if (/pix/.test(fold(name))) return 'Pix'
    return ''
  }
  return n.split(' ').slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function looksLikeExpense(item: OrganizeItem) {
  const n = fold(item.name)
  return /comprovante|recibo|boleto|pagamento|pix|nota|nfe|conta_|luz|agua/.test(n)
}

function csvCell(value: string) {
  const v = String(value || '')
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function buildExpensePlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  const rows = items.filter(i => !i.dir && looksLikeExpense(i)).map(item => ({
    id: item.id,
    arquivo: item.name,
    data: dateFromName(item.name, item.modifiedTime) || '',
    local: placeFromName(item.name),
    valor: moneyFromName(item.name),
  }))
  const csv = [
    'Data,Local,Valor,Arquivo',
    ...rows.map(r => [r.data, r.local, r.valor, r.arquivo].map(csvCell).join(',')),
  ].join('\n') + '\n'
  return {
    ...emptyPlan(
      folderId,
      folderName,
      'expenses',
      rows.length
        ? `Dá para montar ${rows.length} linha${rows.length === 1 ? '' : 's'} em RESUMO_GASTOS.csv a partir dos nomes.`
        : 'Nenhum nome nesta pasta parece comprovante, nota ou Pix.',
      'A planilha sai dos nomes e das datas do Drive. Se o valor não estiver no nome, a coluna fica vazia. O Excel e o Sheets abrem o CSV.',
    ),
    expenseRows: rows,
    createFile: rows.length ? { name: 'RESUMO_GASTOS.csv', text: csv } : null,
  }
}

const PACK_ORDER: { label: string, words: string[] }[] = [
  { label: 'RG', words: ['rg', 'identidade', 'cnh'] },
  { label: 'CPF', words: ['cpf'] },
  { label: 'Residencia', words: ['residencia', 'endereco'] },
  { label: 'Renda', words: ['renda', 'holerite', 'contracheque'] },
  { label: 'Nascimento', words: ['nascimento'] },
  { label: 'Passaporte', words: ['passaporte'] },
]

export function buildPackPlan(items: OrganizeItem[], folderId: string, folderName: string): MagicPlan {
  const hits: { item: OrganizeItem, label: string, order: number }[] = []
  items.filter(i => !i.dir).forEach(item => {
    const n = fold(item.name)
    const idx = PACK_ORDER.findIndex(row => row.words.some(w => n.includes(w)))
    if (idx < 0) return
    hits.push({ item, label: PACK_ORDER[idx].label, order: idx })
  })
  hits.sort((a, b) => a.order - b.order || a.item.name.localeCompare(b.item.name, 'pt-BR'))
  const changes: OrganizeChange[] = hits.map((hit, i) => {
    const num = String(i + 1).padStart(2, '0')
    return {
      id: hit.item.id,
      fromName: hit.item.name,
      toName: `${num}_${hit.label}${extOf(hit.item.name)}`,
      destFolder: 'Para_enviar',
      reason: 'Nome numerado para envio',
    }
  })
  const next = uniqueNames(changes, items)
  return {
    ...emptyPlan(
      folderId,
      folderName,
      'pack',
      next.length
        ? `Pacote com ${next.length} documento${next.length === 1 ? '' : 's'} em Para_enviar, prontos para ZIP.`
        : 'Não achei RG, CPF, residência, renda ou passaporte pelos nomes.',
      'Só usa o que o nome já diz. Depois de confirmares, baixa o ZIP.',
    ),
    folders: next.length ? ['Para_enviar'] : [],
    changes: next,
    zipIds: next.map(c => c.id),
  }
}
