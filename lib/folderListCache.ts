const DB_NAME = 'novadrive-lists'
const STORE = 'folders'
const VERSION = 1
const MAX_AGE_MS = 30 * 60 * 1000

export type CachedFolderList<T = unknown> = {
  key: string
  files: T[]
  nextPage: string | null
  savedAt: number
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('sem indexedDB'))
      return
    }
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('indexedDB'))
  })
}

export function cacheKey(folderId: string, filter = 'all') {
  return `${folderId}::${filter}`
}

export async function readFolderCache<T = unknown>(folderId: string, filter = 'all'): Promise<CachedFolderList<T> | null> {
  try {
    const db = await openDb()
    const row = await new Promise<CachedFolderList<T> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(cacheKey(folderId, filter))
      req.onsuccess = () => resolve(req.result as CachedFolderList<T> | undefined)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (!row?.files?.length) return null
    if (Date.now() - row.savedAt > MAX_AGE_MS) return null
    return row
  } catch {
    return null
  }
}

export async function writeFolderCache<T>(folderId: string, filter: string, files: T[], nextPage: string | null) {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.objectStore(STORE).put({
        key: cacheKey(folderId, filter),
        files,
        nextPage,
        savedAt: Date.now(),
      } satisfies CachedFolderList<T>)
    })
    db.close()
  } catch {
    /* cache is optional */
  }
}

export async function dropFolderCache(folderId: string) {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      const store = tx.objectStore(STORE)
      ;['all', 'images', 'videos', 'docs'].forEach(filter => {
        store.delete(cacheKey(folderId, filter))
      })
    })
    db.close()
  } catch {
    /* ignore */
  }
}
