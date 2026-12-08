const FOLDER = 'application/vnd.google-apps.folder'
const DOC = 'application/vnd.google-apps.document'
const SHEET = 'application/vnd.google-apps.spreadsheet'

export type DemoItem = {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime: string
  parents?: string[]
  webViewLink: string
  starred?: boolean
  trashed?: boolean
}

const bodies = new Map<string, string>()
let items: DemoItem[] = []
let seq = 1

function now() {
  return new Date().toISOString()
}

function file(partial: Omit<DemoItem, 'webViewLink' | 'modifiedTime'> & { modifiedTime?: string, body?: string }): DemoItem {
  const id = partial.id
  if (partial.body != null) bodies.set(id, partial.body)
  return {
    ...partial,
    modifiedTime: partial.modifiedTime || now(),
    webViewLink: `https://drive.google.com/file/d/${id}/view`,
  }
}

export function isDemoFileId(id?: string) {
  return Boolean(id && id.startsWith('demo-'))
}

export function resetDemoDrive() {
  seq = 1
  bodies.clear()
  const t = now()
  items = [
    file({ id: 'demo-folder-projetos', name: 'Projetos', mimeType: FOLDER, parents: ['root'] }),
    file({ id: 'demo-folder-docs', name: 'Documentos', mimeType: FOLDER, parents: ['root'] }),
    file({ id: 'demo-folder-fotos', name: 'Fotos', mimeType: FOLDER, parents: ['root'] }),
    file({
      id: 'demo-doc-welcome',
      name: 'Bem-vindo ao NovaDrive',
      mimeType: DOC,
      parents: ['root'],
      size: '4',
      starred: true,
      body: '<h1>Bem-vindo ao NovaDrive</h1><p>Isto é uma <b>demonstração</b>. Os arquivos existem só neste navegador.</p><p>Conecte o Google Drive para usar seus arquivos de verdade. Enquanto isso, experimente:</p><ul><li>Abrir este documento e apagar/escrever texto</li><li>Criar pasta, renomear, favoritar e enviar à Lixeira</li><li>Menu Ações na pasta Caixa: faxina mágica, entulho, extrair gastos ou empacotar RG/CPF</li></ul>',
    }),
    file({
      id: 'demo-sheet-vendas',
      name: 'Vendas do mês',
      mimeType: SHEET,
      parents: ['demo-folder-projetos'],
      size: '120',
      body: 'Produto,Qtd,Preço\nCafé,12,18.5\nChá,7,9.9\nBolo,4,32',
    }),
    file({
      id: 'demo-txt-notas',
      name: 'Notas da reunião.txt',
      mimeType: 'text/plain',
      parents: ['demo-folder-docs'],
      size: '80',
      body: 'Reunião 21/08\n- Revisar atalhos do editor\n- Melhorar compartilhamento\n- Organizar pastas pelo menu Ações\n',
    }),
    file({ id: 'demo-folder-src', name: 'src', mimeType: FOLDER, parents: ['demo-folder-projetos'] }),
    file({ id: 'demo-folder-lib', name: 'lib', mimeType: FOLDER, parents: ['demo-folder-projetos'] }),
    file({
      id: 'demo-js-app',
      name: 'app.js',
      mimeType: 'text/javascript',
      parents: ['demo-folder-projetos'],
      size: '64',
      body: 'export function hello(name) {\n  return `Olá, ${name}`\n}\n\nconsole.log(hello("NovaDrive"))\n',
    }),
    file({
      id: 'demo-js-main',
      name: 'main.js',
      mimeType: 'text/javascript',
      parents: ['demo-folder-src'],
      size: '80',
      body: 'const { hello } = require("math")\nconsole.log(hello("NovaDrive"))\n',
    }),
    file({
      id: 'demo-js-math',
      name: 'math.js',
      mimeType: 'text/javascript',
      parents: ['demo-folder-lib'],
      size: '70',
      body: 'function hello(name) {\n  return `Olá, ${name}`\n}\nmodule.exports = { hello }\n',
    }),
    file({
      id: 'demo-py-main',
      name: 'main.py',
      mimeType: 'text/x-python',
      parents: ['demo-folder-src'],
      size: '80',
      body: 'from helpers import greet\n\nif __name__ == "__main__":\n    print(greet("NovaDrive"))\n',
    }),
    file({
      id: 'demo-py-helpers',
      name: 'helpers.py',
      mimeType: 'text/x-python',
      parents: ['demo-folder-lib'],
      size: '60',
      body: 'def greet(name):\n    return f"Olá, {name}"\n',
    }),
    file({
      id: 'demo-html-page',
      name: 'pagina.html',
      mimeType: 'text/html',
      parents: ['demo-folder-projetos'],
      size: '90',
      body: '<!doctype html><html><body style="font-family:sans-serif"><h1>Página de exemplo</h1><p>Prévia HTML no VS Code / editor.</p></body></html>',
    }),
    file({
      id: 'demo-html-index',
      name: 'index.html',
      mimeType: 'text/html',
      parents: ['demo-folder-src'],
      size: '220',
      body: '<!doctype html>\n<html lang="pt-BR">\n<head>\n  <meta charset="utf-8">\n  <title>Site no Drive</title>\n  <link rel="stylesheet" href="../lib/style.css">\n</head>\n<body>\n  <h1>Site a correr a partir do Drive</h1>\n  <p id="out">A carregar…</p>\n  <script src="../lib/site.js"></script>\n</body>\n</html>\n',
    }),
    file({
      id: 'demo-css-style',
      name: 'style.css',
      mimeType: 'text/css',
      parents: ['demo-folder-lib'],
      size: '80',
      body: 'body { font-family: Tahoma, sans-serif; margin: 2rem; background: #f4f7fb; color: #1a2744; }\nh1 { font-size: 1.6rem; }\n',
    }),
    file({
      id: 'demo-js-site',
      name: 'site.js',
      mimeType: 'text/javascript',
      parents: ['demo-folder-lib'],
      size: '60',
      body: 'document.getElementById("out").textContent = "CSS e JS vieram de outra pasta do mesmo projeto."\n',
    }),
    file({
      id: 'demo-svg-foto',
      name: 'paisagem.svg',
      mimeType: 'image/svg+xml',
      parents: ['demo-folder-fotos'],
      size: '220',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#87ceeb"/><circle cx="260" cy="40" r="28" fill="#ffd54a"/><rect y="110" width="320" height="70" fill="#4caf50"/><text x="16" y="96" font-size="18" fill="#1a237e">Foto de demonstração</text></svg>',
    }),
    file({
      id: 'demo-trash-old',
      name: 'Rascunho antigo.txt',
      mimeType: 'text/plain',
      parents: ['root'],
      trashed: true,
      modifiedTime: t,
      size: '12',
      body: 'Arquivo na lixeira da demonstração.\n',
    }),
    file({ id: 'demo-folder-caixa', name: 'Caixa', mimeType: FOLDER, parents: ['root'] }),
    file({
      id: 'demo-pdf-img',
      name: 'IMG_4092.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '42000',
      modifiedTime: '2026-08-21T10:00:00.000Z',
      body: 'PDF de demonstração. A faxina só lê o nome, não o conteúdo.',
    }),
    file({
      id: 'demo-pdf-pix',
      name: 'comprovante_pix_mercado_R$85.90.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '18000',
      modifiedTime: '2026-08-18T14:00:00.000Z',
      body: 'Comprovante Pix de demonstração.',
    }),
    file({
      id: 'demo-pdf-luz',
      name: 'comprovante_luz_enel.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '22000',
      modifiedTime: '2026-08-10T09:00:00.000Z',
      body: 'Conta de luz de demonstração.',
    }),
    file({
      id: 'demo-pdf-luz-copy',
      name: 'comprovante_luz_enel (1).pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '22000',
      modifiedTime: '2026-08-10T09:05:00.000Z',
      body: 'Cópia do comprovante de luz.',
    }),
    file({
      id: 'demo-pdf-agua',
      name: 'boleto_agua_cedae.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '16000',
      modifiedTime: '2026-07-28T11:00:00.000Z',
      body: 'Boleto de água de demonstração.',
    }),
    file({
      id: 'demo-pdf-rg',
      name: 'foto RG.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '90000',
      modifiedTime: '2026-03-02T08:00:00.000Z',
      body: 'RG de demonstração.',
    }),
    file({
      id: 'demo-pdf-cpf',
      name: 'CPF.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '12000',
      modifiedTime: '2026-03-02T08:01:00.000Z',
      body: 'CPF de demonstração.',
    }),
    file({
      id: 'demo-pdf-end',
      name: 'comprovante_residencia.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '14000',
      modifiedTime: '2026-04-15T08:00:00.000Z',
      body: 'Comprovante de residência de demonstração.',
    }),
    file({
      id: 'demo-exe-chrome',
      name: 'ChromeSetup.exe',
      mimeType: 'application/x-msdownload',
      parents: ['demo-folder-caixa'],
      size: '1200000',
      modifiedTime: '2026-01-04T18:00:00.000Z',
      body: 'Instalador de demonstração.',
    }),
    file({
      id: 'demo-dmg-app',
      name: 'Installer.dmg',
      mimeType: 'application/x-apple-diskimage',
      parents: ['demo-folder-caixa'],
      size: '800000',
      modifiedTime: '2025-11-20T18:00:00.000Z',
      body: 'Instalador Mac de demonstração.',
    }),
    file({
      id: 'demo-shot-old',
      name: 'Screenshot_tela.png',
      mimeType: 'image/png',
      parents: ['demo-folder-caixa'],
      size: '80000',
      modifiedTime: '2025-01-12T12:00:00.000Z',
      body: 'Print antigo de demonstração.',
    }),
    file({
      id: 'demo-pix-old',
      name: 'Pix_WhatsApp_temp.pdf',
      mimeType: 'application/pdf',
      parents: ['demo-folder-caixa'],
      size: '9000',
      modifiedTime: '2025-02-01T12:00:00.000Z',
      body: 'Pix temporário antigo de demonstração.',
    }),
  ]
}

