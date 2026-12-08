'use client'

import { useEffect, useRef, useState } from 'react'
import { getDriveMediaBlob } from '../../lib/driveDocs'
import { isDemoFileId } from '../../lib/demoDrive'
import { formatBytes } from '../../lib/formatBytes'
import {
  driveMediaApiUrl,
  driveMediaStreamUrl,
  syncDriveMediaToken,
} from '../../lib/driveMediaSw'

type VideoFile = {
  id: string
  name: string
  mimeType: string
  size?: string
  thumbnailLink?: string
}

type Props = {
  token: string
  file: VideoFile
  compact?: boolean
  autoPlay?: boolean
}

export function DriveVideo({ token, file, compact, autoPlay }: Props) {
  const blobUrl = useRef('')
  const fallbackOnce = useRef(false)
  const [src, setSrc] = useState('')
  const [mode, setMode] = useState<'idle' | 'stream' | 'api' | 'blob'>('idle')
  const [status, setStatus] = useState('A preparar o vídeo…')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    fallbackOnce.current = false
    setSrc('')
    setReady(false)
    setError('')
    setProgress(null)
    setMode('idle')
    setStatus('A preparar o vídeo…')

    const revoke = () => {
      if (blobUrl.current) {
        URL.revokeObjectURL(blobUrl.current)
        blobUrl.current = ''
      }
    }

    const loadBlob = async (message?: string) => {
      setMode('blob')
      setStatus(message || 'A descarregar o vídeo…')
      const totalHint = Number(file.size || 0)
      const blob = await getDriveMediaBlob(token, file.id, (ratio, received, total) => {
        if (cancelled) return
        const known = total || totalHint
        setProgress(known ? received / known : ratio)
        setStatus(`A descarregar… ${formatBytes(received)}${known ? ` de ${formatBytes(known)}` : ''}`)
      })
      if (cancelled) return
      revoke()
      blobUrl.current = URL.createObjectURL(blob)
      setSrc(blobUrl.current)
      setStatus('')
    }

    ;(async () => {
      try {
        if (isDemoFileId(file.id) || !token) {
          await loadBlob()
          return
        }
        const canStream = await syncDriveMediaToken(token)
        if (cancelled) return
        if (canStream) {
          setMode('stream')
          setSrc(driveMediaStreamUrl(file.id, file.mimeType))
          setStatus('A iniciar reprodução…')
          return
        }
        setMode('api')
        setSrc(driveMediaApiUrl(file.id, file.mimeType))
        setStatus('A iniciar reprodução…')
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Não foi possível abrir o vídeo')
      }
    })()

    return () => {
      cancelled = true
      revoke()
    }
  }, [token, file.id, file.mimeType, file.size])

  const fallbackToDownload = () => {
    if (fallbackOnce.current || !token || isDemoFileId(file.id)) return
    fallbackOnce.current = true
    setReady(false)
    setMode('blob')
    setStatus('O streaming falhou. A descarregar o ficheiro…')
    getDriveMediaBlob(token, file.id, (ratio, received, total) => {
      const known = total || Number(file.size || 0)
      setProgress(known ? received / known : ratio)
      setStatus(`A descarregar… ${formatBytes(received)}${known ? ` de ${formatBytes(known)}` : ''}`)
    }).then(blob => {
      if (blobUrl.current) URL.revokeObjectURL(blobUrl.current)
      blobUrl.current = URL.createObjectURL(blob)
      setSrc(blobUrl.current)
      setStatus('')
    }).catch(err => {
      setError(err?.message || 'Não foi possível abrir o vídeo')
    })
  }

  const onError = () => {
    if (!src) return
    if (mode === 'stream') {
      setMode('api')
      setSrc(driveMediaApiUrl(file.id, file.mimeType))
      setStatus('A iniciar reprodução…')
      return
    }
    if (mode === 'api') fallbackToDownload()
  }

  return (
    <div className={`relative bg-black ${compact ? 'h-[220px]' : 'h-full'} w-full min-h-0`}>
      <video
        key={src}
        src={src || undefined}
        poster={file.thumbnailLink}
        controls
        playsInline
        autoPlay={Boolean(autoPlay && src)}
        preload="auto"
        className="w-full h-full bg-black object-contain"
        onCanPlay={() => { setReady(true); setStatus('') }}
        onError={() => { if (src) onError() }}
      />
      {!ready && !error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white text-[12px] pointer-events-none bg-black/45 px-4 text-center">
          <div>{status}</div>
          {progress != null && (
            <div className="w-[70%] max-w-[280px] h-2 bg-white/20 overflow-hidden">
              <div className="h-full bg-[#3a6ea5]" style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }} />
            </div>
          )}
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center text-[12px] text-red-100 bg-black/70 p-3 text-center">
          {error}
        </div>
      )}
    </div>
  )
}
