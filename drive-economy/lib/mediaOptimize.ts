import type { FFmpeg } from '@ffmpeg/ffmpeg'

export type CompressProgress = {
  phase: 'load' | 'compress' | 'done'
  progress: number
  message: string
}

export type CompressResult = {
  file: File
  originalBytes: number
  outputBytes: number
  codec: 'av1' | 'h264' | 'avif' | 'webp' | 'original'
}

/** Só troca o arquivo se encolher pelo menos 3% — evita reupload inútil. */
const MIN_KEEP_RATIO = 0.97

/**
 * Qualidade visual alta, codec mais eficiente (não é “abaixar qualidade”).
 * Foto: AVIF ~0.68 e WebP 0.92; fica o menor.
 * Vídeo: AV1 CRF 32, mesma resolução (teto 4K), áudio original se der.
 */
const IMAGE_AVIF_QUALITY = 0.68
const IMAGE_WEBP_QUALITY = 0.92
const VIDEO_AV1_CRF = '32'
const VIDEO_AV1_CPU_USED = '5'
const VIDEO_H264_CRF = '23'
const VIDEO_AAC_BITRATE = '160k'

let ffmpegPromise: Promise<FFmpeg> | null = null

function isVideoFile(file: File) {
  return file.type.startsWith('video/') || /\.(mov|mp4|m4v|mkv|avi|webm|3gp|mts|m2ts)$/i.test(file.name)
}

function isAlreadyEfficientImage(file: File) {
  const type = file.type.toLowerCase()
  const name = file.name.toLowerCase()
  return type === 'image/webp' || type === 'image/avif' || /\.(webp|avif)$/.test(name)
}

function isAnimatedOrVector(file: File) {
  const type = file.type.toLowerCase()
  const name = file.name.toLowerCase()
  return type.includes('gif') || type.includes('svg') || /\.(gif|svg)$/.test(name)
}

function isRasterImage(file: File) {
  if (isAnimatedOrVector(file) || isAlreadyEfficientImage(file)) return false
  return file.type.startsWith('image/') || /\.(png|jpe?g|bmp|tiff?)$/i.test(file.name)
}

function extOf(name: string) {
  const m = name.match(/\.[a-z0-9]+$/i)
  return m ? m[0].toLowerCase() : '.bin'
}

function stemOf(name: string) {
  return name.replace(/\.[^.]+$/, '') || name
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality)
    } catch {
      resolve(null)
    }
  })
}

async function loadFfmpeg(onProgress?: (p: CompressProgress) => void): Promise<FFmpeg> {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      onProgress?.({ phase: 'load', progress: 0.05, message: 'Carregando ffmpeg.wasm...' })
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')
      const { toBlobURL } = await import('@ffmpeg/util')
      const instance = new FFmpeg()
      const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm'
      onProgress?.({ phase: 'load', progress: 0.2, message: 'Baixando motor de vídeo (ffmpeg-core)...' })
      await instance.load({
        coreURL: await toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm'),
        classWorkerURL: `${window.location.origin}/ffmpeg/worker.js`,
      })
      onProgress?.({ phase: 'load', progress: 1, message: 'ffmpeg.wasm pronto' })
      return instance
    })()
  }
  try {
    return await ffmpegPromise
  } catch (err) {
    ffmpegPromise = null
    throw err
  }
}

async function optimizeImage(file: File): Promise<{ file: File; codec: 'avif' | 'webp' | 'original' }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      URL.revokeObjectURL(img.src)
      if (!ctx || !img.width || !img.height) {
        resolve({ file, codec: 'original' })
        return
      }
      ctx.drawImage(img, 0, 0)
      const candidates: Array<{ blob: Blob; type: string; ext: string; codec: 'avif' | 'webp' }> = []
      const avif = await canvasToBlob(canvas, 'image/avif', IMAGE_AVIF_QUALITY)
      if (avif && avif.size > 32) {
        candidates.push({ blob: avif, type: 'image/avif', ext: '.avif', codec: 'avif' })
      }
      const webp = await canvasToBlob(canvas, 'image/webp', IMAGE_WEBP_QUALITY)
      if (webp && webp.size > 32) {
        candidates.push({ blob: webp, type: 'image/webp', ext: '.webp', codec: 'webp' })
      }
      const best = candidates
        .filter((c) => c.blob.size < file.size * MIN_KEEP_RATIO)
        .sort((a, b) => a.blob.size - b.blob.size)[0]
      if (!best) {
        resolve({ file, codec: 'original' })
        return
      }
      resolve({
        file: new File([best.blob], `${stemOf(file.name)}${best.ext}`, { type: best.type }),
        codec: best.codec,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      resolve({ file, codec: 'original' })
    }
    img.src = URL.createObjectURL(file)
  })
}

async function cleanup(ffmpeg: FFmpeg, ...paths: string[]) {
  for (const path of paths) {
    try { await ffmpeg.deleteFile(path) } catch {}
  }
}

async function execSafe(ffmpeg: FFmpeg, args: string[]) {
  try {
    return await ffmpeg.exec(args)
  } catch {
    return 1
  }
}

