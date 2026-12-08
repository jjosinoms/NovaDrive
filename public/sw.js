const CACHE = 'drive-explorer-v4'
const PRECACHE = ['/', '/explorer', '/logo.png', '/wallpaper.svg', '/manifest.json', '/tenant.json']
const MEDIA_PREFIX = '/__nv-drive-media/'
const SITE_PREFIX = '/__nv-site/'

let driveToken = ''
const sites = new Map()

self.addEventListener('message', (event) => {
  const data = event.data || {}
  if (data.type === 'NV_DRIVE_TOKEN' && typeof data.token === 'string') {
    driveToken = data.token
  }
  if (data.type === 'NV_SKIP_WAITING') {
    self.skipWaiting()
  }
  if (data.type === 'NV_MEDIA_PING' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ type: 'NV_MEDIA_PONG' })
  }
  if (data.type === 'NV_SITE_MOUNT') {
    const files = Object.create(null)
    for (const file of data.files || []) {
      if (!file || !file.path) continue
      files[file.path] = { type: file.type || 'application/octet-stream', body: file.buffer || file.text || '' }
    }
    sites.set(data.id, { files, entry: data.entry || 'index.html' })
    if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true })
  }
  if (data.type === 'NV_SITE_UNMOUNT') {
    sites.delete(data.id)
    if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true })
  }
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim()).then(() =>
      self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'NV_NEED_TOKEN' }))
      })
    )
  )
})

async function proxyDriveMedia(request, url) {
  const fileId = decodeURIComponent(url.pathname.slice(MEDIA_PREFIX.length).split('/')[0] || '')
  if (!/^[a-zA-Z0-9_-]+$/.test(fileId)) {
    return new Response('ID inválido', { status: 400 })
  }
  if (!driveToken) {
    return new Response('Sessão do Drive ausente', { status: 401 })
  }
  const headers = { Authorization: `Bearer ${driveToken}` }
  const range = request.headers.get('Range')
  if (range) headers.Range = range
  const upstream = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers }
  )
  const out = new Headers()
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(key)
    if (value) out.set(key, value)
  }
  const forcedType = url.searchParams.get('type')
  const currentType = out.get('content-type') || ''
  if (forcedType && (!currentType || currentType === 'application/octet-stream')) {
    out.set('content-type', forcedType)
  }
  if (!out.get('accept-ranges')) out.set('Accept-Ranges', 'bytes')
  out.set('Cache-Control', 'no-store')
  if (request.method === 'HEAD') {
    return new Response(null, { status: upstream.status, headers: out })
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

function siteFile(site, path) {
  let p = decodeURIComponent(path || '').replace(/^\/+/, '')
  if (!p) return site.files[site.entry] || null
  if (p.endsWith('/')) p += 'index.html'
  if (site.files[p]) return site.files[p]
  if (site.files[p + '.html']) return site.files[p + '.html']
  if (site.files[p + '/index.html']) return site.files[p + '/index.html']
  return null
}

function serveSite(url) {
  const rest = url.pathname.slice(SITE_PREFIX.length)
  const slash = rest.indexOf('/')
  const id = slash < 0 ? rest : rest.slice(0, slash)
  const path = slash < 0 ? '' : rest.slice(slash + 1)
  const site = sites.get(id)
  if (!site) return new Response('Servidor do projeto já parou.', { status: 404 })
  if (!path) {
    return Response.redirect(`${SITE_PREFIX}${id}/${site.entry}`, 302)
  }
  const file = siteFile(site, path)
  if (!file) return new Response('Arquivo não encontrado neste projeto.', { status: 404 })
  const headers = { 'Content-Type': file.type || 'application/octet-stream', 'Cache-Control': 'no-store' }
  return new Response(file.body, { status: 200, headers })
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (url.origin === self.location.origin && url.pathname.startsWith(SITE_PREFIX)) {
    if (req.method === 'GET' || req.method === 'HEAD') {
      event.respondWith(serveSite(url))
    }
    return
  }
  if (url.origin === self.location.origin && url.pathname.startsWith(MEDIA_PREFIX)) {
    if (req.method === 'GET' || req.method === 'HEAD') {
      event.respondWith(proxyDriveMedia(req, url))
    }
    return
  }
  if (req.method !== 'GET') return
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {})
        return res
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/explorer')))
  )
})
