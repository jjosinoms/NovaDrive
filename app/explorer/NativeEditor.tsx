'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createConvertedNative,
  createDriveNativeFile,
  defaultNativeName,
  driveEditUrl,
  isGoogleDocument,
  isGoogleSpreadsheet,
  loadEditableText,
  loadPreviewHtml,
  nativeMime,
  normalizeGrid,
  parseCsv,
  saveEditableFile,
  toCsv,
  type DriveDocRef,
} from '../../lib/driveDocs'
import { EditorMenu, type MenuGroup } from './EditorMenu'
import { NamePrompt } from './NamePrompt'
import { ConfirmDialog } from './ConfirmDialog'
import { OfficeRibbon } from './OfficeRibbon'
import { ShareDialog } from './ShareDialog'
import { colLabel as a1Col, displayCell, formatNumber } from '../../lib/sheetFormula'
import { eventInside, typingElement } from '../../lib/keyboardTarget'
import { isDemoFileId } from '../../lib/demoDrive'

export type EditorFile = {
  id: string
  name: string
  mimeType: string
  parents?: string[]
  webViewLink?: string
}

type Props = {
  token: string
  file: EditorFile
  compact?: boolean
  active?: boolean
  onReplaced?: (next: DriveDocRef) => void
  onOpenFile?: (next: DriveDocRef) => void
  onToast?: (message: string, opts?: { tone?: 'info' | 'error' | 'success', title?: string }) => void
  onAskGemini?: (files: DriveDocRef[]) => void
}

type Cell = { r: number, c: number }
type CellStyle = {
  fill?: string
  color?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  num?: 'currency' | 'percent' | 'decimal'
}

function extractBodyHtml(html: string) {
  const match = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)
  return (match ? match[1] : html).trim()
}

function plainToHtml(text: string) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  if (!text) return '<p><br></p>'
  return text.split('\n').map(line => `<p>${esc(line) || '<br>'}</p>`).join('')
}

function htmlToPlain(html: string) {
  if (typeof document === 'undefined') return html.replace(/<[^>]+>/g, ' ')
  const d = document.createElement('div')
  d.innerHTML = html
  return d.innerText || ''
}

function colLabel(index: number) {
  return a1Col(index)
}

function emptyRow(cols: number) {
  return Array.from({ length: cols }, () => '')
}

function insertRow(rows: string[][], at: number) {
  const cols = rows[0]?.length || 8
  const next = rows.map(r => r.slice())
  next.splice(Math.max(0, Math.min(at, next.length)), 0, emptyRow(cols))
  return next
}

function deleteRow(rows: string[][], at: number) {
  if (rows.length <= 1) return rows.map(r => r.slice())
  return rows.filter((_, i) => i !== at)
}

function insertCol(rows: string[][], at: number) {
  return rows.map(r => {
    const next = r.slice()
    next.splice(Math.max(0, Math.min(at, next.length)), 0, '')
    return next
  })
}

function deleteCol(rows: string[][], at: number) {
  if ((rows[0]?.length || 0) <= 1) return rows.map(r => r.slice())
  return rows.map(r => r.filter((_, i) => i !== at))
}

function sortByCol(rows: string[][], col: number, dir: 'asc' | 'desc') {
  const copy = rows.map(r => r.slice())
  copy.sort((a, b) => {
    const av = (a[col] || '').trim()
    const bv = (b[col] || '').trim()
    if (!av && !bv) return 0
    if (!av) return 1
    if (!bv) return -1
    const an = Number(av.replace(',', '.'))
    const bn = Number(bv.replace(',', '.'))
    if (!Number.isNaN(an) && !Number.isNaN(bn)) return dir === 'asc' ? an - bn : bn - an
    return dir === 'asc' ? av.localeCompare(bv, 'pt-BR') : bv.localeCompare(av, 'pt-BR')
  })
  return copy
}

function shownCell(rows: string[][], r: number, c: number, st: CellStyle, editing: boolean) {
  if (editing) return rows[r]?.[c] || ''
  const value = displayCell(rows, r, c)
  if (!st.num || !String(value).trim()) return value
  return formatNumber(value, st.num)
}

