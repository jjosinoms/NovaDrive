import { buildSitePreview, type SitePreviewFile } from './sitePreview'

export const SITE_PREFIX = '/__nv-site/'

export type MountedSite = { id: string, url: string, displayUrl: string, html: string }

const mounted = new Map<string, MountedSite>()

function siteId() {
  return `s${Date.now().toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`
}

export function mountSiteServer(opts: {
  files: SitePreviewFile[]
  entry: string
}): MountedSite {
  const preview = buildSitePreview(opts)
  const id = siteId()
  const site: MountedSite = {
    id,
    url: preview.displayUrl,
    displayUrl: preview.displayUrl,
    html: preview.html,
  }
  mounted.set(id, site)
  return site
}

export function unmountSiteServer(id: string) {
  if (!id) return
  mounted.delete(id)
}
