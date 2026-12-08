'use client'

import { useEffect, useRef, useState } from 'react'
import { copyDriveFile, createConvertedNative, loadEditableText, saveEditableFile } from '../../lib/driveDocs'
import {
  DOS_COMMANDS,
  FOLDER_ONLY_COMMANDS,
  commonPrefix,
  completeDosPath,
  foldDosName,
  formatDosTrail,
  formatLsColumns,
  humanSize,
  isBinaryForNano,
  parseDosArgs,
  quoteDosToken,
  resolveDosPath,
  searchDriveByName,
  splitDosPath,
  splitLastToken,
  splitPathPrefix,
  takeFlags,
  trailFromFolder,
  type CompleteHit,
  type DosFile,
  type DosFolder,
} from '../../lib/dosPath'
import { listChildren } from '../../lib/driveTools'
import { createDriveFolder, moveDriveFiles } from '../../lib/driveUpload'

type Folder = { id: string, name: string }

type Props = {
  token: string
  start: Folder
  onExit?: () => void
  onChanged?: () => void
}

type NanoState = {
  name: string
  parentId: string
  fileId: string
  mimeType: string
  text: string
  saved: string
  confirm: null | 'exit'
}

const HELP = [
  'ls [-l] [pasta]     Lista  |  ll = ls -l  |  dir (estilo DOS)',
  'cd <pasta>          Entra  |  cd ..  sobe  |  cd \\  raiz  |  pwd',
  'cat <arquivo>       Mostra o texto  |  head / tail / more',
  'nano <arquivo>      Editor  (^O salvar  ^X sair)  |  vi',
  'touch <arquivo>     Cria arquivo vazio',
  'mkdir <nome>        Cria pasta',
  'cp / mv / rm        Copia, move, lixeira  |  rmdir',
  'echo texto          Imprime  |  echo texto > arquivo.txt',
  'find <nome>         Procura no Drive pelo nome',
  'grep <p> [arq]      Filtra linhas (ou nomes da pasta)',
  'tree [pasta]        Arvore  |  stat / wc / du',
  'clear               Limpa a tela  |  help  |  exit',
  '',
  'Tab completa o nome.  Tab de novo lista as opcoes.',
  'Aspas para espaco:  cd "Minha pasta"   cp notas.txt \\Backup',
]

const TEXT_CAP = 2000

function kaliPath(trail: DosFolder[]): string {
  if (!trail.length) return '~'
  return `~/${trail.map(t => t.name).join('/')}`
}

function TermLine({ text }: { text: string }) {
  const err = /invalido|inválido|Falta |nao |não |Falha|erro/i.test(text)
  const ok = /criad|salvo|Pasta criada|sai$/i.test(text)
  const folderish = text.trim().endsWith('/') || text.includes('<DIR>')
  return (
    <div className={err ? 'nv-term-err' : ok ? 'nv-term-ok' : folderish ? 'nv-term-dir' : undefined}>
      {text}
    </div>
  )
}

