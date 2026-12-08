export const APP_NAME = 'Drive Economy'
export const APP_TAGLINE = 'Economize o Google Drive sem apagar nada'
export const APP_DESCRIPTION =
  'Economize até 70% do seu Google Drive sem apagar nenhum arquivo importante. Fotos viram AVIF/WebP, vídeos viram AV1 na mesma resolução, tudo no navegador.'
export const APP_ORIGIN_HINT = 'driveeconomy.vercel.app'

/** No NovaDrive: /driveEconomy. Repo separado: deixe vazio. */
export const APP_BASE = (process.env.NEXT_PUBLIC_DRIVE_ECONOMY_BASE || '').replace(/\/$/, '')

export function dePath(path: string) {
  if (!path || path.startsWith('#') || path.startsWith('http')) return path
  if (path === '/') return APP_BASE || '/'
  return `${APP_BASE}${path.startsWith('/') ? path : `/${path}`}`
}