export function getDemoBody(id: string) {
  return bodies.get(id) || ''
}

export function setDemoBody(id: string, text: string) {
  bodies.set(id, text)
  const found = items.find(f => f.id === id)
  if (found) {
    found.modifiedTime = now()
    found.size = String(text.length)
  }
}

export function listDemo(folderId: string, query = '', filter: 'all' | 'images' | 'videos' | 'docs' = 'all') {
  const q = query.trim().toLowerCase()
  let next = items.filter(f => {
    if (folderId === 'trash') {
      if (!f.trashed) return false
    } else if (f.trashed) {
      return false
    } else if (folderId === 'starred') {
      if (!f.starred) return false
    } else if (folderId !== 'recent' && !q) {
      if (!(f.parents || []).includes(folderId === 'root' ? 'root' : folderId)) return false
    }
    if (q && !f.name.toLowerCase().includes(q)) return false
    return true
  })
  if (filter === 'images') next = next.filter(f => (f.mimeType || '').includes('image'))
  if (filter === 'videos') next = next.filter(f => (f.mimeType || '').includes('video'))
  if (filter === 'docs') {
    next = next.filter(f => /document|spreadsheet|text|pdf|word/i.test(f.mimeType || ''))
  }
  if (folderId === 'recent') {
    next = next.slice().sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime)).slice(0, 20)
  }
  return next.map(f => ({ ...f }))
}