function shortDate(iso?: string): string {
  if (!iso) return ''.padStart(16, ' ')
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''.padStart(16, ' ')
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`
}

function parseHeadCount(rest: string[], fallback: number): { n: number, path: string } {
  if (rest[0] === '-n' && rest[1]) return { n: Math.max(1, parseInt(rest[1], 10) || fallback), path: rest.slice(2).join(' ') }
  if (rest[0]?.startsWith('-n') && rest[0].length > 2) {
    return { n: Math.max(1, parseInt(rest[0].slice(2), 10) || fallback), path: rest.slice(1).join(' ') }
  }
  if (rest[0] && /^-\d+$/.test(rest[0])) {
    return { n: Math.max(1, parseInt(rest[0].slice(1), 10) || fallback), path: rest.slice(1).join(' ') }
  }
  return { n: fallback, path: rest.join(' ') }
}

function applyCompletion(before: string, dir: string, name: string, isFolder: boolean, unique: boolean): string {
  const joined = `${dir}${name}`
  const body = quoteDosToken(joined)
  if (!unique) return before + body
  if (isFolder) return body.startsWith('"') ? `${before}${body} ` : `${before}${body}\\`
  return `${before}${body} `
}

export function DosPrompt({ token, start, onExit, onChanged }: Props) {
  const [cwd, setCwd] = useState<Folder>(start.id === 'root' ? { id: 'root', name: 'C:' } : start)
  const [trail, setTrail] = useState<DosFolder[]>([])
  const [lines, setLines] = useState<string[]>([
    'NovaDrive terminal  ·  sessão Google Drive',
    'ls  cat  nano  cp  mv   ·   Tab completa nomes   ·   help',
    '',
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [nano, setNano] = useState<NanoState | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const histPos = useRef<number>(-1)
  const completingRef = useRef(false)
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLInputElement>(null)
  const nanoRef = useRef<HTMLTextAreaElement>(null)
  const cwdRef = useRef(cwd)
  const trailRef = useRef(trail)
  const inputRef = useRef(input)
  cwdRef.current = cwd
  trailRef.current = trail
  inputRef.current = input

  useEffect(() => { endRef.current?.scrollIntoView() }, [lines, busy])
  useEffect(() => { if (!nano) boxRef.current?.focus() }, [nano])
  useEffect(() => { if (nano) nanoRef.current?.focus() }, [nano])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!start.id || start.id === 'root') return
      try {
        const next = await trailFromFolder(token, start.id)
        if (cancelled) return
        setTrail(next)
        if (next.length) setCwd({ id: start.id, name: next[next.length - 1].name })
      } catch {
        /* pasta inicial do Explorer ainda serve de cwd */
      }
    })()
    return () => { cancelled = true }
  }, [token, start.id])

  const echo = (...more: string[]) => setLines(prev => [...prev, ...more])

  const goTo = async (id: string, name?: string) => {
    if (!id || id === 'root') {
      setCwd({ id: 'root', name: 'C:' })
      setTrail([])
      return
    }
    const next = await trailFromFolder(token, id)
    setTrail(next)
    setCwd({ id, name: next[next.length - 1]?.name || name || id })
  }

  const bump = () => { onChanged?.() }

  const printCandidates = async (candidates: DosFile[]) => {
    for (const c of candidates) {
      const t = await trailFromFolder(token, c.id)
      echo(`  ${formatDosTrail(t)}`)
    }
  }

  const resolve = async (
    path: string,
    opts?: { foldersOnly?: boolean, allowMissing?: boolean },
  ) => {
    const result = await resolveDosPath(token, cwdRef.current.id, path, opts)
    if (!result.ok) {
      echo(result.error)
      if (result.candidates?.length) await printCandidates(result.candidates)
      echo('')
    }
    return result
  }

  const readText = async (path: string) => {
    const found = await resolve(path)
    if (!found.ok) return null
    if (!found.target.id || found.target.isFolder) {
      echo('Arquivo nao encontrado', '')
      return null
    }
    if (isBinaryForNano(found.target.mimeType, found.target.name)) {
      echo('Arquivo binario — use o Explorer.', '')
      return null
    }
    const text = await loadEditableText(token, { id: found.target.id, mimeType: found.target.mimeType })
    return { text, name: found.target.name, file: found }
  }

  const printText = (text: string, cap = TEXT_CAP) => {
    const rows = text.split(/\r?\n/)
    echo(...rows.slice(0, cap))
    if (rows.length > cap) echo(`... (${rows.length} linhas, corte em ${cap})`)
    echo('')
  }

  const listLong = (kids: { name: string, mimeType: string, size?: string, modifiedTime?: string }[]) => {
    kids.forEach(k => {
      const dir = k.mimeType.endsWith('folder')
      echo(`${dir ? 'd' : '-'} ${humanSize(k.size).padStart(8, ' ')}  ${shortDate(k.modifiedTime)}  ${k.name}${dir ? '/' : ''}`)
    })
  }

  const run = async (raw: string) => {
    const line = raw.trim()
    echo(`└─$ ${raw}`)
    if (!line) return
    setHistory(prev => (prev[prev.length - 1] === line ? prev : [...prev.slice(-80), line]))
    histPos.current = -1
    const args = parseDosArgs(line)
    const cmd = (args[0] || '').toLowerCase()
    const rest = args.slice(1)
    try {
      if (cmd === 'help' || cmd === '?' || cmd === 'man') { echo(...HELP, ''); return }
      if (cmd === 'cls' || cmd === 'clear') { setLines([]); return }
      if (cmd === 'exit' || cmd === 'logout') { onExit?.(); return }

      if (cmd === 'cd' || cmd === 'chdir' || cmd === 'pwd') {
        if (cmd === 'pwd' || rest.length === 0) {
          echo(kaliPath(trailRef.current), '')
          return
        }
        const dest = rest.join(' ')
        if (dest === '.') return
        const found = await resolve(dest, { foldersOnly: true })
        if (!found.ok) return
        await goTo(found.target.id, found.target.name)
        return
      }

      if (cmd === 'dir' || cmd === 'ls' || cmd === 'll') {
        const { flags, args: paths } = takeFlags(rest)
        const long = cmd === 'dir' || cmd === 'll' || flags.has('l')
        const targetPath = paths[0]
        const target = targetPath
          ? await resolve(targetPath, { foldersOnly: true })
          : { ok: true as const, target: { id: cwdRef.current.id, name: cwdRef.current.name, isFolder: true, mimeType: '' }, parentId: cwdRef.current.id }
        if (!target.ok) return
        const kids = await listChildren(token, target.target.id)
        if (cmd === 'dir') {
          const label = target.target.id === cwdRef.current.id ? formatDosTrail(trailRef.current) : target.target.name
          echo(` Volume no Drive: ${label}`, '')
        }
        if (long) listLong(kids)
        else {
          const names = kids.map(k => k.mimeType.endsWith('folder') ? `${k.name}/` : k.name)
          echo(...(names.length ? formatLsColumns(names) : ['(vazia)']))
        }
        echo(`        ${kids.length} arquivo(s)`, '')
        return
      }

      if (cmd === 'mkdir' || cmd === 'md') {
        if (!rest[0]) { echo('Falta o nome da pasta', ''); return }
        const rawPath = rest.join(' ')
        const { absolute, parts } = splitDosPath(rawPath)
        if (!parts.length) { echo('Falta o nome da pasta', ''); return }
        const newName = parts[parts.length - 1]
        let parentId = absolute ? 'root' : cwdRef.current.id
        if (parts.length > 1) {
          const parentPath = (absolute ? '\\' : '') + parts.slice(0, -1).join('\\')
          const parent = await resolve(parentPath, { foldersOnly: true })
          if (!parent.ok) return
          parentId = parent.target.id
        }
        await createDriveFolder(token, newName, parentId)
        echo('Pasta criada no Drive', '')
        bump()
        return
      }

      if (cmd === 'del' || cmd === 'erase' || cmd === 'rm' || cmd === 'rmdir') {
        if (!rest[0]) { echo('Falta o nome', ''); return }
        const { args: paths } = takeFlags(rest)
        const found = await resolve(paths.join(' ') || rest.join(' '))
        if (!found.ok) return
        if (!found.target.id) { echo('Arquivo nao encontrado', ''); return }
        if (cmd === 'rmdir' && !found.target.isFolder) { echo('rmdir e so para pastas', ''); return }
        await fetch(`https://www.googleapis.com/drive/v3/files/${found.target.id}`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ trashed: true }),
        })
        echo('Movido para a lixeira', '')
        bump()
        return
      }

      if (cmd === 'ren' || cmd === 'rename') {
        if (rest.length < 2) { echo('Uso: ren <atual> <novo>', ''); return }
        const found = await resolve(rest[0])
        if (!found.ok) return
        if (!found.target.id) { echo('Arquivo nao encontrado', ''); return }
        await fetch(`https://www.googleapis.com/drive/v3/files/${found.target.id}`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: rest.slice(1).join(' ') }),
        })
        echo('Renomeado', '')
        bump()
        return
      }

      if (cmd === 'type' || cmd === 'cat' || cmd === 'more' || cmd === 'less') {
        if (!rest[0]) { echo('Uso: cat <arquivo>', ''); return }
        const cap = cmd === 'more' || cmd === 'less' ? 200 : TEXT_CAP
        for (const path of rest) {
          if (rest.length > 1) echo(`==> ${path} <==`)
          const got = await readText(path)
          if (got) printText(got.text, cap)
        }
        return
      }

      if (cmd === 'head' || cmd === 'tail') {
        const { n, path } = parseHeadCount(rest, 10)
        if (!path) { echo(`Uso: ${cmd} [-n 20] <arquivo>`, ''); return }
        const got = await readText(path)
        if (!got) return
        const rows = got.text.split(/\r?\n/)
        echo(...(cmd === 'head' ? rows.slice(0, n) : rows.slice(-n)), '')
        return
      }

      if (cmd === 'wc') {
        if (!rest[0]) { echo('Uso: wc <arquivo>', ''); return }
        const got = await readText(rest.join(' '))
        if (!got) return
        const rows = got.text.split(/\r?\n/)
        const words = got.text.trim() ? got.text.trim().split(/\s+/).length : 0
        echo(`${rows.length} ${words} ${got.text.length} ${got.name}`, '')
        return
      }

      if (cmd === 'stat') {
        if (!rest[0]) { echo('Uso: stat <arquivo>', ''); return }
        const found = await resolve(rest.join(' '))
        if (!found.ok) return
        if (!found.target.id) { echo('Nao encontrado', ''); return }
        echo(
          `  Nome: ${found.target.name}`,
          `  Tipo: ${found.target.isFolder ? 'pasta' : found.target.mimeType}`,
          `  Id:   ${found.target.id}`,
          '',
        )
        return
      }

      if (cmd === 'du') {
        const target = rest[0]
          ? await resolve(rest[0], { foldersOnly: true })
          : { ok: true as const, target: { id: cwdRef.current.id, name: cwdRef.current.name, isFolder: true, mimeType: '' }, parentId: cwdRef.current.id }
        if (!target.ok) return
        const kids = await listChildren(token, target.target.id)
        let total = 0
        kids.forEach(k => {
          const n = Number(k.size || 0)
          if (Number.isFinite(n)) total += n
          echo(`${humanSize(k.size).padStart(8, ' ')}  ${k.name}${k.mimeType.endsWith('folder') ? '/' : ''}`)
        })
        echo(`${humanSize(String(total)).padStart(8, ' ')}  total`, '')
        return
      }

      if (cmd === 'tree') {
        let depth = 2
        const paths: string[] = []
        for (let i = 0; i < rest.length; i++) {
          if (rest[i] === '-L' && rest[i + 1]) {
            depth = Math.min(4, parseInt(rest[i + 1], 10) || 2)
            i += 1
            continue
          }
          if (rest[i] && /^-\d+$/.test(rest[i])) {
            depth = Math.min(4, parseInt(rest[i].slice(1), 10) || 2)
            continue
          }
          if (rest[i]?.startsWith('-')) continue
          paths.push(rest[i])
        }
        const target = paths[0]
          ? await resolve(paths[0], { foldersOnly: true })
          : { ok: true as const, target: { id: cwdRef.current.id, name: cwdRef.current.name, isFolder: true, mimeType: '' }, parentId: cwdRef.current.id }
        if (!target.ok) return
        const acc = [`${target.target.name}/`]
        const kids = await listChildren(token, target.target.id)
        const printLevel = async (folderId: string, prefix: string, level: number) => {
          if (level > depth || acc.length > 80) return
          const items = level === 1 ? kids : await listChildren(token, folderId)
          for (let i = 0; i < items.length; i++) {
            if (acc.length > 80) break
            const k = items[i]
            const last = i === items.length - 1
            const folder = k.mimeType.endsWith('folder')
            acc.push(`${prefix}${last ? '\\-- ' : '+-- '}${k.name}${folder ? '/' : ''}`)
            if (folder && level < depth) {
              await printLevel(k.id, `${prefix}${last ? '    ' : '|   '}`, level + 1)
            }
          }
        }
        await printLevel(target.target.id, '', 1)
        echo(...acc, acc.length > 80 ? '... (corte)' : '', '')
        return
      }

      if (cmd === 'find') {
        const q = rest.join(' ').replace(/^\.\s*/, '')
        if (!q) { echo('Uso: find <nome>', ''); return }
        const hits = await searchDriveByName(token, q, 30)
        if (!hits.length) { echo('Nada encontrado', ''); return }
        for (const h of hits) {
          const t = h.mimeType.endsWith('folder') ? await trailFromFolder(token, h.id) : await trailFromFolder(token, (h.parents && h.parents[0]) || cwdRef.current.id)
          const base = formatDosTrail(t)
          echo(h.mimeType.endsWith('folder') ? base : `${base}${base.endsWith('\\') ? '' : '\\'}${h.name}`)
        }
        echo(`        ${hits.length} resultado(s)`, '')
        return
      }

      if (cmd === 'grep') {
        if (!rest[0]) { echo('Uso: grep <texto> [arquivo]', ''); return }
        const needle = rest[0]
        const filePath = rest.slice(1).join(' ')
        if (filePath) {
          const got = await readText(filePath)
          if (!got) return
          const hit = got.text.split(/\r?\n/).filter(l => l.toLowerCase().includes(needle.toLowerCase()))
          echo(...(hit.length ? hit.slice(0, 200) : ['(sem ocorrencias)']), '')
          return
        }
        const kids = await listChildren(token, cwdRef.current.id)
        const hit = kids.filter(k => k.name.toLowerCase().includes(needle.toLowerCase()))
        echo(...(hit.length ? hit.map(k => `${k.mimeType.endsWith('folder') ? k.name + '/' : k.name}`) : ['(sem ocorrencias)']), '')
        return
      }

      if (cmd === 'echo') {
        const rawArgs = line.slice(line.toLowerCase().indexOf('echo') + 4)
        const redir = rawArgs.match(/^(.*?)(?:\s*)(>>|>)(\s*)(.*)$/)
        if (redir && redir[4]) {
          const text = redir[1].trim().replace(/^["']|["']$/g, '')
          const destPath = redir[4].trim().replace(/^["']|["']$/g, '')
          const dest = await resolve(destPath, { allowMissing: true })
          if (!dest.ok) return
          if (dest.target.id && dest.target.isFolder) { echo('Destino e uma pasta', ''); return }
          if (dest.target.id && redir[2] === '>>') {
            const prev = await loadEditableText(token, { id: dest.target.id, mimeType: dest.target.mimeType })
            await saveEditableFile(token, { id: dest.target.id, name: dest.target.name, mimeType: dest.target.mimeType, parents: [dest.parentId] }, `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${text}\n`)
          } else if (dest.target.id) {
            await saveEditableFile(token, { id: dest.target.id, name: dest.target.name, mimeType: dest.target.mimeType, parents: [dest.parentId] }, `${text}\n`)
          } else {
            await createConvertedNative(token, dest.target.name, dest.parentId || cwdRef.current.id, 'text/plain', `${text}\n` || ' ', 'text/plain')
          }
          echo(`Escrito ${dest.target.name}`, '')
        bump()
          return
        }
        echo(rest.join(' '), '')
        return
      }

      if (cmd === 'touch') {
        if (!rest[0]) { echo('Uso: touch <arquivo>', ''); return }
        const found = await resolve(rest.join(' '), { allowMissing: true })
        if (!found.ok) return
        if (found.target.id) { echo(found.target.name, ''); return }
        await createConvertedNative(token, found.target.name, found.parentId || cwdRef.current.id, 'text/plain', ' ', 'text/plain')
        echo(`Criado ${found.target.name}`, '')
        bump()
        return
      }

      if (cmd === 'cp' || cmd === 'copy') {
        if (rest.length < 2) { echo('Uso: cp <origem> <destino>', ''); return }
        const src = await resolve(rest[0])
        if (!src.ok) return
        if (!src.target.id) { echo('Origem nao encontrada', ''); return }
        const dest = await resolve(rest.slice(1).join(' '), { allowMissing: true })
        if (!dest.ok) return
        let destFolder = dest.parentId
        let destName = dest.target.name
        if (dest.target.id && dest.target.isFolder) {
          destFolder = dest.target.id
          destName = src.target.name
        } else if (dest.target.id && !dest.target.isFolder) {
          destFolder = dest.parentId
          destName = dest.target.name
        }
        const copied = await copyDriveFile(token, src.target.id, destFolder || 'root', destName)
        echo(`Copiado -> ${copied.name}`, '')
        bump()
        return
      }

      if (cmd === 'mv' || cmd === 'move') {
        if (rest.length < 2) { echo('Uso: mv <origem> <destino>', ''); return }
        const src = await resolve(rest[0])
        if (!src.ok) return
        if (!src.target.id) { echo('Origem nao encontrada', ''); return }
        const dest = await resolve(rest.slice(1).join(' '), { allowMissing: true })
        if (!dest.ok) return
        let destFolder = dest.parentId
        let destName = dest.target.name
        if (dest.target.id && dest.target.isFolder) {
          destFolder = dest.target.id
          destName = src.target.name
        }
        if (destFolder && destFolder !== src.parentId) {
          await moveDriveFiles(token, [src.target.id], destFolder, [{ id: src.target.id, parents: [src.parentId] }])
        }
        if (destName && destName !== src.target.name) {
          await fetch(`https://www.googleapis.com/drive/v3/files/${src.target.id}`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: destName }),
          })
        }
        echo(`Movido -> ${destName}`, '')
        bump()
        return
      }

      if (cmd === 'nano' || cmd === 'edit' || cmd === 'vi' || cmd === 'vim') {
        if (!rest[0]) { echo('Uso: nano <arquivo>', ''); return }
        const found = await resolve(rest.join(' '), { allowMissing: true })
        if (!found.ok) return
        if (found.target.isFolder && found.target.id) { echo('nano e para arquivos, nao pastas.', ''); return }
        if (found.target.id && isBinaryForNano(found.target.mimeType, found.target.name)) {
          echo('Arquivo binario — abra no Explorer.', '')
          return
        }
        let text = ''
        if (found.target.id) {
          text = await loadEditableText(token, { id: found.target.id, mimeType: found.target.mimeType })
        }
        setNano({
          name: found.target.name,
          parentId: found.parentId || cwdRef.current.id,
          fileId: found.target.id,
          mimeType: found.target.mimeType || 'text/plain',
          text,
          saved: text,
          confirm: null,
        })
        echo(`Abrindo nano: ${found.target.name}`, '')
        return
      }

      echo(`Comando ou nome de arquivo invalido: ${cmd}`, '')
    } catch (e: any) {
      echo(e?.message || 'Erro no Drive', '')
    }
  }

  const complete = async () => {
    const line = inputRef.current
    const { before, token: partial } = splitLastToken(line)
    const first = parseDosArgs(line)[0] || ''
    const completingCmd = !before.trim()
    let hits: CompleteHit[] = []

    try {
      if (completingCmd) {
        const needle = foldDosName(partial)
        hits = DOS_COMMANDS.filter(c => c.startsWith(needle)).map(name => ({ name, isFolder: false }))
        if (!hits.length || partial.includes('\\') || partial.includes('/')) {
          hits = await completeDosPath(token, cwdRef.current.id, partial, false)
        }
      } else {
        const foldersOnly = FOLDER_ONLY_COMMANDS.has(first.toLowerCase())
        hits = await completeDosPath(token, cwdRef.current.id, partial, foldersOnly)
      }
    } catch {
      return
    }

    if (!hits.length) return

    const { dir, name: prefixName } = splitPathPrefix(partial)
    const names = hits.map(h => h.name)
    const shared = commonPrefix(names)
    const unique = hits.length === 1
    const canExtend = shared.length > prefixName.length

    if (unique || canExtend) {
      const name = unique ? hits[0].name : shared
      const isFolder = unique ? hits[0].isFolder : false
      const next = applyCompletion(before, dir, name, isFolder, unique)
      setInput(next)
      return
    }

    echo(`└─$ ${line}`)
    echo(...formatLsColumns(hits.map(h => h.isFolder ? `${h.name}/` : h.name)), '')
  }

  const dirty = Boolean(nano && nano.text !== nano.saved)

  const saveNano = async () => {
    if (!nano) return
    setBusy(true)
    try {
      if (nano.fileId) {
        await saveEditableFile(token, { id: nano.fileId, name: nano.name, mimeType: nano.mimeType, parents: [nano.parentId] }, nano.text)
        setNano(n => n ? { ...n, saved: n.text, confirm: null } : n)
        echo(`Escrito ${nano.name}`, '')
        bump()
      } else {
        const created = await createConvertedNative(token, nano.name, nano.parentId || cwdRef.current.id, 'text/plain', nano.text || ' ', 'text/plain')
        setNano(n => n ? { ...n, fileId: created.id, mimeType: created.mimeType || 'text/plain', saved: n.text, confirm: null } : n)
        echo(`Escrito ${created.name}`, '')
        bump()
      }
    } catch (e: any) {
      echo(e?.message || 'Falha ao salvar', '')
    } finally {
      setBusy(false)
    }
  }

  const closeNano = () => {
    setNano(null)
    echo('nano: sai', '')
  }

  const requestCloseNano = () => {
    if (!nano) return
    if (nano.text !== nano.saved) {
      setNano({ ...nano, confirm: 'exit' })
      return
    }
    closeNano()
  }

  return (
    <div className="nv-term" onClick={() => (nano ? nanoRef.current : boxRef.current)?.focus()}>
      <div className="nv-term-scan" aria-hidden="true" />
      {nano ? (
        <div className="nv-nano" onClick={e => e.stopPropagation()}>
          <div className="nv-nano-bar">
            <span>nano</span>
            <span className="truncate">{nano.name}{dirty ? ' *' : ''}</span>
          </div>
          <textarea
            ref={nanoRef}
            value={nano.text}
            onChange={e => setNano(n => n ? { ...n, text: e.target.value, confirm: null } : n)}
            onKeyDown={e => {
              if (e.ctrlKey && (e.key === 'o' || e.key === 'O')) {
                e.preventDefault()
                void saveNano()
              }
              if (e.ctrlKey && (e.key === 'x' || e.key === 'X')) {
                e.preventDefault()
                requestCloseNano()
              }
              if (e.ctrlKey && (e.key === 'g' || e.key === 'G')) {
                e.preventDefault()
                echo('nano: ^O salvar   ^X sair   ^G esta ajuda')
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                requestCloseNano()
              }
            }}
            className="nv-nano-body"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
          <div className="nv-nano-foot">
            {nano.confirm === 'exit' ? (
              <>
                <span>Salvar alterações em {nano.name}?</span>
                <button type="button" onClick={async () => { await saveNano(); closeNano() }}>S</button>
                <button type="button" onClick={closeNano}>N</button>
                <button type="button" onClick={() => setNano({ ...nano, confirm: null })}>Cancela</button>
              </>
            ) : (
              <>
                <span><b>^O</b> Salvar</span>
                <span><b>^X</b> Sair</span>
                <span><b>^G</b> Ajuda</span>
                {busy && <span>Gravando no Drive...</span>}
              </>
            )}
          </div>
        </div>
      ) : null}
      <div className="nv-term-out">
        {lines.map((l, i) => <TermLine key={i} text={l} />)}
        {busy && !nano && <div className="nv-term-muted">executando…</div>}
        <div ref={endRef} />
      </div>
      <form
        className="nv-term-in"
        onSubmit={async e => {
          e.preventDefault()
          if (nano) return
          const v = input
          setInput('')
          setBusy(true)
          await run(v)
          setBusy(false)
        }}
      >
        <div className="nv-term-prompt" aria-hidden="true">
          <span className="nv-term-dim">┌──(</span>
          <span className="nv-term-user">user</span>
          <span className="nv-term-dim">㉿</span>
          <span className="nv-term-host">novadrive</span>
          <span className="nv-term-dim">)-[</span>
          <span className="nv-term-path">{kaliPath(trail)}</span>
          <span className="nv-term-dim">]</span>
        </div>
        <label className="nv-term-row">
          <span className="nv-term-dollar">└─$</span>
          <input
            ref={boxRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={async e => {
              if (e.key === 'Tab') {
                e.preventDefault()
                e.stopPropagation()
                if (nano || completingRef.current) return
                completingRef.current = true
                try {
                  await complete()
                } finally {
                  completingRef.current = false
                  boxRef.current?.focus()
                }
                return
              }
              if (nano || busy) return
              if (e.ctrlKey && (e.key === 'r' || e.key === 'R')) {
                e.preventDefault()
                const q = inputRef.current.toLowerCase()
                const hit = [...history].reverse().find(h => h.toLowerCase().includes(q) && h !== inputRef.current)
                if (hit) setInput(hit)
                return
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault()
                if (!history.length) return
                const next = histPos.current < 0 ? history.length - 1 : Math.max(0, histPos.current - 1)
                histPos.current = next
                setInput(history[next] || '')
                return
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                if (histPos.current < 0) return
                const next = histPos.current + 1
                if (next >= history.length) {
                  histPos.current = -1
                  setInput('')
                } else {
                  histPos.current = next
                  setInput(history[next] || '')
                }
              }
            }}
            className="nv-term-input"
            aria-label="Comando do terminal"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            disabled={Boolean(nano)}
          />
        </label>
      </form>
    </div>
  )
}
