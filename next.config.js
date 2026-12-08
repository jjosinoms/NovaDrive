const fs = require('fs')
const path = require('path')

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name)
    const to = path.join(dest, entry.name)
    if (entry.isDirectory()) copyDir(from, to)
    else fs.copyFileSync(from, to)
  }
}

function ensureMonacoPublic() {
  const src = path.join(__dirname, 'node_modules/monaco-editor/min/vs')
  const dest = path.join(__dirname, 'public/monaco/vs')
  const marker = path.join(__dirname, 'public/monaco/.version')
  if (!fs.existsSync(src)) return
  let version = 'dev'
  try {
    version = require('monaco-editor/package.json').version
  } catch { /* ignore */ }
  if (
    fs.existsSync(marker) &&
    fs.readFileSync(marker, 'utf8') === version &&
    fs.existsSync(path.join(dest, 'loader.js'))
  ) {
    return
  }
  fs.rmSync(path.join(__dirname, 'public/monaco'), { recursive: true, force: true })
  copyDir(src, dest)
  fs.writeFileSync(marker, version)
}

ensureMonacoPublic()

const styleSrc = "'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://stackpath.bootstrapcdn.com https://fonts.googleapis.com"

module.exports = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_DRIVE_ECONOMY_BASE: '/driveEconomy',
  },
  webpack: (config) => {
    config.resolve.fallback = { ...(config.resolve.fallback || {}), fs: false, path: false, crypto: false }
    return config
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self' https://accounts.google.com",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://accounts.google.com https://apis.google.com https://www.gstatic.com https://ssl.gstatic.com https://accounts.gstatic.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com blob:",
      "connect-src 'self' https://www.googleapis.com https://sheets.googleapis.com https://docs.googleapis.com https://oauth2.googleapis.com https://accounts.google.com https://drive.google.com https://www.gstatic.com https://ssl.gstatic.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://stackpath.bootstrapcdn.com https://fonts.googleapis.com https://fonts.gstatic.com https://lh3.googleusercontent.com https://*.googleusercontent.com https://api.qrserver.com https://generativelanguage.googleapis.com",
      `style-src ${styleSrc}`,
      `style-src-elem ${styleSrc}`,
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://fonts.gstatic.com",
      "media-src 'self' blob:",
      "worker-src 'self' blob: https://cdn.jsdelivr.net",
      "child-src 'self' blob: https://accounts.google.com",
      "frame-src 'self' blob: https://drive.google.com https://docs.google.com https://accounts.google.com",
      "upgrade-insecure-requests",
    ].join('; ')
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: csp },
        ]
      }
    ]
  }
}
