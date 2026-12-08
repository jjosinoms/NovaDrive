import type { DriveItem } from './driveScan'

export type DuplicateGroup = {
  key: string
  reason: 'md5' | 'nome'
  files: DriveItem[]
  extraBytes: number
}

function stripExt(name: string) {
  return name.replace(/\.[^.]+$/, '')
}

export function similarNameKey(name: string) {
  return stripExt(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\(\d+\)\s*$/i, '')
    .replace(/\s*[-_ ]?(copy|copia|copy of)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function findDuplicates(items: DriveItem[]): DuplicateGroup[] {
  const byHash = new Map<string, DriveItem[]>()
  const byName = new Map<string, DriveItem[]>()

  for (const item of items) {
    if (item.md5Checksum) {
      const list = byHash.get(item.md5Checksum) || []
      list.push(item)
      byHash.set(item.md5Checksum, list)
    }
    const key = similarNameKey(item.name)
    if (key.length < 3) continue
    const list = byName.get(key) || []
    list.push(item)
    byName.set(key, list)
  }

  const out: DuplicateGroup[] = []
  const seen = new Set<string>()

  Array.from(byHash.entries()).forEach(([hash, files]) => {
    if (files.length < 2) return
    const sorted = files.slice().sort((a: DriveItem, b: DriveItem) => b.size - a.size)
    const extra = sorted.slice(1).reduce((a: number, f: DriveItem) => a + f.size, 0)
    out.push({ key: hash, reason: 'md5', files: sorted, extraBytes: extra })
    sorted.forEach((f: DriveItem) => seen.add(f.id))
  })

  Array.from(byName.entries()).forEach(([key, files]) => {
    const unique = files.filter((f: DriveItem) => !seen.has(f.id))
    if (unique.length < 2) return
    unique.sort((a: DriveItem, b: DriveItem) => b.size - a.size)
    const extra = unique.slice(1).reduce((a: number, f: DriveItem) => a + f.size, 0)
    out.push({ key, reason: 'nome', files: unique, extraBytes: extra })
  })

  return out.sort((a, b) => b.extraBytes - a.extraBytes)
}
