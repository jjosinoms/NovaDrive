import { dirName, type ProjectFile, type RunLine } from './codeRun'
import { applyDriveRenames, listDriveFolderEntries } from './driveOs'
import { loadDriveWorkspace, syncWorkspaceWrites } from './driveWorkspace'

const PYODIDE_VER = '0.27.2'
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VER}/full/`

type PyodideFS = {
  mkdirTree?: (path: string) => void
  mkdir?: (path: string) => void
  writeFile: (path: string, data: string | Uint8Array) => void
  readFile?: (path: string, opts?: { encoding?: string }) => string | Uint8Array
  readdir?: (path: string) => string[]
  stat?: (path: string) => { size: number, mode?: number }
}

function ensureDir(fs: PyodideFS, path: string) {
  if (fs.mkdirTree) {
    try { fs.mkdirTree(path) } catch { /* exists */ }
    return
  }
  let cur = ''
  for (const part of path.split('/').filter(Boolean)) {
    cur += `/${part}`
    try { fs.mkdir?.(cur) } catch { /* exists */ }
  }
}

type PyodideRuntime = {
  FS: PyodideFS
  globals: { get: (name: string) => { toJs?: (opts?: object) => unknown, destroy?: () => void } | undefined }
  setStdout: (opts: { batched: (text: string) => void }) => void
  setStderr: (opts: { batched: (text: string) => void }) => void
  runPythonAsync: (code: string) => Promise<unknown>
  loadPackage?: (name: string | string[]) => Promise<unknown>
}

let pyodidePromise: Promise<PyodideRuntime> | null = null

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const found = document.querySelector(`script[src="${src}"]`)
    if (found && (window as Window & { loadPyodide?: unknown }).loadPyodide) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Falha ao carregar o Python no browser'))
    document.head.appendChild(script)
  })
}

async function getPyodide(onLine: (line: RunLine) => void): Promise<PyodideRuntime> {
  if (!pyodidePromise) {
    onLine({ stream: 'info', text: 'A carregar Python no browser (só na primeira vez)…' })
    pyodidePromise = (async () => {
      await loadScript(`${PYODIDE_BASE}pyodide.js`)
      const load = (window as Window & { loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideRuntime> }).loadPyodide
      if (!load) throw new Error('Python no browser não ficou disponível')
      return load({ indexURL: PYODIDE_BASE })
    })()
  }
  try {
    return await pyodidePromise
  } catch (err) {
    pyodidePromise = null
    throw err
  }
}

function pyString(value: string) {
  return JSON.stringify(value)
}

export type PythonDriveFolder = {
  token: string
  folderId: string
  folderName: string
  scriptName: string
}

export async function runPythonProject(opts: {
  files: ProjectFile[]
  entry: string
  onLine: (line: RunLine) => void
  signal?: { stopped: boolean }
  drive?: PythonDriveFolder
}): Promise<{ ok: boolean, renamed: number, saved: number }> {
  const py = await getPyodide(opts.onLine)
  if (opts.signal?.stopped) return { ok: false, renamed: 0, saved: 0 }

  const root = '/proj'
  ensureDir(py.FS, root)

  const dirs = new Set<string>([''])
  const written = new Set<string>()
  for (const file of opts.files) {
    const dir = dirName(file.path)
    if (dir) {
      dirs.add(dir)
      ensureDir(py.FS, `${root}/${dir}`)
    }
    py.FS.writeFile(`${root}/${file.path}`, file.text || '')
    written.add(`${root}/${file.path}`)
  }
  Array.from(dirs).forEach(dir => {
    const init = dir ? `${root}/${dir}/__init__.py` : `${root}/__init__.py`
    if (!written.has(init)) {
      try { py.FS.writeFile(init, '') } catch { /* ignore */ }
    }
  })

  const extraPaths = Array.from(dirs).map(dir => dir ? `${root}/${dir}` : root)
  py.setStdout({ batched: text => { if (!opts.signal?.stopped && text) opts.onLine({ stream: 'stdout', text }) } })
  py.setStderr({ batched: text => { if (!opts.signal?.stopped && text) opts.onLine({ stream: 'stderr', text }) } })

  const drive = opts.drive
  const driveLabel = (drive?.folderName || 'Drive').replace(/[\\/]/g, '_')
  const driveDir = `/drive/${driveLabel}`
  const driveFile = `${driveDir}/${drive?.scriptName || 'script.py'}`
  const snapshot = new Map<string, number>()
  const knownIds: { id: string, name: string }[] = []
  if (drive) {
    ensureDir(py.FS, driveDir)
    const main = opts.files.find(f => f.path === opts.entry)
    if (main) py.FS.writeFile(driveFile, main.text || '')
    const listing = await listDriveFolderEntries(drive.token, drive.folderId)
    const workspace = await loadDriveWorkspace(drive.token, drive.folderId)
    for (const file of workspace) {
      knownIds.push({ id: file.id, name: file.name })
      if (file.dir) continue
      if (file.text == null) continue
      py.FS.writeFile(`${driveDir}/${file.name}`, file.text)
      snapshot.set(file.name, file.text.length)
    }
    const items = listing.map(item => {
      const loaded = workspace.find(w => !w.dir && w.name === item.name)
      const size = item.size || loaded?.text?.length || 0
      return { name: item.name, dir: item.dir, size }
    })
    await py.runPythonAsync(`
