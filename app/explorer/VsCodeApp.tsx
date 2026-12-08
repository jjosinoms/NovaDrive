'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { codeLanguage, isHtmlFile, isIdeFile, isPyFile, isRunnableFile, mimeForFilename, monacoModelPath } from '../../lib/codeLang'
import { createDriveTextFile, loadEditableText, saveEditableFile, type DriveDocRef } from '../../lib/driveDocs'
import { loadDriveWorkspace, syncWorkspaceWrites } from '../../lib/driveWorkspace'
import { FORMATAR_JSON_PY, LIMPAR_CSV_PY, PLAYGROUND_PY, RELATORIO_PASTA_PY } from '../../lib/pyRecipes'
import { READY_GROUPS, READY_SCRIPTS, type ReadyScript } from '../../lib/readyScripts'
import { formatHtml, looksMinifiedHtml, starterHtml } from '../../lib/htmlPreview'
import { listChildren } from '../../lib/driveTools'
import { isDemoFileId, listDemo } from '../../lib/demoDrive'
import { collectDriveProject, collectDriveSite, looksLikeHttpServer, pickSiteEntry } from '../../lib/driveProject'
import type { RunLine } from '../../lib/codeRun'
import { describeJsMissing, runJavaScriptProject } from '../../lib/runJsProject'
import { runPythonProject } from '../../lib/runPyProject'
import { applyDriveRenames, listDriveFolderEntries, planNumberedRenames } from '../../lib/driveOs'
import { RENAME_PASTA_PY } from '../../lib/renamePastaPy'
import { mountSiteServer, unmountSiteServer } from '../../lib/siteServer'
import { SiteServerPreview } from './SiteServerPreview'
import { EditorMenu, type MenuGroup } from './EditorMenu'
import { MoveDialog } from './MoveDialog'
import { SaveAsDialog } from './SaveAsDialog'
import { ConfirmDialog } from './ConfirmDialog'
import { HtmlLivePreview, HtmlViewButtons } from './HtmlLivePreview'
import { MonacoField } from './MonacoField'
import { CodeRunPanel } from './CodeRunPanel'
import { eventInside } from '../../lib/keyboardTarget'

const STARTER_PY = 'def main():\n    print("Olá do NovaDrive")\n\n\nif __name__ == "__main__":\n    main()\n'

type Folder = { id: string, name: string }
type DriveItem = { id: string, name: string, mimeType: string, parents?: string[] }

type IdeTab = {
  key: string
  file?: DriveDocRef
  name: string
  text: string
  dirty: boolean
  loading?: boolean
  error?: string
}

type Props = {
  token: string
  folderId?: string
  folderName?: string
  openFile?: DriveDocRef | null
  openNonce?: number
  windowActive?: boolean
  onDriveChanged?: () => void
}

let tabSeq = 1

function driveListError(message: string) {
  if (/invalid authentication|unauthenticated|401|expired|login cookie/i.test(message)) {
    return 'Sessão do Drive expirou. Feche o Visual Studio Code e conecte de novo.'
  }
  return message
}

function realFolderId(id?: string) {
  if (!id || id === 'starred' || id === 'recent' || id === 'trash') return 'root'
  return id
}

function iconFor(item: DriveItem) {
  if (item.mimeType.endsWith('folder')) return '📁'
  if (isHtmlFile(item.name, item.mimeType)) return '🌐'
  if (isIdeFile(item.name, item.mimeType)) return '📄'
  return '📦'
}

