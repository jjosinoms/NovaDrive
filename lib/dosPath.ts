import { listChildren } from "./driveTools";

const FOLDER = "application/vnd.google-apps.folder";

export type DosFolder = { id: string; name: string };

export type DosFile = {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  size?: string;
};

export function parseDosArgs(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        out.push(cur);
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function splitDosPath(raw: string): { absolute: boolean; parts: string[] } {
  let normalized = raw.replace(/\//g, "\\").trim();
  if (/^[a-zA-Z]:/.test(normalized)) {
    normalized = normalized.slice(2);
    if (!normalized.startsWith("\\")) normalized = `\\${normalized}`;
  }
  const absolute = normalized.startsWith("\\");
  const parts = normalized
    .split("\\")
    .map((p) => p.trim())
    .filter((p) => p && p !== ".");
  return { absolute, parts };
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function driveGet(
  token: string,
  id: string,
  fields: string
): Promise<Record<string, unknown>> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

export async function getDriveParentId(
  token: string,
  fileId: string
): Promise<string | null> {
  if (!fileId || fileId === "root") return null;
  try {
    const data = await driveGet(token, fileId, "id,parents");
    const parents = data.parents as string[] | undefined;
    return parents?.[0] || null;
  } catch {
    return null;
  }
}

export async function trailFromFolder(
  token: string,
  folderId: string
): Promise<DosFolder[]> {
  if (!folderId || folderId === "root") return [];
  const trail: DosFolder[] = [];
  let id = folderId;
  const seen = new Set<string>();
  while (id && id !== "root" && !seen.has(id)) {
    seen.add(id);
    try {
      const data = await driveGet(token, id, "id,name,parents,mimeType");
      if (data.mimeType && data.mimeType !== FOLDER) break;
      const parent = (data.parents as string[] | undefined)?.[0];
      if (!parent) break;
      trail.unshift({ id: String(data.id), name: String(data.name || id) });
      id = parent;
    } catch {
      break;
    }
  }
  return trail;
}

export async function listNamedChildren(
  token: string,
  parentId: string,
  name: string
): Promise<DosFile[]> {
  const q = `'${parentId}' in parents and name = '${escapeDriveQuery(name)}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: "files(id,name,mimeType,size,parents)",
    pageSize: "20",
    includeItemsFromAllDrives: "true",
    supportsAllDrives: "true",
    corpora: "allDrives",
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  const data = (await res.json()) as { files?: DosFile[] };
  const exact = data.files || [];
  if (exact.length) return exact;
  const kids = await listChildren(token, parentId);
  const needle = name.toLowerCase();
  return kids.filter((k) => k.name.toLowerCase() === needle);
}

export async function findFoldersByName(
  token: string,
  name: string
): Promise<DosFile[]> {
  const q = `name contains '${escapeDriveQuery(name)}' and mimeType = '${FOLDER}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: "files(id,name,mimeType,parents)",
    pageSize: "20",
    includeItemsFromAllDrives: "true",
    supportsAllDrives: "true",
    corpora: "allDrives",
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  const data = (await res.json()) as { files?: DosFile[] };
  const needle = name.toLowerCase();
  return (data.files || []).filter((f) => f.name.toLowerCase() === needle);
}

export type ResolvedPath = {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
};

export async function resolveDosPath(
  token: string,
  cwdId: string,
  rawPath: string,
  opts?: { foldersOnly?: boolean; allowMissing?: boolean }
): Promise<
  | { ok: true; target: ResolvedPath; parentId: string }
  | { ok: false; error: string; candidates?: DosFile[] }
> {
  const { absolute, parts } = splitDosPath(rawPath);
  if (parts.length === 0) {
    const id = absolute || !cwdId ? "root" : cwdId;
    return {
      ok: true,
      target: { id, name: id === "root" ? "Meu Drive" : id, mimeType: FOLDER, isFolder: true },
      parentId: "root",
    };
  }

  let currentId = absolute ? "root" : cwdId || "root";
  let parentId = currentId;
  let current: ResolvedPath = {
    id: currentId,
    name: currentId === "root" ? "Meu Drive" : currentId,
    mimeType: FOLDER,
    isFolder: true,
  };

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const last = i === parts.length - 1;

    if (part === "..") {
      const up = await getDriveParentId(token, currentId);
      currentId = up || "root";
      parentId = (await getDriveParentId(token, currentId)) || "root";
      current = {
        id: currentId,
        name: currentId === "root" ? "Meu Drive" : currentId,
        mimeType: FOLDER,
        isFolder: true,
      };
      continue;
    }

    const kids = await listNamedChildren(token, currentId, part);
    if (kids.length >= 1) {
      const folders = kids.filter((k) => k.mimeType === FOLDER);
      const pick = opts?.foldersOnly || !last ? folders[0] || kids[0] : kids[0];
      parentId = currentId;
      currentId = pick.id;
      current = {
        id: pick.id,
        name: pick.name,
        mimeType: pick.mimeType,
        isFolder: pick.mimeType === FOLDER,
      };
      if (!last && !current.isFolder) {
        return { ok: false, error: `${part} nao e uma pasta.` };
      }
      continue;
    }

    if (last && parts.length === 1 && !absolute) {
      const global = await findFoldersByName(token, part);
      if (global.length === 1) {
        const hit = global[0];
        parentId = (await getDriveParentId(token, hit.id)) || "root";
        return {
          ok: true,
          target: {
            id: hit.id,
            name: hit.name,
            mimeType: hit.mimeType,
            isFolder: true,
          },
          parentId,
        };
      }
      if (global.length > 1) {
        return {
          ok: false,
          error: `Varias pastas chamadas "${part}". Use o caminho completo (ex: \\Docs\\${part}).`,
          candidates: global,
        };
      }
    }

    if (last && opts?.allowMissing) {
      return {
        ok: true,
        target: {
          id: "",
          name: part,
          mimeType: "text/plain",
          isFolder: false,
        },
        parentId: currentId,
      };
    }

    return { ok: false, error: `Caminho nao encontrado: ${part}` };
  }

  if (opts?.foldersOnly && !current.isFolder) {
    return { ok: false, error: `${current.name} nao e uma pasta.` };
  }

  return { ok: true, target: current, parentId };
}

export function formatDosTrail(trail: DosFolder[]): string {
  return trail.length ? `C:\\${trail.map((t) => t.name).join("\\")}` : "C:\\";
}

export function isBinaryForNano(mimeType: string, name: string): boolean {
  if (mimeType.startsWith("image/") || mimeType.startsWith("video/") || mimeType.startsWith("audio/")) return true;
  if (mimeType.includes("zip") || mimeType.includes("rar") || mimeType.includes("pdf")) return true;
  if (/\.(png|jpe?g|gif|webp|bmp|mp4|mov|avi|zip|rar|pdf|exe)$/i.test(name)) return true;
  return false;
}

export const DOS_COMMANDS = [
  "cat",
  "cd",
  "chdir",
  "clear",
  "cls",
  "copy",
  "cp",
  "del",
  "dir",
  "du",
  "echo",
  "edit",
  "erase",
  "exit",
  "find",
  "grep",
  "head",
  "help",
  "less",
  "ll",
  "ls",
  "man",
  "md",
  "mkdir",
  "more",
  "move",
  "mv",
  "nano",
  "pwd",
  "ren",
  "rename",
  "rm",
  "rmdir",
  "stat",
  "tail",
  "touch",
  "tree",
  "type",
  "vi",
  "vim",
  "wc",
] as const;

export const FOLDER_ONLY_COMMANDS = new Set(["cd", "chdir", "rmdir", "tree"]);

export function takeFlags(rest: string[]): { flags: Set<string>; args: string[] } {
  const flags = new Set<string>();
  const args: string[] = [];
  for (const a of rest) {
    if (a.startsWith("-") && a !== "-" && !/^-?\d+$/.test(a)) {
      for (const ch of a.slice(1)) flags.add(ch);
    } else {
      args.push(a);
    }
  }
  return { flags, args };
}

export function humanSize(size?: string): string {
  const v = Number(size || 0);
  if (!Number.isFinite(v) || v <= 0) return "-";
  if (v < 1024) return String(v);
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)}K`;
  if (v < 1024 * 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(1)}M`;
  return `${(v / (1024 * 1024 * 1024)).toFixed(1)}G`;
}