import json, os
_DRIVE_DIR = ${pyString(driveDir)}
_DRIVE_ITEMS = json.loads(${pyString(JSON.stringify(items))})
_DRIVE_RENAMES = []

def _norm(path):
    return os.path.normpath(str(path or "")).replace("\\\\", "/")

def _in_drive(path):
    n = _norm(path)
    return n == _DRIVE_DIR or n.startswith(_DRIVE_DIR + "/")

_real_listdir = os.listdir
_real_rename = os.rename
_real_isfile = os.path.isfile
_real_isdir = os.path.isdir
_real_exists = os.path.exists
_real_abspath = os.path.abspath
_real_getsize = os.path.getsize

def listdir(path="."):
    n = _norm(path if os.path.isabs(path) else os.path.join(_DRIVE_DIR, path))
    if n == _DRIVE_DIR:
        names = [i["name"] for i in _DRIVE_ITEMS]
        try:
            for extra in _real_listdir(n):
                if extra not in names and extra not in (".", ".."):
                    names.append(extra)
        except Exception:
            pass
        return names
    return _real_listdir(path)

def isfile(path):
    if _in_drive(path):
        name = os.path.basename(_norm(path))
        for i in _DRIVE_ITEMS:
            if i["name"] == name:
                return not i.get("dir")
        return _real_isfile(path)
    return _real_isfile(path)

def isdir(path):
    n = _norm(path)
    if n == _DRIVE_DIR:
        return True
    if _in_drive(path):
        name = os.path.basename(n)
        return any(i["name"] == name and i.get("dir") for i in _DRIVE_ITEMS)
    return _real_isdir(path)

def exists(path):
    return isfile(path) or isdir(path)

def getsize(path):
    if _in_drive(path):
        try:
            return _real_getsize(path)
        except Exception:
            name = os.path.basename(_norm(path))
            for i in _DRIVE_ITEMS:
                if i["name"] == name:
                    return int(i.get("size") or 0)
            raise
    return _real_getsize(path)

def rename(src, dst):
    if _in_drive(src) or _in_drive(dst):
        old = os.path.basename(_norm(src))
        new = os.path.basename(_norm(dst))
        _DRIVE_RENAMES.append([old, new])
        for i in _DRIVE_ITEMS:
            if i["name"] == old:
                i["name"] = new
                break
        return None
    return _real_rename(src, dst)

def abspath(path):
    n = _norm(path)
    if n == "__file__" or n.endswith("/" + ${pyString(drive.scriptName)}) or n == ${pyString(drive.scriptName)}:
        return ${pyString(driveFile)}
    if not os.path.isabs(n):
        return _norm(_DRIVE_DIR + "/" + n)
    return n

os.listdir = listdir
os.rename = rename
os.path.isfile = isfile
os.path.isdir = isdir
os.path.exists = exists
os.path.abspath = abspath
os.path.getsize = getsize
`)
    py.FS.writeFile(`${root}/drive.py`, `import os
DIR = os.environ.get("NOVADRIVE_DIR") or ${pyString(driveDir)}

def pasta():
    return DIR

def listar():
    return [n for n in os.listdir(DIR) if n != "__init__.py"]

def ler(nome):
    with open(os.path.join(DIR, nome), encoding="utf-8") as f:
        return f.read()

def gravar(nome, texto):
    with open(os.path.join(DIR, nome), "w", encoding="utf-8") as f:
        f.write(texto)
`)
    opts.onLine({ stream: 'info', text: `Pasta do Drive ligada: ${drive.folderName} (${workspace.filter(f => !f.dir).length} arquivos para ler/gravar)` })
  }

  const prelude = `
