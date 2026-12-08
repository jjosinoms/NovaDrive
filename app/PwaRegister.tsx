'use client'

import { useEffect } from 'react'

export default function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').then(reg => {
      if (reg.waiting) reg.waiting.postMessage({ type: 'NV_SKIP_WAITING' })
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            installing.postMessage({ type: 'NV_SKIP_WAITING' })
          }
        })
      })
    }).catch(() => {})
  }, [])
  return null
}
