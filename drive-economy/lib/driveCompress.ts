import { getDriveMediaBlob, patchDriveFile, trashDriveFile } from './driveApi'
import { resumableUpload } from './driveUpload'
import { optimizeForUpload, type CompressProgress } from './mediaOptimize'
import type { DriveItem } from './driveScan'

export type BackupMode = 'trash' | 'rename'

export type CompressJobProgress = {
  index: number
  total: number
  fileName: string
  message: string
  savedBytes: number
  processed: number
}

export type CompressFileResult = {
  id: string
  name: string
  originalBytes: number
  outputBytes: number
  skipped: boolean
  reason?: string
}

function backupName(name: string) {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return `${name}.backup`
  return `${name.slice(0, dot)}.backup${name.slice(dot)}`
}

async function keepOriginal(token: string, item: DriveItem, mode: BackupMode) {
  if (mode === 'trash') {
    await trashDriveFile(token, item.id)
    return
  }
  await patchDriveFile(token, item.id, { name: backupName(item.name) })
}

export async function compressDriveFile(
  token: string,
  item: DriveItem,
  mode: BackupMode,
  onProgress?: (p: CompressProgress) => void,
): Promise<CompressFileResult> {
  const blob = await getDriveMediaBlob(token, item.id)
  const input = new File([blob], item.name, { type: item.mimeType || blob.type })
  const result = await optimizeForUpload(input, onProgress)
  if (result.outputBytes >= result.originalBytes || result.codec === 'original') {
    return {
      id: item.id,
      name: item.name,
      originalBytes: result.originalBytes,
      outputBytes: result.originalBytes,
      skipped: true,
      reason: 'já estava compacto',
    }
  }
  const parent = item.parents?.[0] || 'root'
  const uploaded = await resumableUpload(token, result.file, {
    name: result.file.name,
    parents: [parent],
    mimeType: result.file.type,
  })
  await keepOriginal(token, item, mode)
  return {
    id: uploaded.id,
    name: uploaded.name,
    originalBytes: result.originalBytes,
    outputBytes: result.outputBytes,
    skipped: false,
  }
}

export async function compressBatch(
  token: string,
  items: DriveItem[],
  mode: BackupMode,
  onJob?: (p: CompressJobProgress) => void,
  shouldStop?: () => boolean,
): Promise<{ results: CompressFileResult[], savedBytes: number }> {
  const results: CompressFileResult[] = []
  let savedBytes = 0
  for (let i = 0; i < items.length; i++) {
    if (shouldStop?.()) break
    const item = items[i]
    onJob?.({
      index: i,
      total: items.length,
      fileName: item.name,
      message: `Baixando ${item.name}...`,
      savedBytes,
      processed: i,
    })
    try {
      const one = await compressDriveFile(token, item, mode, p => {
        onJob?.({
          index: i,
          total: items.length,
          fileName: item.name,
          message: p.message,
          savedBytes,
          processed: i,
        })
      })
      results.push(one)
      if (!one.skipped) savedBytes += Math.max(0, one.originalBytes - one.outputBytes)
    } catch (e: any) {
      results.push({
        id: item.id,
        name: item.name,
        originalBytes: item.size,
        outputBytes: item.size,
        skipped: true,
        reason: e?.message || 'falha',
      })
    }
    onJob?.({
      index: i,
      total: items.length,
      fileName: item.name,
      message: 'Próximo arquivo...',
      savedBytes,
      processed: i + 1,
    })
  }
  return { results, savedBytes }
}
