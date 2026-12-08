'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { APP_BASE, APP_NAME, dePath } from '../../lib/product'
import { normalizeGoogleClientId } from '../../lib/googleClientId'
import { clearSessionToken, readSessionToken, writeSessionToken } from '../../lib/sessionToken'
import { DRIVE_SCOPES, googleAuthHelp, initGoogleTokenClient, waitForGoogle } from '../../lib/googleAuth'
import { fetchQuota, trashDriveFile } from '../../lib/driveApi'
import { estimateSavings, listDriveCandidates, type DriveItem, type ScanEstimate } from '../../lib/driveScan'
import { findDuplicates, type DuplicateGroup } from '../../lib/duplicates'
import { compressBatch, type BackupMode } from '../../lib/driveCompress'
import { ocrToGoogleDoc } from '../../lib/driveTools'
import { extractArchiveToDrive } from '../../lib/driveArchive'
import { addSavings, brlPerYearFromGb, bytesToGb, formatBrl, loadSavings, savedBytesOf } from '../../lib/savings'
import { formatBytes } from '../../lib/formatBytes'
import { canCompress, canOcr, loadPlan, savePlan, type PlanId } from '../../lib/plans'
import { appendLog } from '../../lib/economyLog'
import { buildEconomyReport, downloadBlob } from '../../lib/reportPdf'
import PixPay from '../PixPay'

type Quota = { email?: string, usage: number, limit: number }

