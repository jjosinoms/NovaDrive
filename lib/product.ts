export const APP_NAME = 'NovaDrive'
export const APP_TAGLINE = 'Explorador do Google Drive'
export const APP_DESCRIPTION_PT =
  'NovaDrive é um explorador do Google Drive com interface moderna. Conecte sua conta Google na Vercel, autorize o acesso e gerencie pastas e arquivos do seu Drive.'
export const APP_DESCRIPTION_EN =
  'NovaDrive is a Google Drive explorer with a modern interface. Connect your Google account to list, open, upload, rename, and organize your Drive files.'

const LEGACY_NAMES = new Set(['WindowsXP-whiteLabel', 'WinXP Drive', 'Windows XP'])

export function isLegacyAppName(name?: string | null) {
  return !!name && LEGACY_NAMES.has(name)
}

export function displayAppName(name?: string | null) {
  if (!name || isLegacyAppName(name)) return APP_NAME
  return name
}
