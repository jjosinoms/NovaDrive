
'use client'
import { useEffect, useState, useRef, type MouseEvent, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { normalizeGoogleClientId } from '../../lib/googleClientId'
import { OpenWindows, type AppKind, type DocWindow } from './OpenWindows'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { UploadBar, type UploadState } from './UploadBar'
import { XpIcon, iconForDriveFile } from './XpIcon'
import { XpToast, type XpToastState } from './XpToast'
import { optimizeForUpload } from '../../lib/mediaOptimize'
import { ensureFolderPath, moveDriveFiles, relativeDir, resumableUpload } from '../../lib/driveUpload'
import {
  copyDriveFile,
  createConvertedNative,
  createDriveNativeFile,
  defaultNativeName,
  nativeMime,
  getDriveMediaBlob,
  isVideoFile,
  officeTargetMime,
  SLIDE_MIME,
  type DriveDocRef,
  type DriveNativeKind,
} from '../../lib/driveDocs'
import { clearDriveMediaAuth, listenDriveMediaTokenRequests, syncDriveMediaToken } from '../../lib/driveMediaSw'
import {
  downloadSelectionAsZip,
  extractArchiveToDrive,
  imagesToPdf,
  isArchiveFile,
  isOcrSource,
  listChildren,
  ocrToGoogleDoc,
  triggerBlobDownload,
} from '../../lib/driveTools'
import {
  applyOrganizePlan,
  buildMagicPlan,
  findFilesLocally,
  toOrganizeItem,
  type MagicMode,
  type OrganizeChange,
  type OrganizeItem,
  type OrganizePlan,
} from '../../lib/organizeFolder'
import { enqueueUpload, listQueued, queuedCount, takeQueued } from '../../lib/offlineQueue'
import { formatBytes } from '../../lib/formatBytes'
import ShutdownEgg from '../ShutdownEgg'
import PixDonate from '../PixDonate'
import { addSavings } from '../../lib/savings'
import { playDing, playRecycle, playStartup, unlockAudio } from '../../lib/win95Sounds'
import { listTodaysEvents, listUpcomingEvents } from '../../lib/googleCalendar'
import { listSharedDrives, listFileRevisions, restoreRevision, resolveShortcut } from '../../lib/driveVersions'
import { clearSessionToken, readSessionToken, writeSessionToken, tokenSecondsLeft } from '../../lib/sessionToken'
import { ShareDialog } from './ShareDialog'
import { MoveDialog } from './MoveDialog'
import { AppearanceDialog } from './AppearanceDialog'
import { NamePrompt } from './NamePrompt'
import { ConfirmDialog } from './ConfirmDialog'
import { OrganizeDialog } from './OrganizeDialog'
import { SystemCatalogDialog } from './SystemCatalogDialog'
import { AskPrompt } from './AskPrompt'
import { DriveImportDialog } from './DriveImportDialog'
import { FilePreview } from './FilePreview'
import { EditorMenu, type MenuEntry, type MenuGroup } from './EditorMenu'
import { ToolMenu } from './ToolMenu'
import { FolderTree } from './FolderTree'
import { ExplorerChrome } from './ExplorerChrome'
import {
  MARQUEE_THRESHOLD,
  autoScrollByPointer,
  canStartFileMarquee,
  clientToContent,
  contentRectToClient,
  idsIntersectingMarquee,
  normalizeRect,
  type MarqueeRect,
} from '../../lib/fileMarquee'
import { listDrivePages } from '../../lib/drivePager'
import { dropFolderCache, readFolderCache, writeFolderCache } from '../../lib/folderListCache'
import { VIRTUAL_MIN, idsInLayoutRect, viewLayout, windowSlice } from '../../lib/fileVirtual'
import { isIdeFile } from '../../lib/codeLang'
import { shouldIgnoreExplorerShortcut } from '../../lib/keyboardTarget'
import { desktopExplorerBox, fileWindowGeom, isPhone, applyWindowResize, TASKBAR_H, type ResizeEdge } from '../../lib/xpShell'
import { APP_NAME } from '../../lib/product'
import {
  copyDemoFile,
  createDemoFolder,
  deleteDemo,
  listDemo,
  patchDemo,
  resetDemoDrive,
} from '../../lib/demoDrive'

declare global { interface Window { google?: any } }

type DriveFile = {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime: string
  parents?: string[]
  webViewLink: string
  webContentLink?: string
  thumbnailLink?: string
  iconLink?: string
  starred?: boolean
  trashed?: boolean
  shortcutDetails?: { targetId?: string, targetMimeType?: string }
}

type ViewMode = 'details' | 'list' | 'icons' | 'thumbs'
type SortKey = 'name' | 'modifiedTime' | 'size' | 'type'
type TypeFilter = 'all' | 'images' | 'videos' | 'docs'
type ClipboardState = { ids: string[], mode: 'copy' | 'cut' }

const DRAG_IDS = 'application/x-visualxp-ids'
const TYPE_FILTERS: { id: TypeFilter, label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'images', label: 'Imagens' },
  { id: 'videos', label: 'Vídeos' },
  { id: 'docs', label: 'Docs' },
]

const GIS_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID_SUFFIX = '.apps.googleusercontent.com'
const DRIVE_SCOPES = 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/calendar.events'
const FILE_FIELDS = 'nextPageToken,files(id,name,mimeType,size,modifiedTime,parents,webViewLink,webContentLink,thumbnailLink,iconLink,starred,trashed,shortcutDetails)'
const VIRTUAL_IDS = ['starred', 'recent', 'trash'] as const
const VIRTUAL_LABEL: Record<string, string> = {
  starred: 'Favoritos',
  recent: 'Recentes',
  trash: 'Lixeira',
}
const VIEW_OPTIONS: { id: ViewMode, label: string }[] = [
  { id: 'list', label: 'Lista' },
  { id: 'details', label: 'Detalhes' },
  { id: 'icons', label: 'Ícones grandes' },
  { id: 'thumbs', label: 'Miniaturas' },
]

function isVirtualFolder(id: string) {
  return VIRTUAL_IDS.includes(id as typeof VIRTUAL_IDS[number])
}

function driveQueryEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function typeFilterClause(filter: TypeFilter) {
  if (filter === 'images') return " and mimeType contains 'image/'"
  if (filter === 'videos') return " and mimeType contains 'video/'"
  if (filter === 'docs') {
    return " and (mimeType contains 'pdf' or mimeType contains 'document' or mimeType contains 'spreadsheet' or mimeType contains 'presentation' or mimeType contains 'msword' or mimeType contains 'text/')"
  }
  return ''
}

function parseDragIds(dt: DataTransfer): string[] {
  const raw = dt.getData(DRAG_IDS) || dt.getData('text/plain')
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed.filter(x => typeof x === 'string')
    if (Array.isArray(parsed?.ids)) return parsed.ids.filter((x: unknown) => typeof x === 'string')
  } catch {}
  return []
}

function googleAuthHelp(error?: string) {
  const blocked = /access_denied|access blocked|authorization error|403/i.test(error || '')
  if (blocked) {
    return (
      'O Google bloqueou o login: o app ainda está em Testing.\n\n' +
      'Enquanto estiver em Testing, só entram e-mails adicionados em Público-alvo > Usuários de teste.\n\n' +
      'Para QUALQUER conta Google (Gmail/Drive) funcionar:\n' +
      '1. https://console.cloud.google.com/auth/audience\n' +
      '2. Tipo de usuário: Externo (não Interno)\n' +
      '3. Publicar aplicativo (In production)\n' +
      '4. Política de privacidade: ' + (typeof window !== 'undefined' ? window.location.origin : '') + '/privacy'
    )
  }
  return (
    `Erro do Google: ${error || 'desconhecido'}\n\n` +
    'Confira Origens JavaScript autorizadas e URIs de redirecionamento:\n' +
    (typeof window !== 'undefined' ? window.location.origin : '')
  )
}

function googleApiError(payload: any, status: number) {
  const message = payload?.error?.message || ''
  const reason = payload?.error?.errors?.[0]?.reason || payload?.error?.status || ''
  const text = `${message} ${reason}`
  if (status === 403 && /not been used|disabled|accessNotConfigured|SERVICE_DISABLED/i.test(text)) {
    return 'Não foi possível falar com o Google Drive agora. Conecte de novo. Se o erro continuar, o acesso ao Drive ainda não está liberado neste site.'
  }
  if (status === 403) {
    return 'O Google Drive recusou o acesso. Conecte de novo e aceite as permissões.'
  }
  return message || 'Não foi possível listar esta pasta. Tente atualizar.'
}

function waitForGoogle(timeoutMs = 10000): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false)
      return
    }
    if (window.google?.accounts?.oauth2) {
      resolve(true)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        window.clearInterval(timer)
        resolve(true)
      } else if (Date.now() - started > timeoutMs) {
        window.clearInterval(timer)
        resolve(false)
      }
    }, 50)
  })
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'

function isFolder(f: DriveFile) {
  return f.mimeType === FOLDER_MIME
}

function isImageFile(f: DriveFile) {
  return f.mimeType.startsWith('image/') || f.mimeType.includes('image')
}

function isAudioFile(f: DriveFile) {
  return f.mimeType.startsWith('audio/') || f.mimeType.includes('audio')
}

function fileIconName(f: DriveFile) {
  return iconForDriveFile(f.name, f.mimeType)
}

function FileGlyph({ file, size = 16 }: { file: DriveFile, size?: number }) {
  return <XpIcon name={fileIconName(file)} size={size} />
}

function formatAddress(crumbs: { id: string, name: string }[], folderId: string, searching: boolean) {
  if (searching) return 'Busca no Drive'
  if (folderId === 'trash') return 'Lixeira'
  if (folderId === 'starred') return 'Favoritos'
  if (folderId === 'recent') return 'Recentes'
  return crumbs.map(c => c.name).join(' / ')
}

function fileKind(f: DriveFile) {
  if (isFolder(f)) return 'Pasta'
  if (f.mimeType === 'application/vnd.google-apps.document') return 'Documento'
  if (f.mimeType === 'application/vnd.google-apps.spreadsheet') return 'Planilha'
  if (f.mimeType === 'application/vnd.google-apps.presentation') return 'Apresentação'
  if (f.mimeType.includes('image')) return 'Imagem'
  if (f.mimeType.includes('video')) return 'Vídeo'
  if (f.mimeType.includes('pdf')) return 'PDF'
  if (f.mimeType.includes('word') || f.mimeType.includes('msword')) return 'Word'
  if (f.mimeType.includes('spreadsheet') || f.mimeType.includes('excel')) return 'Excel'
  const last = f.mimeType.split('.').pop() || f.mimeType
  return last
}