export function formatLsColumns(names: string[], width = 72): string[] {
  if (!names.length) return [];
  const colW = Math.min(40, names.reduce((m, n) => Math.max(m, n.length), 0) + 2);
  const cols = Math.max(1, Math.floor(width / colW));
  const rows = Math.ceil(names.length / cols);
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    const cells: string[] = [];
    for (let c = 0; c < cols; c++) {
      const item = names[c * rows + r];
      if (item) cells.push(item.padEnd(colW, " "));
    }
    lines.push(cells.join("").trimEnd());
  }
  return lines;
}

export function splitLastToken(line: string): { before: string; raw: string; token: string } {
  let quote: '"' | "'" | null = null;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) start = i + 1;
  }
  const raw = line.slice(start);
  let token = raw;
  if (
    (token.startsWith('"') && !token.endsWith('"')) ||
    (token.startsWith("'") && !token.endsWith("'"))
  ) {
    token = token.slice(1);
  } else if (
    token.length >= 2 &&
    ((token.startsWith('"') && token.endsWith('"')) ||
      (token.startsWith("'") && token.endsWith("'")))
  ) {
    token = token.slice(1, -1);
  }
  return { before: line.slice(0, start), raw, token };
}

export function splitPathPrefix(token: string): { dir: string; name: string } {
  const idx = Math.max(token.lastIndexOf("\\"), token.lastIndexOf("/"));
  if (idx < 0) return { dir: "", name: token };
  return { dir: token.slice(0, idx + 1), name: token.slice(idx + 1) };
}