const SCALE_KEEP_RES = "scale='if(gt(iw,3840),3840,iw)':-2"

function av1Args(audio: 'copy' | 'aac'): string[] {
  const audioArgs = audio === 'copy'
    ? ['-c:a', 'copy']
    : ['-c:a', 'aac', '-b:a', VIDEO_AAC_BITRATE]
  return [
    '-map', '0:v:0',
    '-map', '0:a?',
    '-vf', SCALE_KEEP_RES,
    '-c:v', 'libaom-av1',
    '-cpu-used', VIDEO_AV1_CPU_USED,
    '-crf', VIDEO_AV1_CRF,
    '-b:v', '0',
    '-row-mt', '1',
    '-tiles', '2x2',
    ...audioArgs,
    '-movflags', '+faststart',
  ]
}

function h264Args(): string[] {
  return [
    '-map', '0:v:0',
    '-map', '0:a?',
    '-vf', SCALE_KEEP_RES,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', VIDEO_H264_CRF,
    '-c:a', 'aac',
    '-b:a', VIDEO_AAC_BITRATE,
    '-movflags', '+faststart',
  ]
}

async function readOutputIfSmaller(ffmpeg: FFmpeg, outName: string, originalSize: number) {
  const data = await ffmpeg.readFile(outName)
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(0)
  if (!bytes.byteLength || bytes.byteLength >= originalSize * MIN_KEEP_RATIO) return null
  return bytes
}

export async function optimizeForUpload(
  file: File,
  onProgress?: (p: CompressProgress) => void,
): Promise<CompressResult> {
  if (isRasterImage(file)) {
    onProgress?.({ phase: 'compress', progress: 0.3, message: `Otimizando imagem ${file.name} (AVIF/WebP)...` })
    const out = await optimizeImage(file)
    onProgress?.({ phase: 'done', progress: 1, message: 'Imagem pronta' })
    return {
      file: out.file,
      originalBytes: file.size,
      outputBytes: out.file.size,
      codec: out.codec,
    }
  }

  if (!isVideoFile(file)) {
    return { file, originalBytes: file.size, outputBytes: file.size, codec: 'original' }
  }

  try {
    const ffmpeg = await loadFfmpeg(onProgress)
    const { fetchFile } = await import('@ffmpeg/util')
    const inName = `input${extOf(file.name)}`
    const outName = 'output.mp4'
    const onProg = ({ progress }: { progress: number }) => {
      const pct = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0
      onProgress?.({
        phase: 'compress',
        progress: pct,
        message: `Compactando ${file.name} em AV1 (mesma resolução)...`,
      })
    }
    ffmpeg.on('progress', onProg)
    onProgress?.({ phase: 'compress', progress: 0, message: `Lendo ${file.name} na memória...` })
    await ffmpeg.writeFile(inName, await fetchFile(file))
    onProgress?.({ phase: 'compress', progress: 0.02, message: `Codificando ${file.name} em AV1 (qualidade alta)...` })

    const attempts: Array<{ codec: 'av1' | 'h264'; args: string[]; label: string }> = [
      { codec: 'av1', args: av1Args('copy'), label: 'AV1 com áudio original' },
      { codec: 'av1', args: av1Args('aac'), label: 'AV1 com AAC 160k' },
      { codec: 'h264', args: h264Args(), label: 'H.264 qualidade alta' },
    ]

    let codec: 'av1' | 'h264' = 'av1'
    let bytes: Uint8Array | null = null
    for (const attempt of attempts) {
      await cleanup(ffmpeg, outName)
      onProgress?.({ phase: 'compress', progress: 0.02, message: `${attempt.label}: ${file.name}` })
      let code = await execSafe(ffmpeg, ['-i', inName, '-map_metadata', '-1', ...attempt.args, outName])
      if (code !== 0) {
        const stripped = attempt.args.filter((a, i, arr) => a !== '-map' && arr[i - 1] !== '-map')
        await cleanup(ffmpeg, outName)
        code = await execSafe(ffmpeg, ['-i', inName, '-map_metadata', '-1', ...stripped, outName])
      }
      if (code !== 0) continue
      const next = await readOutputIfSmaller(ffmpeg, outName, file.size)
      if (!next) continue
      codec = attempt.codec
      bytes = next
      break
    }

    ffmpeg.off('progress', onProg)
    await cleanup(ffmpeg, inName, outName)
    if (!bytes) {
      return { file, originalBytes: file.size, outputBytes: file.size, codec: 'original' }
    }
    const outFile = new File(
      [bytes],
      `${stemOf(file.name)}.mp4`,
      { type: 'video/mp4' },
    )
    onProgress?.({ phase: 'done', progress: 1, message: 'Compactação concluída' })
    return { file: outFile, originalBytes: file.size, outputBytes: outFile.size, codec }
  } catch (err) {
    console.error('ffmpeg compress failed', err)
    return { file, originalBytes: file.size, outputBytes: file.size, codec: 'original' }
  }
}
