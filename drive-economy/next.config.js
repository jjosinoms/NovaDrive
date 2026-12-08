module.exports = {
  reactStrictMode: true,
  webpack: (config) => {
    config.resolve.fallback = { ...(config.resolve.fallback || {}), fs: false, path: false, crypto: false }
    return config
  },
  async headers() {
    const styleSrc = "'self' 'unsafe-inline' https://fonts.googleapis.com"
    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self' https://accounts.google.com",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://accounts.google.com https://apis.google.com https://www.gstatic.com https://ssl.gstatic.com https://accounts.gstatic.com https://cdn.jsdelivr.net https://unpkg.com blob:",
      "connect-src 'self' https://www.googleapis.com https://oauth2.googleapis.com https://accounts.google.com https://drive.google.com https://www.gstatic.com https://ssl.gstatic.com https://cdn.jsdelivr.net https://unpkg.com https://lh3.googleusercontent.com https://*.googleusercontent.com https://api.qrserver.com",
      `style-src ${styleSrc}`,
      `style-src-elem ${styleSrc}`,
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "media-src 'self' blob:",
      "worker-src 'self' blob: https://cdn.jsdelivr.net",
      "child-src 'self' blob: https://accounts.google.com",
      "frame-src 'self' blob: https://accounts.google.com",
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
        ],
      },
    ]
  },
}