/** Compara nomes do Drive sem acento, como o Tab do cmd.exe. */
export function foldDosName(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function commonPrefix(names: string[]): string {
  if (!names.length) return "";
  const first = names[0];
  let i = 0;
  while (
    i < first.length &&
    names.every((n) => (n[i] || "").toLowerCase() === first[i].toLowerCase())
  ) {
    i += 1;
  }
  return first.slice(0, i);
}

export function quoteDosToken(value: string): string {
  if (!value) return value;
  if (/[\s"]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export type CompleteHit = { name: string; isFolder: boolean };

export async function completeDosPath(
  token: string,
  cwdId: string,
  partial: string,
  foldersOnly?: boolean
): Promise<CompleteHit[]> {
  const { dir, name } = splitPathPrefix(partial);
  let parentId = cwdId || "root";
  if (dir) {
    const found = await resolveDosPath(token, cwdId, dir, { foldersOnly: true });
    if (!found.ok) return [];
    parentId = found.target.id;
  }
  const kids = await listChildren(token, parentId);
  const needle = foldDosName(name);
  return kids
    .filter((k) => {
      const folder = k.mimeType.endsWith("folder");
      if (foldersOnly && !folder) return false;
      return foldDosName(k.name).startsWith(needle);
    })
    .map((k) => ({ name: k.name, isFolder: k.mimeType.endsWith("folder") }))
    .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, "pt-BR"));
}

export async function searchDriveByName(
  token: string,
  name: string,
  limit = 30
): Promise<DosFile[]> {
  const q = `name contains '${escapeDriveQuery(name)}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: "files(id,name,mimeType,parents,size)",
    pageSize: String(limit),
    includeItemsFromAllDrives: "true",
    supportsAllDrives: "true",
    corpora: "allDrives",
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  const data = (await res.json()) as { files?: DosFile[] };
  return data.files || [];
}