function nextId(prefix: string) {
  seq += 1
  return `demo-${prefix}-${seq}`
}

export function createDemoFolder(name: string, parentId: string): DemoItem {
  const created = file({ id: nextId('folder'), name, mimeType: FOLDER, parents: [parentId || 'root'] })
  items.push(created)
  return { ...created }
}

export function createDemoFile(name: string, mimeType: string, parentId: string, body = ''): DemoItem {
  const created = file({ id: nextId('file'), name, mimeType, parents: [parentId || 'root'], body, size: String(body.length || 1) })
  items.push(created)
  return { ...created }
}

export function patchDemo(id: string, update: Partial<Pick<DemoItem, 'name' | 'starred' | 'trashed' | 'parents'>>) {
  const found = items.find(f => f.id === id)
  if (!found) return
  Object.assign(found, update, { modifiedTime: now() })
}

export function getDemoFile(id: string) {
  const found = items.find(f => f.id === id)
  return found ? { ...found } : null
}

export function copyDemoFile(id: string, destParent: string, name?: string): DemoItem | null {
  const src = items.find(f => f.id === id)
  if (!src) return null
  const created = file({
    id: nextId(src.mimeType.endsWith('folder') ? 'folder' : 'file'),
    name: name || src.name,
    mimeType: src.mimeType,
    parents: [destParent || 'root'],
    starred: src.starred,
    size: src.size,
    body: bodies.get(id) || '',
  })
  items.push(created)
  return { ...created }
}

export function deleteDemo(id: string) {
  items = items.filter(f => f.id !== id)
  bodies.delete(id)
}

resetDemoDrive()
