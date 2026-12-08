export type ColorTheme = 'light' | 'dark'

export const THEME_KEY = 'novadrive_theme'

export function readTheme(): ColorTheme {
  if (typeof localStorage === 'undefined') return 'light'
  return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme: ColorTheme) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = theme === 'dark' ? '#0b1220' : '#f4f6fb'
}

export function saveTheme(theme: ColorTheme) {
  localStorage.setItem(THEME_KEY, theme)
  applyTheme(theme)
}