function formatSize(size?: string) {
  if (!size) return '-'
  const n = parseInt(size, 10)
  if (Number.isNaN(n)) return '-'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

function sortDriveFiles(items: DriveFile[]) {
  return [...items].sort((a, b) => {
    if (isFolder(a) !== isFolder(b)) return isFolder(a) ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
  })
}

function sortDriveFilesBy(items: DriveFile[], key: SortKey, dir: 'asc' | 'desc') {
  const mul = dir === 'asc' ? 1 : -1
  return [...items].sort((a, b) => {
    if (isFolder(a) !== isFolder(b)) return isFolder(a) ? -1 : 1
    let cmp = 0
    if (key === 'name') cmp = a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
    else if (key === 'modifiedTime') cmp = (a.modifiedTime || '').localeCompare(b.modifiedTime || '')
    else if (key === 'size') cmp = (Number(a.size || 0) || 0) - (Number(b.size || 0) || 0)
    else cmp = fileKind(a).localeCompare(fileKind(b), 'pt-BR')
    return cmp * mul
  })
}

function ThumbImg({ src, file }: { src?: string, file: DriveFile }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return <div className="h-[88px] flex items-center justify-center"><FileGlyph file={file} size={40} /></div>
  }
  return (
    <img
      src={src}
      alt=""
      className="w-full h-[88px] object-contain bg-[#dfe6f0]"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

export default function Page(){
  const [clientId, setClientId] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [demo, setDemo] = useState(false)
  const [userEmail, setUserEmail] = useState('')
  const [files, setFiles] = useState<DriveFile[]>([])
  const [currentFolder, setCurrentFolder] = useState<string>('root')
  const [breadcrumbs, setBreadcrumbs] = useState<{id:string,name:string}[]>([{id:'root',name:'Meu Drive'}])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [driveError, setDriveError] = useState('')
  const [treeChildren, setTreeChildren] = useState<Record<string, DriveFile[]>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ root: true })
  const [treeLoading, setTreeLoading] = useState<Record<string, boolean>>({})
  const [folderMeta, setFolderMeta] = useState<Record<string, { name: string, parentId: string }>>({})
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showPreviewPane, setShowPreviewPane] = useState(true)
  const [paneUrl, setPaneUrl] = useState('')
  const [paneKind, setPaneKind] = useState<'none' | 'folder' | 'image' | 'audio' | 'file'>('none')
  const [viewMode, setViewMode] = useState<ViewMode>('details')
  const [windows, setWindows] = useState<DocWindow[]>([])
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [nextPage, setNextPage] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [treeWidth, setTreeWidth] = useState(280)
  const [treeOpen, setTreeOpen] = useState(true)
  const [tokenExpiresAt, setTokenExpiresAt] = useState(0)
  const [tokenWarn, setTokenWarn] = useState(false)
  const [moveAsk, setMoveAsk] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [sharedDrives, setSharedDrives] = useState<{ id: string, name: string }[]>([])
  const [revisions, setRevisions] = useState<{ id: string, modifiedTime?: string, lastModifyingUser?: { displayName?: string } }[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [dropTarget, setDropTarget] = useState('')
  const [menu, setMenu] = useState<{ x: number, y: number, file: DriveFile | null } | null>(null)
  const [info, setInfo] = useState<Record<string, any> | null>(null)
  const [shareAsk, setShareAsk] = useState<DriveFile[] | null>(null)
  const [pendingUploads, setPendingUploads] = useState(0)
  const [ocrAsk, setOcrAsk] = useState<{ name: string, mimeType: string, blob?: Blob, id?: string } | null>(null)
  const [nameAsk, setNameAsk] = useState<{ kind: DriveNativeKind, name: string } | null>(null)
  const [nameBusy, setNameBusy] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [templateAsk, setTemplateAsk] = useState<{ kind: DriveNativeKind, name: string } | null>(null)
  const [egg, setEgg] = useState(false)
  const [showPix, setShowPix] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [folderAsk, setFolderAsk] = useState<string | null>(null)
  const [trashAsk, setTrashAsk] = useState(false)
  const [rename, setRename] = useState<{ id: string, name: string } | null>(null)
  const [organize, setOrganize] = useState<{
    folderId: string
    folderName: string
    items: OrganizeItem[]
    plan: OrganizePlan | null
    loading: boolean
    applying: boolean
    error: string
    mode: MagicMode
  } | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [findAsk, setFindAsk] = useState('')
  const [findBusy, setFindBusy] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [explorerOpen, setExplorerOpen] = useState(true)
  const [explorerMin, setExplorerMin] = useState(false)
  const [explorerMax, setExplorerMax] = useState(false)
  const [explorerBox, setExplorerBox] = useState(desktopExplorerBox)
  const [toast, setToast] = useState<XpToastState | null>(null)
  const [installEvent, setInstallEvent] = useState<{ prompt: () => Promise<void> } | null>(null)
  const [upload, setUpload] = useState<UploadState>({
    visible: false,
    phase: 'compress',
    fileName: '',
    fileIndex: 0,
    fileCount: 0,
    pct: 0,
    originalBytes: 0,
    outputBytes: 0,
    savedBytes: 0,
    message: '',
  })
  const searchRef = useRef<HTMLInputElement>(null)
  const officeImportRef = useRef<HTMLInputElement>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  const folderUploadRef = useRef<HTMLInputElement>(null)
  const dragOutRef = useRef<DriveFile | null>(null)
  const tokenClient = useRef<any>(null)
  const currentFolderRef = useRef(currentFolder)
  const paneBlobRef = useRef<string | null>(null)
  const agendaToastIds = useRef(new Set<string>())
  const agendaTodayKey = useRef('')
  const shiftAnchorRef = useRef<string>('')
  const listGen = useRef(0)
  const logoClicks = useRef(0)
  const toastTimer = useRef(0)
  const showToast = (message: string, undoOrOpts?: (() => void | Promise<void>) | { undo?: () => void | Promise<void>, tone?: 'info' | 'error' | 'success', title?: string }) => {
    const opts = typeof undoOrOpts === 'function' ? { undo: undoOrOpts } : (undoOrOpts || {})
    window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message, undo: opts.undo, tone: opts.tone, title: opts.title })
    const hold = opts.tone === 'error' || message.length > 140 ? 14000 : opts.tone === 'success' ? 10000 : 8000
    toastTimer.current = window.setTimeout(() => setToast(null), hold)
  }
  const explorerDrag = useRef<
    | { mode: 'move', ox: number, oy: number }
    | { mode: 'resize', edge: ResizeEdge, originX: number, originY: number, start: { x: number, y: number, w: number, h: number } }
    | null
  >(null)
  const treeRef = useRef(treeChildren)
  const pendingSelectRef = useRef<string | null>(null)
  const listPaneRef = useRef<HTMLDivElement>(null)
  const listContentRef = useRef<HTMLDivElement>(null)
  const [listMetrics, setListMetrics] = useState({ top: 0, h: 640, w: 800 })
  const fileLayoutRef = useRef({ offsetTop: 0, columns: 1, rowHeight: 40, width: 800, ids: [] as string[] })
  const skipListClickRef = useRef(false)
  const marqueePtrRef = useRef<{ x: number, y: number } | null>(null)
  const marqueeRef = useRef<{
    originX: number
    originY: number
    additive: boolean
    baseIds: string[]
    active: boolean
  } | null>(null)
  const applyMarqueeRef = useRef<(clientX: number, clientY: number) => void>(() => {})
  const [marqueeBox, setMarqueeBox] = useState<MarqueeRect | null>(null)
  treeRef.current = treeChildren

  useEffect(()=>{ currentFolderRef.current = currentFolder }, [currentFolder])

  useEffect(() => {
    if (!token) {
      clearDriveMediaAuth()
      return
    }
    void syncDriveMediaToken(token)
    return listenDriveMediaTokenRequests(() => token)
  }, [token])

  useEffect(() => {
    if (!token) {
      agendaToastIds.current.clear()
      agendaTodayKey.current = ''
      return
    }
    let cancelled = false
    const ping = async (kind: 'today' | 'soon') => {
      try {
        if (kind === 'today') {
          const items = await listTodaysEvents(token)
          if (cancelled || !items.length) return
          const key = items.map(e => e.id).sort().join(',')
          if (agendaTodayKey.current === key) return
          agendaTodayKey.current = key
          const names = items.slice(0, 4).map(e => e.summary).join(', ')
          const extra = items.length > 4 ? ` e mais ${items.length - 4}` : ''
          showToast(`Hoje: ${names}${extra}.`, { tone: 'info', title: 'Agenda' })
          return
        }
        const soon = await listUpcomingEvents(token, 15)
        if (cancelled) return
        for (const ev of soon) {
          const stamp = `${ev.id}:${ev.start}`
          if (agendaToastIds.current.has(stamp)) continue
          agendaToastIds.current.add(stamp)
          playDing()
          showToast(`Daqui a pouco: ${ev.summary}`, { tone: 'info', title: 'Agenda' })
        }
      } catch {
        /* sem permissão da Agenda ainda */
      }
    }
    void ping('today')
    void ping('soon')
    const id = window.setInterval(() => { void ping('soon') }, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
    // showToast is stable enough for this session watcher
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(()=>{
    const savedToken = readSessionToken()
    const savedView = localStorage.getItem('drivexp_view') as ViewMode | null
    const savedSort = localStorage.getItem('drivexp_sort')
    const savedTree = Number(localStorage.getItem('drivexp_treew') || 0)
    if(savedToken?.token){
      setToken(savedToken.token)
      setTokenExpiresAt(savedToken.expiresAt)
    } else if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('novadrive_demo') === '1') {
      setDemo(true)
    }
    if(savedView && VIEW_OPTIONS.some(v => v.id === savedView)) setViewMode(savedView)
    if(savedSort){
      const [k, d] = savedSort.split(':')
      if(k === 'name' || k === 'modifiedTime' || k === 'size' || k === 'type') setSortKey(k)
      if(d === 'asc' || d === 'desc') setSortDir(d)
    }
    if(savedTree >= 180 && savedTree <= 480) setTreeWidth(savedTree)
    if (localStorage.getItem('drivexp_preview') === '0') setShowPreviewPane(false)
    if(typeof window !== 'undefined' && window.innerWidth < 768) setTreeOpen(false)
    fetch('/api/config')
      .then(r=>r.json())
      .then((cfg:{ clientId?: string })=>{
        if(cfg.clientId) setClientId(normalizeGoogleClientId(cfg.clientId))
      })
      .catch(()=>{})
    const onInstall = (e: Event) => {
      e.preventDefault()
      setInstallEvent(e as unknown as { prompt: () => Promise<void> })
    }
    window.addEventListener('beforeinstallprompt', onInstall)
    return () => window.removeEventListener('beforeinstallprompt', onInstall)
  },[])

  useEffect(()=>{
    localStorage.setItem('drivexp_view', viewMode)
  }, [viewMode])

  useEffect(()=>{
    localStorage.setItem('drivexp_sort', `${sortKey}:${sortDir}`)
  }, [sortKey, sortDir])

  useEffect(()=>{
    localStorage.setItem('drivexp_treew', String(treeWidth))
  }, [treeWidth])

  useEffect(() => {
    localStorage.setItem('drivexp_preview', showPreviewPane ? '1' : '0')
  }, [showPreviewPane])

  useEffect(()=>{
    if (document.querySelector(`script[src="${GIS_SRC}"]`)) return
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    document.body.appendChild(script)
  },[])

  const initTokenClient = (id: string) => {
    tokenClient.current = window.google.accounts.oauth2.initTokenClient({
      client_id: normalizeGoogleClientId(id),
      scope: DRIVE_SCOPES,
      callback: (resp:any) => {
        if(resp.error){
          showToast(googleAuthHelp(`${resp.error} ${resp.error_description || ''}`), { tone: 'error' })
          return
        }
        if(resp.access_token){
          setDemo(false)
          try { sessionStorage.removeItem('novadrive_demo') } catch {}
          setToken(resp.access_token)
          const exp = Number(resp.expires_in) || 3600
          writeSessionToken(resp.access_token, exp)
          setTokenExpiresAt(Date.now() + exp * 1000)
          setTokenWarn(false)
          fetchUser(resp.access_token)
          fetchFiles(resp.access_token, currentFolderRef.current)
          listSharedDrives(resp.access_token).then(setSharedDrives).catch(() => {})
          playStartup()
        }
      },
      error_callback: (err:any) => {
        const type = err?.type || err?.message || String(err)
        if(type === 'popup_closed' || type === 'popup_closed_by_user') return
        showToast(googleAuthHelp(type), { tone: 'error' })
      }
    })
  }

  useEffect(()=>{
    const id = normalizeGoogleClientId(clientId)
    if(!id){
      tokenClient.current = null
      return
    }
    let cancelled = false
    waitForGoogle().then((ok)=>{
      if(cancelled || !ok) return
      try { initTokenClient(id) }
      catch(e){ tokenClient.current = null; console.error(e) }
    })
    return ()=>{ cancelled = true }
  },[clientId])

  const connect = async () => {
    unlockAudio()
    const id = normalizeGoogleClientId(clientId)
    if(!id){
      showToast('O login Google ainda não foi configurado neste site. Defina GOOGLE_CLIENT_ID na Vercel (o Client ID que termina com .apps.googleusercontent.com) e faça um novo deploy.', { tone: 'error' })
      return
    }
    if(!id.includes(CLIENT_ID_SUFFIX)){
      showToast('GOOGLE_CLIENT_ID inválido. Use o ID do cliente OAuth, que termina com .apps.googleusercontent.com', { tone: 'error' })
      return
    }
    const ready = await waitForGoogle()
    if(!ready){
      showToast('Não foi possível abrir o login do Google. Desative o bloqueador de anúncios para este site, permita pop-ups e tente de novo.', { tone: 'error' })
      return
    }
    try { initTokenClient(id) }
    catch(e){
      showToast('Não foi possível iniciar o login do Google. Tente recarregar a página.', { tone: 'error' })
      return
    }
    tokenClient.current.requestAccessToken()
  }

  const disconnect = () => {
    setToken(null)
    setFiles([])
    setUserEmail('')
    setDriveError('')
    setTreeChildren({})
    setExpanded({ root: true })
    setTreeLoading({})
    setFolderMeta({})
    setSelectedIds([])
    setPaneUrl('')
    setPaneKind('none')
    setWindows([])
    setClipboard(null)
    setTypeFilter('all')
    setSearching(false)
    setMenu(null)
    setInfo(null)
    setNameAsk(null)
    setImportOpen(false)
    setTemplateAsk(null)
    setCurrentFolder('root')
    setBreadcrumbs([{id:'root',name:'Meu Drive'}])
    clearSessionToken()
    clearDriveMediaAuth()
  }

  const startDemo = () => {
    unlockAudio()
    resetDemoDrive()
    try { sessionStorage.setItem('novadrive_demo', '1') } catch {}
    setDemo(true)
    setToken(null)
    setUserEmail('')
    setDriveError('')
    setTreeChildren({})
    setExpanded({ root: true })
    setTreeLoading({})
    setFolderMeta({})
    setSelectedIds([])
    setPaneUrl('')
    setPaneKind('none')
    setWindows([])
    setClipboard(null)
    setSearching(false)
    setMenu(null)
    setInfo(null)
    setCurrentFolder('root')
    setBreadcrumbs([{id:'root',name:'Meu Drive'}])
    clearSessionToken()
    clearDriveMediaAuth()
    showToast('Modo demonstração: os arquivos existem só neste navegador.', { tone: 'success', title: 'Demonstração' })
  }

  const leaveDemo = () => {
    setDemo(false)
    try { sessionStorage.removeItem('novadrive_demo') } catch {}
    setFiles([])
    setTreeChildren({})
    setFolderMeta({})
    setSelectedIds([])
    setWindows([])
    setDriveError('')
    setCurrentFolder('root')
    setBreadcrumbs([{id:'root',name:'Meu Drive'}])
  }

  const needDrive = (label: string) => {
    showToast(`${label} precisa da conta Google Drive. Conecte para usar.`, { tone: 'error', title: 'Drive' })
  }

  const fetchUser = async (t:string) => {
    try{
      const r = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: `Bearer ${t}` } })
      const j = await r.json()
      if(j.user) setUserEmail(j.user.emailAddress)
      else {
        const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${t}` } })
        const uj = await u.json()
        if(uj.email) setUserEmail(uj.email)
      }
    }catch{}
  }

  const rememberFolders = (parentId: string, items: DriveFile[]) => {
    const sorted = sortDriveFiles(items.filter(f => !f.trashed))
    setTreeChildren(prev => ({ ...prev, [parentId]: sorted }))
    setFolderMeta(prev => {
      const next = { ...prev }
      sorted.filter(isFolder).forEach(f => { next[f.id] = { name: f.name, parentId } })
      return next
    })
  }

  const fetchFiles = async (t:string, folderId:string, queryText = search, filter: TypeFilter = typeFilter, pageToken?: string) => {
    if(pageToken) setLoadingMore(true)
    else { setLoading(true); setNextPage(null) }
    setDriveError('')
    const gen = ++listGen.current
    const qText = queryText.trim()
    const isSearch = qText.length > 0
    setSearching(isSearch)
    if(!t){
      try{
        const items = listDemo(folderId, qText, filter) as DriveFile[]
        if(gen !== listGen.current) return
        setFiles(items)
        setNextPage(null)
        if(!isSearch && !isVirtualFolder(folderId)) rememberFolders(folderId, items)
      }catch(e){
        console.error(e)
        if(gen === listGen.current) setDriveError('Falha ao carregar a demonstração.')
      }
      if(gen === listGen.current){
        setLoading(false)
        setLoadingMore(false)
      }
      return
    }
    try{
      if (!pageToken && !isSearch && !isVirtualFolder(folderId)) {
        const cached = await readFolderCache<DriveFile>(folderId, filter)
        if (cached?.files.length && gen === listGen.current) {
          setFiles(cached.files)
          setNextPage(cached.nextPage)
          setLoading(false)
        }
      }
      let q = `'${folderId}' in parents and trashed=false`
      let orderBy = 'folder,name'
      let pageSize = 200
      if(isSearch){
        const s = driveQueryEscape(qText)
        q = `(fullText contains '${s}' or name contains '${s}') and trashed=false`
        orderBy = 'modifiedTime desc'
        pageSize = 100
      } else if(folderId === 'trash'){
        q = 'trashed=true'
        orderBy = 'modifiedTime desc'
      } else if(folderId === 'starred'){
        q = 'starred=true and trashed=false'
      } else if(folderId === 'recent'){
        q = 'trashed=false'
        orderBy = 'modifiedTime desc'
        pageSize = 50
      }
      q += typeFilterClause(filter)
      let url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${FILE_FIELDS}&pageSize=${pageSize}&orderBy=${encodeURIComponent(orderBy)}&includeItemsFromAllDrives=true&supportsAllDrives=true`
      if(pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`
      const r = await fetch(url, { headers: { Authorization: `Bearer ${t}` } })
      const j = await r.json()
      if(gen !== listGen.current) return
      if(r.status===401){ setTokenWarn(true); setLoading(false); setLoadingMore(false); return }
      if(!r.ok){
        if(!pageToken) setFiles([])
        setDriveError(googleApiError(j, r.status))
        setLoading(false)
        setLoadingMore(false)
        return
      }
      const raw: DriveFile[] = j.files || []
      const items = (isSearch || folderId === 'recent' || folderId === 'trash') ? raw : sortDriveFiles(raw)
      const nextTok = j.nextPageToken || null
      setNextPage(nextTok)
      if(pageToken) {
        setFiles(prev => {
          const merged = [...prev, ...items.filter(n => !prev.some(p => p.id === n.id))]
          if (!isSearch && !isVirtualFolder(folderId)) void writeFolderCache(folderId, filter, merged, nextTok)
          return merged
        })
      } else {
        setFiles(items)
        if (!isSearch && !isVirtualFolder(folderId)) void writeFolderCache(folderId, filter, items, nextTok)
      }
      if(!isSearch && !isVirtualFolder(folderId) && filter === 'all'){
        rememberFolders(folderId, pageToken ? [...(treeRef.current[folderId] || []), ...items] : items)
        setExpanded(prev => ({ ...prev, [folderId]: true }))
      }
    }catch(e){ console.error(e); if(gen === listGen.current) setDriveError('Falha de rede ao listar o Drive.') }
    if(gen === listGen.current){
      setLoading(false)
      setLoadingMore(false)
    }
  }

  const loadTreeBranch = async (folderId: string) => {
    if(treeRef.current[folderId]) return
    if(!token && !demo) return
    setTreeLoading(prev => ({ ...prev, [folderId]: true }))
    try{
      if(!token){
        rememberFolders(folderId, listDemo(folderId) as DriveFile[])
        return
      }
      const page = await listDrivePages({
        token,
        folderId,
        maxItems: 4000,
        pageSize: 300,
        fields: FILE_FIELDS,
      })
      rememberFolders(folderId, page.files as DriveFile[])
    }catch(e){ console.error(e) }
    finally{
      setTreeLoading(prev => ({ ...prev, [folderId]: false }))
    }
  }

  useEffect(()=>{
    if(!token && !demo) return
    const delay = search.trim() ? 400 : 0
    const t = window.setTimeout(() => fetchFiles(token || '', currentFolder, search, typeFilter), delay)
    return () => window.clearTimeout(t)
  },[currentFolder, token, demo, search, typeFilter])

  useEffect(()=>{
    if(!token) { setSharedDrives([]); return }
    listSharedDrives(token).then(setSharedDrives).catch(() => setSharedDrives([]))
  }, [token])

  useEffect(()=>{
    if(!token || !tokenExpiresAt){ setTokenWarn(false); return }
    const tick = () => {
      const left = tokenSecondsLeft(tokenExpiresAt)
      setTokenWarn(left < 5 * 60)
    }
    tick()
    const id = window.setInterval(tick, 15000)
    return () => window.clearInterval(id)
  }, [token, tokenExpiresAt])

  const renewToken = () => {
    try { tokenClient.current?.requestAccessToken({ prompt: '' }) }
    catch { void connect() }
  }

  const invalidateTree = (folderId?: string) => {
    const id = folderId || currentFolder
    delete treeRef.current[id]
    setTreeChildren(prev => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    void dropFolderCache(id)
    void loadTreeBranch(id)
  }

  useEffect(()=>{
    if(pendingSelectRef.current){
      const id = pendingSelectRef.current
      if(files.some(f => f.id === id)){
        setSelectedIds([id])
        pendingSelectRef.current = null
      }
      return
    }
    setSelectedIds(prev => prev.filter(id => files.some(f => f.id === id)))
  },[files])

  useEffect(()=>{
    if(!token && !demo) return
    const ids = breadcrumbs.map(b => b.id).filter(id => !isVirtualFolder(id))
    setExpanded(prev => {
      const next: Record<string, boolean> = { ...prev, root: true }
      ids.forEach(id => { next[id] = true })
      return next
    })
    ids.forEach(id => { void loadTreeBranch(id) })
  }, [token, demo, breadcrumbs.map(b => b.id).join('/')])

  const selectedFile = files.find(f => f.id === selectedIds[selectedIds.length - 1]) || null
  const browsing = Boolean(token) || demo
  useEffect(() => {
    const el = listPaneRef.current
    if (!el || !browsing) return
    const tick = () => setListMetrics({ top: el.scrollTop, h: el.clientHeight, w: el.clientWidth })
    tick()
    el.addEventListener('scroll', tick, { passive: true })
    const ro = new ResizeObserver(tick)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', tick)
      ro.disconnect()
    }
  }, [browsing, viewMode, files.length])
  const canWrite = !isVirtualFolder(currentFolder)
  const driveWrite = Boolean(token) && canWrite
  const inTrash = currentFolder === 'trash'

  useEffect(()=>{
    let cancelled = false
    if(paneBlobRef.current){
      URL.revokeObjectURL(paneBlobRef.current)
      paneBlobRef.current = null
    }
    setPaneUrl('')
    if(!selectedFile || !browsing){
      setPaneKind('none')
      return
    }
    if(isFolder(selectedFile)){
      setPaneKind('folder')
      return
    }
    const load = async () => {
      if(isImageFile(selectedFile) || isAudioFile(selectedFile)){
        setPaneKind(isAudioFile(selectedFile) ? 'audio' : 'image')
        try {
          const blob = await getDriveMediaBlob(token || '', selectedFile.id)
          if(cancelled) return
          const url = URL.createObjectURL(blob)
          paneBlobRef.current = url
          setPaneUrl(url)
        } catch {
          if(!cancelled) setPaneKind('file')
        }
        return
      }
      setPaneKind('file')
    }
    load()
    return ()=>{ cancelled = true }
  },[selectedFile, token, demo])

  const goToFolder = (id: string, name?: string) => {
    setSelectedIds([])
    setSearch('')
    if(isVirtualFolder(id)){
      setCurrentFolder(id)
      setBreadcrumbs([{id, name: VIRTUAL_LABEL[id]}])
      return
    }
    if(id === 'root'){
      setCurrentFolder('root')
      setBreadcrumbs([{id:'root', name:'Meu Drive'}])
      return
    }
    const existing = breadcrumbs.findIndex(b => b.id === id)
    if(existing >= 0){
      setCurrentFolder(id)
      setBreadcrumbs(breadcrumbs.slice(0, existing+1))
      return
    }
    const trail: {id:string,name:string}[] = []
    let cur: string | undefined = id
    const seen = new Set<string>()
    while(cur && cur !== 'root' && !isVirtualFolder(cur) && !seen.has(cur)){
      seen.add(cur)
      const meta: { name: string, parentId: string } | undefined = folderMeta[cur]
      trail.unshift({ id: cur, name: meta?.name || name || 'Pasta' })
      cur = meta?.parentId
    }
    setCurrentFolder(id)
    setBreadcrumbs([{id:'root', name:'Meu Drive'}, ...trail])
  }

  const goBack = () => {
    if(breadcrumbs.length > 1) goToFolder(breadcrumbs[breadcrumbs.length-2].id)
    else if(isVirtualFolder(currentFolder)) goToFolder('root')
  }

  const openParentOf = async (f: DriveFile) => {
    const parent = f.parents?.[0] || 'root'
    pendingSelectRef.current = isFolder(f) ? null : f.id
    if(parent === 'root'){ goToFolder('root'); return }
    if(folderMeta[parent]){ goToFolder(parent, folderMeta[parent].name); return }
    if(!token){ goToFolder(parent); return }
    try{
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${parent}?fields=id,name,parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } })
      const j = await r.json()
      if(j.name) setFolderMeta(prev => ({ ...prev, [parent]: { name: j.name, parentId: j.parents?.[0] || 'root' } }))
      goToFolder(parent, j.name)
    }catch{
      goToFolder(parent)
    }
  }

  const toggleSort = (key: SortKey) => {
    if(sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const toggleExpand = (id: string, e: MouseEvent) => {
    e.stopPropagation()
    const open = !expanded[id]
    setExpanded(prev => ({ ...prev, [id]: open }))
    if(open) loadTreeBranch(id)
  }

  const selectFromTree = (f: { id: string, name: string, mimeType: string, parents?: string[] }, parentId: string) => {
    pendingSelectRef.current = f.id
    if(currentFolder !== parentId) goToFolder(parentId)
    else setSelectedIds([f.id])
  }

  const openFromTree = (f: DriveFile, parentId: string) => {
    selectFromTree(f, parentId)
    openPreview(f)
  }

  const enterFolder = (f:DriveFile) => {
    const parentId = f.parents?.[0] || (isVirtualFolder(currentFolder) ? 'root' : currentFolder)
    setFolderMeta(prev => ({ ...prev, [f.id]: { name: f.name, parentId } }))
    goToFolder(f.id, f.name)
  }

  const refreshPending = () => { queuedCount().then(setPendingUploads).catch(() => {}) }

  const restoreExplorer = (folder?: string) => {
    setExplorerOpen(true)
    setExplorerMin(false)
    if (folder) goToFolder(folder)
  }

  const occupyPhone = () => {}

  useEffect(() => {
    const apply = () => {
      if (isPhone()) {
        setExplorerMax(true)
        setTreeOpen(false)
      }
    }
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [])

  useEffect(() => {
    if (!isPhone()) return
    if (!windows.some(w => !w.minimized) && explorerOpen && explorerMin) setExplorerMin(false)
  }, [windows, explorerMin, explorerOpen])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const drag = explorerDrag.current
      if (!drag || explorerMax) return
      if (drag.mode === 'move') {
        setExplorerBox(prev => ({
          ...prev,
          x: Math.max(0, Math.min(window.innerWidth - 160, e.clientX - drag.ox)),
          y: Math.max(0, Math.min(window.innerHeight - 80, e.clientY - drag.oy)),
        }))
        return
      }
      setExplorerBox(applyWindowResize(
        drag.start,
        drag.edge,
        e.clientX,
        e.clientY,
        drag.originX,
        drag.originY,
        { minW: 480, minH: 280, maxX: window.innerWidth, maxY: window.innerHeight - TASKBAR_H }
      ))
    }
    const up = () => { explorerDrag.current = null }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [explorerMax])

  const openApp = (kind: AppKind, seedFile?: DriveFile, seedFiles?: DriveFile[]) => {
    if ((kind === 'vscode' || kind === 'dos' || kind === 'calendar') && !token) {
      needDrive(kind === 'vscode' ? 'O Visual Studio Code' : kind === 'dos' ? 'O prompt de comando' : 'O calendário')
      return
    }
    const id = `app-${kind}`
    const folderId = isVirtualFolder(currentFolder) ? 'root' : currentFolder
    const folderName = breadcrumbs[breadcrumbs.length - 1]?.name || 'Meu Drive'
    const names: Record<AppKind, string> = {
      calc: 'Calculadora',
      calendar: 'Calendário',
      dos: `terminal — ${folderName}`,
      vscode: 'Visual Studio Code',
    }
    const size = kind === 'calc'
      ? { w: 280, h: 320 }
      : kind === 'vscode'
        ? { w: Math.min(960, typeof window !== 'undefined' ? window.innerWidth - 40 : 960), h: Math.min(620, typeof window !== 'undefined' ? window.innerHeight - 80 : 620) }
        : kind === 'calendar'
          ? { w: 420, h: 560 }
        : { w: 560, h: 420 }
    const seed = seedFile ? {
      id: seedFile.id,
      name: seedFile.name,
      mimeType: seedFile.mimeType,
      parents: seedFile.parents,
      webViewLink: seedFile.webViewLink,
      webContentLink: seedFile.webContentLink,
    } : undefined
    const seeds = (seedFiles && seedFiles.length ? seedFiles : seedFile ? [seedFile] : []).map(f => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      parents: f.parents,
      webViewLink: f.webViewLink,
      webContentLink: f.webContentLink,
    }))
    occupyPhone()
    setWindows(prev => {
      const existing = prev.find(w => w.id === id)
      const maxZ = prev.reduce((m, w) => Math.max(m, w.z), 0)
      if (existing) {
        return prev.map(w => w.id === id ? {
          ...w,
          minimized: false,
          z: maxZ + 1,
          folderId: seed ? (seed.parents?.[0] || w.folderId || folderId) : (kind === 'dos' ? folderId : w.folderId || folderId),
          folderName,
          seedFile: seed || w.seedFile,
          seedFiles: seeds.length ? seeds : w.seedFiles,
          seedNonce: seed || seeds.length ? Date.now() : w.seedNonce,
        } : w)
      }
      const n = prev.length
      const box = fileWindowGeom(n, size)
      return [...prev, {
        id,
        kind,
        folderId,
        folderName,
        seedFile: seed,
        seedFiles: seeds,
        seedNonce: seed ? Date.now() : undefined,
        name: names[kind],
        mimeType: 'application/x-visualxp-app',
        webViewLink: '',
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        minimized: false,
        maximized: box.maximized,
        rx: box.rx, ry: box.ry, rw: box.rw, rh: box.rh,
        z: maxZ + 1,
      }]
    })
  }

  const startOrganize = async (
    folderId = currentFolder,
    folderName = breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta',
    mode: MagicMode = 'organize',
  ) => {
    if (!browsing || isVirtualFolder(folderId) || folderId === 'trash') return
    setMenu(null)
    setOrganize({
      folderId,
      folderName,
      items: [],
      plan: null,
      loading: true,
      applying: false,
      error: '',
      mode,
    })
    try {
      const raw = token
        ? await listChildren(token, folderId)
        : listDemo(folderId)
      const items = raw.map(toOrganizeItem)
      const local = buildMagicPlan(items, folderId, folderName, mode)
      setOrganize(prev => prev && prev.folderId === folderId ? { ...prev, items, plan: local, loading: false } : prev)
    } catch (e: any) {
      setOrganize(prev => prev ? { ...prev, loading: false, error: e?.message || 'Não foi possível ler a pasta' } : prev)
    }
  }

  const confirmOrganize = async (changes: OrganizeChange[], trashIds: string[]) => {
    if (!organize) return
    setOrganize(prev => prev ? { ...prev, applying: true, error: '' } : prev)
    try {
      const result = await applyOrganizePlan({
        token,
        demo,
        parentId: organize.folderId,
        items: organize.items,
        changes,
        trashIds,
        createFile: organize.mode === 'expenses' ? organize.plan?.createFile : null,
        zipIds: organize.mode === 'pack' ? changes.map(change => change.id) : [],
      })
      const bits = [
        result.folders ? `${result.folders} pasta${result.folders === 1 ? '' : 's'}` : '',
        result.renamed ? `${result.renamed} nome${result.renamed === 1 ? '' : 's'}` : '',
        result.moved ? `${result.moved} movido${result.moved === 1 ? '' : 's'}` : '',
        result.trashed ? `${result.trashed} na lixeira` : '',
        result.created ? 'planilha criada' : '',
        result.zipped ? 'ZIP baixado' : '',
      ].filter(Boolean)
      const titles: Record<MagicMode, string> = {
        organize: 'Faxina mágica',
        duplicates: 'Duplicados',
        junk: 'Entulho',
        expenses: 'Gastos',
        pack: 'Pacote',
      }
      setOrganize(null)
      playDing()
      refreshList()
      invalidateTree(organize.folderId)
      showToast(bits.length ? `${bits.join(', ')}.` : 'Nada para aplicar.', { tone: 'success', title: titles[organize.mode] })
    } catch (e: any) {
      setOrganize(prev => prev ? { ...prev, applying: false, error: e?.message || 'Falha ao aplicar no Drive' } : prev)
    }
  }

  const confirmFind = async () => {
    const q = findAsk.trim()
    if (!q || !browsing) return
    setFindBusy(true)
    try {
      const items = files.map(toOrganizeItem)
      const found = findFilesLocally(q, items)
      setFindOpen(false)
      setFindAsk('')
      if (!found.ids.length) {
        showToast(found.note, { tone: 'info', title: 'Onde está' })
        return
      }
      setSelectedIds(found.ids)
      setSearch('')
      const first = files.find(f => f.id === found.ids[0])
      if (first && !isFolder(first)) void openPreview(first)
      showToast(found.note, { tone: 'success', title: 'Onde está' })
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível procurar', { tone: 'error', title: 'Onde está' })
    }
    setFindBusy(false)
  }

  const refreshList = (folderId = currentFolder) => {
    fetchFiles(token || '', folderId)
    invalidateTree(folderId)
  }

  const openPreview = async (f:DriveFile) => {
    if(token && (f.mimeType.includes('shortcut') || f.shortcutDetails?.targetId)){
      const target = await resolveShortcut(token, f.id)
      if(target && target.id !== f.id){
        await openPreview({
          ...f,
          id: target.id,
          name: target.name,
          mimeType: target.mimeType,
          webViewLink: target.webViewLink || f.webViewLink,
          parents: target.parents || f.parents,
        })
        return
      }
    }
    if(isFolder(f)){ enterFolder(f); restoreExplorer(); return }
    if(isIdeFile(f.name, f.mimeType)){
      openApp('vscode', f)
      return
    }
    occupyPhone()
    if(isArchiveFile(f.name, f.mimeType)){
      setWindows(prev => {
        const existing = prev.find(w => w.id === f.id)
        const maxZ = prev.reduce((m, w) => Math.max(m, w.z), 0)
        if(existing) return prev.map(w => w.id === f.id ? { ...w, minimized: false, z: maxZ + 1 } : w)
        const n = prev.length
        const box = fileWindowGeom(n, { w: 640, h: 480 })
        return [...prev, {
          id: f.id,
          kind: 'archive',
          name: f.name,
          mimeType: f.mimeType,
          webViewLink: f.webViewLink,
          webContentLink: f.webContentLink,
          parents: f.parents,
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          minimized: false,
          maximized: box.maximized,
          rx: box.rx, ry: box.ry, rw: box.rw, rh: box.rh,
          z: maxZ + 1,
        }]
      })
      return
    }
    setWindows(prev => {
      const existing = prev.find(w => w.id === f.id)
      const maxZ = prev.reduce((m, w) => Math.max(m, w.z), 0)
      if(existing){
        return prev.map(w => w.id === f.id ? { ...w, minimized: false, z: maxZ + 1 } : w)
      }
    const n = prev.length
        const box = fileWindowGeom(n, isVideoFile(f) ? { w: 960, h: 600 } : { w: 720, h: 520 })
      return [...prev, {
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        webViewLink: f.webViewLink,
        webContentLink: f.webContentLink,
        thumbnailLink: f.thumbnailLink,
        size: f.size,
        parents: f.parents,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        minimized: false,
        maximized: box.maximized,
        rx: box.rx,
        ry: box.ry,
        rw: box.rw,
        rh: box.rh,
        z: maxZ + 1,
      }]
    })
  }

  const createFolder = () => {
    if(!canWrite) return
    setFolderAsk('Nova pasta')
  }

  const confirmFolder = async () => {
    const name = folderAsk?.trim()
    if(!name) return
    if(demo && !token){
      createDemoFolder(name, currentFolder)
      setFolderAsk(null)
      refreshList()
      return
    }
    if(!token) return
    await fetch('https://www.googleapis.com/drive/v3/files', {
      method:'POST',
      headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
      body: JSON.stringify({ name, mimeType:'application/vnd.google-apps.folder', parents:[currentFolder] })
    })
    setFolderAsk(null)
    fetchFiles(token, currentFolder)
  }

  const asDriveFile = (f: DriveDocRef): DriveFile => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime || new Date().toISOString(),
    parents: f.parents,
    webViewLink: f.webViewLink || '',
    webContentLink: f.webContentLink,
    thumbnailLink: f.thumbnailLink,
    iconLink: f.iconLink,
  })

  const askCreateNative = (kind: DriveNativeKind) => {
    if(!canWrite) return
    setTemplateAsk(null)
    setNameAsk({ kind, name: defaultNativeName(kind) })
  }

  const confirmCreateNative = async () => {
    if(!nameAsk || !canWrite) return
    if(!token && !demo) return
    const name = nameAsk.name.trim()
    if(!name) return
    setNameBusy(true)
    try{
      const created = await createDriveNativeFile(token || '', name, nativeMime(nameAsk.kind), currentFolder)
      setNameAsk(null)
      playDing()
      refreshList()
      openPreview(asDriveFile(created))
    }catch(e:any){
      showToast(e?.message || 'Não foi possível criar o arquivo', { tone: 'error' })
    }
    setNameBusy(false)
  }

  const useDriveTemplate = () => {
    if(!nameAsk) return
    setTemplateAsk(nameAsk)
    setNameAsk(null)
  }

  const importDrivePicked = async (picked: DriveDocRef[]) => {
    if(!token || !canWrite || !picked.length) return
    setImportBusy(true)
    try{
      const copied: DriveDocRef[] = []
      for(const f of picked){
        copied.push(await copyDriveFile(token, f.id, currentFolder, templateAsk?.name))
      }
      setImportOpen(false)
      setTemplateAsk(null)
      playDing()
      fetchFiles(token, currentFolder)
      setSelectedIds(copied.map(f => f.id))
      if(copied.length === 1) openPreview(asDriveFile(copied[0]))
    }catch(e:any){
      showToast(e?.message || 'Não foi possível importar do Drive', { tone: 'error' })
    }
    setImportBusy(false)
  }

  const renameFile = (f:DriveFile) => setRename({ id: f.id, name: f.name })

  const commitRename = async () => {
    if(!rename) return
    const name = rename.name.trim()
    const current = files.find(x => x.id === rename.id)?.name
    if(!name || name === current){
      setRename(null)
      return
    }
    if(demo && !token){
      patchDemo(rename.id, { name })
      setRename(null)
      refreshList()
      return
    }
    if(!token) return
    try{
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${rename.id}`, {
        method:'PATCH',
        headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
        body: JSON.stringify({ name })
      })
      const j = await r.json().catch(() => ({}))
      if(!r.ok) throw new Error(j?.error?.message || 'Não foi possível renomear')
      setRename(null)
      fetchFiles(token, currentFolder)
    }catch(e:any){
      showToast(e?.message || 'Não foi possível renomear', { tone: 'error' })
    }
  }

  const patchFile = async (id: string, body: object) => {
    if(demo && !token){
      patchDemo(id, body as Partial<{ name: string, starred: boolean, trashed: boolean, parents: string[] }>)
      return
    }
    if(!token) return
    await fetch(`https://www.googleapis.com/drive/v3/files/${id}`, {
      method:'PATCH',
      headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
      body: JSON.stringify(body)
    })
  }

  const closeWindowsFor = (ids: string[]) => {
    const idSet = new Set(ids)
    setWindows(prev => prev.filter(w => !idSet.has(w.id)))
  }

  const trashFile = async (f:DriveFile) => {
    await patchFile(f.id, { trashed: true })
    closeWindowsFor([f.id])
    playRecycle()
    refreshList()
    showToast(`“${f.name}” foi para a Lixeira.`, async () => {
      await patchFile(f.id, { trashed: false })
      refreshList()
    })
  }

  const trashSelected = async () => {
    const items = files.filter(f => selectedIds.includes(f.id))
    if(!items.length || inTrash) return
    await Promise.all(items.map(f => patchFile(f.id, { trashed: true })))
    closeWindowsFor(items.map(f => f.id))
    playRecycle()
    refreshList()
    const label = items.length === 1 ? `“${items[0].name}” foi para a Lixeira.` : `${items.length} itens foram para a Lixeira.`
    showToast(label, async () => {
      await Promise.all(items.map(f => patchFile(f.id, { trashed: false })))
      refreshList()
    })
  }

  const restoreFile = async (f:DriveFile) => {
    await patchFile(f.id, { trashed: false })
    refreshList()
    showToast(`“${f.name}” foi restaurado.`, { tone: 'success', title: 'Lixeira' })
  }

  const restoreSelected = async () => {
    const items = files.filter(f => selectedIds.includes(f.id))
    if(!items.length) return
    await Promise.all(items.map(f => patchFile(f.id, { trashed: false })))
    refreshList()
    const label = items.length === 1 ? `“${items[0].name}” foi restaurado.` : `${items.length} itens foram restaurados.`
    showToast(label, { tone: 'success', title: 'Lixeira' })
  }

  const emptyTrash = async () => {
    if(!inTrash || !files.length) return
    if(!token && !demo) return
    setTrashAsk(true)
  }

  const confirmEmptyTrash = async () => {
    if(!inTrash || !files.length) return
    const n = files.length
    setTrashAsk(false)
    if(demo && !token){
      files.forEach(f => deleteDemo(f.id))
      playRecycle()
      refreshList()
      showToast(`Lixeira da demonstração esvaziada: ${n} item(ns).`, { tone: 'success', title: 'Lixeira' })
      return
    }
    if(!token) return
    const results = await Promise.all(files.map(f => fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })))
    const failed = results.filter(r => !r.ok).length
    playRecycle()
    fetchFiles(token, currentFolder)
    if (failed) showToast(`${failed} arquivo(s) não puderam ser excluídos.`, { tone: 'error' })
    else showToast(`Lixeira esvaziada: ${n} item(ns) excluído(s) definitivamente.`, { tone: 'success', title: 'Lixeira' })
  }

  const toggleStar = async (f:DriveFile) => {
    await patchFile(f.id, { starred: !f.starred })
    refreshList()
  }

  const copySelected = (mode: 'copy' | 'cut' = 'copy') => {
    if(!selectedIds.length || inTrash) return
    setClipboard({ ids: [...selectedIds], mode })
    const n = selectedIds.length
    showToast(
      mode === 'cut'
        ? (n === 1 ? 'Item recortado. Ctrl+V cola na pasta.' : `${n} itens recortados. Ctrl+V cola na pasta.`)
        : (n === 1 ? 'Item copiado. Ctrl+V cola na pasta.' : `${n} itens copiados. Ctrl+V cola na pasta.`),
      { tone: 'success', title: mode === 'cut' ? 'Recortar' : 'Copiar' },
    )
  }

  const pasteClipboard = async (destId = currentFolder) => {
    if(!clipboard?.ids.length) return
    if(!token && !demo) return
    if(isVirtualFolder(destId) && destId !== 'trash') {
      showToast('Não dá para colar em Favoritos ou Recentes. Abra uma pasta do Drive.', { tone: 'error' })
      return
    }
    if(destId === 'trash'){
      await Promise.all(clipboard.ids.map(id => patchFile(id, { trashed: true })))
      closeWindowsFor(clipboard.ids)
      setClipboard(null)
      playRecycle()
      refreshList()
      showToast('Itens colados foram para a Lixeira.', { tone: 'success', title: 'Lixeira' })
      return
    }
    if(demo && !token){
      const n = clipboard.ids.length
      if(clipboard.mode === 'cut'){
        clipboard.ids.forEach(id => patchDemo(id, { parents: [destId] }))
        setClipboard(null)
        showToast(n === 1 ? 'Item colado nesta pasta.' : `${n} itens colados nesta pasta.`, { tone: 'success', title: 'Colar' })
      } else {
        clipboard.ids.forEach(id => copyDemoFile(id, destId))
        showToast(n === 1 ? 'Cópia criada nesta pasta.' : `${n} cópias criadas nesta pasta.`, { tone: 'success', title: 'Colar' })
      }
      refreshList()
      return
    }
    if(!token) return
    if(isVirtualFolder(destId) && destId !== 'trash') {
      showToast('Não dá para colar em Favoritos ou Recentes. Abra uma pasta do Drive.', { tone: 'error' })
      return
    }
    if(destId === 'trash'){
      await Promise.all(clipboard.ids.map(id => patchFile(id, { trashed: true })))
      closeWindowsFor(clipboard.ids)
      setClipboard(null)
      playRecycle()
      fetchFiles(token, currentFolder)
      showToast('Itens colados foram para a Lixeira.', { tone: 'success', title: 'Lixeira' })
      return
    }
    try{
      if(clipboard.mode === 'cut'){
        const n = clipboard.ids.length
        await moveDriveFiles(token, clipboard.ids, destId, files)
        setClipboard(null)
        showToast(n === 1 ? 'Item colado nesta pasta.' : `${n} itens colados nesta pasta.`, { tone: 'success', title: 'Colar' })
      } else {
        setLoading(true)
        for(const id of clipboard.ids){
          const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/copy`, {
            method:'POST',
            headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' },
            body: JSON.stringify({ parents: [destId] })
          })
          const j = await r.json().catch(() => ({}))
          if(!r.ok) throw new Error(j?.error?.message || 'Falha ao copiar o arquivo')
        }
        showToast(clipboard.ids.length === 1 ? 'Cópia criada nesta pasta.' : `${clipboard.ids.length} cópias criadas nesta pasta.`, { tone: 'success', title: 'Colar' })
      }
    }catch(e:any){
      showToast(e?.message || 'Falha ao colar', { tone: 'error' })
    }
    fetchFiles(token, currentFolder)
  }

  const moveSelectedTo = async (destId: string, ids = selectedIds) => {
    if(!ids.length) return
    if(!token && !demo) return
    if(destId === 'trash'){
      await Promise.all(ids.map(id => patchFile(id, { trashed: true })))
      closeWindowsFor(ids)
      playRecycle()
      refreshList()
      const label = ids.length === 1 ? 'Item enviado à Lixeira.' : `${ids.length} itens enviados à Lixeira.`
      showToast(label, { tone: 'success', title: 'Lixeira' })
      return
    }
    if(destId === 'starred'){
      await Promise.all(ids.map(id => patchFile(id, { starred: true })))
      refreshList()
      return
    }
    if(isVirtualFolder(destId)) return
    if(demo && !token){
      ids.forEach(id => patchDemo(id, { parents: [destId] }))
      refreshList()
      showToast(ids.length === 1 ? 'Item movido.' : `${ids.length} itens movidos.`, { tone: 'success', title: 'Mover' })
      return
    }
    if(!token) return
    try{
      const snapshot = ids.map(id => {
        const known = files.find(f => f.id === id)
        return { id, parent: known?.parents?.[0] || currentFolder }
      })
      await moveDriveFiles(token, ids, destId, files)
      fetchFiles(token, currentFolder)
      const label = ids.length === 1 ? 'Item movido.' : `${ids.length} itens movidos.`
      showToast(label, async () => {
        for (const item of snapshot) {
          if (item.parent) await moveDriveFiles(token, [item.id], item.parent, files)
        }
        fetchFiles(token, currentFolder)
      })
    }catch(e:any){
      showToast(e?.message || 'Não foi possível mover', { tone: 'error' })
    }
  }

  const createShareLink = (targets?: DriveFile[]) => {
    if(!token){
      needDrive('Compartilhar')
      return
    }
    const items = targets?.length ? targets : files.filter(f => selectedIds.includes(f.id))
    if(!items.length) return
    setShareAsk(items)
  }

  const showInfo = async (f: DriveFile) => {
    setRevisions(null)
    if(!token){
      setInfo(f)
      return
    }
    try{
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?fields=id,name,mimeType,size,modifiedTime,createdTime,parents,webViewLink,starred,md5Checksum,owners,shared,trashed`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const j = await r.json()
      setInfo(r.ok ? j : f)
      try { setRevisions(await listFileRevisions(token, f.id)) } catch { setRevisions([]) }
    }catch{
      setInfo(f)
    }
  }

  const uploadFiles = async (fileList: FileList | File[], asFolderTree = false, convertOffice = false) => {
    if(!token){
      needDrive('Enviar arquivos')
      return
    }
    if(!canWrite) return
    const incoming = Array.from(fileList)
    if(!incoming.length) return
    const skipped = incoming.filter(file => files.some(f => f.name === file.name && String(f.size || '') === String(file.size)))
    const unique = incoming.filter(file => !skipped.includes(file))
    if(skipped.length && !unique.length){
      showToast(`${skipped.length} arquivo(s) já existem nesta pasta com o mesmo nome e tamanho. Upload ignorado.`, { tone: 'error' })
      return
    }
    if(skipped.length){
      showToast(`${skipped.length} duplicata(s) ignorada(s); o restante será enviado.`, { tone: 'info', title: 'Enviar' })
    }
    const list = unique.length ? unique : incoming
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      for (const file of list) await enqueueUpload(file, currentFolder)
      refreshPending()
      setUpload({
        visible: true, title: 'Fila offline', phase: 'done', fileName: list[0].name, fileIndex: 0, fileCount: list.length,
        pct: 100, originalBytes: 0, outputBytes: 0, savedBytes: 0,
        message: `${list.length} arquivo(s) na fila. Envio quando a internet voltar.`,
      })
      return
    }
    const scanned = list.find(f => isOcrSource(f.name, f.type))
    if (scanned && !convertOffice) {
      setOcrAsk({ name: scanned.name, mimeType: scanned.type || 'application/pdf', blob: scanned })
    }
    const folderCache = new Map<string, string>()
    let savedBytes = 0
    let originalTotal = 0
    setUpload({
      visible: true,
      phase: 'compress',
      fileName: list[0].name,
      fileIndex: 0,
      fileCount: list.length,
      pct: 0,
      originalBytes: list[0].size,
      outputBytes: list[0].size,
      savedBytes: 0,
      message: 'Preparando upload...',
    })
    try{
      for(let i=0;i<list.length;i++){
        const original = list[i]
        originalTotal += original.size
        setUpload(prev => ({
          ...prev,
          phase: 'compress',
          fileName: original.name,
          fileIndex: i,
          pct: 0,
          originalBytes: original.size,
          outputBytes: original.size,
          message: `Otimizando ${original.name}...`,
        }))
        const result = await optimizeForUpload(original, (p) => {
          setUpload(prev => ({
            ...prev,
            phase: 'compress',
            pct: Math.round(p.progress * 100),
            message: p.message,
          }))
        })
        savedBytes += Math.max(0, result.originalBytes - result.outputBytes)
        setUpload(prev => ({
          ...prev,
          phase: 'upload',
          fileName: result.file.name,
          pct: 0,
          originalBytes: result.originalBytes,
          outputBytes: result.outputBytes,
          savedBytes,
          message: `Enviando ${result.file.name} (resumable)...`,
        }))
        let parent = currentFolder
        const dirs = asFolderTree || relativeDir(original).length ? relativeDir(original) : []
        if(dirs.length){
          parent = await ensureFolderPath(token, currentFolder, dirs, folderCache)
        }
        const convertMime = convertOffice ? officeTargetMime(result.file) : null
        const uploadName = convertMime
          ? result.file.name.replace(/\.(docx?|xlsx?|csv|odt|ods)$/i, '')
          : result.file.name
        await resumableUpload(
          token,
          result.file,
          { name: uploadName, parents: [parent], mimeType: convertMime || result.file.type },
          (p) => {
            setUpload(prev => ({
              ...prev,
              phase: 'upload',
              pct: p.total ? Math.round((p.sent / p.total) * 100) : 0,
              message: `Enviando ${result.file.name}... ${formatBytes(p.sent)} / ${formatBytes(p.total)}`,
            }))
          }
        )
      }
      setUpload(prev => ({
        ...prev,
        phase: 'done',
        pct: 100,
        savedBytes,
        originalBytes: originalTotal,
        outputBytes: originalTotal - savedBytes,
        message: convertOffice
          ? 'Importação concluída. Word vira Google Docs e Excel/CSV vira Planilhas.'
          : savedBytes > 0
            ? `Concluído. Economia total: ${formatBytes(savedBytes)}`
            : 'Upload concluído.',
      }))
      addSavings(originalTotal, originalTotal - savedBytes, list.length)
    }catch(e:any){
      setUpload(prev => ({
        ...prev,
        phase: 'error',
        message: e?.message || 'Falha no upload',
      }))
    }
    fetchFiles(token, currentFolder)
  }

  const flushQueue = async () => {
    if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) return
    const queued = await listQueued()
    if (!queued.length) {
      refreshPending()
      return
    }
    try {
      for (let i = 0; i < queued.length; i++) {
        const item = await takeQueued(queued[i].id)
        if (!item) continue
        setUpload({
          visible: true, title: 'Fila offline', phase: 'upload', fileName: item.file.name,
          fileIndex: i, fileCount: queued.length, pct: 0, originalBytes: item.file.size,
          outputBytes: item.file.size, savedBytes: 0, message: `Enviando ${item.file.name}...`,
        })
        await resumableUpload(token, item.file, { name: item.file.name, parents: [item.parentId], mimeType: item.file.type }, p => {
          setUpload(prev => ({ ...prev, pct: p.total ? Math.round((p.sent / p.total) * 100) : 0 }))
        })
      }
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, message: 'Fila enviada para o Drive.' }))
      playDing()
    } catch (e: any) {
      setUpload(prev => ({ ...prev, phase: 'error', message: e?.message || 'Falha na fila offline' }))
    }
    refreshPending()
    fetchFiles(token, currentFolder)
  }

  const extractArchive = async (f: DriveFile) => {
    if (!token) return
    setUpload({ visible: true, title: 'Extrair arquivo', phase: 'upload', fileName: f.name, fileIndex: 0, fileCount: 1, pct: 0, originalBytes: 0, outputBytes: 0, savedBytes: 0, message: 'Lendo arquivo no Drive...' })
    try {
      await extractArchiveToDrive(token, f, p => setUpload(prev => ({ ...prev, phase: 'upload', pct: p.pct, fileIndex: p.index, fileCount: Math.max(p.total, 1), message: p.message })))
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, message: 'Pasta extraída no Drive.' }))
      playDing()
      fetchFiles(token, currentFolder)
    } catch (e: any) {
      setUpload(prev => ({ ...prev, phase: 'error', message: e?.message || 'Falha ao extrair' }))
    }
  }

  const zipDownload = async (items: DriveFile[]) => {
    if (!token) {
      needDrive('Baixar como ZIP')
      return
    }
    if (!items.length) return
    setUpload({ visible: true, title: 'Baixar ZIP', phase: 'upload', fileName: 'drive.zip', fileIndex: 0, fileCount: 1, pct: 0, originalBytes: 0, outputBytes: 0, savedBytes: 0, message: 'Empacotando...' })
    try {
      await downloadSelectionAsZip(token, items, p => setUpload(prev => ({ ...prev, pct: p.pct, message: p.message })))
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, message: 'ZIP baixado.' }))
    } catch (e: any) {
      setUpload(prev => ({ ...prev, phase: 'error', message: e?.message || 'Falha ao gerar ZIP' }))
    }
  }

  const convertImagesPdf = async (items: DriveFile[]) => {
    if (!token || !items.length) return
    setUpload({ visible: true, title: 'Converter PDF', phase: 'upload', fileName: 'imagens.pdf', fileIndex: 0, fileCount: items.length, pct: 0, originalBytes: 0, outputBytes: 0, savedBytes: 0, message: 'Montando PDF...' })
    try {
      await imagesToPdf(token, items, currentFolder, p => setUpload(prev => ({ ...prev, pct: p.pct, message: p.message })))
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, message: 'PDF salvo no Drive.' }))
      playDing()
      fetchFiles(token, currentFolder)
    } catch (e: any) {
      setUpload(prev => ({ ...prev, phase: 'error', message: e?.message || 'Falha ao gerar PDF' }))
    }
  }

  const runOcr = async () => {
    if (!token || !ocrAsk) return
    const ask = ocrAsk
    setOcrAsk(null)
    setUpload({ visible: true, title: 'OCR do Drive', phase: 'upload', fileName: ask.name, fileIndex: 0, fileCount: 1, pct: 40, originalBytes: 0, outputBytes: 0, savedBytes: 0, message: 'Convertendo para texto pesquisável...' })
    try {
      const created = await ocrToGoogleDoc(token, ask, currentFolder)
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, message: `Criado: ${created.name}` }))
      playDing()
      fetchFiles(token, currentFolder)
      openPreview(asDriveFile({ id: created.id, name: created.name, mimeType: 'application/vnd.google-apps.document' }))
    } catch (e: any) {
      setUpload(prev => ({ ...prev, phase: 'error', message: e?.message || 'Falha no OCR' }))
    }
  }

  const onFileDragStart = (e: DragEvent, f: DriveFile) => {
    const ids = selectedIds.includes(f.id) ? selectedIds : [f.id]
    if(!selectedIds.includes(f.id)) setSelectedIds(ids)
    const payload = JSON.stringify({ ids })
    e.dataTransfer.setData(DRAG_IDS, payload)
    e.dataTransfer.setData('text/plain', payload)
    e.dataTransfer.effectAllowed = 'copyMove'
    dragOutRef.current = f
  }

  const onFileDragEnd = (e: DragEvent) => {
    const f = dragOutRef.current
    dragOutRef.current = null
    const outside = e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight
    if (!outside || !f || !token || isFolder(f)) return
    getDriveMediaBlob(token, f.id).then(blob => triggerBlobDownload(f.name, blob)).catch(() => {})
  }

  const onFolderDragOver = (e: DragEvent, folderId: string) => {
    if(isVirtualFolder(folderId) && folderId !== 'trash' && folderId !== 'starred') return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if(dropTarget !== folderId) setDropTarget(folderId)
  }

  const onFolderDrop = async (e: DragEvent, folderId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setDropTarget('')
    const ids = parseDragIds(e.dataTransfer)
    if(ids.length){
      await moveSelectedTo(folderId, ids)
      return
    }
    if(!token || !e.dataTransfer.files?.length || isVirtualFolder(folderId)) return
    const list = Array.from(e.dataTransfer.files)
    let savedBytes = 0
    setUpload({
      visible: true, phase: 'compress', fileName: list[0].name, fileIndex: 0, fileCount: list.length,
      pct: 0, originalBytes: list[0].size, outputBytes: list[0].size, savedBytes: 0, message: 'Preparando upload...',
    })
    try{
      for(let i=0;i<list.length;i++){
        const original = list[i]
        const result = await optimizeForUpload(original, (p) => {
          setUpload(prev => ({ ...prev, phase: 'compress', fileName: original.name, fileIndex: i, pct: Math.round(p.progress * 100), originalBytes: original.size, message: p.message }))
        })
        savedBytes += Math.max(0, result.originalBytes - result.outputBytes)
        await resumableUpload(token, result.file, { name: result.file.name, parents: [folderId], mimeType: result.file.type }, (p) => {
          setUpload(prev => ({ ...prev, phase: 'upload', fileName: result.file.name, fileIndex: i, pct: p.total ? Math.round((p.sent / p.total) * 100) : 0, outputBytes: result.outputBytes, savedBytes, message: `Enviando ${result.file.name}...` }))
        })
      }
      setUpload(prev => ({ ...prev, phase: 'done', pct: 100, savedBytes, message: 'Upload concluído.' }))
      const originalSum = list.reduce((n, f) => n + f.size, 0)
      addSavings(originalSum, originalSum - savedBytes, list.length)
    }catch(err:any){
      setUpload(prev => ({ ...prev, phase: 'error', message: err?.message || 'Falha no upload' }))
    }
    fetchFiles(token, currentFolder)
  }

  const openContextMenu = (e: MouseEvent, f: DriveFile | null) => {
    e.preventDefault()
    e.stopPropagation()
    if(f && !selectedIds.includes(f.id)) setSelectedIds([f.id])
    setMenu({ x: e.clientX, y: e.clientY, file: f })
  }

  const filtered = sortDriveFilesBy(files, sortKey, sortDir)
  const fileLayout = viewLayout(viewMode, listMetrics.w)
  const virt = filtered.length > VIRTUAL_MIN
    ? windowSlice({
        count: filtered.length,
        scrollTop: listMetrics.top,
        viewHeight: listMetrics.h,
        rowHeight: fileLayout.rowHeight,
        columns: fileLayout.columns,
      })
    : { start: 0, end: filtered.length, padTop: 0, padBottom: 0, totalHeight: filtered.length * fileLayout.rowHeight }
  const visibleFiles = filtered.slice(virt.start, virt.end)
  fileLayoutRef.current = {
    offsetTop: 0,
    columns: fileLayout.columns,
    rowHeight: fileLayout.rowHeight,
    width: listMetrics.w,
    ids: filtered.map(f => f.id),
  }

  applyMarqueeRef.current = (clientX, clientY) => {
    const content = listContentRef.current
    const scroller = listPaneRef.current
    const gesture = marqueeRef.current
    if (!content || !scroller || !gesture) return
    const pt = clientToContent(content, clientX, clientY)
    const box = normalizeRect(gesture.originX, gesture.originY, pt.x, pt.y)
    if (!gesture.active && box.w < MARQUEE_THRESHOLD && box.h < MARQUEE_THRESHOLD) return
    gesture.active = true
    skipListClickRef.current = true
    setMarqueeBox(box)
    const grid = content.querySelector('[data-file-grid]') as HTMLElement | null
    const offsetTop = grid ? grid.offsetTop : 0
    const hits = filtered.length > VIRTUAL_MIN
      ? idsInLayoutRect(fileLayoutRef.current.ids, box, {
          offsetTop,
          columns: fileLayoutRef.current.columns,
          rowHeight: fileLayoutRef.current.rowHeight,
          width: content.clientWidth || fileLayoutRef.current.width,
        })
      : idsIntersectingMarquee(scroller, contentRectToClient(content, box))
    const next = gesture.additive ? Array.from(new Set([...gesture.baseIds, ...hits])) : hits
    setSelectedIds(next)
    if (hits.length) shiftAnchorRef.current = hits[hits.length - 1]
  }

  const onListPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!token || e.button !== 0 || e.pointerType === 'touch') return
    if (!canStartFileMarquee(e.target)) return
    const content = listContentRef.current
    if (!content) return
    if (e.pointerType === 'mouse') e.preventDefault()
    const origin = clientToContent(content, e.clientX, e.clientY)
    const additive = e.ctrlKey || e.metaKey
    marqueeRef.current = {
      originX: origin.x,
      originY: origin.y,
      additive,
      baseIds: additive ? [...selectedIds] : [],
      active: false,
    }
    marqueePtrRef.current = { x: e.clientX, y: e.clientY }
    const move = (ev: globalThis.PointerEvent) => {
      marqueePtrRef.current = { x: ev.clientX, y: ev.clientY }
      if (listPaneRef.current) autoScrollByPointer(listPaneRef.current, ev.clientX, ev.clientY)
      applyMarqueeRef.current(ev.clientX, ev.clientY)
      if (marqueeRef.current?.active) ev.preventDefault()
    }
    const up = () => {
      const wasActive = !!marqueeRef.current?.active
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      marqueeRef.current = null
      marqueePtrRef.current = null
      setMarqueeBox(null)
      if (wasActive) {
        skipListClickRef.current = true
        window.setTimeout(() => { skipListClickRef.current = false }, 0)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const onListClick = (e: MouseEvent) => {
    if (skipListClickRef.current) {
      skipListClickRef.current = false
      return
    }
    if (e.ctrlKey || e.metaKey) return
    setSelectedIds([])
  }

  const onItemClick = (e: MouseEvent, f: DriveFile, index: number) => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement | null)?.focus?.()
    if (rename?.id === f.id) return
    if(e.ctrlKey || e.metaKey){
      setSelectedIds(prev => prev.includes(f.id) ? prev.filter(id => id !== f.id) : [...prev, f.id])
      shiftAnchorRef.current = f.id
      return
    }
    if(e.shiftKey){
      const anchorId = shiftAnchorRef.current || selectedIds[0]
      const anchor = Math.max(0, filtered.findIndex(x => x.id === anchorId))
      const start = Math.min(anchor, index)
      const end = Math.max(anchor, index)
      setSelectedIds(filtered.slice(start, end + 1).map(x => x.id))
      return
    }
    setSelectedIds([f.id])
    shiftAnchorRef.current = f.id
    if (isPhone()) openPreview(f)
  }

  useEffect(()=>{
    const onKey = (e: KeyboardEvent) => {
      if(!browsing) return
      if(shouldIgnoreExplorerShortcut(e)) return
      const ctrl = e.ctrlKey || e.metaKey
      if(e.key === 'Backspace' && !ctrl){
        e.preventDefault()
        goBack()
        return
      }
      if(e.key === 'F5'){
        e.preventDefault()
        fetchFiles(token || '', currentFolder)
        return
      }
      if(e.key === 'F2'){
        if(inTrash) return
        const f = files.find(x => x.id === selectedIds[selectedIds.length - 1])
        if(f){ e.preventDefault(); renameFile(f) }
        return
      }
      if(e.key === 'Delete'){
        e.preventDefault()
        if(inTrash) restoreSelected()
        else trashSelected()
        return
      }
      if(ctrl && e.key.toLowerCase() === 'l'){
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if(ctrl && e.key.toLowerCase() === 'n' && canWrite){
        e.preventDefault()
        createFolder()
        return
      }
      if(ctrl && e.key.toLowerCase() === 'a'){
        e.preventDefault()
        setSelectedIds(filtered.map(f => f.id))
        return
      }
      if(ctrl && e.key.toLowerCase() === 'c'){
        e.preventDefault()
        copySelected('copy')
        return
      }
      if(ctrl && e.key.toLowerCase() === 'x'){
        e.preventDefault()
        if(inTrash || !canWrite) return
        copySelected('cut')
        return
      }
      if(ctrl && e.key.toLowerCase() === 'v'){
        e.preventDefault()
        pasteClipboard()
        return
      }
      if(!filtered.length) return
      const lastId = selectedIds[selectedIds.length - 1]
      const idx = Math.max(0, filtered.findIndex(f => f.id === lastId))
      if(e.key === 'ArrowDown'){
        e.preventDefault()
        const next = filtered[Math.min(filtered.length-1, (lastId ? idx+1 : 0))]
        if(next){
          setSelectedIds([next.id])
          shiftAnchorRef.current = next.id
        }
      }
      if(e.key === 'ArrowUp'){
        e.preventDefault()
        const prev = filtered[Math.max(0, idx-1)]
        if(prev){
          setSelectedIds([prev.id])
          shiftAnchorRef.current = prev.id
        }
      }
      if(e.key === 'Enter' && selectedIds.length){
        e.preventDefault()
        const chosen = files.filter(f => selectedIds.includes(f.id))
        chosen.forEach(f => openPreview(f))
      }
    }
    window.addEventListener('keydown', onKey)
    return ()=> window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    refreshPending()
    const onOnline = () => { refreshPending(); flushQueue() }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [token])

  useEffect(() => {
    if (!marqueeBox) return
    let raf = 0
    const tick = () => {
      const scroller = listPaneRef.current
      const ptr = marqueePtrRef.current
      if (scroller && ptr && autoScrollByPointer(scroller, ptr.x, ptr.y)) {
        applyMarqueeRef.current(ptr.x, ptr.y)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [marqueeBox])

  const addressLabel = formatAddress(breadcrumbs, currentFolder, Boolean(search.trim()))
  const windowTitle = search.trim()
    ? 'Busca no Drive'
    : (breadcrumbs[breadcrumbs.length - 1]?.name || 'Meu Drive')
  const emptyCopy = inTrash
    ? { icon: 'trash' as const, title: 'Sua lixeira está vazia', body: demo ? 'Na demonstração, os itens excluídos aparecem aqui. Restaure ou esvazie quando quiser.' : 'Itens enviados à lixeira ficam aqui até você restaurar ou esvaziar.' }
    : currentFolder === 'starred'
      ? { icon: 'starred' as const, title: 'Nenhum favorito ainda', body: demo ? 'Abra um arquivo na demonstração e marque com estrela. Os favoritos aparecem nesta lista.' : 'Conecte sua conta e marque arquivos com estrela para vê-los aqui.' }
      : currentFolder === 'recent'
        ? { icon: 'recent' as const, title: 'Nada recente por aqui', body: demo ? 'Abra ou edite um arquivo da demonstração para ele aparecer em Recentes.' : 'Os arquivos que você abrir no Drive aparecem nesta lista.' }
        : search.trim()
          ? { icon: 'search' as const, title: 'Nenhum resultado', body: demo ? 'A busca da demonstração filtra pelo nome do arquivo.' : 'Nenhum resultado no Drive para esta busca.' }
        : { icon: 'folderOpen' as const, title: 'Esta pasta está vazia', body: demo ? 'Crie uma pasta, um documento ou uma planilha para experimentar a interface.' : 'Solte arquivos aqui ou crie uma pasta.' }

  const selectedClass = (id: string) =>
    selectedIds.includes(id) ? 'file-selected' : 'file-hover'

  const fileItemProps = (f: DriveFile) => ({
    'data-file-id': f.id,
    tabIndex: -1 as const,
    draggable: true as const,
    onDragStart: (e: DragEvent) => {
      if (marqueeRef.current?.active) {
        e.preventDefault()
        return
      }
      onFileDragStart(e, f)
    },
    onDragEnd: (e: DragEvent) => onFileDragEnd(e),
    onContextMenu: (e: MouseEvent) => openContextMenu(e, f),
    onDragOver: isFolder(f) ? (e: DragEvent) => onFolderDragOver(e, f.id) : undefined,
    onDrop: isFolder(f) ? (e: DragEvent) => onFolderDrop(e, f.id) : undefined,
    onDragLeave: () => { if (dropTarget === f.id) setDropTarget('') },
  })

  const dropClass = (id: string) => dropTarget === id ? ' outline outline-2 outline-[var(--win-highlight)]' : ''

  const renderEmpty = () => (
    <div className="xp-empty" data-no-marquee="true">
      <XpIcon name={emptyCopy.icon} size={56} />
      <div className="font-semibold text-[18px] mt-1">{emptyCopy.title}</div>
      <div className="max-w-[360px] text-[15px] leading-relaxed text-[var(--nv-muted)]">{emptyCopy.body}</div>
      {browsing && canWrite && !inTrash && !search.trim() && (
        <div className="flex flex-wrap justify-center gap-2 mt-3">
          {token && <button type="button" className="btn-accent !py-2.5 text-sm" onClick={() => uploadRef.current?.click()}>Enviar arquivos</button>}
          <button type="button" className="win-outset nv-btn" onClick={createFolder}>Nova pasta</button>
          <button type="button" className="win-outset nv-btn" onClick={() => { void startOrganize() }}>Faxina mágica</button>
        </div>
      )}
    </div>
  )

  const renderSkeleton = () => (
    <div className="p-4 space-y-2" aria-busy="true" aria-label="Carregando arquivos">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="nv-skel h-11 rounded-xl" />
      ))}
    </div>
  )

  const showParentRow = !loading && !search.trim() && (currentFolder !== 'root')
  const parentLabel = isVirtualFolder(currentFolder) ? 'Meu Drive' : 'Voltar'

  const renderFileName = (f: DriveFile) => (
    <span className="inline-flex items-center gap-2 min-w-0 w-full">
      <FileGlyph file={f} />
      {rename?.id === f.id ? (
        <input
          autoFocus
          value={rename.name}
          aria-label="Novo nome"
          className="win-inset px-2 py-1 text-[14px] min-w-0 flex-1"
          onClick={e => e.stopPropagation()}
          onChange={e => setRename({ id: f.id, name: e.target.value })}
          onBlur={() => { void commitRename() }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); void commitRename() }
            if (e.key === 'Escape') { e.preventDefault(); setRename(null) }
          }}
        />
      ) : (
        <span className="truncate text-[14px]">{f.starred && !inTrash ? '★ ' : ''}{f.name}</span>
      )}
    </span>
  )

  const renderDetails = () => (
    <table className="w-full text-[12px] border-collapse">
      <thead className="bg-[#c0c0c0] sticky top-0">
        <tr>
            <th className="text-left p-1 border border-[#808080] cursor-pointer" onClick={()=>toggleSort('name')}>Nome {sortKey==='name' ? (sortDir==='asc' ? '▲' : '▼') : ''}</th>
            <th className="p-1 border border-[#808080] hidden md:table-cell cursor-pointer" onClick={()=>toggleSort('type')}>Tipo {sortKey==='type' ? (sortDir==='asc' ? '▲' : '▼') : ''}</th>
            <th className="p-1 border border-[#808080] hidden md:table-cell cursor-pointer" onClick={()=>toggleSort('size')}>Tamanho {sortKey==='size' ? (sortDir==='asc' ? '▲' : '▼') : ''}</th>
            <th className="p-1 border border-[#808080] cursor-pointer" onClick={()=>toggleSort('modifiedTime')}>Modificado {sortKey==='modifiedTime' ? (sortDir==='asc' ? '▲' : '▼') : ''}</th>
        </tr>
      </thead>
      <tbody>
        {loading && files.length === 0 && <tr><td colSpan={4}>{renderSkeleton()}</td></tr>}
        {loading && files.length > 0 && <tr><td colSpan={4} className="p-4 text-center text-[var(--nv-muted)]">Atualizando...</td></tr>}
        {!loading && driveError && (
          <tr><td colSpan={4} className="p-4 text-center text-red-700 whitespace-pre-wrap">{driveError}</td></tr>
        )}
        {showParentRow && (
          <tr data-no-marquee="true" className="hover:bg-[var(--win-highlight)] hover:text-white cursor-pointer" onClick={goBack}>
            <td className="p-1 border-b border-[#ddd]" colSpan={4}><span className="inline-flex items-center gap-1"><XpIcon name="up" size={16} /> {parentLabel}</span></td>
          </tr>
        )}
        {virt.padTop > 0 && (
          <tr aria-hidden="true"><td colSpan={4} style={{ height: virt.padTop, padding: 0, border: 0 }} /></tr>
        )}
        {!loading && visibleFiles.map((f, i)=>(
          <tr
            key={f.id}
            data-file-grid={i === 0 ? '1' : undefined}
            onClick={(e)=>onItemClick(e, f, virt.start + i)}
            onDoubleClick={()=>openPreview(f)}
            className={`cursor-pointer ${selectedClass(f.id)}${dropClass(f.id)}`}
            {...fileItemProps(f)}
          >
            <td className="p-2 md:p-1 border-b border-[#ddd]">{renderFileName(f)}</td>
            <td className="p-2 md:p-1 border-b hidden md:table-cell">{fileKind(f)}</td>
            <td className="p-2 md:p-1 border-b hidden md:table-cell">{formatSize(f.size)}</td>
            <td className="p-2 md:p-1 border-b">{f.modifiedTime ? new Date(f.modifiedTime).toLocaleString() : '-'}</td>
          </tr>
        ))}
        {virt.padBottom > 0 && (
          <tr aria-hidden="true"><td colSpan={4} style={{ height: virt.padBottom, padding: 0, border: 0 }} /></tr>
        )}
        {!loading && !driveError && filtered.length===0 && <tr><td colSpan={4}>{renderEmpty()}</td></tr>}
        {loadingMore && <tr><td colSpan={4} className="p-2 text-center text-[11px]">Carregando mais...</td></tr>}
      </tbody>
    </table>
  )

  const renderList = () => (
    <div className="p-1 text-[12px]">
      {loading && files.length === 0 && renderSkeleton()}
      {loading && files.length > 0 && <div className="p-4 text-center text-[var(--nv-muted)]">Atualizando...</div>}
      {!loading && driveError && <div className="p-4 text-center text-red-700 whitespace-pre-wrap">{driveError}</div>}
      {showParentRow && (
        <div data-no-marquee="true" className="px-2 py-0.5 cursor-pointer hover:bg-[var(--win-highlight)] hover:text-white inline-flex items-center gap-1" onClick={goBack}><XpIcon name="up" size={16} /> {parentLabel}</div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" data-file-grid="1">
        {virt.padTop > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padTop }} aria-hidden="true" />}
        {!loading && visibleFiles.map((f, i)=>(
          <div
            key={f.id}
            onClick={(e)=>onItemClick(e, f, virt.start + i)}
            onDoubleClick={()=>openPreview(f)}
            className={`px-2 py-2 md:py-0.5 cursor-pointer truncate ${selectedClass(f.id)}${dropClass(f.id)}`}
            title={f.name}
            {...fileItemProps(f)}
          >
            {renderFileName(f)}
          </div>
        ))}
        {virt.padBottom > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padBottom }} aria-hidden="true" />}
      </div>
      {!loading && !driveError && filtered.length===0 && renderEmpty()}
    </div>
  )

  const renderIcons = () => (
    <div className="p-2 text-[12px]">
      {loading && files.length === 0 && renderSkeleton()}
      {loading && files.length > 0 && <div className="p-4 text-center text-[var(--nv-muted)]">Atualizando...</div>}
      {!loading && driveError && <div className="p-4 text-center text-red-700 whitespace-pre-wrap">{driveError}</div>}
      {showParentRow && (
        <button type="button" data-no-marquee="true" className="mb-2 win-outset px-2 py-1 inline-flex items-center gap-1" onClick={goBack}><XpIcon name="up" size={16} /> {parentLabel}</button>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2" data-file-grid="1">
        {virt.padTop > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padTop }} aria-hidden="true" />}
        {!loading && visibleFiles.map((f, i)=>(
          <div
            key={f.id}
            onClick={(e)=>onItemClick(e, f, virt.start + i)}
            onDoubleClick={()=>openPreview(f)}
            className={`flex flex-col items-center text-center p-3 md:p-2 cursor-pointer ${selectedClass(f.id)}${dropClass(f.id)}`}
            title={f.name}
            {...fileItemProps(f)}
          >
            <FileGlyph file={f} size={40} />
            <div className="mt-1 w-full truncate">{f.starred && !inTrash ? '★ ' : ''}{f.name}</div>
          </div>
        ))}
        {virt.padBottom > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padBottom }} aria-hidden="true" />}
      </div>
      {!loading && !driveError && filtered.length===0 && renderEmpty()}
    </div>
  )

  const renderThumbs = () => (
    <div className="p-2 text-[12px]">
      {loading && files.length === 0 && renderSkeleton()}
      {loading && files.length > 0 && <div className="p-4 text-center text-[var(--nv-muted)]">Atualizando...</div>}
      {!loading && driveError && <div className="p-4 text-center text-red-700 whitespace-pre-wrap">{driveError}</div>}
      {showParentRow && (
        <button type="button" data-no-marquee="true" className="mb-2 win-outset px-2 py-1 inline-flex items-center gap-1" onClick={goBack}><XpIcon name="up" size={16} /> {parentLabel}</button>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2" data-file-grid="1">
        {virt.padTop > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padTop }} aria-hidden="true" />}
        {!loading && visibleFiles.map((f, i)=>(
          <div
            key={f.id}
            onClick={(e)=>onItemClick(e, f, virt.start + i)}
            onDoubleClick={()=>openPreview(f)}
            className={`flex flex-col cursor-pointer win-outset bg-[#c0c0c0] ${selectedIds.includes(f.id) ? 'outline outline-2 outline-[#000080]' : ''}${dropClass(f.id)}`}
            title={f.name}
            {...fileItemProps(f)}
          >
            <ThumbImg src={isFolder(f) ? undefined : f.thumbnailLink} file={f} />
            <div className={`px-1 py-1 truncate ${selectedClass(f.id)}`}>{f.starred && !inTrash ? '★ ' : ''}{f.name}</div>
          </div>
        ))}
        {virt.padBottom > 0 && <div style={{ gridColumn: '1 / -1', height: virt.padBottom }} aria-hidden="true" />}
      </div>
      {!loading && !driveError && filtered.length===0 && renderEmpty()}
    </div>
  )

  const selectedFiles = files.filter(f => selectedIds.includes(f.id))
  const hasSel = selectedIds.length > 0
  const selectedImages = (hasSel ? selectedFiles : []).filter(isImageFile)
  const selectedArchive = selectedFiles.length === 1 && isArchiveFile(selectedFiles[0].name, selectedFiles[0].mimeType) ? selectedFiles[0] : null
  const selectedOcr = selectedFiles.length === 1 && isOcrSource(selectedFiles[0].name, selectedFiles[0].mimeType) ? selectedFiles[0] : null
  const actionsItems: MenuEntry[] = [
    { header: 'Pasta atual' },
    { label: 'Faxina mágica...', disabled: !canWrite || !browsing || inTrash, title: 'Categorias e nomes limpos, com prévia Agora → Depois', onClick: () => { void startOrganize() } },
    { label: 'Scanner de entulho...', disabled: !canWrite || !browsing || inTrash, title: 'Instaladores, prints velhos e Pix temporários', onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'junk') } },
    { label: 'Extrair gastos...', disabled: !canWrite || !browsing || inTrash, title: 'Planilha a partir dos nomes dos comprovantes', onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'expenses') } },
    { label: 'Empacotar documentos...', disabled: !canWrite || !browsing || inTrash, title: 'RG, CPF e residência com nomes 01_, 02_', onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'pack') } },
    { label: 'Encontrar duplicados...', disabled: !canWrite || !browsing || inTrash, title: 'Mesmo tamanho ou nome quase igual', onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'duplicates') } },
    { label: 'Onde está aquele arquivo...', disabled: !browsing, title: 'Procura nesta pasta pelos nomes e datas', onClick: () => setFindOpen(true) },
    { sep: true },
    { header: 'Seleção' },
    { label: selectedImages.length > 1 ? `Juntar ${selectedImages.length} imagens em PDF` : 'Juntar imagens em PDF', disabled: !canWrite || selectedImages.length < 1, onClick: () => { void convertImagesPdf(selectedImages) } },
    { label: 'Baixar como ZIP', disabled: !token || !hasSel, onClick: () => { void zipDownload(selectedFiles) } },
    { label: 'Extrair arquivo para o Drive', disabled: !canWrite || !selectedArchive, onClick: () => { if (selectedArchive) void extractArchive(selectedArchive) } },
    { label: 'Texto pesquisável (OCR)', disabled: !canWrite || !selectedOcr, onClick: () => { if (selectedOcr) setOcrAsk({ id: selectedOcr.id, name: selectedOcr.name, mimeType: selectedOcr.mimeType }) } },
  ]
  const explorerMenus: MenuGroup[] = [
    {
      id: 'file',
      label: 'Arquivo',
      items: [
        ...(!token ? [{ label: 'Conectar ao Drive...', onClick: connect }] : [{ label: 'Desconectar', onClick: disconnect }]),
        ...(!token && !demo ? [{ label: 'Explorar demonstração', onClick: startDemo }] : []),
        ...(demo && !token ? [{ label: 'Sair da demonstração', onClick: leaveDemo }] : []),
        { sep: true },
        { label: 'Nova pasta...', shortcut: 'Ctrl+N', disabled: !canWrite || !browsing, onClick: createFolder },
        { label: 'Novo documento...', disabled: !canWrite || !browsing, onClick: () => askCreateNative('document') },
        { label: 'Nova planilha...', disabled: !canWrite || !browsing, onClick: () => askCreateNative('spreadsheet') },
        { label: 'Nova apresentação...', disabled: !driveWrite, onClick: async () => {
          if (!token || !canWrite) return
          const created = await createDriveNativeFile(token, 'Apresentação sem título', SLIDE_MIME, currentFolder)
          fetchFiles(token, currentFolder)
          openPreview(asDriveFile(created))
        } },
        { label: 'Bloco de notas...', disabled: !canWrite || !browsing, onClick: async () => {
          if (!canWrite || !browsing) return
          const created = await createConvertedNative(token || '', 'Notas.txt', currentFolder, 'text/plain', ' ', 'text/plain')
          refreshList()
          openPreview(asDriveFile(created))
        } },
        { label: 'Visual Studio Code...', disabled: !token, onClick: () => openApp('vscode') },
        { sep: true },
        { label: 'Upload...', disabled: !driveWrite, onClick: () => uploadRef.current?.click() },
        { label: 'Upload de pasta...', disabled: !driveWrite, onClick: () => folderUploadRef.current?.click() },
        { label: 'Importar do Drive...', disabled: !driveWrite, onClick: () => { setTemplateAsk(null); setImportOpen(true) } },
        { label: 'Importar Word/Excel...', disabled: !driveWrite, onClick: () => officeImportRef.current?.click() },
        { sep: true },
        { label: 'Compartilhar...', disabled: !token || !hasSel || inTrash, onClick: () => createShareLink() },
        { label: 'Mover para...', disabled: !hasSel || inTrash || !canWrite || !browsing, onClick: () => token ? setMoveAsk(true) : needDrive('Mover') },
        { label: 'Baixar como ZIP', disabled: !token || !hasSel, onClick: () => zipDownload(selectedFiles) },
        { sep: true },
        ...(installEvent ? [{ label: 'Instalar aplicativo', onClick: () => installEvent.prompt() }] : []),
      ],
    },
    {
      id: 'edit',
      label: 'Editar',
      items: [
        { label: 'Recortar', shortcut: 'Ctrl+X', disabled: !hasSel || inTrash || !canWrite, onClick: () => copySelected('cut') },
        { label: 'Copiar', shortcut: 'Ctrl+C', disabled: !hasSel || inTrash, onClick: () => copySelected('copy') },
        { label: 'Colar', shortcut: 'Ctrl+V', disabled: !clipboard || !canWrite, onClick: () => pasteClipboard() },
        { sep: true },
        { label: 'Renomear', shortcut: 'F2', disabled: selectedFiles.length !== 1 || inTrash, onClick: () => selectedFiles[0] && renameFile(selectedFiles[0]) },
        { label: 'Mover para a lixeira', shortcut: 'Del', disabled: !hasSel || inTrash, onClick: trashSelected },
        { label: 'Mover para...', disabled: !hasSel || inTrash || !canWrite, onClick: () => setMoveAsk(true) },
        { label: 'Restaurar', disabled: !inTrash || !hasSel, onClick: restoreSelected },
        { label: 'Esvaziar lixeira', disabled: !inTrash || files.length === 0, onClick: emptyTrash },
        { sep: true },
        { label: selectedFiles[0]?.starred ? 'Remover dos favoritos' : 'Favoritar', disabled: selectedFiles.length !== 1 || inTrash, onClick: () => selectedFiles[0] && toggleStar(selectedFiles[0]) },
      ],
    },
    {
      id: 'view',
      label: 'Exibir',
      items: [
        ...VIEW_OPTIONS.map(v => ({
          label: v.label,
          checked: viewMode === v.id,
          onClick: () => setViewMode(v.id),
        })),
        { sep: true },
        { label: 'Painel de visualização', checked: showPreviewPane, onClick: () => setShowPreviewPane(v => !v) },
        { sep: true },
        ...TYPE_FILTERS.map(f => ({
          label: `Filtrar: ${f.label}`,
          checked: typeFilter === f.id,
          onClick: () => setTypeFilter(f.id),
        })),
        { sep: true },
        { label: 'Recolher pastas', onClick: () => setExpanded({}) },
        { label: 'Atualizar', shortcut: 'F5', disabled: !browsing, onClick: () => { if (browsing) fetchFiles(token || '', currentFolder) } },
      ],
    },
    {
      id: 'go',
      label: 'Ir',
      items: [
        { label: 'Voltar', disabled: breadcrumbs.length < 2 && !isVirtualFolder(currentFolder), onClick: goBack },
        { sep: true },
        { label: 'Meu Drive', onClick: () => goToFolder('root') },
        { label: 'Favoritos', onClick: () => goToFolder('starred') },
        { label: 'Recentes', onClick: () => goToFolder('recent') },
        { label: 'Lixeira', onClick: () => goToFolder('trash') },
      ],
    },
    {
      id: 'actions',
      label: 'Ações',
      items: actionsItems,
    },
    {
      id: 'tools',
      label: 'Ferramentas',
      items: [
        { label: 'Visual Studio Code', disabled: !token, onClick: () => openApp('vscode') },
        { label: 'Prompt de comando', disabled: !token, onClick: () => openApp('dos') },
        { label: 'Calculadora', disabled: !browsing, onClick: () => openApp('calc') },
        { label: 'Calendário', disabled: !token, onClick: () => openApp('calendar') },
        { sep: true },
        { label: 'Aparência do desktop...', onClick: () => setAppearanceOpen(true) },
        { label: 'Painel de ferramentas', onClick: () => { window.location.href = '/admin' } },
        { label: 'Apoiar com PIX...', onClick: () => setShowPix(true) },
      ],
    },
    {
      id: 'help',
      label: 'Ajuda',
      items: [
        { label: 'O que o sistema faz...', onClick: () => setCatalogOpen(true) },
        { label: 'Teclas de atalho', onClick: () => setKeysOpen(true) },
        { label: 'Página inicial', onClick: () => { window.location.href = '/' } },
        { label: 'Privacidade', onClick: () => { window.location.href = '/privacy' } },
      ],
    },
  ]

  const dockOn = (place: string) => {
    if (place === 'root') return currentFolder === 'root' || !isVirtualFolder(currentFolder)
    return currentFolder === place
  }

  const renderTree = () => (
    <FolderTree
      currentFolder={currentFolder}
      selectedIds={selectedIds}
      treeChildren={treeChildren}
      expanded={expanded}
      treeLoading={treeLoading}
      dropTarget={dropTarget}
      drives={sharedDrives}
      onGoFolder={(id, name) => { goToFolder(id, name); if (typeof window !== 'undefined' && window.innerWidth < 768) setTreeOpen(false) }}
      onToggle={toggleExpand}
      onSelectFile={(f, parentId) => selectFromTree(f, parentId)}
      onOpenFile={(f, parentId) => openFromTree(f as DriveFile, parentId)}
      onContextMenu={(e, file) => openContextMenu(e, file as DriveFile | null)}
      onFolderDragOver={onFolderDragOver}
      onFolderDrop={onFolderDrop}
      onFolderDragLeave={id => { if (dropTarget === id) setDropTarget('') }}
      onCollapseAll={() => setExpanded({})}
      onItemDragStart={(e, f) => onFileDragStart(e, f as DriveFile)}
    />
  )

  return (
    <ExplorerChrome
      top={
        <header className="nv-top">
          <a href="#nv-files" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[200] btn-accent !py-2">Ir para arquivos</a>
          <button
            type="button"
            className="flex items-center gap-2 min-w-0"
            onClick={() => {
              logoClicks.current += 1
              if (logoClicks.current >= 7) {
                logoClicks.current = 0
                setEgg(true)
              }
            }}
            aria-label={APP_NAME}
          >
            <XpIcon name="drive" size={22} />
            <span className="font-semibold truncate hidden sm:inline">{APP_NAME}</span>
          </button>
          <div className="hidden md:block text-[13px] text-[var(--nv-muted)] truncate min-w-0">{windowTitle}</div>
          <label className="flex items-center gap-2 flex-1 min-w-0 max-w-[480px] ml-auto">
            <XpIcon name="search" size={18} />
            <input
              ref={searchRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar no Drive..."
              className="win-inset px-3 py-2 text-[14px] w-full min-h-[40px]"
              title="Ctrl+L"
              aria-label="Buscar no Drive"
            />
          </label>
          {demo && !token && <span className="hidden sm:inline text-[12px] px-2 py-1 rounded-full bg-[#efe6ff] text-[#5b21b6]">Demonstração</span>}
          {userEmail && <span className="hidden lg:inline text-[12px] text-[var(--nv-muted)] truncate max-w-[220px]">{userEmail}</span>}
          {!token ? (
            <button type="button" onClick={connect} className="btn-accent !py-2 shrink-0">Conectar</button>
          ) : (
            <button type="button" onClick={disconnect} className="win-outset nv-btn shrink-0">Desconectar</button>
          )}
        </header>
      }
      banner={tokenWarn ? (
        <div className="bg-[#fff4d6] border-b border-[var(--win-border)] px-3 py-2 text-[13px] flex items-center gap-2">
          <span>A sessão do Drive vai expirar em breve.</span>
          <button type="button" className="win-outset px-3 py-1.5" onClick={renewToken}>Renovar agora</button>
        </div>
      ) : null}
      menu={<EditorMenu className="hidden md:flex" menus={explorerMenus} />}
      sidebar={
        <aside className={`${treeOpen ? 'hidden md:flex' : 'hidden'} nv-side flex-col min-h-0`}>
          <div className="flex-1 min-h-0 overflow-hidden p-2">{renderTree()}</div>
        </aside>
      }
      toolbar={
        <div className="bg-[var(--nv-surface)] px-1 py-1 flex flex-wrap gap-0.5 items-end border-b border-[var(--nv-line)]">
          <button type="button" onClick={() => setTreeOpen(v => !v)} className="xp-tool" title="Pastas" aria-pressed={treeOpen}>
            <XpIcon name="view" size={22} /><span>Pastas</span>
          </button>
          <button type="button" onClick={goBack} className="xp-tool" title="Voltar">
            <XpIcon name="back" size={22} /><span>Voltar</span>
          </button>
          <button type="button" onClick={() => browsing && fetchFiles(token || '', currentFolder)} className="xp-tool" title="Atualizar">
            <XpIcon name="refresh" size={22} /><span>Atualizar</span>
          </button>
          <div className="w-px h-10 bg-[var(--nv-line)] mx-0.5" />
          {canWrite && (
            <button type="button" onClick={createFolder} className="xp-tool" title="Nova pasta">
              <XpIcon name="newFolder" size={22} /><span>Pasta</span>
            </button>
          )}
          {canWrite && (
            <button type="button" onClick={() => askCreateNative('document')} className="xp-tool hidden sm:inline-flex" title="Novo documento">
              <XpIcon name="document" size={22} /><span>Documento</span>
            </button>
          )}
          {canWrite && (
            <button type="button" onClick={() => askCreateNative('spreadsheet')} className="xp-tool hidden sm:inline-flex" title="Nova planilha">
              <XpIcon name="spreadsheet" size={22} /><span>Planilha</span>
            </button>
          )}
          {canWrite && (
            <button type="button" onClick={() => token ? uploadRef.current?.click() : needDrive('Enviar')} className="xp-tool" title="Enviar">
              <XpIcon name="upload" size={22} /><span>Enviar</span>
            </button>
          )}
          {browsing && (
            <ToolMenu
              label="Ações"
              title="Faxina, entulho, gastos, pacote, PDF e ZIP"
              icon="view"
              items={actionsItems}
            />
          )}
          {token && (
            <button type="button" onClick={() => openApp('vscode')} className="xp-tool hidden md:inline-flex" title="Visual Studio Code">
              <XpIcon name="vscode" size={22} /><span>VS Code</span>
            </button>
          )}
          {token && (
            <button type="button" onClick={() => openApp('dos')} className="xp-tool hidden md:inline-flex" title="Prompt de comando">
              <XpIcon name="dos" size={22} /><span>Prompt</span>
            </button>
          )}
          <input
            ref={uploadRef}
            type="file"
            multiple
            className="hidden"
            onChange={e => { if (e.target.files) uploadFiles(e.target.files); e.target.value = '' }}
            accept=".pdf,.doc,.docx,.odt,.txt,.xls,.xlsx,.ods,.csv,.jpg,.jpeg,.png,.webp,.svg,.mp4,.mov,.webm,.mkv,.avi,.m4v"
          />
          <input
            ref={folderUploadRef}
            type="file"
            multiple
            className="hidden"
            {...{ webkitdirectory: '', directory: '' }}
            onChange={e => { if (e.target.files) uploadFiles(e.target.files, true); e.target.value = '' }}
          />
          <input
            ref={officeImportRef}
            type="file"
            multiple
            className="hidden"
            accept=".doc,.docx,.odt,.xls,.xlsx,.ods,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={e => {
              if (e.target.files) uploadFiles(e.target.files, false, true)
              e.target.value = ''
            }}
          />
        </div>
      }
      breadcrumbs={
        <div className="xp-address">
          <span className="opacity-80 shrink-0">Pasta</span>
          <div className="xp-address-field truncate" title={addressLabel}>
            {search.trim() ? (
              <span>
                Busca: “{search.trim()}”{typeFilter !== 'all' ? ` · ${TYPE_FILTERS.find(f => f.id === typeFilter)?.label}` : ''}{searching || loading ? ' ...' : ''}
              </span>
            ) : (
              <nav className="inline-flex items-center gap-0.5 min-w-0" aria-label="Caminho">
                {breadcrumbs.map((b, i) => (
                  <span key={b.id} className="inline-flex items-center gap-0.5 min-w-0">
                    {i === 0 ? null : <span className="opacity-40">/</span>}
                    <button type="button" className="hover:underline truncate" onClick={() => goToFolder(b.id, b.name)}>{b.name}</button>
                  </span>
                ))}
              </nav>
            )}
          </div>
        </div>
      }
      body={
        <div
          id="nv-files"
          ref={listPaneRef}
          className={`flex-1 bg-[var(--nv-surface)] overflow-auto${marqueeBox ? ' select-none' : ''}`}
          onClick={onListClick}
          onPointerDown={onListPointerDown}
          onContextMenu={(e) => openContextMenu(e, null)}
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault()
            if (parseDragIds(e.dataTransfer).length) return
            if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files)
          }}
          onScroll={() => {
            const el = listPaneRef.current
            if (!el || !browsing || !nextPage || loadingMore || loading) return
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
              fetchFiles(token || '', currentFolder, search, typeFilter, nextPage)
            }
          }}
        >
          <div ref={listContentRef} className="relative min-h-full pb-16">
            {marqueeBox && (marqueeBox.w > 0 || marqueeBox.h > 0) && (
              <div
                className="file-marquee"
                style={{ left: marqueeBox.left, top: marqueeBox.top, width: marqueeBox.w, height: marqueeBox.h }}
              />
            )}
            {!browsing && (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-8">
                <XpIcon name="drive" size={48} />
                <h2 className="font-semibold text-[20px] mt-3">{APP_NAME}</h2>
                <p className="text-[14px] max-w-[420px] mt-2 text-[var(--nv-muted)] leading-relaxed">
                  Conecte sua conta Google para abrir pastas e arquivos do Drive neste explorador, ou entre no modo demonstração para avaliar a interface sem login.
                </p>
                {!clientId ? (
                  <div className="mt-4 max-w-[440px] text-left text-[13px] win-inset p-4 space-y-2">
                    <p className="font-semibold">O login Google ainda não está configurado neste site.</p>
                    <p>1. No Google Cloud, crie um cliente OAuth e copie o Client ID (termina com <code>.apps.googleusercontent.com</code>).</p>
                    <p>2. Na Vercel deste projeto, em Settings → Environment Variables, defina <code>GOOGLE_CLIENT_ID</code>.</p>
                    <p>3. Autorize a origem do site (e <code>http://localhost:3000</code> no desenvolvimento) e faça um novo deploy.</p>
                  </div>
                ) : (
                  <button type="button" onClick={connect} className="btn-accent mt-4 text-[15px]">
                    Conectar ao Meu Drive
                  </button>
                )}
                <button type="button" onClick={startDemo} className="win-outset nv-btn mt-3 text-[15px]">
                  Explorar demonstração
                </button>
                <p className="text-[12px] max-w-[400px] mt-3 text-[var(--nv-muted)]">
                  A demonstração usa pastas e arquivos fictícios neste navegador. Não é o Google Drive de verdade.
                </p>
                <a className="mt-3 underline text-[13px]" href="/privacy">Privacidade</a>
              </div>
            )}
            {browsing && viewMode === 'details' && renderDetails()}
            {browsing && viewMode === 'list' && renderList()}
            {browsing && viewMode === 'icons' && renderIcons()}
            {browsing && viewMode === 'thumbs' && renderThumbs()}
            {browsing && loadingMore && <div className="p-2 text-center text-[11px]">Carregando mais...</div>}
          </div>
        </div>
      }
      preview={browsing ? (
        showPreviewPane ? (
        <aside className="nv-preview hidden md:flex shrink-0 flex-col p-3 text-[13px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="font-semibold">Visualização</div>
            <button
              type="button"
              className="nv-preview-min"
              title="Recolher visualização"
              aria-label="Recolher visualização"
              onClick={() => setShowPreviewPane(false)}
            >
              —
            </button>
          </div>
          <div className="flex-1 win-inset overflow-hidden flex flex-col min-h-0">
            {!selectedFile && (
              <div className="p-3 text-[var(--nv-muted)]">Selecione um arquivo à esquerda para ver a prévia.</div>
            )}
            {selectedFile && paneKind === 'folder' && (
              <div className="p-4 text-center">
                <FileGlyph file={selectedFile} size={40} />
                <div className="font-semibold mt-1 break-all">{selectedFile.name}</div>
                <div>Pasta</div>
              </div>
            )}
            {paneKind === 'image' && paneUrl && (
              <img src={paneUrl} alt={selectedFile?.name || ''} className="w-full max-h-[220px] object-contain bg-[#808080]" />
            )}
            {paneKind === 'audio' && paneUrl && (
              <div className="p-2"><audio src={paneUrl} controls className="w-full" /></div>
            )}
            {paneKind === 'file' && selectedFile && browsing && (
              <div className="flex-1 min-h-[200px]">
                <FilePreview token={token || ''} file={selectedFile} compact />
              </div>
            )}
            {selectedFile && (
              <div className="p-2 text-[12px] border-t border-[var(--nv-line)]">
                <div className="font-semibold break-all">{selectedFile.name}</div>
                <div>Tipo: {fileKind(selectedFile)}</div>
                <div>Tamanho: {formatSize(selectedFile.size)}</div>
                <div>Modificado: {selectedFile.modifiedTime ? new Date(selectedFile.modifiedTime).toLocaleString() : '-'}</div>
                {selectedIds.length > 1 && <div>{selectedIds.length} itens selecionados</div>}
              </div>
            )}
          </div>
        </aside>
        ) : (
        <button
          type="button"
          className="nv-preview-tab hidden md:flex"
          title="Mostrar visualização"
          aria-label="Mostrar visualização"
          onClick={() => setShowPreviewPane(true)}
        >
          <XpIcon name="view" size={14} />
        </button>
        )
      ) : null}
      selectionBar={hasSel && browsing ? (
        <div className="bg-[var(--nv-surface)] px-2 py-2 flex flex-wrap gap-1 items-center border-t border-[var(--nv-line)] text-[13px]">
          <span className="font-semibold">{selectedIds.length} selecionado(s)</span>
          {!inTrash && <button className="win-outset px-3 py-1.5" onClick={() => copySelected('copy')}>Copiar</button>}
          {!inTrash && canWrite && <button className="win-outset px-3 py-1.5" onClick={() => copySelected('cut')}>Recortar</button>}
          {clipboard && canWrite && <button className="win-outset px-3 py-1.5" onClick={() => pasteClipboard()}>Colar</button>}
          {!inTrash && <button className="win-outset px-3 py-1.5" onClick={() => token ? setMoveAsk(true) : needDrive('Mover')}>Mover para...</button>}
          {!inTrash && <button className="win-outset px-3 py-1.5" onClick={() => createShareLink()}>Compartilhar</button>}
          {token && <button className="win-outset px-3 py-1.5" onClick={() => zipDownload(selectedFiles)}>ZIP</button>}
          {!inTrash && canWrite && <button className="win-outset px-3 py-1.5" onClick={() => { void startOrganize() }}>Faxina</button>}
          {inTrash ? (
            <button className="win-outset px-3 py-1.5" onClick={restoreSelected}>Restaurar</button>
          ) : (
            <button className="win-outset px-3 py-1.5" onClick={trashSelected}>Lixeira</button>
          )}
          <span className="ml-auto text-[12px] text-[var(--nv-muted)] hidden sm:inline truncate">
            {files.length} objeto(s){clipboard ? ` · ${clipboard.mode === 'cut' ? 'recortados' : 'copiados'}: ${clipboard.ids.length}` : ''}
          </span>
        </div>
      ) : (
        <div className="hidden md:flex px-3 py-1.5 text-[12px] text-[var(--nv-muted)] border-t border-[var(--nv-line)]">
          {token ? `${files.length} objeto(s)` : demo ? `Demonstração · ${files.length} objeto(s)` : 'Desconectado'}
        </div>
      )}
      dock={
        <nav className="nv-dock" aria-label="Navegação principal">
          <button type="button" className={dockOn('root') ? 'nv-on' : ''} aria-current={dockOn('root') ? 'page' : undefined} onClick={() => goToFolder('root')}>
            <XpIcon name="drive" size={20} /><span>Drive</span>
          </button>
          <button type="button" className={dockOn('starred') ? 'nv-on' : ''} aria-current={dockOn('starred') ? 'page' : undefined} onClick={() => goToFolder('starred')}>
            <XpIcon name="starred" size={20} /><span>Favoritos</span>
          </button>
          <button type="button" className={dockOn('recent') ? 'nv-on' : ''} aria-current={dockOn('recent') ? 'page' : undefined} onClick={() => goToFolder('recent')}>
            <XpIcon name="recent" size={20} /><span>Recentes</span>
          </button>
          <button type="button" className={dockOn('trash') ? 'nv-on' : ''} aria-current={dockOn('trash') ? 'page' : undefined} onClick={() => goToFolder('trash')}>
            <XpIcon name="trash" size={20} /><span>Lixeira</span>
          </button>
          <button type="button" className={moreOpen ? 'nv-on' : ''} aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
            <XpIcon name="more" size={20} /><span>Mais</span>
          </button>
        </nav>
      }
      overlays={
        <>
          {treeOpen && (
            <div className="md:hidden fixed inset-0 z-[70] bg-black/40" onClick={() => setTreeOpen(false)} role="dialog" aria-label="Pastas">
              <div className="absolute left-0 top-0 bottom-16 w-[min(320px,88vw)] bg-[var(--nv-surface)] p-2" onClick={e => e.stopPropagation()}>
                {renderTree()}
              </div>
            </div>
          )}
          {moreOpen && (
            <div className="nv-sheet md:hidden" onClick={() => setMoreOpen(false)} role="dialog" aria-modal="true" aria-label="Mais opções">
              <div className="nv-sheet-card" onClick={e => e.stopPropagation()}>
                <div className="w-10 h-1 rounded-full bg-[var(--nv-line)] mx-auto my-2" />
                {canWrite && !inTrash && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void startOrganize() }}><XpIcon name="newFolder" size={20} /> Faxina mágica</button>}
                {canWrite && !inTrash && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'junk') }}><XpIcon name="trash" size={20} /> Scanner de entulho</button>}
                {canWrite && !inTrash && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'expenses') }}><XpIcon name="file" size={20} /> Extrair gastos</button>}
                {canWrite && !inTrash && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'pack') }}><XpIcon name="archive" size={20} /> Empacotar documentos</button>}
                {canWrite && !inTrash && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'duplicates') }}><XpIcon name="file" size={20} /> Encontrar duplicados</button>}
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); setFindOpen(true) }}><XpIcon name="search" size={20} /> Onde está aquele arquivo</button>
                {selectedImages.length >= 1 && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void convertImagesPdf(selectedImages) }}><XpIcon name="pdf" size={20} /> Juntar imagens em PDF</button>}
                {hasSel && token && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); void zipDownload(selectedFiles) }}><XpIcon name="archive" size={20} /> Baixar como ZIP</button>}
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); openApp('vscode') }}><XpIcon name="vscode" size={20} /> Visual Studio Code</button>
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); openApp('dos') }}><XpIcon name="dos" size={20} /> Prompt de comando</button>
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); setCatalogOpen(true) }}><XpIcon name="file" size={20} /> O que o sistema faz</button>
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); setAppearanceOpen(true) }}><XpIcon name="view" size={20} /> Aparência</button>
                <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); token ? disconnect() : connect() }}><XpIcon name="connect" size={20} /> {token ? 'Desconectar' : 'Conectar'}</button>
                {!token && !demo && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); startDemo() }}><XpIcon name="folderOpen" size={20} /> Explorar demonstração</button>}
                {demo && !token && <button type="button" className="w-full flex items-center gap-3 px-4 min-h-[48px] rounded-xl file-hover" onClick={() => { setMoreOpen(false); leaveDemo() }}><XpIcon name="folderOpen" size={20} /> Sair da demonstração</button>}
                <button type="button" className="w-full min-h-[48px] mt-1" onClick={() => setMoreOpen(false)}>Fechar</button>
              </div>
            </div>
          )}
          {ocrAsk && (
            <div className="fixed inset-0 z-[110] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => setOcrAsk(null)}>
              <div className="w-full max-w-[420px] xp-window" onClick={e => e.stopPropagation()}>
                <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
                  <span>OCR — texto pesquisável</span>
                  <button type="button" onClick={() => setOcrAsk(null)} className="xp-caption xp-caption-close" aria-label="Fechar">×</button>
                </div>
                <div className="p-3 text-[13px] space-y-2">
                  <p>O Drive pode transformar “{ocrAsk.name}” num Google Docs com texto pesquisável (OCR em português).</p>
                  <div className="flex justify-end gap-2">
                    <button type="button" className="win-outset px-3 py-1.5" onClick={() => setOcrAsk(null)}>Agora não</button>
                    <button type="button" className="win-outset px-3 py-1.5" onClick={runOcr}>Converter</button>
                  </div>
                </div>
              </div>
            </div>
          )}
          {shareAsk && token && (
            <ShareDialog
              token={token}
              files={shareAsk}
              onClose={() => setShareAsk(null)}
              onNotice={({ message, tone, title }) => {
                if (tone !== 'error') playDing()
                showToast(message, { tone: tone || 'success', title: title || 'Compartilhar' })
              }}
            />
          )}
          {moveAsk && token && (
            <MoveDialog
              token={token}
              onCancel={() => setMoveAsk(false)}
              onPick={(id) => { setMoveAsk(false); void moveSelectedTo(id) }}
            />
          )}
          {appearanceOpen && <AppearanceDialog onClose={() => setAppearanceOpen(false)} />}
          {organize && (
            <OrganizeDialog
              folderName={organize.folderName}
              plan={organize.plan}
              mode={organize.mode}
              loading={organize.loading}
              applying={organize.applying}
              error={organize.error}
              onCancel={() => { if (!organize.applying) setOrganize(null) }}
              onConfirm={(changes, trashIds) => { void confirmOrganize(changes, trashIds) }}
            />
          )}
          {findOpen && (
            <AskPrompt
              title="Onde está aquele arquivo?"
              label="Descreve o que procuras"
              value={findAsk}
              placeholder="Ex.: comprovante da luz do mês passado"
              confirmLabel="Procurar nesta pasta"
              busy={findBusy}
              onChange={setFindAsk}
              onCancel={() => { if (!findBusy) setFindOpen(false) }}
              onConfirm={() => { void confirmFind() }}
            />
          )}
          {folderAsk !== null && (
            <NamePrompt
              title="Nova pasta"
              label="Nome da pasta"
              value={folderAsk}
              confirmLabel="Criar"
              onChange={setFolderAsk}
              onCancel={() => setFolderAsk(null)}
              onConfirm={() => { void confirmFolder() }}
            />
          )}
          {trashAsk && (
            <ConfirmDialog
              title="Esvaziar lixeira"
              body={`${files.length} item(ns) serão excluídos para sempre${token ? ' do Google Drive' : ' nesta demonstração'}. Esta ação não tem desfazer.`}
              confirmLabel="Esvaziar"
              danger
              onCancel={() => setTrashAsk(false)}
              onConfirm={() => { void confirmEmptyTrash() }}
            />
          )}
          {nameAsk && (
            <NamePrompt
              title={nameAsk.kind === 'spreadsheet' ? 'Nova planilha' : 'Novo documento'}
              label={nameAsk.kind === 'spreadsheet' ? 'Nome da planilha' : 'Nome do documento'}
              value={nameAsk.name}
              extraLabel={token ? 'Usar modelo do Drive' : undefined}
              busy={nameBusy}
              onChange={name => setNameAsk(prev => prev ? { ...prev, name } : prev)}
              onCancel={() => { if (!nameBusy) setNameAsk(null) }}
              onConfirm={confirmCreateNative}
              onExtra={token ? useDriveTemplate : undefined}
            />
          )}
          {(importOpen || templateAsk) && token && (
            <DriveImportDialog
              token={token}
              title={templateAsk ? (templateAsk.kind === 'spreadsheet' ? 'Modelo de planilha' : 'Modelo de documento') : 'Importar do Drive'}
              hint={templateAsk
                ? `Copia um arquivo já existente do Drive para esta pasta com o nome “${templateAsk.name}”.`
                : 'Copia documentos e planilhas já existentes no seu Drive para a pasta atual, como modelo do projeto.'}
              confirmLabel={templateAsk ? 'Criar a partir do modelo' : 'Importar para esta pasta'}
              single={!!templateAsk}
              kind={templateAsk?.kind}
              busy={importBusy}
              onCancel={() => { if (!importBusy) { setImportOpen(false); setTemplateAsk(null) } }}
              onImport={importDrivePicked}
            />
          )}
          <OpenWindows
            token={token || ''}
            windows={windows}
            setWindows={setWindows}
            onReplaced={(oldId, next) => {
              setWindows(prev => prev.map(w => w.id === oldId ? {
                ...w,
                id: next.id,
                name: next.name,
                mimeType: next.mimeType,
                webViewLink: next.webViewLink || w.webViewLink,
                parents: next.parents,
              } : w))
              if (browsing) fetchFiles(token || '', currentFolder)
            }}
            onOpenFile={(next) => {
              openPreview(asDriveFile(next))
              if (browsing) fetchFiles(token || '', currentFolder)
            }}
            onExtractArchive={win => {
              const f = files.find(x => x.id === win.id)
              if (f) extractArchive(f)
              else extractArchive({ id: win.id, name: win.name, mimeType: win.mimeType, modifiedTime: '', webViewLink: win.webViewLink, parents: win.parents })
            }}
            onDriveChanged={() => {
              if (!browsing) return
              fetchFiles(token || '', currentFolder)
              invalidateTree(currentFolder)
            }}
            onToast={(message, opts) => showToast(message, opts)}
          />
          <ShutdownEgg open={egg} onClose={() => setEgg(false)} />
          {showPix && (
            <div className="fixed inset-0 z-[90] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => setShowPix(false)}>
              <div className="w-full max-w-[560px] xp-window" onClick={e => e.stopPropagation()}>
                <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
                  <span>Apoiar o projeto — PIX</span>
                  <button type="button" onClick={() => setShowPix(false)} className="xp-caption xp-caption-close" aria-label="Fechar">×</button>
                </div>
                <PixDonate compact />
              </div>
            </div>
          )}
          <UploadBar state={upload} onClose={() => setUpload(prev => ({ ...prev, visible: false }))} />
          <XpToast toast={toast} onClose={() => setToast(null)} />
          <SystemCatalogDialog open={catalogOpen} onClose={() => setCatalogOpen(false)} />
          {keysOpen && (
            <div className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => setKeysOpen(false)}>
              <div className="w-full max-w-[420px] xp-window" onClick={e => e.stopPropagation()}>
                <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
                  <span>Teclas de atalho</span>
                  <button type="button" onClick={() => setKeysOpen(false)} className="xp-caption xp-caption-close" aria-label="Fechar">×</button>
                </div>
                <div className="p-3 text-[13px] space-y-1">
                  <div><b>Toque / Enter</b> — abre o arquivo (código no VS Code)</div>
                  <div><b>F2</b> — renomear no próprio nome</div>
                  <div><b>Del / Backspace</b> — no explorador: Lixeira; no documento, planilha ou VS Code: apaga o texto</div>
                  <div><b>Ctrl+C / X / V</b> — copiar, recortar, colar (arquivos ou texto, conforme a janela)</div>
                  <div><b>Ctrl+A</b> — selecionar tudo</div>
                  <div><b>Ctrl+B / I / U</b> — negrito, itálico, sublinhado no documento</div>
                  <div><b>F5</b> — atualizar</div>
                  <div><b>Ctrl+L</b> — busca</div>
                  <div><b>Janelas</b> — abrem ao centro. Passe no □ ou em Organizar para escolher o layout (como no Windows)</div>
                  <div><b>Tab</b> no Prompt — completa o nome da pasta</div>
                </div>
                <div className="p-2 flex justify-end">
                  <button type="button" className="win-outset px-4 py-1.5" onClick={() => setKeysOpen(false)}>OK</button>
                </div>
              </div>
            </div>
          )}
          {menu && (
            <ContextMenu
              x={menu.x}
              y={menu.y}
              onClose={() => setMenu(null)}
              items={(() => {
                const f = menu.file
                if (!f) {
                  const empty: ContextMenuItem[] = [
                    { label: 'Colar', shortcut: 'Ctrl+V', disabled: !clipboard || !canWrite, onClick: () => pasteClipboard() },
                    { sep: true },
                    { label: 'Nova pasta', disabled: !canWrite, onClick: createFolder },
                    { label: 'Novo documento', disabled: !canWrite, onClick: () => askCreateNative('document') },
                    { label: 'Nova planilha', disabled: !canWrite, onClick: () => askCreateNative('spreadsheet') },
                    { label: 'Importar do Drive...', disabled: !driveWrite, onClick: () => { setTemplateAsk(null); setImportOpen(true) } },
                    { label: 'Importar Word/Excel...', disabled: !driveWrite, onClick: () => officeImportRef.current?.click() },
                    { sep: true },
                    { label: 'Faxina mágica...', disabled: !canWrite, onClick: () => { void startOrganize() } },
                    { label: 'Scanner de entulho...', disabled: !canWrite, onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'junk') } },
                    { label: 'Extrair gastos...', disabled: !canWrite, onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'expenses') } },
                    { label: 'Empacotar documentos...', disabled: !canWrite, onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'pack') } },
                    { label: 'Encontrar duplicados...', disabled: !canWrite, onClick: () => { void startOrganize(currentFolder, breadcrumbs[breadcrumbs.length - 1]?.name || 'Pasta', 'duplicates') } },
                    { label: 'Onde está aquele arquivo...', onClick: () => setFindOpen(true) },
                    { label: 'Visual Studio Code', onClick: () => openApp('vscode') },
                    { label: 'Prompt de comando', onClick: () => openApp('dos') },
                    { label: 'Calculadora', onClick: () => openApp('calc') },
                    { label: 'Calendário', onClick: () => openApp('calendar') },
                    { sep: true },
                    { label: 'Atualizar', onClick: () => { if (browsing) fetchFiles(token || '', currentFolder) } },
                  ]
                  return empty
                }
                if (inTrash) {
                  const trashItems: ContextMenuItem[] = [
                    { label: 'Restaurar', onClick: () => restoreFile(f) },
                    { label: 'Obter info', onClick: () => showInfo(f) },
                  ]
                  return trashItems
                }
                const selected = files.filter(x => selectedIds.includes(x.id))
                const images = (selected.length ? selected : [f]).filter(isImageFile)
                const items: ContextMenuItem[] = [
                  { label: 'Abrir', onClick: () => openPreview(f) },
                  ...(isFolder(f) ? [{ label: 'Faxina mágica...', disabled: !canWrite, onClick: () => { void startOrganize(f.id, f.name) } }] : []),
                  ...(isFolder(f) ? [{ label: 'Scanner de entulho...', disabled: !canWrite, onClick: () => { void startOrganize(f.id, f.name, 'junk') } }] : []),
                  ...(isFolder(f) ? [{ label: 'Extrair gastos...', disabled: !canWrite, onClick: () => { void startOrganize(f.id, f.name, 'expenses') } }] : []),
                  ...(isFolder(f) ? [{ label: 'Empacotar documentos...', disabled: !canWrite, onClick: () => { void startOrganize(f.id, f.name, 'pack') } }] : []),
                  ...(isFolder(f) ? [{ label: 'Encontrar duplicados...', disabled: !canWrite, onClick: () => { void startOrganize(f.id, f.name, 'duplicates') } }] : []),
                  { label: 'Renomear', shortcut: 'F2', onClick: () => renameFile(f) },
                  { sep: true },
                  { label: 'Recortar', shortcut: 'Ctrl+X', onClick: () => setClipboard({ ids: selectedIds.includes(f.id) ? [...selectedIds] : [f.id], mode: 'cut' }) },
                  { label: 'Copiar', shortcut: 'Ctrl+C', onClick: () => setClipboard({ ids: selectedIds.includes(f.id) ? [...selectedIds] : [f.id], mode: 'copy' }) },
                  { label: 'Colar', shortcut: 'Ctrl+V', disabled: !clipboard || !canWrite, onClick: () => pasteClipboard() },
                  { sep: true },
                  { label: 'Mover para lixeira', shortcut: 'Del', onClick: () => trashFile(f) },
                  { label: 'Mover para...', onClick: () => token ? setMoveAsk(true) : needDrive('Mover') },
                  { sep: true },
                  { label: f.starred ? 'Remover dos favoritos' : 'Favoritar', onClick: () => toggleStar(f) },
                  { label: 'Obter info', onClick: () => showInfo(f) },
                  { label: 'Compartilhar...', onClick: () => createShareLink([f]) },
                  { label: 'Abrir pasta', onClick: () => openParentOf(f) },
                ]
                if (isArchiveFile(f.name, f.mimeType)) {
                  items.splice(1, 0, { label: 'Visualizar arquivo', onClick: () => openPreview(f) })
                  items.splice(2, 0, { label: 'Extrair para o Drive', disabled: !canWrite, onClick: () => extractArchive(f) })
                }
                if (isOcrSource(f.name, f.mimeType)) {
                  items.push({ label: 'Converter para texto pesquisável (OCR)', disabled: !canWrite, onClick: () => setOcrAsk({ id: f.id, name: f.name, mimeType: f.mimeType }) })
                }
                if (images.length >= 1) {
                  items.push({ label: images.length > 1 ? `Converter ${images.length} imagens em PDF único` : 'Converter para PDF', disabled: !canWrite, onClick: () => convertImagesPdf(images) })
                }
                if (isFolder(f) || selected.length) {
                  items.push({ label: 'Baixar como ZIP', onClick: () => zipDownload(selected.length ? selected : [f]) })
                }
                return items
              })()}
            />
          )}
          {info && (
            <div className="fixed inset-0 z-[95] bg-black/40 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={() => setInfo(null)}>
              <div className="w-full max-w-[420px] xp-window" onClick={e => e.stopPropagation()}>
                <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
                  <span>Propriedades</span>
                  <button type="button" onClick={() => setInfo(null)} className="xp-caption xp-caption-close" aria-label="Fechar">×</button>
                </div>
                <div className="p-3 text-[13px] space-y-1">
                  <div><b>Nome:</b> {info.name}</div>
                  <div><b>Tipo:</b> {info.mimeType}</div>
                  <div><b>Tamanho:</b> {formatBytes(parseInt(info.size || '0', 10))}</div>
                  <div><b>Modificado:</b> {info.modifiedTime ? new Date(info.modifiedTime).toLocaleString() : '-'}</div>
                  {info.createdTime && <div><b>Criado:</b> {new Date(info.createdTime).toLocaleString()}</div>}
                  <div><b>ID:</b> <span className="break-all">{info.id}</span></div>
                  {info.webViewLink && <div><b>Link:</b> <a className="underline break-all" href={info.webViewLink} target="_blank" rel="noreferrer">{info.webViewLink}</a></div>}
                  <div><b>Favorito:</b> {info.starred ? 'sim' : 'não'}</div>
                  {typeof info.shared === 'boolean' && <div><b>Compartilhado:</b> {info.shared ? 'sim' : 'não'}</div>}
                  {info.owners?.[0]?.emailAddress && <div><b>Dono:</b> {info.owners[0].emailAddress}</div>}
                  {info.parents?.[0] && (
                    <div>
                      <button type="button" className="underline" onClick={() => { const parent = info.parents[0]; setInfo(null); void openParentOf({ ...info, parents: [parent] } as DriveFile) }}>Abrir pasta pai</button>
                    </div>
                  )}
                  {revisions && revisions.length > 0 && (
                    <div className="win-inset p-1 max-h-[120px] overflow-auto mt-1">
                      <div className="font-semibold">Versões</div>
                      {revisions.slice().reverse().map(rev => (
                        <div key={rev.id} className="flex items-center justify-between gap-1 py-0.5">
                          <span className="truncate">{rev.modifiedTime ? new Date(rev.modifiedTime).toLocaleString() : rev.id} {rev.lastModifyingUser?.displayName || ''}</span>
                          <button
                            type="button"
                            className="win-outset px-2 py-1 text-[11px]"
                            onClick={async () => {
                              if (!token) return
                              try {
                                await restoreRevision(token, info.id, rev.id, info.mimeType)
                                playDing()
                                showToast(`Versão de ${rev.modifiedTime ? new Date(rev.modifiedTime).toLocaleString() : 'arquivo'} restaurada em “${info.name}”.`, { tone: 'success', title: 'Versões' })
                                fetchFiles(token, currentFolder)
                              } catch (e: any) {
                                showToast(e?.message || 'Não deu para restaurar (Docs nativos usam o histórico do Google).', { tone: 'error' })
                              }
                            }}
                          >Restaurar</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="p-2 flex justify-end">
                  <button type="button" onClick={() => setInfo(null)} className="win-outset px-4 py-1.5 text-[13px]">OK</button>
                </div>
              </div>
            </div>
          )}
        </>
      }
    />
  )
}
