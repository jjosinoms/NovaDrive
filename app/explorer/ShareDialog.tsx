'use client'

import { useEffect, useState } from 'react'
import {
  copyTextToClipboard,
  getFileLink,
  listFilePermissions,
  permissionLabel,
  revokePermission,
  roleLabel,
  shareAnyoneWithLink,
  shareWithEmail,
  updatePermissionRole,
  type DrivePermission,
} from '../../lib/driveShare'
import { ShareConfirm } from './ShareConfirm'

type FileRef = { id: string, name: string }

export type ShareNotice = {
  message: string
  tone?: 'info' | 'error' | 'success'
  title?: string
}

type Props = {
  token: string
  files: FileRef[]
  onClose: () => void
  onNotice: (notice: ShareNotice) => void
}

function looksLikeEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function fileLabel(files: FileRef[]) {
  if (files.length === 1) return `“${files[0].name}”`
  return `${files.length} arquivos`
}

export function ShareDialog({ token, files, onClose, onNotice }: Props) {
  const many = files.length > 1
  const first = files[0]
  const [perms, setPerms] = useState<DrivePermission[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'reader' | 'commenter' | 'writer'>('reader')
  const [link, setLink] = useState('')
  const [notify, setNotify] = useState(true)
  const [confirmPublic, setConfirmPublic] = useState(false)

  const anyone = perms.find(p => p.type === 'anyone')

  const load = async () => {
    if (!first) return
    setError('')
    try {
      const list = await listFilePermissions(token, first.id)
      setPerms(list)
      const publicPerm = list.find(p => p.type === 'anyone')
      if (publicPerm) {
        if (publicPerm.role === 'commenter' || publicPerm.role === 'writer' || publicPerm.role === 'reader') {
          setRole(publicPerm.role)
        }
        setLink(await getFileLink(token, first.id))
      } else {
        setLink('')
      }
    } catch (e: any) {
      setError(e?.message || 'Falha ao ler permissões')
    }
  }

  useEffect(() => { void load() }, [token, first?.id])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      if (!many) await load()
    } catch (e: any) {
      const message = e?.message || 'Falha ao compartilhar'
      setError(message)
      onNotice({ message, tone: 'error', title: 'Compartilhar' })
    }
    setBusy(false)
  }

  const publishPublic = async () => {
    await run(async () => {
      const links: string[] = []
      for (const f of files) links.push(await shareAnyoneWithLink(token, f.id, role))
      await copyTextToClipboard(links.join('\n'))
      const who = roleLabel(role).toLowerCase()
      onNotice({
        title: 'Link público',
        tone: 'success',
        message: many
          ? `${files.length} arquivos estão públicos como ${who}. Os links foram copiados.\nQualquer pessoa com o link abre, mesmo sem conta Google.`
          : `${fileLabel(files)} está público como ${who}. O link foi copiado.\nQualquer pessoa com o link abre, mesmo sem conta Google.`,
      })
      setConfirmPublic(false)
      onClose()
    })
  }

  const copyCurrent = async () => {
    await run(async () => {
      const value = link || await getFileLink(token, first.id)
      await copyTextToClipboard(value)
      onNotice({
        title: 'Link copiado',
        tone: 'success',
        message: anyone
          ? `Link público de ${fileLabel(files)} copiado (${roleLabel(anyone.role).toLowerCase()}).`
          : `Link de ${fileLabel(files)} copiado. Só quem já tem permissão no Drive consegue abrir.`,
      })
    })
  }

  const disablePublic = async () => {
    if (!anyone || !first) return
    await run(async () => {
      await revokePermission(token, first.id, anyone.id)
      if (many) {
        for (const f of files.slice(1)) {
          const list = await listFilePermissions(token, f.id)
          const pub = list.find(p => p.type === 'anyone')
          if (pub) await revokePermission(token, f.id, pub.id)
        }
      }
      onNotice({
        title: 'Link desativado',
        tone: 'success',
        message: `O link público de ${fileLabel(files)} foi desativado. Só quem foi convidado continua com acesso.`,
      })
    })
  }

  const changePublicRole = async (next: 'reader' | 'commenter' | 'writer') => {
    setRole(next)
    if (!anyone || many) return
    await run(async () => {
      await updatePermissionRole(token, first.id, anyone.id, next)
      onNotice({
        title: 'Permissão atualizada',
        tone: 'success',
        message: `${fileLabel(files)}: quem tem o link agora é ${roleLabel(next).toLowerCase()}.`,
      })
    })
  }

  const invite = async () => {
    const to = email.trim()
    if (!looksLikeEmail(to)) {
      setError('Digite um e-mail válido do Google.')
      return
    }
    await run(async () => {
      for (const f of files) await shareWithEmail(token, f.id, to, role, notify)
      setEmail('')
      onNotice({
        title: 'Convite enviado',
        tone: 'success',
        message: notify
          ? `${fileLabel(files)} compartilhado com ${to} como ${roleLabel(role).toLowerCase()}. A pessoa recebe um e-mail do Google.`
          : `${fileLabel(files)} compartilhado com ${to} como ${roleLabel(role).toLowerCase()}. Nenhum e-mail foi enviado — avise a pessoa.`,
      })
    })
  }

  return (
    <div className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="nv-share-title" onClick={onClose}>
      <div className="w-full max-w-[520px] xp-window text-black" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
          <span id="nv-share-title">Compartilhar{many ? ` (${files.length} arquivos)` : ''}</span>
          <button type="button" onClick={onClose} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]">X</button>
        </div>
        <div className="p-3 text-[12px] space-y-2">
          <p className="font-bold truncate">{many ? files.map(f => f.name).join(', ') : first?.name}</p>
          {error && <div className="text-red-700">{error}</div>}

          <div className="win-inset bg-white p-2 max-h-[140px] overflow-auto">
            {!many && perms.map(p => (
              <div key={p.id} className="flex items-center justify-between gap-2 py-0.5">
                <span className="truncate">{permissionLabel(p)} — {roleLabel(p.role)}</span>
                {p.role !== 'owner' && (
                  <button
                    type="button"
                    className="win-outset px-1 text-[10px]"
                    disabled={busy}
                    onClick={() => run(async () => {
                      await revokePermission(token, first.id, p.id)
                      onNotice({
                        title: 'Acesso removido',
                        tone: 'success',
                        message: p.type === 'anyone'
                          ? `Link público de ${fileLabel(files)} desativado.`
                          : `${permissionLabel(p)} não acessa mais ${fileLabel(files)}.`,
                      })
                    })}
                  >
                    Remover
                  </button>
                )}
              </div>
            ))}
            {many && <div className="opacity-70">A lista de quem já tem acesso aparece ao compartilhar um arquivo por vez.</div>}
            {!many && !perms.length && <div className="opacity-60">Só você (por enquanto).</div>}
          </div>

          <div className="flex flex-wrap gap-1 items-center">
            <span>Quem recebe:</span>
            <select
              value={role}
              onChange={e => {
                const next = e.target.value as typeof role
                if (anyone && !many) void changePublicRole(next)
                else setRole(next)
              }}
              className="win-outset bg-[#c0c0c0] px-1"
            >
              <option value="reader">Leitor</option>
              <option value="commenter">Comentarista</option>
              <option value="writer">Editor</option>
            </select>
            <button
              type="button"
              className="win-outset px-2 py-0.5"
              disabled={busy}
              onClick={() => {
                if (anyone && !many) void copyCurrent()
                else setConfirmPublic(true)
              }}
            >
              {anyone && !many ? 'Copiar link público' : 'Criar link público'}
            </button>
            {anyone && (
              <button type="button" className="win-outset px-2 py-0.5" disabled={busy} onClick={() => { void disablePublic() }}>
                Desativar público
              </button>
            )}
            {link && !anyone && (
              <button type="button" className="win-outset px-2 py-0.5" disabled={busy} onClick={() => { void copyCurrent() }}>Copiar link</button>
            )}
          </div>
          {anyone && !many && (
            <p className="text-[11px] text-[#174ea6]">Este arquivo já está público como {roleLabel(anyone.role).toLowerCase()}.</p>
          )}

          <div className="flex flex-wrap gap-1 items-center">
            <input
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void invite()
                }
              }}
              placeholder="e-mail do Google"
              className="win-inset px-2 py-0.5 flex-1 min-w-[140px]"
            />
            <button
              type="button"
              className="win-outset px-2 py-0.5"
              disabled={busy || !email.trim()}
              onClick={() => { void invite() }}
            >
              Convidar
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] opacity-80">
            <input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />
            Enviar e-mail de convite pelo Google
          </label>

          <div className="flex justify-end pt-1">
            <button type="button" className="win-outset px-4 py-1" onClick={onClose} disabled={busy}>Fechar</button>
          </div>
        </div>
      </div>
      {confirmPublic && (
        <ShareConfirm
          files={files}
          busy={busy}
          onCancel={() => { if (!busy) setConfirmPublic(false) }}
          onConfirm={() => { void publishPublic() }}
        />
      )}
    </div>
  )
}