import sys, runpy, os
sys.path[:0] = [${extraPaths.map(pyString).join(', ')}]
os.environ["NOVADRIVE_DIR"] = ${pyString(drive ? driveDir : root)}
`
  const runEntry = async () => {
    if (drive) {
      await py.runPythonAsync(`runpy.run_path(${pyString(driveFile)}, run_name="__main__")`)
    } else {
      await py.runPythonAsync(`runpy.run_path(${pyString(`${root}/${opts.entry}`)}, run_name="__main__")`)
    }
  }

  const takeRenames = () => {
    const proxy = py.globals.get('_DRIVE_RENAMES')
    if (!proxy?.toJs) return [] as { from: string, to: string }[]
    const raw = proxy.toJs({ create_pyproxies: false }) as string[][]
    proxy.destroy?.()
    return (raw || []).map(pair => ({ from: String(pair[0] || ''), to: String(pair[1] || '') })).filter(p => p.from && p.to)
  }

  const flushRenames = async () => {
    if (!drive) return 0
    const pairs = takeRenames()
    if (!pairs.length) return 0
    opts.onLine({ stream: 'info', text: `A gravar ${pairs.length} nome${pairs.length === 1 ? '' : 's'} no Google Drive…` })
    const done = await applyDriveRenames(drive.token, drive.folderId, pairs)
    opts.onLine({ stream: 'info', text: `${done} arquivo${done === 1 ? '' : 's'} renomeado${done === 1 ? '' : 's'} no Drive.` })
    return done
  }

  const flushWrites = async () => {
    if (!drive || !py.FS.readdir || !py.FS.readFile || !py.FS.stat) return 0
    const names = (py.FS.readdir(driveDir) || []).filter((n: string) => n && n !== '.' && n !== '..')
    const files: { name: string, text: string, size: number }[] = []
    for (const name of names) {
      const path = `${driveDir}/${name}`
      try {
        const stat = py.FS.stat(path)
        if (stat && (stat.mode || 0) & 0o040000) continue
        const raw = py.FS.readFile(path, { encoding: 'utf8' })
        const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw)
        const prev = snapshot.get(name)
        if (prev != null && prev === text.length && name === drive.scriptName) continue
        if (prev != null && prev === text.length) continue
        files.push({ name, text, size: text.length })
      } catch { /* skip dirs/binaries */ }
    }
    if (!files.length) return 0
    opts.onLine({ stream: 'info', text: `A gravar ${files.length} arquivo${files.length === 1 ? '' : 's'} no Drive…` })
    const saved = await syncWorkspaceWrites({
      token: drive.token,
      folderId: drive.folderId,
      known: knownIds,
      files,
      skipNames: ['__init__.py'],
    })
    opts.onLine({ stream: 'info', text: `${saved} arquivo${saved === 1 ? '' : 's'} gravado${saved === 1 ? '' : 's'} no Drive.` })
    return saved
  }

  const finish = async (ok: boolean) => {
    let renamed = 0
    let saved = 0
    try { renamed = await flushRenames() } catch (e: any) {
      opts.onLine({ stream: 'stderr', text: e?.message || 'Falha ao renomear no Drive' })
    }
    try { saved = await flushWrites() } catch (e: any) {
      opts.onLine({ stream: 'stderr', text: e?.message || 'Falha ao gravar no Drive' })
    }
    return { ok, renamed, saved }
  }

  const source = opts.files.find(f => f.path === opts.entry)?.text || ''
  if (drive && py.loadPackage && /^\s*(import pandas|from pandas|import numpy|from numpy)\b/m.test(source)) {
    opts.onLine({ stream: 'info', text: 'A carregar pandas/numpy no browser…' })
    try { await py.loadPackage(['pandas', 'numpy']) } catch { /* run may still fail with a clear error */ }
  }

  try {
    await py.runPythonAsync(prelude)
    if (opts.signal?.stopped) return { ok: false, renamed: 0, saved: 0 }
    await runEntry()
    if (opts.signal?.stopped) return { ok: false, renamed: 0, saved: 0 }
    return finish(true)
  } catch (err: any) {
    const message = String(err?.message || err)
    const missing = message.match(/ModuleNotFoundError: No module named '([^']+)'/)
    if (missing?.[1] && py.loadPackage && !opts.signal?.stopped) {
      try {
        opts.onLine({ stream: 'info', text: `A tentar instalar ${missing[1]}…` })
        await py.loadPackage(missing[1])
        await runEntry()
        return finish(!opts.signal?.stopped)
      } catch (again: any) {
        opts.onLine({ stream: 'stderr', text: String(again?.message || again) })
        return finish(false)
      }
    }
    opts.onLine({ stream: 'stderr', text: message })
    return finish(false)
  }
}