export default function Dashboard() {
  const [clientId, setClientId] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [quota, setQuota] = useState<Quota | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState(0)
  const [estimate, setEstimate] = useState<ScanEstimate | null>(null)
  const [dupes, setDupes] = useState<DuplicateGroup[]>([])
  const [allItems, setAllItems] = useState<DriveItem[]>([])
  const [plan, setPlan] = useState<PlanId>('free')
  const [backup, setBackup] = useState<BackupMode>('trash')
  const [job, setJob] = useState('')
  const [busy, setBusy] = useState(false)
  const [realized, setRealized] = useState(() => (typeof window === 'undefined' ? 0 : savedBytesOf(loadSavings())))
  const stopRef = useRef(false)
  const tokenClient = useRef<{ requestAccessToken: (opts?: { prompt?: string }) => void } | null>(null)

  useEffect(() => {
    setPlan(loadPlan())
    setRealized(savedBytesOf(loadSavings()))
    fetch('/api/config').then(r => r.json()).then(j => setClientId(j.clientId || '')).catch(() => {})
    const saved = readSessionToken()
    if (saved?.token && saved.expiresAt > Date.now() + 30_000) {
      setToken(saved.token)
    }
  }, [])

  const boot = useCallback(async (access: string) => {
    setToken(access)
    try {
      setQuota(await fetchQuota(access))
    } catch (e: any) {
      setError(e?.message || 'Falha ao ler a cota')
    }
  }, [])

  useEffect(() => {
    if (token) void boot(token)
  }, [token, boot])

  const connect = async () => {
    setError('')
    if (!clientId) {
      setError('Falta GOOGLE_CLIENT_ID no .env.local')
      return
    }
    const ok = await waitForGoogle()
    if (!ok) {
      setError('Google Identity Services não carregou. Recarregue a página.')
      return
    }
    tokenClient.current = initGoogleTokenClient({
      client_id: normalizeGoogleClientId(clientId),
      scope: DRIVE_SCOPES,
      callback: (resp: any) => {
        if (resp.error) {
          setError(googleAuthHelp(`${resp.error} ${resp.error_description || ''}`))
          return
        }
        if (resp.access_token) {
          writeSessionToken(resp.access_token, Number(resp.expires_in) || 3600)
          setToken(resp.access_token)
        }
      },
      error_callback: (err: any) => {
        const type = err?.type || err?.message || String(err)
        if (type === 'popup_closed' || type === 'popup_closed_by_user') return
        setError(googleAuthHelp(type))
      },
    })
    tokenClient.current.requestAccessToken()
  }

  const disconnect = () => {
    clearSessionToken()
    setToken('')
    setQuota(null)
    setEstimate(null)
    setDupes([])
    setAllItems([])
  }

  const scan = async () => {
    if (!token) return
    setScanning(true)
    setError('')
    setScanned(0)
    try {
      const items = await listDriveCandidates(token, n => setScanned(n))
      setAllItems(items)
      const est = estimateSavings(items)
      setEstimate(est)
      setDupes(findDuplicates(items))
      appendLog({ kind: 'scan', files: items.length, savedBytes: 0, note: `${est.photos.length} fotos, ${est.videos.length} vídeos` })
    } catch (e: any) {
      setError(e?.message || 'Falha no scan')
    }
    setScanning(false)
  }

  const totalSave = (estimate?.photoSave || 0) + (estimate?.videoSave || 0)
  const yearMoney = brlPerYearFromGb(bytesToGb(totalSave))

  const runCompress = async (kind: 'photos' | 'videos') => {
    if (!token || !estimate) return
    const items = kind === 'photos' ? estimate.photos : estimate.videos
    const gate = canCompress(plan, items.reduce((a, f) => a + f.size, 0))
    if (!gate.ok) {
      setError(gate.reason)
      return
    }
    setBusy(true)
    setError('')
    stopRef.current = false
    try {
      const { results, savedBytes } = await compressBatch(
        token,
        items,
        backup,
        p => setJob(`${p.processed}/${p.total} · ${p.fileName} · ${p.message} · ${formatBytes(p.savedBytes)}`),
        () => stopRef.current,
      )
      const done = results.filter(r => !r.skipped)
      const orig = done.reduce((a, r) => a + r.originalBytes, 0)
      const out = done.reduce((a, r) => a + r.outputBytes, 0)
      const stats = addSavings(orig, out, done.length)
      setRealized(savedBytesOf(stats))
      appendLog({ kind: 'compress', files: done.length, savedBytes, note: kind })
      setJob(`Pronto: ${done.length} arquivo(s), ${formatBytes(savedBytes)} a menos.`)
      await scan()
    } catch (e: any) {
      setError(e?.message || 'Falha na compressão')
    }
    setBusy(false)
  }

  const trashExtras = async (group: DuplicateGroup) => {
    if (!token) return
    if (!confirm(`Enviar ${group.files.length - 1} cópia(s) para a lixeira? O arquivo maior permanece.`)) return
    setBusy(true)
    try {
      for (const f of group.files.slice(1)) await trashDriveFile(token, f.id)
      appendLog({ kind: 'trash-duplicate', files: group.files.length - 1, savedBytes: group.extraBytes })
      await scan()
    } catch (e: any) {
      setError(e?.message || 'Falha ao mover para a lixeira')
    }
    setBusy(false)
  }

  const runOcrSample = async () => {
    if (!token || !estimate?.pdfs[0]) return
    if (!canOcr(plan)) {
      setError('OCR ilimitado entra no plano PRO.')
      return
    }
    setBusy(true)
    try {
      const src = estimate.pdfs[0]
      await ocrToGoogleDoc(token, src, src.parents?.[0] || 'root')
      appendLog({ kind: 'ocr', files: 1, savedBytes: 0, note: src.name })
      setJob(`OCR gerou um Google Docs de “${src.name}”.`)
    } catch (e: any) {
      setError(e?.message || 'Falha no OCR')
    }
    setBusy(false)
  }

  const runExtract = async () => {
    if (!token || !estimate?.archives[0]) return
    setBusy(true)
    try {
      const f = estimate.archives[0]
      await extractArchiveToDrive(token, f, (m, pct) => setJob(`${pct}% ${m}`))
      appendLog({ kind: 'extract', files: 1, savedBytes: 0, note: f.name })
      setJob(`Extraído: ${f.name}`)
    } catch (e: any) {
      setError(e?.message || 'Falha ao extrair')
    }
    setBusy(false)
  }

  const downloadReport = async () => {
    const blob = await buildEconomyReport({
      email: quota?.email,
      usedBytes: quota?.usage || 0,
      estimatedSaveBytes: totalSave,
      realizedSaveBytes: realized,
      photos: estimate?.photos.length || 0,
      videos: estimate?.videos.length || 0,
      pdfs: estimate?.pdfs.length || 0,
      duplicates: dupes.length,
      filesCompressed: loadSavings().files,
    })
    downloadBlob(`relatorio-drive-economy-${new Date().toISOString().slice(0, 10)}.pdf`, blob)
  }

  const usedLabel = quota ? formatBytes(quota.usage) : '—'
  const limitLabel = quota?.limit ? formatBytes(quota.limit) : 'sem limite visível'
  const dupeBytes = useMemo(() => dupes.reduce((a, g) => a + g.extraBytes, 0), [dupes])

  return (
    <main className="max-w-5xl mx-auto px-5 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={dePath('/')} className="text-xs text-[var(--muted)]">← Início</Link>
          {APP_BASE && (
            <div className="text-xs text-[var(--muted)] mt-1">
              <a href="/explorer" className="underline">Abrir Explorador</a>
              {' · mesmo login Google'}
            </div>
          )}
          <h1 className="text-2xl font-semibold">{APP_NAME}</h1>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[var(--muted)]">Plano: {plan}</span>
          {token ? (
            <button type="button" className="btn btn-ghost !py-2" onClick={disconnect}>Sair</button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={connect}>Conectar Google Drive</button>
          )}
        </div>
      </header>

      {error && <div className="card p-4 text-sm text-amber-200 whitespace-pre-wrap">{error}</div>}

      {!token && (
        <section className="card p-6">
          <h2 className="text-xl font-semibold">Veja quanto dá para economizar — grátis</h2>
          <p className="text-[var(--muted)] mt-2 text-sm">
            Autoriza a conta Google. O scan lê nomes, tamanhos e hashes. Nada é comprimido até você clicar.
          </p>
          <button type="button" className="btn btn-primary mt-4" onClick={connect}>Conectar ao Meu Drive</button>
        </section>
      )}

      {token && (
        <>
          <section className="grid sm:grid-cols-3 gap-4">
            <article className="card p-5">
              <div className="text-sm text-[var(--muted)]">Você tem</div>
              <div className="text-2xl font-semibold mt-1">{usedLabel}</div>
              <div className="text-xs text-[var(--muted)] mt-1">de {limitLabel}{quota?.email ? ` · ${quota.email}` : ''}</div>
            </article>
            <article className="card p-5">
              <div className="text-sm text-[var(--muted)]">Dá para economizar</div>
              <div className="text-2xl font-semibold mt-1">{estimate ? formatBytes(totalSave) : '—'}</div>
              <div className="text-xs text-[var(--muted)] mt-1">
                {estimate ? `${formatBrl(yearMoney)} / ano de Google One` : 'Rode o scan'}
              </div>
            </article>
            <article className="card p-5">
              <div className="text-sm text-[var(--muted)]">Já economizou neste navegador</div>
              <div className="text-2xl font-semibold mt-1">{formatBytes(realized)}</div>
              <div className="text-xs text-[var(--muted)] mt-1">{loadSavings().files} arquivo(s) compactado(s)</div>
            </article>
          </section>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={scanning || busy} onClick={scan}>
              {scanning ? `Lendo Drive… ${scanned}` : 'Analisar Drive'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={!estimate} onClick={downloadReport}>Baixar relatório PDF</button>
            {busy && <button type="button" className="btn btn-ghost" onClick={() => { stopRef.current = true }}>Parar</button>}
          </div>
          {job && <p className="text-sm text-[var(--muted)]">{job}</p>}

          {estimate && (
            <>
              <section className="grid md:grid-cols-3 gap-4">
                <article className="card p-5">
                  <h2 className="font-semibold">{estimate.photos.length} fotos podem virar AVIF/WebP</h2>
                  <p className="text-sm text-[var(--muted)] mt-1">{formatBytes(estimate.photoBytes)} · até {formatBytes(estimate.photoSave)}. Qualidade alta; fica o menor codec.</p>
                  <button type="button" className="btn btn-primary mt-4" disabled={busy || !estimate.photos.length} onClick={() => runCompress('photos')}>
                    Comprimir fotos
                  </button>
                </article>
                <article className="card p-5">
                  <h2 className="font-semibold">{estimate.videos.length} vídeos podem ser comprimidos</h2>
                  <p className="text-sm text-[var(--muted)] mt-1">{formatBytes(estimate.videoBytes)} · até {formatBytes(estimate.videoSave)}. Mantém resolução (teto 4K) e o áudio original quando possível. Pode demorar mais.</p>
                  <button type="button" className="btn btn-primary mt-4" disabled={busy || !estimate.videos.length} onClick={() => runCompress('videos')}>
                    Comprimir vídeos
                  </button>
                </article>
                <article className="card p-5">
                  <h2 className="font-semibold">{estimate.pdfs.length} PDFs/imagens para OCR</h2>
                  <p className="text-sm text-[var(--muted)] mt-1">Vira Google Docs pesquisável (PT-BR). Plano PRO.</p>
                  <button type="button" className="btn btn-ghost mt-4" disabled={busy || !estimate.pdfs.length} onClick={runOcrSample}>
                    OCR no primeiro PDF
                  </button>
                </article>
              </section>

              <section className="card p-5">
                <h2 className="font-semibold mb-2">Segurança do original</h2>
                <p className="text-sm text-[var(--muted)] mb-3">Nada é apagado de vez. Escolha o que acontece com o arquivo antigo:</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={backup === 'trash'} onChange={() => setBackup('trash')} />
                    Mandar original para a Lixeira (recomendado, ~30 dias no Google)
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={backup === 'rename'} onChange={() => setBackup('rename')} />
                    Renomear para .backup e manter os dois
                  </label>
                </div>
              </section>

              <section className="card p-5">
                <h2 className="font-semibold">{dupes.length} grupos de duplicados</h2>
                <p className="text-sm text-[var(--muted)] mt-1">
                  Hash MD5 igual ou nome parecido (`contrato_final.pdf` e `contrato_final (1).pdf`). Extra estimado: {formatBytes(dupeBytes)}.
                  Só vai para a lixeira se você confirmar.
                </p>
                <div className="mt-3 max-h-72 overflow-auto space-y-2 text-sm">
                  {dupes.slice(0, 30).map(g => (
                    <div key={g.key} className="flex items-start justify-between gap-3 border-b border-[var(--line)] py-2">
                      <div>
                        <div className="font-medium">{g.reason === 'md5' ? 'Mesmo arquivo (MD5)' : 'Nome similar'}</div>
                        <div className="text-[var(--muted)]">{g.files.map(f => f.name).join(' · ')}</div>
                      </div>
                      <button type="button" className="btn btn-ghost !py-1 !px-3" disabled={busy} onClick={() => trashExtras(g)}>
                        Lixeira nas cópias
                      </button>
                    </div>
                  ))}
                  {!dupes.length && <div className="text-[var(--muted)]">Nenhum duplicado óbvio.</div>}
                </div>
              </section>

              {!!estimate.archives.length && (
                <section className="card p-5">
                  <h2 className="font-semibold">ZIP/RAR no Drive</h2>
                  <p className="text-sm text-[var(--muted)] mt-1">{estimate.archives.length} arquivo(s). Extrai o primeiro para uma pasta nova.</p>
                  <button type="button" className="btn btn-ghost mt-3" disabled={busy} onClick={runExtract}>Extrair o primeiro arquivo</button>
                </section>
              )}
            </>
          )}

          <PixPay onUnlock={id => { savePlan(id); setPlan(id); setError('') }} />
        </>
      )}

      <p className="text-xs text-[var(--muted)]">
        {allItems.length ? `${allItems.length} arquivos lidos no último scan.` : ''} Compressão no browser, priorizando qualidade visual (AVIF/WebP e AV1). Sem servidor de arquivos.
      </p>
    </main>
  )
}