export function VsCodeApp({ token, folderId, folderName, openFile, openNonce, windowActive = true, onDriveChanged }: Props) {
  const start: Folder = { id: realFolderId(folderId), name: folderName || (realFolderId(folderId) === 'root' ? 'Meu Drive' : 'Pasta') }
  const [cwd, setCwd] = useState<Folder>(start)
  const [trail, setTrail] = useState<Folder[]>(start.id === 'root' ? [start] : [{ id: 'root', name: 'Meu Drive' }, start])
  const [items, setItems] = useState<DriveItem[]>([])
  const [listing, setListing] = useState(false)
  const [listError, setListError] = useState('')
  const [tabs, setTabs] = useState<IdeTab[]>([])
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [status, setStatus] = useState('Pronto')
  const [saving, setSaving] = useState(false)
  const [saveAs, setSaveAs] = useState(false)
  const [pickFolder, setPickFolder] = useState(false)
  const [sidebar, setSidebar] = useState(true)
  const [wrap, setWrap] = useState(true)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [closeAsk, setCloseAsk] = useState<string | null>(null)
  const [htmlView, setHtmlView] = useState<'code' | 'preview' | 'split'>('split')
  const [runOpen, setRunOpen] = useState(false)
  const [runLines, setRunLines] = useState<RunLine[]>([])
  const [running, setRunning] = useState(false)
  const [runHint, setRunHint] = useState('')
  const [siteOn, setSiteOn] = useState(false)
  const [siteHtml, setSiteHtml] = useState('')
  const [siteLabel, setSiteLabel] = useState('')
  const [siteHint, setSiteHint] = useState('')
  const [siteBusy, setSiteBusy] = useState(false)
  const editorRef = useRef<{ getAction: (id: string) => { run: () => Promise<void> } | null, focus?: () => void } | null>(null)
  const stopRef = useRef<{ stop?: () => void, stopped: boolean } | null>(null)
  const siteIdRef = useRef('')
  const rootRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef(tabs)
  const activeKeyRef = useRef(activeKey)
  const windowActiveRef = useRef(windowActive)
  tabsRef.current = tabs
  activeKeyRef.current = activeKey
  windowActiveRef.current = windowActive

  const active = tabs.find(t => t.key === activeKey) || null
  const lang = active ? (codeLanguage(active.name, active.file?.mimeType) || 'plaintext') : 'plaintext'

  const loadFolder = useCallback(async (id: string) => {
    setListing(true)
    setListError('')
    try {
      const kids = (!token || isDemoFileId(id))
        ? listDemo(id)
        : await listChildren(token, id)
      const next = kids
        .filter(k => k.mimeType.endsWith('folder') || isIdeFile(k.name, k.mimeType))
        .sort((a, b) => Number(b.mimeType.endsWith('folder')) - Number(a.mimeType.endsWith('folder')) || a.name.localeCompare(b.name, 'pt-BR'))
      setItems(next)
    } catch (e: any) {
      setListError(driveListError(e?.message || 'Falha ao listar a pasta'))
      setItems([])
    }
    setListing(false)
  }, [token])

  useEffect(() => { void loadFolder(cwd.id) }, [cwd.id, loadFolder])

  const patchTab = (key: string, update: Partial<IdeTab> | ((tab: IdeTab) => IdeTab)) => {
    setTabs(prev => prev.map(t => {
      if (t.key !== key) return t
      return typeof update === 'function' ? update(t) : { ...t, ...update }
    }))
  }

  const openDriveFile = useCallback(async (file: DriveDocRef) => {
    const existing = tabsRef.current.find(t => t.file?.id === file.id)
    if (existing) {
      setActiveKey(existing.key)
      return
    }
    const key = `f-${file.id}`
    const tab: IdeTab = { key, file, name: file.name, text: '', dirty: false, loading: true }
    setTabs(prev => [...prev, tab])
    setActiveKey(key)
    try {
      const body = await loadEditableText(token, file)
      const html = isHtmlFile(file.name, file.mimeType)
      const text = html && looksMinifiedHtml(body) ? formatHtml(body) : body
      patchTab(key, { text, loading: false, error: undefined, dirty: false })
      setStatus(html && text !== body ? `Aberto e formatado: ${file.name}` : `Aberto: ${file.name}`)
      if (html) setHtmlView('split')
    } catch (e: any) {
      patchTab(key, { loading: false, error: e?.message || 'Falha ao abrir' })
    }
  }, [token])

  useEffect(() => {
    if (!openFile?.id || !openNonce) return
    void openDriveFile(openFile)
  }, [openNonce, openFile, openDriveFile])

  const newFile = (kind: 'js' | 'html' | 'py' | 'rename' | 'playground' | 'json' | 'csv' | 'report' = 'js') => {
    const key = `local-${tabSeq++}`
    const recipe =
      kind === 'html' ? { name: `sem-titulo-${tabSeq - 1}.html`, text: starterHtml('Nova página') }
        : kind === 'rename' ? { name: 'renomear_pasta.py', text: RENAME_PASTA_PY }
          : kind === 'playground' ? { name: 'playground.py', text: PLAYGROUND_PY }
            : kind === 'json' ? { name: 'formatar_json.py', text: FORMATAR_JSON_PY }
              : kind === 'csv' ? { name: 'limpar_csv.py', text: LIMPAR_CSV_PY }
                : kind === 'report' ? { name: 'relatorio_pasta.py', text: RELATORIO_PASTA_PY }
                  : kind === 'py' ? { name: `sem-titulo-${tabSeq - 1}.py`, text: STARTER_PY }
                    : { name: `sem-titulo-${tabSeq - 1}.js`, text: 'console.log("Olá do NovaDrive")\n' }
    const tab: IdeTab = { key, name: recipe.name, text: recipe.text, dirty: true }
    setTabs(prev => [...prev, tab])
    setActiveKey(key)
    if (kind === 'html') setHtmlView('split')
    if (kind !== 'html') setRunOpen(true)
    setStatus(kind === 'html' ? 'Novo HTML — a prévia atualiza ao editar' : 'Novo arquivo — F5 corre no Python do browser e grava no Drive')
  }

  const dropTab = (key: string) => {
    setCloseAsk(null)
    setTabs(prev => {
      const next = prev.filter(t => t.key !== key)
      if (activeKeyRef.current === key) setActiveKey(next[next.length - 1]?.key || null)
      return next
    })
  }

  const closeTab = (key: string) => {
    const tab = tabsRef.current.find(t => t.key === key)
    if (tab?.dirty) {
      setCloseAsk(key)
      return
    }
    dropTab(key)
  }

  const saveCurrent = async () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    if (!tab || tab.loading) return
    if (!tab.file) {
      setSaveAs(true)
      return
    }
    setSaving(true)
    setStatus('Salvando...')
    try {
      const result = await saveEditableFile(token, tab.file, tab.text)
      patchTab(tab.key, t => ({
        ...t,
        dirty: false,
        file: result.file,
        name: result.file.name || t.name,
        error: undefined,
      }))
      setStatus(`Salvo em ${tab.file.name}`)
      onDriveChanged?.()
    } catch (e: any) {
      patchTab(tab.key, { error: e?.message || 'Falha ao salvar' })
      setStatus(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  const saveCurrentAs = async (folderId: string, folderName: string, fileName: string) => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    if (!tab) return
    setSaving(true)
    try {
      const created = await createDriveTextFile(token, fileName, folderId, tab.text || '\n', mimeForFilename(fileName))
      patchTab(tab.key, {
        file: created,
        name: created.name,
        dirty: false,
        error: undefined,
      })
      setSaveAs(false)
      setStatus(`Salvo em ${folderName}/${created.name}`)
      onDriveChanged?.()
      void loadFolder(cwd.id)
    } catch (e: any) {
      patchTab(tab.key, { error: e?.message || 'Falha ao salvar' })
      setStatus(e?.message || 'Falha ao salvar')
    }
    setSaving(false)
  }

  const prettyHtml = async () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    if (!tab) return
    try {
      const action = editorRef.current?.getAction('editor.action.formatDocument')
      if (action) {
        await action.run()
        setStatus('HTML formatado')
        return
      }
    } catch { /* fallback */ }
    patchTab(tab.key, t => ({ ...t, text: formatHtml(t.text), dirty: true }))
    setStatus('HTML formatado')
  }

  const appendRun = (line: RunLine) => {
    setRunLines(prev => [...prev, line])
  }

  const stopRun = () => {
    if (stopRef.current) stopRef.current.stopped = true
    stopRef.current?.stop?.()
    setRunning(false)
  }

  const stopSite = () => {
    const id = siteIdRef.current
    siteIdRef.current = ''
    setSiteOn(false)
    setSiteHtml('')
    setSiteLabel('')
    setSiteHint('')
    if (id) unmountSiteServer(id)
    setStatus('Servidor parado')
  }

  const startSite = async () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    setSiteBusy(true)
    setRunOpen(true)
    setStatus('A montar o servidor do Drive…')
    try {
      const site = await collectDriveSite({
        token,
        startFolderId: tab?.file?.parents?.[0] || cwd.id,
        startFolderName: cwd.name,
        extras: tabsRef.current.filter(t => !t.loading).map(t => ({ id: t.file?.id, name: t.name, text: t.text })),
      })
      const preferred = tab && isHtmlFile(tab.name, tab.file?.mimeType)
        ? (site.files.find(f => f.path.endsWith('/' + tab.name) || f.path === tab.name)?.path || tab.name)
        : undefined
      const entry = pickSiteEntry(site.files, preferred)
      if (!entry) {
        appendRun({ stream: 'stderr', text: 'Este projeto não tem HTML para servir. O Drive não é um computador: Flask/Express não abrem porta na internet. Ponha um index.html (CSS/JS podem estar noutras pastas).' })
        setStatus('Sem página HTML no projeto')
        return
      }
      if (siteIdRef.current) unmountSiteServer(siteIdRef.current)
      const mounted = mountSiteServer({ files: site.files, entry })
      siteIdRef.current = mounted.id
      setSiteHtml(mounted.html)
      setSiteLabel(mounted.displayUrl)
      setSiteHint(`${site.note} · só neste browser, não é um site público`)
      setSiteOn(true)
      setStatus(`Servidor: ${entry}`)
      appendRun({ stream: 'info', text: `> servidor ${entry}` })
      appendRun({ stream: 'info', text: site.note })
      appendRun({ stream: 'info', text: 'Serve o HTML/CSS/JS do Drive. Não substitui um Flask/Express com porta na internet.' })
    } catch (e: any) {
      appendRun({ stream: 'stderr', text: e?.message || 'Falha ao iniciar o servidor' })
      setStatus(e?.message || 'Falha ao iniciar o servidor')
    }
    setSiteBusy(false)
  }

  useEffect(() => () => {
    if (siteIdRef.current) unmountSiteServer(siteIdRef.current)
  }, [])

  const executeSource = async (opts: {
    name: string
    text: string
    fileId?: string
    folderId: string
    folderName: string
    banner?: string
  }) => {
    stopRun()
    setRunOpen(true)
    setRunning(true)
    setRunLines([])
    setRunHint('A juntar arquivos do projeto…')
    setStatus(`A executar ${opts.name}…`)
    const handle: { stop?: () => void, stopped: boolean } = { stopped: false }
    stopRef.current = handle
    try {
      const project = await collectDriveProject({
        token,
        startFolderId: opts.folderId,
        startFolderName: opts.folderName,
        main: { id: opts.fileId, name: opts.name, text: opts.text },
        extras: tabsRef.current.filter(t => !t.loading).map(t => ({ id: t.file?.id, name: t.name, text: t.text })),
      })
      if (handle.stopped) return
      const entry = project.files.find(f => f.id && f.id === opts.fileId)?.path
        || project.files.find(f => f.name === opts.name)?.path
        || opts.name
      setRunHint(project.note)
      if (opts.banner) appendRun({ stream: 'info', text: opts.banner })
      appendRun({ stream: 'info', text: `> ${isPyFile(opts.name) ? 'python' : 'node'} ${entry}` })
      if (isPyFile(opts.name)) {
        const result = await runPythonProject({
          files: project.files,
          entry,
          onLine: appendRun,
          signal: handle,
          drive: {
            token,
            folderId: opts.folderId,
            folderName: opts.folderName,
            scriptName: opts.name,
          },
        })
        if (result.renamed || result.saved) {
          onDriveChanged?.()
          void loadFolder(cwd.id)
        }
        if (!handle.stopped) setStatus(result.ok ? `Terminou: ${opts.name}` : `Falhou: ${opts.name}`)
      } else {
        const workspace = await loadDriveWorkspace(token, opts.folderId)
        const dirname = `/drive/${opts.folderName.replace(/[\\/]/g, '_')}`
        const folderFiles = workspace.filter(f => !f.dir && f.text != null).map(f => ({ name: f.name, text: f.text as string }))
        const missing = describeJsMissing(entry, project.files)
        if (missing) appendRun({ stream: 'info', text: missing })
        const job = runJavaScriptProject({
          files: project.files,
          entry,
          onLine: appendRun,
          dirname,
          folderFiles,
        })
        handle.stop = job.stop
        const result = await job.done
        if (result.writes.length) {
          appendRun({ stream: 'info', text: `A gravar ${result.writes.length} arquivo${result.writes.length === 1 ? '' : 's'} no Drive…` })
          const saved = await syncWorkspaceWrites({
            token,
            folderId: opts.folderId,
            known: workspace.map(f => ({ id: f.id, name: f.name })),
            files: result.writes.map(w => ({ name: w.name, text: w.text, size: w.text.length })),
          })
          appendRun({ stream: 'info', text: `${saved} arquivo${saved === 1 ? '' : 's'} gravado${saved === 1 ? '' : 's'} no Drive.` })
          onDriveChanged?.()
          void loadFolder(cwd.id)
        }
        if (!handle.stopped) setStatus(result.ok ? `Terminou: ${opts.name}` : `Falhou: ${opts.name}`)
      }
    } catch (e: any) {
      appendRun({ stream: 'stderr', text: e?.message || 'Falha ao executar' })
      setStatus(e?.message || 'Falha ao executar')
    }
    setRunning(false)
  }

  const runCurrent = async () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    if (!tab || tab.loading) return
    if (isHtmlFile(tab.name, tab.file?.mimeType) || looksLikeHttpServer(tab.name, tab.text)) {
      await startSite()
      return
    }
    if (!isRunnableFile(tab.name)) {
      setStatus('Abre um arquivo .js, .py ou .html para executar')
      return
    }
    await executeSource({
      name: tab.name,
      text: tab.text,
      fileId: tab.file?.id,
      folderId: tab.file?.parents?.[0] || cwd.id,
      folderName: tab.file?.parents?.[0] && tab.file.parents[0] !== cwd.id ? 'pasta do arquivo' : cwd.name,
    })
  }

  const runReadyScript = async (script: ReadyScript) => {
    const existing = tabsRef.current.find(t => t.name === script.filename && !t.file)
    if (existing) {
      patchTab(existing.key, { text: script.source, dirty: true })
      setActiveKey(existing.key)
    } else {
      const key = `local-${tabSeq++}`
      setTabs(prev => [...prev, { key, name: script.filename, text: script.source, dirty: true }])
      setActiveKey(key)
    }
    await executeSource({
      name: script.filename,
      text: script.source,
      folderId: cwd.id,
      folderName: cwd.name,
      banner: `Script pronto: ${script.label} — pasta “${cwd.name}”`,
    })
  }

  const renameFolderNow = async () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    const folderId = tab?.file?.parents?.[0] || cwd.id
    const skip = tab?.name || ''
    setRunOpen(true)
    setRunning(true)
    appendRun({ stream: 'info', text: '> renomear arquivos desta pasta no Drive' })
    try {
      const entries = await listDriveFolderEntries(token, folderId)
      const files = entries.filter(e => !e.dir).map(e => e.name)
      const pairs = planNumberedRenames(files, skip)
      if (!pairs.length) {
        appendRun({ stream: 'stdout', text: 'Nenhum arquivo para renomear na pasta atual.' })
        setStatus('Nada para renomear')
        return
      }
      appendRun({ stream: 'info', text: `A gravar ${pairs.length} nome${pairs.length === 1 ? '' : 's'} no Google Drive…` })
      const done = await applyDriveRenames(token, folderId, pairs)
      pairs.forEach(pair => appendRun({ stream: 'stdout', text: `'${pair.from}' ➜ '${pair.to}'` }))
      appendRun({ stream: 'info', text: `${done} arquivo${done === 1 ? '' : 's'} renomeado${done === 1 ? '' : 's'} no Drive.` })
      onDriveChanged?.()
      void loadFolder(cwd.id)
      setStatus(`Renomeados ${done} arquivos`)
    } catch (e: any) {
      appendRun({ stream: 'stderr', text: e?.message || 'Falha ao renomear no Drive' })
      setStatus(e?.message || 'Falha ao renomear')
    }
    setRunning(false)
  }

  const formatJsonTab = () => {
    const tab = tabsRef.current.find(t => t.key === activeKeyRef.current)
    if (!tab) return
    try {
      const pretty = JSON.stringify(JSON.parse(tab.text), null, 2) + '\n'
      patchTab(tab.key, { text: pretty, dirty: true })
      setStatus(`JSON formatado: ${tab.name}`)
    } catch (e: any) {
      setStatus(e?.message || 'JSON inválido')
    }
  }

  const enterFolder = (folder: Folder) => {
    setTrail(prev => [...prev, folder])
    setCwd(folder)
  }

  const goTrail = (index: number) => {
    const next = trail.slice(0, index + 1)
    setTrail(next)
    setCwd(next[next.length - 1])
  }

  const onItemClick = (item: DriveItem) => {
    if (item.mimeType.endsWith('folder')) {
      enterFolder({ id: item.id, name: item.name })
      return
    }
    void openDriveFile(item)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!windowActiveRef.current) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('[role="dialog"]')) return
      if (e.key === 'F5') {
        e.preventDefault()
        void runCurrent()
        return
      }
      const cmd = e.ctrlKey || e.metaKey
      if (!cmd) return
      const inEditor = eventInside(rootRef.current, e.target)
      const k = e.key.toLowerCase()
      if (k === 'enter' && inEditor && target?.tagName !== 'TEXTAREA' && target?.tagName !== 'INPUT') {
        e.preventDefault()
        void runCurrent()
        return
      }
      if (k === 's') {
        e.preventDefault()
        if (e.shiftKey) setSaveAs(true)
        else void saveCurrent()
        return
      }
      if (!inEditor) return
      if (k === 'n' && !e.shiftKey) {
        e.preventDefault()
        newFile('js')
        return
      }
      if (k === 'w') {
        e.preventDefault()
        if (activeKeyRef.current) closeTab(activeKeyRef.current)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const activeHtml = Boolean(active && isHtmlFile(active.name, active.file?.mimeType))
  const showHtmlPreview = activeHtml && (htmlView === 'preview' || htmlView === 'split')
  const showCode = !activeHtml || htmlView === 'code' || htmlView === 'split'

  const menus: MenuGroup[] = useMemo(() => [
    {
      id: 'file',
      label: 'Arquivo',
      items: [
        { label: 'Novo arquivo', shortcut: 'Ctrl+N', onClick: () => newFile('js') },
        { label: 'Novo Python...', onClick: () => newFile('py') },
        { label: 'Novo playground...', onClick: () => newFile('playground') },
        { label: 'Novo: formatar JSON...', onClick: () => newFile('json') },
        { label: 'Novo: limpar CSV...', onClick: () => newFile('csv') },
        { label: 'Novo: relatório da pasta...', onClick: () => newFile('report') },
        { label: 'Novo: renomear pasta...', onClick: () => newFile('rename') },
        { label: 'Novo HTML...', onClick: () => newFile('html') },
        { label: 'Abrir pasta do Drive...', onClick: () => setPickFolder(true) },
        { sep: true },
        { label: 'Salvar', shortcut: 'Ctrl+S', disabled: !active || saving || !!active.loading || !active.dirty, onClick: () => { void saveCurrent() } },
        { label: 'Salvar como...', shortcut: 'Ctrl+Shift+S', disabled: !active || saving || !!active.loading, onClick: () => setSaveAs(true) },
        { sep: true },
        { label: 'Fechar aba', shortcut: 'Ctrl+W', disabled: !active, onClick: () => { if (active) closeTab(active.key) } },
      ],
    },
    {
      id: 'view',
      label: 'Exibir',
      items: [
        { label: 'Explorador do Drive', checked: sidebar, onClick: () => setSidebar(v => !v) },
        { label: 'Quebra de linha', checked: wrap, onClick: () => setWrap(v => !v) },
        { sep: true },
        { label: 'HTML: código', disabled: !activeHtml, checked: htmlView === 'code', onClick: () => setHtmlView('code') },
        { label: 'HTML: prévia', disabled: !activeHtml, checked: htmlView === 'preview', onClick: () => setHtmlView('preview') },
        { label: 'HTML: dividido', disabled: !activeHtml, checked: htmlView === 'split', onClick: () => setHtmlView('split') },
        { label: 'Formatar HTML', disabled: !activeHtml, onClick: () => { void prettyHtml() } },
      ],
    },
    {
      id: 'run',
      label: 'Executar',
      items: [
        { label: 'Executar arquivo', shortcut: 'F5', disabled: !active || !!active.loading || (!isRunnableFile(active.name) && !isHtmlFile(active.name, active.file?.mimeType)) || running || siteBusy, onClick: () => { void runCurrent() } },
        { label: 'Renomear arquivos desta pasta (0 - …)', disabled: running, onClick: () => { void renameFolderNow() } },
        { label: 'Iniciar servidor do site', disabled: siteBusy, onClick: () => { void startSite() } },
        { label: 'Parar servidor', disabled: !siteOn, onClick: stopSite },
        { label: 'Parar', disabled: !running, onClick: stopRun },
        { sep: true },
        { label: 'Mostrar terminal', checked: runOpen, onClick: () => setRunOpen(v => !v) },
      ],
    },
    {
      id: 'scripts',
      label: 'Scripts prontos',
      items: READY_GROUPS.flatMap((group, gi) => {
        const scripts = READY_SCRIPTS.filter(s => s.group === group.id)
        const head = gi === 0 ? [{ header: group.label }] : [{ sep: true as const }, { header: group.label }]
        return [
          ...head,
          ...scripts.map(script => ({
            label: script.label,
            title: script.hint,
            disabled: running,
            onClick: () => { void runReadyScript(script) },
          })),
        ]
      }),
    },
    {
      id: 'tools',
      label: 'Ferramentas',
      items: [
        { label: 'Formatar JSON desta aba', disabled: !active || !!active.loading, onClick: formatJsonTab },
        { sep: true },
        { label: 'Renomear arquivos desta pasta (0 - …)', disabled: running, onClick: () => { void renameFolderNow() } },
      ],
    },
    {
      id: 'help',
      label: 'Ajuda',
      items: [
        { label: 'Sobre o Visual Studio Code', onClick: () => setAboutOpen(true) },
        { label: 'O que fazem os scripts prontos', onClick: () => setAboutOpen(true) },
      ],
    },
  ], [active, saving, sidebar, wrap, activeHtml, htmlView, running, runOpen, siteOn, siteBusy, cwd.id, cwd.name])

  return (
    <div ref={rootRef} className="h-full min-h-0 flex flex-col bg-[#1e1e1e] text-[#cccccc] text-[12px]">
      <EditorMenu menus={menus} />
      {aboutOpen && (
        <div className="px-3 py-2 bg-[#2d2d2d] border-b border-black/60 flex items-start gap-2">
          <span className="flex-1 leading-relaxed">
            Scripts prontos no menu: um clique corre na pasta atual (renomear, CSV, JSON, CSS, Markdown). F5 também serve. open()/pandas e require('fs') lêem e gravam nesta pasta. Não é um PC com pip/Node.
          </span>
          <button type="button" className="px-2 hover:bg-[#444]" onClick={() => setAboutOpen(false)} title="Fechar">×</button>
        </div>
      )}
      <div className="flex-1 min-h-0 flex">
        {sidebar && (
          <div className="w-[220px] shrink-0 flex flex-col bg-[#252526] border-r border-black/60">
            <div className="px-2 py-1 text-[10px] tracking-wide uppercase text-[#bbbbbb]">Explorador — Drive</div>
            <div className="px-2 pb-1 text-[11px] leading-tight break-all">
              {trail.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && <span className="opacity-50"> / </span>}
                  <button type="button" className="hover:underline" onClick={() => goTrail(i)}>{b.name}</button>
                </span>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              {listing && <div className="px-2 py-1 opacity-60">Carregando...</div>}
              {listError && <div className="px-2 py-1 text-red-400">{listError}</div>}
              {!listing && items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`w-full text-left px-2 py-0.5 truncate hover:bg-[#37373d] ${active?.file?.id === item.id ? 'bg-[#37373d]' : ''}`}
                  title={item.name}
                  onClick={() => onItemClick(item)}
                >
                  {iconFor(item)} {item.name}
                </button>
              ))}
              {!listing && !items.length && !listError && (
                <div className="px-2 py-1 opacity-50">Pasta vazia</div>
              )}
            </div>
          </div>
        )}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex bg-[#252526] overflow-x-auto shrink-0 items-center">
            {tabs.map(tab => (
              <div
                key={tab.key}
                className={`flex items-center gap-1 px-2 py-1 border-r border-black/40 cursor-pointer ${tab.key === activeKey ? 'bg-[#1e1e1e] text-white' : 'bg-[#2d2d2d] text-[#969696]'}`}
                onClick={() => setActiveKey(tab.key)}
              >
                <span className="max-w-[160px] truncate">{tab.dirty ? '● ' : ''}{tab.name}</span>
                <button
                  type="button"
                  className="px-1 hover:bg-[#444]"
                  title="Fechar"
                  onClick={e => { e.stopPropagation(); closeTab(tab.key) }}
                >
                  ×
                </button>
              </div>
            ))}
            <div className="ml-auto shrink-0 flex">
              {active && (isRunnableFile(active.name) || isHtmlFile(active.name, active.file?.mimeType)) && (
                <button
                  type="button"
                  className="px-2 py-1 bg-[#0e639c] hover:bg-[#1177bb] text-white disabled:opacity-50"
                  disabled={running || siteBusy || !!active.loading}
                  onClick={() => { void runCurrent() }}
                  title="Executar (F5)"
                >
                  ▶ Executar
                </button>
              )}
              <button
                type="button"
                className="px-2 py-1 bg-[#16825d] hover:bg-[#1a9d70] text-white disabled:opacity-50"
                disabled={siteBusy}
                onClick={() => { void startSite() }}
                title="Servir o site do projeto a partir do Drive"
              >
                🌐 Servidor
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            {!active && siteOn && siteHtml && (
              <SiteServerPreview
                html={siteHtml}
                label={siteLabel}
                hint={siteHint}
                onRefresh={() => { void startSite() }}
                onStop={stopSite}
              />
            )}
            {!active && !siteOn && (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-[#cccccc]">
                <div className="text-[22px] font-light">Visual Studio Code</div>
                <div className="opacity-70">Playground no Drive: F5 corre Python/JS e grava o resultado na pasta.</div>
                <div className="flex flex-wrap gap-2 justify-center">
                  <button type="button" className="px-3 py-1 bg-[#0e639c] hover:bg-[#1177bb] text-white" onClick={() => newFile('playground')}>Playground</button>
                  <button type="button" className="px-3 py-1 bg-[#0e639c] hover:bg-[#1177bb] text-white" onClick={() => newFile('js')}>Novo JavaScript</button>
                  <button type="button" className="px-3 py-1 bg-[#0e639c] hover:bg-[#1177bb] text-white" onClick={() => newFile('py')}>Novo Python</button>
                  <button type="button" className="px-3 py-1 bg-[#3c3c3c] hover:bg-[#505050]" onClick={() => newFile('rename')}>Renomear pasta</button>
                  <button type="button" className="px-3 py-1 bg-[#0e639c] hover:bg-[#1177bb] text-white" onClick={() => newFile('html')}>Novo HTML</button>
                  <button type="button" className="px-3 py-1 bg-[#3c3c3c] hover:bg-[#505050]" onClick={() => setPickFolder(true)}>Abrir pasta do Drive</button>
                </div>
              </div>
            )}
            {active?.loading && <div className="p-3">Abrindo {active.name}...</div>}
            {active && !active.loading && (
              <div className="flex-1 min-h-0 flex flex-col">
                {activeHtml && (
                  <div className="flex items-center gap-2 px-2 py-0.5 bg-[#2d2d2d] border-b border-black/40 text-[11px]">
                    <HtmlViewButtons view={htmlView} onChange={setHtmlView} />
                    <button type="button" className="win-outset px-2 py-0.5" onClick={() => { void prettyHtml() }}>Formatar</button>
                    <span className="opacity-70">Prévia ao vivo · CSS/imagens da mesma pasta entram na prévia</span>
                  </div>
                )}
                <div className={`flex-1 min-h-0 flex ${siteOn || (activeHtml && htmlView === 'split') ? 'flex-row' : 'flex-col'}`}>
                  {showCode && (
                    <div className={`min-h-0 h-full ${siteOn || (activeHtml && htmlView === 'split') ? 'w-1/2 border-r border-black/40' : 'flex-1'}`}>
                      <MonacoField
                        height="100%"
                        language={lang}
                        value={active.text}
                        path={monacoModelPath(active.key, active.name)}
                        minimap={!activeHtml || htmlView === 'code'}
                        wordWrap={wrap ? 'on' : 'off'}
                        extraOptions={{
                          formatOnPaste: activeHtml,
                          linkedEditing: activeHtml,
                        }}
                        onMount={editor => {
                          editorRef.current = editor
                          editor.focus?.()
                        }}
                        onChange={v => {
                          const key = active.key
                          patchTab(key, t => ({ ...t, text: v, dirty: true }))
                          setStatus('')
                        }}
                      />
                    </div>
                  )}
                  {siteOn && siteHtml && (
                    <div className="min-h-0 h-full w-1/2">
                      <SiteServerPreview
                        html={siteHtml}
                        label={siteLabel}
                        hint={siteHint}
                        onRefresh={() => { void startSite() }}
                        onStop={stopSite}
                      />
                    </div>
                  )}
                  {showHtmlPreview && !siteOn && (
                    <div className={`min-h-0 h-full ${htmlView === 'split' ? 'w-1/2' : 'flex-1'}`}>
                      <HtmlLivePreview
                        html={active.text}
                        title={active.name}
                        token={token}
                        folderId={active.file?.parents?.[0] || cwd.id}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
            {runOpen && (
              <CodeRunPanel
                lines={runLines}
                running={running}
                hint={runHint}
                onRun={() => { void runCurrent() }}
                onStop={stopRun}
                onClear={() => setRunLines([])}
                onClose={() => setRunOpen(false)}
              />
            )}
          </div>
        </div>
      </div>
      <div className="h-[22px] px-2 flex items-center gap-3 bg-[#007acc] text-white text-[11px] shrink-0">
        <span className="truncate">{status || (active?.dirty ? 'Modificado' : 'Pronto')}</span>
        <span className="ml-auto">{lang}</span>
        <button type="button" className="hover:underline" onClick={() => siteOn ? stopSite() : void startSite()}>
          {siteOn ? 'Parar servidor' : 'Servidor'}
        </button>
        <button type="button" className="hover:underline" onClick={() => setRunOpen(v => !v)}>
          {runOpen ? 'Ocultar terminal' : 'Terminal'}
        </button>
        <span>{cwd.name}</span>
        {active?.error && <span className="text-yellow-200">{active.error}</span>}
      </div>
      {saveAs && active && (
        <SaveAsDialog
          token={token}
          fileName={active.name}
          startId={active.file?.parents?.[0] || cwd.id}
          startName={active.file?.parents?.[0] ? 'Pasta do arquivo' : cwd.name}
          busy={saving}
          onCancel={() => { if (!saving) setSaveAs(false) }}
          onSave={(id, folder, name) => { void saveCurrentAs(id, folder, name) }}
        />
      )}
      {pickFolder && (
        <MoveDialog
          token={token}
          title="Abrir pasta do Drive"
          confirmLabel="Abrir esta pasta"
          startId={cwd.id}
          startName={cwd.name}
          onCancel={() => setPickFolder(false)}
          onPick={(id, name) => {
            const folder = { id, name }
            setCwd(folder)
            setTrail(id === 'root' ? [folder] : [{ id: 'root', name: 'Meu Drive' }, folder])
            setPickFolder(false)
            setSidebar(true)
          }}
        />
      )}
      {closeAsk && (
        <ConfirmDialog
          title="Fechar aba"
          body={`“${tabs.find(t => t.key === closeAsk)?.name || 'Arquivo'}” tem alterações não salvas. Fechar mesmo assim?`}
          confirmLabel="Fechar sem salvar"
          danger
          onCancel={() => setCloseAsk(null)}
          onConfirm={() => dropTab(closeAsk)}
        />
      )}
    </div>
  )
}
