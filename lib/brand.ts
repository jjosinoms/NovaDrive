import { APP_NAME, displayAppName } from './product'

export type BrandTheme = {
  company: string
  logo: string
  favicon: string
  titleStart: string
  titleEnd: string
  desktop: string
  wallpaper: string
}

export const DEFAULT_BRAND: BrandTheme = {
  company: APP_NAME,
  logo: '/logo.png',
  favicon: '/logo.png',
  titleStart: '#4f8cff',
  titleEnd: '#3b6ef5',
  desktop: '#07111f',
  wallpaper: '/wallpaper.svg',
}

export const BRAND_STORAGE_KEY = 'drivexp_brand'

export function applyBrandToDocument(brand: BrandTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.style.setProperty('--win-title-start', brand.titleStart || DEFAULT_BRAND.titleStart)
  root.style.setProperty('--win-title-end', brand.titleEnd || DEFAULT_BRAND.titleEnd)
  root.style.setProperty('--win-accent', brand.titleStart || DEFAULT_BRAND.titleStart)
  root.style.setProperty('--win-accent-strong', brand.titleEnd || DEFAULT_BRAND.titleEnd)
  root.style.setProperty('--win-desktop', brand.desktop || DEFAULT_BRAND.desktop)
  const paper = brand.wallpaper || DEFAULT_BRAND.wallpaper
  if (paper) {
    const url = paper.startsWith('url(') ? paper : `url("${paper.replace(/"/g, '\\"')}")`
    root.style.setProperty('--win-wallpaper', url)
  } else {
    root.style.setProperty('--win-wallpaper', 'none')
  }
  const icon = brand.favicon || brand.logo || DEFAULT_BRAND.favicon
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.href = icon
  const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (apple) apple.href = icon
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (theme) theme.content = brand.titleStart || DEFAULT_BRAND.titleStart
}

export function loadBrandFromStorage(): BrandTheme | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(BRAND_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BrandTheme>
      return { ...DEFAULT_BRAND, ...parsed, company: displayAppName(parsed.company) }
    }
  } catch {}
  return null
}

export function saveBrandToStorage(brand: BrandTheme) {
  localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand))
}

export function brandToTenantJson(brand: BrandTheme) {
  return JSON.stringify(brand, null, 2)
}
