'use client'

export type XpIconName =
  | 'folder'
  | 'folderOpen'
  | 'file'
  | 'document'
  | 'spreadsheet'
  | 'slides'
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'archive'
  | 'code'
  | 'html'
  | 'shortcut'
  | 'drive'
  | 'computer'
  | 'trash'
  | 'starred'
  | 'recent'
  | 'back'
  | 'up'
  | 'refresh'
  | 'search'
  | 'upload'
  | 'newFolder'
  | 'vscode'
  | 'dos'
  | 'calc'
  | 'calendar'
  | 'connect'
  | 'help'
  | 'view'
  | 'share'
  | 'more'
  | 'gemini'

type Props = {
  name: XpIconName
  size?: number
  className?: string
  title?: string
}

export function XpIcon({ name, size = 16, className = '', title }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={`xp-icon-svg shrink-0 ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {ICONS[name]}
    </svg>
  )
}

const ICONS: Record<XpIconName, JSX.Element> = {
  folder: (
    <>
      <path d="M4 11.5a2 2 0 0 1 2-2h6.2l2.2-2.2H26a2 2 0 0 1 2 2V24a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#5b8cff" />
      <path d="M4 13.5h24V24a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#7aa3ff" />
    </>
  ),
  folderOpen: (
    <>
      <path d="M4 10h7l2 2h13a2 2 0 0 1 2 2v2H6z" fill="#4f8cff" />
      <path d="M3 16.5 7 12h21l-3.5 14H6.2z" fill="#7aa3ff" />
    </>
  ),
  file: (
    <path d="M9 4h9l6 6v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#e8eef8" stroke="#8aa0c0" strokeWidth="1.4" />
  ),
  document: (
    <>
      <rect x="7" y="4" width="18" height="24" rx="2" fill="#3b6ef5" />
      <path d="M11 14h10M11 18h10M11 22h7" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  spreadsheet: (
    <>
      <rect x="6" y="4" width="20" height="24" rx="2" fill="#0f9d58" />
      <path d="M6 14h20M6 20h20M13 10v18M20 10v18" stroke="#fff" strokeWidth="1.3" opacity=".85" />
    </>
  ),
  slides: (
    <>
      <rect x="5" y="7" width="22" height="18" rx="2" fill="#f4b400" />
      <rect x="9" y="13" width="14" height="7" rx="1" fill="#fff" />
    </>
  ),
  image: (
    <>
      <rect x="4" y="6" width="24" height="20" rx="3" fill="#d7e8ff" />
      <circle cx="11" cy="13" r="2.4" fill="#f7d448" />
      <path d="M6 24l7-8 5 5 4-4 6 7z" fill="#3aa35a" />
    </>
  ),
  video: (
    <>
      <rect x="4" y="8" width="18" height="16" rx="2" fill="#1f2937" />
      <path d="M22 12l6-2v12l-6-2z" fill="#111827" />
      <path d="M10 12l7 4-7 4z" fill="#fff" />
    </>
  ),
  audio: (
    <>
      <circle cx="9" cy="22" r="4" fill="#4f8cff" />
      <path d="M13 22V9l11-3v13" stroke="#4f8cff" strokeWidth="2.4" fill="none" />
      <circle cx="24" cy="19" r="4" fill="#4f8cff" />
    </>
  ),
  pdf: (
    <>
      <rect x="7" y="4" width="18" height="24" rx="2" fill="#e11d48" />
      <path d="M11 16h10M11 20h7" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  archive: (
    <>
      <rect x="6" y="8" width="20" height="18" rx="2" fill="#f59e0b" />
      <rect x="14" y="5" width="4" height="24" rx="1" fill="#fbbf24" />
    </>
  ),
  code: (
    <>
      <rect x="4" y="6" width="24" height="20" rx="3" fill="#111827" />
      <path d="M12 12l-4 4 4 4M20 12l4 4-4 4M17 11l-2 10" stroke="#86efac" strokeWidth="1.8" fill="none" />
    </>
  ),
  html: (
    <>
      <rect x="5" y="5" width="22" height="22" rx="3" fill="#ea580c" />
      <path d="M11 12h10l-.4 4h-6l.3 3h5.4l-.4 4.6L16 25l-4-1.1-.3-3h2.3l.2 1.2 1.8.5 1.9-.5.2-2.6H11.4z" fill="#fff" />
    </>
  ),
  shortcut: (
    <>
      <rect x="7" y="4" width="18" height="24" rx="2" fill="#e8eef8" stroke="#8aa0c0" strokeWidth="1.4" />
      <path d="M12 20l8-8m0 0h-5m5 0v5" stroke="#4f8cff" strokeWidth="2" fill="none" />
    </>
  ),
  drive: (
    <>
      <path d="M7 21 12 9h8l5 12H7z" fill="#4f8cff" />
      <path d="M10.5 21 16 11l5.5 10z" fill="#93c5fd" />
    </>
  ),
  computer: (
    <>
      <rect x="5" y="5" width="22" height="15" rx="2" fill="#334155" />
      <rect x="7" y="7" width="18" height="11" rx="1" fill="#93c5fd" />
      <path d="M12 21h8l2 4H10z" fill="#cbd5e1" />
    </>
  ),
  trash: (
    <>
      <path d="M10 11h12l-1.2 15H11.2z" fill="#64748b" />
      <path d="M8 8h16v3H8z" fill="#94a3b8" />
      <path d="M13 5h6v3h-6z" fill="#cbd5e1" />
    </>
  ),
  starred: (
    <path d="M16 5l3.2 6.8 7.3.8-5.5 5 1.6 7.1L16 21.2 9.4 24.7l1.6-7.1-5.5-5 7.3-.8z" fill="#f5b301" />
  ),
  recent: (
    <>
      <circle cx="16" cy="16" r="11" stroke="currentColor" strokeWidth="2.2" />
      <path d="M16 9v8l5 2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  back: (
    <path d="M18 7 8 16l10 9M8 16h16" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  ),
  up: (
    <path d="M16 7l9 10H7z" fill="currentColor" />
  ),
  refresh: (
    <>
      <path d="M25 11a10 10 0 1 0 1 7" stroke="currentColor" strokeWidth="2.3" fill="none" />
      <path d="M25 5v8h-8" stroke="currentColor" strokeWidth="2.3" fill="none" />
    </>
  ),
  search: (
    <>
      <circle cx="14" cy="14" r="7.5" stroke="currentColor" strokeWidth="2.3" />
      <path d="M20 20l7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  upload: (
    <path d="M16 5l8 9h-5v10h-6V14H8z" fill="currentColor" />
  ),
  newFolder: (
    <>
      <path d="M4 11h7l2-2h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#5b8cff" />
      <circle cx="23" cy="22" r="6" fill="#16a34a" />
      <path d="M23 19v6M20 22h6" stroke="#fff" strokeWidth="2" />
    </>
  ),
  vscode: (
    <path d="M5 9l7-4 15 6v10L12 27l-7-4 6-6z" fill="#0078d4" />
  ),
  dos: (
    <>
      <rect x="4" y="6" width="24" height="20" rx="3" fill="#0b1510" />
      <path d="M9 13l3.5 3L9 19M15.5 19h7" stroke="#3ddc84" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  calc: (
    <>
      <rect x="8" y="4" width="16" height="24" rx="2" fill="#e2e8f0" />
      <rect x="10" y="7" width="12" height="5" rx="1" fill="#0f172a" />
    </>
  ),
  calendar: (
    <>
      <rect x="5" y="7" width="22" height="20" rx="2" fill="#fff" stroke="#cbd5e1" strokeWidth="1.4" />
      <rect x="5" y="7" width="22" height="6" fill="#e11d48" />
      <path d="M11 5v5M21 5v5" stroke="currentColor" strokeWidth="1.8" />
    </>
  ),
  connect: (
    <>
      <circle cx="11" cy="16" r="5.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="21" cy="16" r="5.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M14 16h4" stroke="currentColor" strokeWidth="2.2" />
    </>
  ),
  help: (
    <>
      <circle cx="16" cy="16" r="12" fill="#4f8cff" />
      <path d="M16 22v.5M13.2 13.2a2.8 2.8 0 1 1 3.6 3.2c-.7.4-1.3 1-1.3 1.8" stroke="#fff" strokeWidth="2" fill="none" />
    </>
  ),
  view: (
    <>
      <rect x="4" y="7" width="10" height="8" rx="1.5" fill="currentColor" opacity=".9" />
      <path d="M17 8h11M17 13h11M4 20h24M4 25h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  share: (
    <>
      <circle cx="8" cy="16" r="3.5" fill="currentColor" />
      <circle cx="23" cy="8" r="3.5" fill="currentColor" />
      <circle cx="23" cy="24" r="3.5" fill="currentColor" />
      <path d="M11 14.5 20 9.5M11 17.5 20 22.5" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  more: (
    <>
      <circle cx="8" cy="16" r="2.4" fill="currentColor" />
      <circle cx="16" cy="16" r="2.4" fill="currentColor" />
      <circle cx="24" cy="16" r="2.4" fill="currentColor" />
    </>
  ),
  gemini: (
    <>
      <path d="M16 3.5 18.2 12 26.5 14.2 18.2 16.4 16 24.5 13.8 16.4 5.5 14.2 13.8 12Z" fill="#8b5cf6" />
      <path d="M24 5.5 24.9 8.6 28 9.5 24.9 10.4 24 13.5 23.1 10.4 20 9.5 23.1 8.6Z" fill="#c4b5fd" />
    </>
  ),
}

export function iconForDriveFile(name: string, mimeType: string, openFolder = false): XpIconName {
  if (mimeType === 'application/vnd.google-apps.folder' || mimeType.endsWith('folder')) {
    return openFolder ? 'folderOpen' : 'folder'
  }
  if (mimeType.includes('shortcut')) return 'shortcut'
  if (mimeType.includes('image')) return 'image'
  if (mimeType.includes('video')) return 'video'
  if (mimeType.includes('audio')) return 'audio'
  if (/\.(zip|rar|7z|tar|gz)$/i.test(name) || mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('compressed')) return 'archive'
  if (mimeType.includes('pdf')) return 'pdf'
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'spreadsheet'
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return 'slides'
  if (mimeType.includes('document') || mimeType.includes('word')) return 'document'
  if (/\.(html?|xhtml)$/i.test(name) || mimeType.includes('text/html')) return 'html'
  if (/\.(css|js|ts|json|md|py|xml|yml|yaml)$/i.test(name) || mimeType.includes('javascript') || mimeType.includes('json')) return 'code'
  return 'file'
}