function downloadBlob(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

function printContent(title: string, body: string, kind: 'pre' | 'table' | 'html' = 'pre') {
  const w = window.open('', '_blank')
  if (!w) return
  const safeTitle = title.replace(/</g, '&lt;')
  const html = kind === 'table'
    ? `<table border="1" cellspacing="0" cellpadding="4">${body}</table>`
    : kind === 'html'
      ? `<style>body{font:16px/1.55 Arial,Helvetica,sans-serif;max-width:760px;margin:32px auto;color:#222}img{max-width:100%}</style>${body}`
      : `<pre style="font:14px Tahoma,sans-serif;white-space:pre-wrap">${body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`
  w.document.write(`<!doctype html><title>${safeTitle}</title>${html}`)
  w.document.close()
  w.focus()
  w.print()
}

function SheetGrid({
  rows,
  selected,
  readOnly,
  styles,
  onSelect,
  onChange,
}: {
  rows: string[][]
  selected: Cell
  readOnly?: boolean
  styles: Record<string, CellStyle>
  onSelect: (cell: Cell) => void
  onChange: (rows: string[][]) => void
}) {
  const setCell = (r: number, c: number, value: string) => {
    onChange(rows.map((row, i) => i === r ? row.map((cell, j) => j === c ? value : cell) : row))
  }
  return (
    <div className="h-full overflow-auto bg-white nv-sheet-wrap">
      <table className="border-collapse text-[12px] min-w-full">
        <thead>
          <tr>
            <th className="nv-sheet-corner" />
            {rows[0]?.map((_, c) => (
              <th
                key={c}
                className={`nv-sheet-col ${selected.c === c ? 'nv-sheet-on' : ''}`}
                onClick={() => onSelect({ r: selected.r, c })}
              >
                {colLabel(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              <td
                className={`nv-sheet-row ${selected.r === r ? 'nv-sheet-on' : ''}`}
                onClick={() => onSelect({ r, c: selected.c })}
              >
                {r + 1}
              </td>
              {row.map((cell, c) => {
                const on = selected.r === r && selected.c === c
                const st = styles[`${r},${c}`] || {}
                const shown = shownCell(rows, r, c, st, on && !readOnly)
                return (
                  <td
                    key={c}
                    className={`nv-sheet-cell ${on ? 'nv-sheet-cell-on' : ''}`}
                    style={{
                      background: st.fill,
                      color: st.color,
                      fontWeight: st.bold ? 700 : undefined,
                      fontStyle: st.italic ? 'italic' : undefined,
                      textDecoration: st.underline ? 'underline' : undefined,
                    }}
                  >
                    {readOnly || !on ? (
                      <button type="button" className="nv-sheet-val" onClick={() => onSelect({ r, c })}>
                        {shown}
                      </button>
                    ) : (
                      <input
                        value={cell}
                        autoFocus
                        onFocus={() => onSelect({ r, c })}
                        onChange={e => setCell(r, c, e.target.value)}
                        className="w-full min-w-[92px] px-1.5 py-1 outline-none bg-transparent"
                        aria-label={`Célula ${colLabel(c)}${r + 1}`}
                      />
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function NativeEditor({ token, file, compact, active = true, onReplaced, onOpenFile, onToast, onAskGemini }: Props) {
  const isSheet = isGoogleSpreadsheet(file.mimeType) || file.mimeType === 'text/csv' || file.name.toLowerCase().endsWith('.csv')
  const [text, setText] = useState('')
  const [html, setHtml] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [dirty, setDirty] = useState(false)
  const [help, setHelp] = useState(false)
  const [reloadAsk, setReloadAsk] = useState(false)
  const [saveAsName, setSaveAsName] = useState<string | null>(null)
  const [findAsk, setFindAsk] = useState<{ mode: 'text' | 'sheet', q: string } | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [linkAsk, setLinkAsk] = useState<string | null>(null)
  const [imageAsk, setImageAsk] = useState<string | null>(null)
  const [cellStyle, setCellStyle] = useState<Record<string, CellStyle>>({})
  const [sel, setSel] = useState<Cell>({ r: 0, c: 0 })
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const docRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const savedRange = useRef<Range | null>(null)
  const histRef = useRef<string[]>([''])
  const histPos = useRef(0)
  const activeRef = useRef(active)
  activeRef.current = active

  const applyText = (next: string, record = true) => {
    setText(next)
    setDirty(true)
    setStatus('')
    if (!record) return
    const stack = histRef.current.slice(0, histPos.current + 1)
    stack.push(next)
    if (stack.length > 80) stack.shift()
    histRef.current = stack
    histPos.current = stack.length - 1
  }

  const undo = () => {
    if (histPos.current <= 0) return
    histPos.current -= 1
    const next = histRef.current[histPos.current]
    setText(next)
    setDirty(true)
    if (!isSheet && docRef.current) docRef.current.innerHTML = next
  }

  const redo = () => {
    if (histPos.current >= histRef.current.length - 1) return
    histPos.current += 1
    const next = histRef.current[histPos.current]
    setText(next)
    setDirty(true)
    if (!isSheet && docRef.current) docRef.current.innerHTML = next
  }

  const doReload = async () => {
    setReloadAsk(false)
    setLoading(true)
    setError('')
    try {
      const [body, preview] = await Promise.all([
        loadEditableText(token, file),
        isGoogleDocument(file.mimeType) ? loadPreviewHtml(token, file) : Promise.resolve(null),
      ])
      const next = preview ? extractBodyHtml(preview) : (isSheet ? body : plainToHtml(body))
      setText(next)
      setHtml(preview || '')
      histRef.current = [next]
      histPos.current = 0
      setDirty(false)
      setStatus('Recarregado do Drive.')
      if (!isSheet && docRef.current) docRef.current.innerHTML = next || '<p><br></p>'
    } catch (e: any) {
      setError(e?.message || 'Falha ao recarregar')
    }
    setLoading(false)
  }

  const reload = async () => {
    if (dirty) {
      setReloadAsk(true)
      return
    }
    await doReload()
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setStatus('')
    setDirty(false)
    const load = async () => {
      try {
        const [body, preview] = await Promise.all([
          loadEditableText(token, file),
          isGoogleDocument(file.mimeType) ? loadPreviewHtml(token, file) : Promise.resolve(null),
        ])
        if (cancelled) return
        const next = preview ? extractBodyHtml(preview) : (isSheet ? body : plainToHtml(body))
        setText(next)
        setHtml(preview || '')
        histRef.current = [next]
        histPos.current = 0
      } catch (e: any) {
        if (!cancelled) {
          setText('')
          setHtml('')
          setError(e?.message || 'Não foi possível abrir com a sessão atual')
        }
      }
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [token, file.id, file.mimeType, compact, isSheet])

  useEffect(() => {
    if (isSheet || loading || !docRef.current) return
    docRef.current.innerHTML = text || '<p><br></p>'
    if (!compact) {
      docRef.current.focus()
      const sel = window.getSelection()
      if (sel && docRef.current.firstChild) {
        const range = document.createRange()
        range.selectNodeContents(docRef.current)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
        savedRange.current = range.cloneRange()
      }
    }
  }, [file.id, loading, isSheet])

  const grid = useMemo(() => isSheet ? normalizeGrid(parseCsv(text)) : [], [isSheet, text])

  const setGrid = (next: string[][]) => applyText(toCsv(next))

  const save = async () => {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      const payload = isSheet ? text : (docRef.current?.innerHTML || text)
      const result = await saveEditableFile(token, file, isSheet || isGoogleDocument(file.mimeType) || file.mimeType === 'text/html' ? payload : htmlToPlain(payload))
      setDirty(false)
      setStatus(result.replaced ? 'Salvo no Drive (nova cópia na mesma pasta).' : 'Salvo no Drive.')
      if (result.replaced) onReplaced?.(result.file)
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  const saveAs = () => setSaveAsName(file.name)

  const confirmSaveAs = async () => {
    const name = saveAsName?.trim()
    if (!name) return
    setSaving(true)
    setError('')
    try {
      const parent = file.parents?.[0] || 'root'
      const payload = isSheet ? text : htmlToPlain(docRef.current?.innerHTML || text)
      const created = await createConvertedNative(token, name, parent, file.mimeType, payload, isSheet ? 'text/csv' : 'text/plain')
      setDirty(false)
      setSaveAsName(null)
      setStatus('Cópia salva no Drive.')
      onOpenFile?.(created)
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar como')
    }
    setSaving(false)
  }

  const createNew = async (kind: 'document' | 'spreadsheet') => {
    try {
      const created = await createDriveNativeFile(token, defaultNativeName(kind), nativeMime(kind), file.parents?.[0] || 'root')
      onOpenFile?.(created)
    } catch (e: any) {
      setError(e?.message || 'Não foi possível criar o arquivo')
    }
  }

  const saveDocSelection = () => {
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || !docRef.current) return
    if (!docRef.current.contains(sel.anchorNode)) return
    savedRange.current = sel.getRangeAt(0).cloneRange()
  }

  const restoreDocSelection = () => {
    const el = docRef.current
    if (!el) return
    el.focus()
    const range = savedRange.current
    if (!range) return
    const sel = window.getSelection()
    if (!sel) return
    sel.removeAllRanges()
    try { sel.addRange(range) } catch { /* node was replaced */ }
  }

  const runTextCommand = async (cmd: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    if (!isSheet) {
      restoreDocSelection()
      docRef.current?.focus()
    } else {
      areaRef.current?.focus()
    }
    if (cmd === 'paste' && !isSheet) {
      try {
        const clip = await navigator.clipboard.readText()
        document.execCommand('insertText', false, clip)
        markDoc()
        return
      } catch { /* fall through to execCommand */ }
    }
    document.execCommand(cmd === 'selectAll' ? 'selectAll' : cmd)
    if (!isSheet) markDoc()
  }

  const runFindText = (q: string) => {
    if (docRef.current) {
      docRef.current.focus()
      const found = (window as unknown as { find?: (s: string) => boolean }).find?.(q)
      setStatus(found ? `Encontrado: ${q}` : `Não encontrado: ${q}`)
      return
    }
    const el = areaRef.current
    const from = el ? Math.max(el.selectionStart, 0) : 0
    const idx = text.toLowerCase().indexOf(q.toLowerCase(), el && el.selectionEnd !== el.selectionStart ? el.selectionEnd : from)
    const hit = idx >= 0 ? idx : text.toLowerCase().indexOf(q.toLowerCase())
    if (hit < 0) {
      setStatus(`Não encontrado: ${q}`)
      return
    }
    if (el) {
      el.focus()
      el.setSelectionRange(hit, hit + q.length)
    }
    setStatus(`Encontrado na posição ${hit + 1}`)
  }

  const findText = () => setFindAsk({ mode: 'text', q: '' })

  const insertAtCursor = (chunk: string) => {
    if (!isSheet && docRef.current) {
      restoreDocSelection()
      docRef.current.focus()
      document.execCommand('insertText', false, chunk)
      markDoc()
      return
    }
    const el = areaRef.current
    if (!el) {
      applyText(text + chunk)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    applyText(text.slice(0, start) + chunk + text.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + chunk.length
      el.setSelectionRange(pos, pos)
    })
  }

  const runFindSheet = (q: string) => {
    const needle = q.toLowerCase()
    const start = sel.r * 1000 + sel.c + 1
    const cells: { r: number, c: number, v: string }[] = []
    grid.forEach((row, r) => row.forEach((v, c) => cells.push({ r, c, v })))
    const ordered = [...cells.slice(start), ...cells.slice(0, start)]
    const hit = ordered.find(cell => cell.v.toLowerCase().includes(needle))
    if (!hit) {
      setStatus(`Não encontrado: ${q}`)
      return
    }
    setSel({ r: hit.r, c: hit.c })
    setStatus(`Encontrado em ${colLabel(hit.c)}${hit.r + 1}`)
  }

  const findSheet = () => setFindAsk({ mode: 'sheet', q: '' })

  const copyCell = async () => {
    const v = grid[sel.r]?.[sel.c] || ''
    try { await navigator.clipboard.writeText(v) } catch {}
    setStatus('Célula copiada')
  }

  const cutCell = async () => {
    await copyCell()
    const next = grid.map((row, i) => i === sel.r ? row.map((c, j) => j === sel.c ? '' : c) : row)
    setGrid(next)
  }

  const pasteCell = async () => {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip.includes('\t') || clip.includes('\n')) {
        const block = parseCsv(clip.replace(/\t/g, ','))
        const next = grid.map(r => r.slice())
        block.forEach((row, i) => {
          row.forEach((v, j) => {
            const r = sel.r + i
            const c = sel.c + j
            if (!next[r]) next[r] = emptyRow(next[0].length)
            while (next[r].length <= c) next[r].push('')
            next.forEach(line => { while (line.length <= c) line.push('') })
            next[r][c] = v
          })
        })
        setGrid(normalizeGrid(next, next.length, next[0].length))
        return
      }
      const next = grid.map((row, i) => i === sel.r ? row.map((c, j) => j === sel.c ? clip : c) : row)
      setGrid(next)
    } catch {
      setError('Não foi possível colar. Permita a área de transferência.')
    }
  }

  const clearCell = () => {
    const next = grid.map((row, i) => i === sel.r ? row.map((c, j) => j === sel.c ? '' : c) : row)
    setGrid(next)
  }

  const putFormula = (kind: 'sum' | 'avg' | 'count') => {
    const col = colLabel(sel.c)
    const last = Math.max(1, grid.reduce((m, row, i) => (row[sel.c] || '').trim() ? i + 1 : m, 1))
    const fn = kind === 'sum' ? 'SOMA' : kind === 'avg' ? 'MÉDIA' : 'COUNT'
    let r = last
    let next = grid.map(row => row.slice())
    if (r >= next.length) next = insertRow(next, next.length)
    next[r][sel.c] = `=${fn}(${col}1:${col}${last})`
    setGrid(next)
    setSel({ r, c: sel.c })
    setStatus(`${fn} em ${col}${r + 1}`)
  }

  const patchStyle = (partial: CellStyle) => {
    const key = `${sel.r},${sel.c}`
    setCellStyle(prev => ({ ...prev, [key]: { ...prev[key], ...partial } }))
  }

  const markDoc = () => {
    const html = docRef.current?.innerHTML || ''
    applyText(html)
    saveDocSelection()
  }

  const runDoc = (cmd: string, value?: string) => {
    restoreDocSelection()
    docRef.current?.focus()
    if (cmd === 'undo') { undo(); return }
    if (cmd === 'redo') { redo(); return }
    if (cmd === 'print') {
      printContent(file.name, docRef.current?.innerHTML || text, 'html')
      return
    }
    if (cmd === 'bold') document.execCommand('bold')
    if (cmd === 'italic') document.execCommand('italic')
    if (cmd === 'underline') document.execCommand('underline')
    if (cmd === 'font' && value) document.execCommand('fontName', false, value)
    if (cmd === 'size' && value) document.execCommand('fontSize', false, value)
    if (cmd === 'block' && value) document.execCommand('formatBlock', false, `<${value}>`)
    if (cmd === 'align' && value) document.execCommand(`justify${value[0].toUpperCase()}${value.slice(1)}`)
    if (cmd === 'ul') document.execCommand('insertUnorderedList')
    if (cmd === 'ol') document.execCommand('insertOrderedList')
    if (cmd === 'color' && value) document.execCommand('foreColor', false, value)
    if (cmd === 'highlight' && value) {
      document.execCommand('hiliteColor', false, value)
      document.execCommand('backColor', false, value)
    }
    if (cmd === 'link') { setLinkAsk('https://'); return }
    if (cmd === 'image') { setImageAsk('https://'); return }
    if (cmd === 'clear') document.execCommand('removeFormat')
    markDoc()
  }

  const runSheet = (cmd: string, value?: string) => {
    if (cmd === 'undo') { undo(); return }
    if (cmd === 'redo') { redo(); return }
    if (cmd === 'print') {
      const body = grid.map((row, r) => `<tr>${row.map((_, c) => `<td>${shownCell(grid, r, c, cellStyle[`${r},${c}`] || {}, false).replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('')
      printContent(file.name, body, 'table')
      return
    }
    const key = `${sel.r},${sel.c}`
    if (cmd === 'bold') patchStyle({ bold: !cellStyle[key]?.bold })
    if (cmd === 'italic') patchStyle({ italic: !cellStyle[key]?.italic })
    if (cmd === 'underline') patchStyle({ underline: !cellStyle[key]?.underline })
    if (cmd === 'color' && value) patchStyle({ color: value })
    if (cmd === 'fill' && value) patchStyle({ fill: value })
    if (cmd === 'currency' || cmd === 'percent' || cmd === 'decimal') patchStyle({ num: cmd })
    if (cmd === 'sum') putFormula('sum')
    if (cmd === 'avg') putFormula('avg')
    if (cmd === 'count') putFormula('count')
    if (cmd === 'insertRow') { setGrid(insertRow(grid, sel.r + 1)); setSel({ r: sel.r + 1, c: sel.c }) }
    if (cmd === 'insertCol') { setGrid(insertCol(grid, sel.c + 1)); setSel({ r: sel.r, c: sel.c + 1 }) }
    if (cmd === 'sortAsc') setGrid(sortByCol(grid, sel.c, 'asc'))
    if (cmd === 'sortDesc') setGrid(sortByCol(grid, sel.c, 'desc'))
  }

  const officeCommand = (cmd: string, value?: string) => {
    if (isSheet) runSheet(cmd, value)
    else runDoc(cmd, value)
  }

  const putSum = () => putFormula('sum')

  const moveSel = (dr: number, dc: number, wrap = false) => {
    const cols = grid[0]?.length || 1
    let r = sel.r + dr
    let c = sel.c + dc
    let next = grid
    if (wrap && c >= cols) { c = 0; r += 1 }
    if (wrap && c < 0) { c = cols - 1; r -= 1 }
    if (r < 0) r = 0
    if (c < 0) c = 0
    if (r >= next.length) {
      next = insertRow(next, next.length)
      setGrid(next)
    } else if (!wrap && c >= (next[0]?.length || 0)) {
      next = insertCol(next, next[0]?.length || 0)
      setGrid(next)
    }
    c = Math.min(c, Math.max(0, (next[0]?.length || 1) - 1))
    r = Math.min(r, Math.max(0, next.length - 1))
    setSel({ r, c })
  }

  const googleUrl = driveEditUrl(file.id, file.mimeType, file.webViewLink)

  useEffect(() => {
    if (compact || isSheet) return
    const onSel = () => saveDocSelection()
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [compact, isSheet])

  useEffect(() => {
    if (compact) return
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('[role="dialog"]')) return
      const inEditor = eventInside(rootRef.current, e.target)
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (ctrl && k === 's') {
        e.preventDefault()
        if (!saving) void save()
        return
      }
      if (!inEditor) return
      if (ctrl && k === 'z') {
        if (isSheet) {
          e.preventDefault()
          undo()
        }
        return
      }
      if (ctrl && k === 'y') {
        if (isSheet) {
          e.preventDefault()
          redo()
        }
        return
      }
      if (ctrl && k === 'f') {
        e.preventDefault()
        if (isSheet) findSheet()
        else findText()
        return
      }
      if (ctrl && k === 'p') {
        e.preventDefault()
        officeCommand('print')
        return
      }
      if (isSheet && ctrl && (k === 'b' || k === 'i' || k === 'u')) {
        e.preventDefault()
        runSheet(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline')
        return
      }
      if (isSheet && e.key === 'Tab') {
        e.preventDefault()
        moveSel(0, e.shiftKey ? -1 : 1, true)
        return
      }
      if (isSheet && e.key === 'Enter' && !ctrl) {
        e.preventDefault()
        moveSel(e.shiftKey ? -1 : 1, 0)
        return
      }
      if (isSheet && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()
        moveSel(e.key === 'ArrowUp' ? -1 : 1, 0)
        return
      }
      if (isSheet && (e.key === 'Delete' || e.key === 'Backspace') && !ctrl) {
        const field = typingElement(e.target)
        if (field instanceof HTMLInputElement && field.value.length > 0) return
        e.preventDefault()
        clearCell()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const fileMenu: MenuGroup = {
    id: 'file',
    label: 'Arquivo',
    items: [
      { label: 'Novo documento', onClick: () => createNew('document') },
      { label: 'Nova planilha', onClick: () => createNew('spreadsheet') },
      { sep: true },
      { label: 'Salvar', shortcut: 'Ctrl+S', disabled: saving || !dirty, onClick: save },
      { label: 'Salvar como...', onClick: saveAs },
      { label: 'Recarregar do Drive', onClick: reload },
      { sep: true },
      { label: isSheet ? 'Exportar CSV' : 'Exportar TXT', onClick: () => downloadBlob(isSheet ? `${file.name}.csv` : `${file.name}.txt`, isSheet ? text : htmlToPlain(text), isSheet ? 'text/csv' : 'text/plain') },
      { label: 'Imprimir', shortcut: 'Ctrl+P', onClick: () => {
        if (isSheet) {
          const body = grid.map((row, r) => `<tr>${row.map((_, c) => `<td>${shownCell(grid, r, c, cellStyle[`${r},${c}`] || {}, false).replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('')
          printContent(file.name, body, 'table')
        } else {
          printContent(file.name, docRef.current?.innerHTML || text, 'html')
        }
      } },
      { sep: true },
      { label: 'Copiar link do Drive', disabled: isDemoFileId(file.id), onClick: async () => {
        try {
          await navigator.clipboard.writeText(googleUrl)
          setStatus('Link copiado')
          onToast?.(`Link de “${file.name}” copiado.`, { tone: 'success', title: 'Link' })
        } catch {
          setStatus('Não foi possível copiar o link')
          onToast?.('Não foi possível copiar o link. Permita a área de transferência.', { tone: 'error' })
        }
      } },
      { label: 'Compartilhar...', disabled: !token || isDemoFileId(file.id), onClick: () => setShareOpen(true) },
      { label: 'Abrir no Google', disabled: isDemoFileId(file.id), onClick: () => window.open(googleUrl, '_blank', 'noreferrer') },
    ],
  }

  const editMenu: MenuGroup = isSheet ? {
    id: 'edit',
    label: 'Editar',
    items: [
      { label: 'Desfazer', shortcut: 'Ctrl+Z', disabled: histPos.current <= 0, onClick: undo },
      { label: 'Refazer', shortcut: 'Ctrl+Y', disabled: histPos.current >= histRef.current.length - 1, onClick: redo },
      { sep: true },
      { label: 'Recortar célula', onClick: cutCell },
      { label: 'Copiar célula', onClick: copyCell },
      { label: 'Colar', onClick: pasteCell },
      { label: 'Limpar célula', onClick: clearCell },
      { sep: true },
      { label: 'Localizar...', shortcut: 'Ctrl+F', onClick: findSheet },
    ],
  } : {
    id: 'edit',
    label: 'Editar',
    items: [
      { label: 'Desfazer', shortcut: 'Ctrl+Z', disabled: histPos.current <= 0, onClick: undo },
      { label: 'Refazer', shortcut: 'Ctrl+Y', disabled: histPos.current >= histRef.current.length - 1, onClick: redo },
      { sep: true },
      { label: 'Recortar', shortcut: 'Ctrl+X', onClick: () => runTextCommand('cut') },
      { label: 'Copiar', shortcut: 'Ctrl+C', onClick: () => runTextCommand('copy') },
      { label: 'Colar', shortcut: 'Ctrl+V', onClick: () => runTextCommand('paste') },
      { label: 'Selecionar tudo', shortcut: 'Ctrl+A', onClick: () => runTextCommand('selectAll') },
      { sep: true },
      { label: 'Localizar...', shortcut: 'Ctrl+F', onClick: findText },
    ],
  }

  const insertMenu: MenuGroup = isSheet ? {
    id: 'insert',
    label: 'Inserir',
    items: [
      { label: 'Linha acima', onClick: () => { setGrid(insertRow(grid, sel.r)); setSel({ r: sel.r, c: sel.c }) } },
      { label: 'Linha abaixo', onClick: () => { setGrid(insertRow(grid, sel.r + 1)); setSel({ r: sel.r + 1, c: sel.c }) } },
      { label: 'Coluna à esquerda', onClick: () => { setGrid(insertCol(grid, sel.c)) } },
      { label: 'Coluna à direita', onClick: () => { setGrid(insertCol(grid, sel.c + 1)); setSel({ r: sel.r, c: sel.c + 1 }) } },
      { sep: true },
      { label: 'Excluir linha', onClick: () => { setGrid(deleteRow(grid, sel.r)); setSel({ r: Math.max(0, sel.r - 1), c: sel.c }) } },
      { label: 'Excluir coluna', onClick: () => { setGrid(deleteCol(grid, sel.c)); setSel({ r: sel.r, c: Math.max(0, sel.c - 1) }) } },
    ],
  } : {
    id: 'insert',
    label: 'Inserir',
    items: [
      { label: 'Data e hora', onClick: () => insertAtCursor(new Date().toLocaleString('pt-BR')) },
      { label: 'Link...', onClick: () => runDoc('link') },
      { label: 'Imagem...', onClick: () => runDoc('image') },
      { sep: true },
      { label: 'Quebra de linha', onClick: () => {
        restoreDocSelection()
        docRef.current?.focus()
        document.execCommand('insertParagraph')
        markDoc()
      } },
    ],
  }

  const extraMenu: MenuGroup = isSheet ? {
    id: 'data',
    label: 'Dados',
    items: [
      { label: `Ordenar coluna ${colLabel(sel.c)} A→Z`, onClick: () => setGrid(sortByCol(grid, sel.c, 'asc')) },
      { label: `Ordenar coluna ${colLabel(sel.c)} Z→A`, onClick: () => setGrid(sortByCol(grid, sel.c, 'desc')) },
      { sep: true },
      { label: `Somar coluna ${colLabel(sel.c)}`, onClick: putSum },
    ],
  } : {
    id: 'format',
    label: 'Formatar',
    items: [
      { label: 'Negrito', shortcut: 'Ctrl+B', onClick: () => runDoc('bold') },
      { label: 'Itálico', shortcut: 'Ctrl+I', onClick: () => runDoc('italic') },
      { label: 'Sublinhado', shortcut: 'Ctrl+U', onClick: () => runDoc('underline') },
      { sep: true },
      { label: 'Alinhar à esquerda', onClick: () => runDoc('align', 'left') },
      { label: 'Centralizar', onClick: () => runDoc('align', 'center') },
      { label: 'Alinhar à direita', onClick: () => runDoc('align', 'right') },
      { label: 'Justificar', onClick: () => runDoc('align', 'full') },
      { sep: true },
      { label: 'Limpar formatação', onClick: () => runDoc('clear') },
    ],
  }

  const helpMenu: MenuGroup = {
    id: 'help',
    label: 'Ajuda',
    items: [
      { label: isSheet ? 'Sobre a planilha' : 'Sobre o documento', onClick: () => setHelp(true) },
    ],
  }

  const menus = [fileMenu, editMenu, insertMenu, extraMenu, helpMenu]

  if (loading) {
    return <div className="h-full p-3 text-[12px] bg-white">Abrindo com a sessão do Drive...</div>
  }

  const cellRef = `${colLabel(sel.c)}${sel.r + 1}`
  const cellValue = grid[sel.r]?.[sel.c] || ''

  return (
    <div ref={rootRef} className="relative h-full min-h-0 flex flex-col nv-office">
      {!compact && (
        <div className="nv-office-head">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wide text-[var(--nv-muted)]">{isSheet ? 'Planilhas' : 'Documentos'}</div>
            <h2 className="font-semibold truncate text-[15px]">{file.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="win-outset nv-btn px-3" disabled={saving || !dirty} onClick={() => { void save() }}>Salvar</button>
            <button type="button" className="nv-share-btn" disabled={!token || isDemoFileId(file.id)} onClick={() => setShareOpen(true)}>Compartilhar</button>
            {isDemoFileId(file.id) ? null : <a href={googleUrl} target="_blank" rel="noreferrer" className="win-outset nv-btn px-3">Abrir no Google</a>}
          </div>
        </div>
      )}
      {!compact && <EditorMenu menus={menus} />}
      {!compact && <OfficeRibbon kind={isSheet ? 'sheet' : 'doc'} onCommand={officeCommand} onPreserve={saveDocSelection} />}
      {isSheet && !compact && (
        <div className="nv-fx">
          <span className="nv-fx-name">{cellRef}</span>
          <span className="nv-fx-icon">fx</span>
          <input
            value={cellValue}
            onChange={e => {
              const next = grid.map((row, i) => i === sel.r ? row.map((c, j) => j === sel.c ? e.target.value : c) : row)
              setGrid(next)
            }}
            className="nv-fx-input"
            placeholder="Valor ou fórmula, ex. =SOMA(A1:A10)"
            aria-label="Barra de fórmulas"
          />
        </div>
      )}
      {error && <div className="px-3 py-1.5 text-[13px] text-red-700 bg-[#fff0f0]">{error}</div>}
      <div className={`flex-1 min-h-0 ${isSheet ? 'bg-white' : 'nv-docs-canvas'}`}>
        {isSheet ? (
          <SheetGrid
            rows={compact ? grid.slice(0, 8).map(r => r.slice(0, 4)) : grid}
            selected={sel}
            readOnly={compact}
            styles={cellStyle}
            onSelect={setSel}
            onChange={setGrid}
          />
        ) : compact ? (
          <iframe title={file.name} sandbox="" srcDoc={html || text} className="w-full h-full border-0 bg-white" />
        ) : (
          <div
            ref={docRef}
            className="nv-docs-page"
            contentEditable
            suppressContentEditableWarning
            spellCheck
            role="textbox"
            aria-multiline="true"
            onInput={markDoc}
            onMouseUp={saveDocSelection}
            onKeyUp={saveDocSelection}
            aria-label="Documento"
          />
        )}
      </div>
      {!compact && (
        <div className="nv-office-status">
          <span>
            {isSheet
              ? `${cellRef} · ${grid.length} linhas × ${grid[0]?.length || 0} colunas`
              : `${htmlToPlain(text).length} caractere(s)`}
            {dirty ? ' · modificado' : ''}
            {status ? ` · ${status}` : ''}
          </span>
          <span>{saving ? 'Salvando no Drive...' : 'Pronto'}</span>
        </div>
      )}
      {help && (
        <div className="absolute inset-0 z-[130] bg-black/40 flex items-center justify-center p-3" onClick={() => setHelp(false)}>
          <div className="w-full max-w-[420px] xp-window text-black" onClick={e => e.stopPropagation()}>
            <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
              <span>{isSheet ? 'Ajuda — Planilha' : 'Ajuda — Documento'}</span>
              <button type="button" onClick={() => setHelp(false)} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]">X</button>
            </div>
            <div className="p-3 text-[12px] space-y-2">
              {isSheet ? (
                <ul className="list-disc ml-5 space-y-1">
                  <li>A barra superior segue o Drive: moeda, %, negrito, SOMA/MÉDIA e inserir linhas.</li>
                  <li>Arquivo: salvar, salvar como, exportar CSV, imprimir, compartilhar, abrir no Google.</li>
                  <li>Editar: desfazer, recortar/copiar/colar célula, localizar.</li>
                  <li>Inserir: linhas e colunas na célula selecionada.</li>
                  <li>Dados: ordenar a coluna ativa e somar os números dela. Fórmulas: =SOMA(A1:A10).</li>
                  <li>Tab / Enter movem a célula. Del apaga o conteúdo se a célula estiver vazia.</li>
                  <li>Ctrl+S salva no Drive. Ctrl+Z/Y desfaz e refaz.</li>
                </ul>
              ) : (
                <ul className="list-disc ml-5 space-y-1">
                  <li>A barra superior segue o Drive: negrito, fonte, tamanho, listas, link e imagem.</li>
                  <li>Arquivo: salvar, salvar como, exportar TXT, imprimir, compartilhar, abrir no Google.</li>
                  <li>Editar: desfazer, recortar/copiar/colar, localizar.</li>
                  <li>Inserir: data/hora, link e imagem. Clique na página para escrever; Del e Backspace apagam o texto.</li>
                  <li>Ctrl+S salva no Drive. Ctrl+B / I / U formatam. Ctrl+Z/Y desfaz e refaz.</li>
                </ul>
              )}
              <div className="flex justify-end">
                <button type="button" onClick={() => setHelp(false)} className="win-outset px-4 py-1">OK</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {reloadAsk && (
        <ConfirmDialog
          title="Recarregar do Drive"
          body="Há alterações não salvas. Descartar e recarregar o arquivo?"
          confirmLabel="Descartar"
          danger
          onCancel={() => setReloadAsk(false)}
          onConfirm={() => { void doReload() }}
        />
      )}
      {saveAsName !== null && (
        <NamePrompt
          title="Salvar como"
          label="Nome do arquivo"
          value={saveAsName}
          confirmLabel="Salvar"
          busy={saving}
          onChange={setSaveAsName}
          onCancel={() => { if (!saving) setSaveAsName(null) }}
          onConfirm={() => { void confirmSaveAs() }}
        />
      )}
      {findAsk && (
        <NamePrompt
          title={findAsk.mode === 'sheet' ? 'Localizar na planilha' : 'Localizar'}
          label="Texto"
          value={findAsk.q}
          confirmLabel="Localizar"
          onChange={q => setFindAsk({ ...findAsk, q })}
          onCancel={() => setFindAsk(null)}
          onConfirm={() => {
            const q = findAsk.q.trim()
            if (!q) return
            if (findAsk.mode === 'sheet') runFindSheet(q)
            else runFindText(q)
            setFindAsk(null)
          }}
        />
      )}
      {shareOpen && token && (
        <ShareDialog
          token={token}
          files={[{ id: file.id, name: file.name }]}
          onClose={() => setShareOpen(false)}
          onNotice={({ message, tone, title }) => {
            setStatus(message)
            onToast?.(message, { tone: tone || 'success', title: title || 'Compartilhar' })
          }}
        />
      )}
      {linkAsk !== null && (
        <NamePrompt
          title="Inserir link"
          label="URL"
          value={linkAsk}
          confirmLabel="Inserir"
          onChange={setLinkAsk}
          onCancel={() => setLinkAsk(null)}
          onConfirm={() => {
            const url = linkAsk.trim()
            if (!url) return
            restoreDocSelection()
            docRef.current?.focus()
            document.execCommand('createLink', false, url)
            markDoc()
            setLinkAsk(null)
          }}
        />
      )}
      {imageAsk !== null && (
        <NamePrompt
          title="Inserir imagem"
          label="URL da imagem"
          value={imageAsk}
          confirmLabel="Inserir"
          onChange={setImageAsk}
          onCancel={() => setImageAsk(null)}
          onConfirm={() => {
            const url = imageAsk.trim()
            if (!url) return
            restoreDocSelection()
            docRef.current?.focus()
            document.execCommand('insertImage', false, url)
            markDoc()
            setImageAsk(null)
          }}
        />
      )}
    </div>
  )
}
