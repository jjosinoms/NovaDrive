export type QueuedUpload = {
  id: string
  name: string
  type: string
  parentId: string
  size: number
  addedAt: number
}

type StoredUpload = QueuedUpload & { buffer: ArrayBuffer }

const DB_NAME = 'visualxp-offline'
const STORE = 'uploads'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function enqueueUpload(file: File, parentId: string): Promise<QueuedUpload> {
  const buffer = await file.arrayBuffer()
  const item: StoredUpload = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    type: file.type || 'application/octet-stream',
    parentId,
    size: file.size,
    addedAt: Date.now(),
    buffer,
  }
  const db = await openDb()
  await reqToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).put(item))
  db.close()
  return { id: item.id, name: item.name, type: item.type, parentId: item.parentId, size: item.size, addedAt: item.addedAt }
}

export async function listQueued(): Promise<QueuedUpload[]> {
  const db = await openDb()
  const rows = await reqToPromise(db.transaction(STORE).objectStore(STORE).getAll()) as StoredUpload[]
  db.close()
  return rows
    .map(({ buffer: _b, ...meta }) => meta)
    .sort((a, b) => a.addedAt - b.addedAt)
}

export async function takeQueued(id: string): Promise<{ file: File, parentId: string } | null> {
  const db = await openDb()
  const row = await reqToPromise(db.transaction(STORE).objectStore(STORE).get(id)) as StoredUpload | undefined
  if (!row) {
    db.close()
    return null
  }
  await reqToPromise(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id))
  db.close()
  return { file: new File([row.buffer], row.name, { type: row.type }), parentId: row.parentId }
}

export async function queuedCount(): Promise<number> {
  const db = await openDb()
  const n = await reqToPromise(db.transaction(STORE).objectStore(STORE).count())
  db.close()
  return n
}
