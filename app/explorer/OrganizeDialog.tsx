'use client'

import { useEffect, useMemo, useState } from 'react'
import type { DuplicateHint, MagicMode, OrganizeChange, OrganizePlan } from '../../lib/organizeFolder'

type Props = {
  folderName: string
  plan: OrganizePlan | null
  mode?: MagicMode
  loading?: boolean
  applying: boolean
  error?: string
  onCancel: () => void
  onConfirm: (changes: OrganizeChange[], trashIds: string[]) => void
}

const TITLES: Record<MagicMode, string> = {
  organize: 'Faxina mágica',
  duplicates: 'Scanner de duplicados',
  junk: 'Scanner de entulho',
  expenses: 'Extrair gastos',
  pack: 'Empacotar documentos',
}

function actionLabel(change: OrganizeChange) {
  const renamed = change.toName !== change.fromName
  const moved = Boolean(change.destFolder)
  if (renamed && moved) return 'Mover e renomear'
  if (moved) return 'Mover para outra pasta'
  return 'Só mudar o nome'
}

export function OrganizeDialog({ folderName, plan, mode = 'organize', loading, applying, error, onCancel, onConfirm }: Props) {
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [trash, setTrash] = useState<Record<string, boolean>>({})
  const [junkDest, setJunkDest] = useState<'archive' | 'trash'>('archive')

  useEffect(() => {
    if (!plan) return
    setPicked(prev => {
      const next: Record<string, boolean> = {}
      for (const change of plan.changes) next[change.id] = prev[change.id] ?? true
      return next
    })
  }, [plan])

  const selectedChanges = useMemo(
    () => (mode === 'duplicates' || mode === 'expenses' ? [] : (plan?.changes || []).filter(c => picked[c.id] !== false)),
    [plan, picked, mode],
  )
  const trashIds = useMemo(() => {
    if (mode === 'junk' && junkDest === 'trash') {
      return (plan?.changes || []).filter(c => picked[c.id] !== false).map(c => c.id)
    }
    return Object.entries(trash).filter(([, on]) => on).map(([id]) => id)
  }, [trash, mode, junkDest, plan, picked])
  const allOn = Boolean(plan?.changes.length) && plan!.changes.every(c => picked[c.id] !== false)
  const canConfirm = mode === 'expenses'
    ? Boolean(plan?.createFile)
    : mode === 'junk' && junkDest === 'trash'
      ? trashIds.length > 0
      : selectedChanges.length > 0 || trashIds.length > 0

  const confirmLabel = applying
    ? 'A aplicar no Drive…'
    : mode === 'duplicates'
      ? 'Enviar cópias à lixeira'
      : mode === 'junk' && junkDest === 'trash'
        ? 'Mandar para a lixeira'
        : mode === 'junk'
          ? 'Arquivar no Arquivo_Morto'
          : mode === 'expenses'
            ? 'Criar RESUMO_GASTOS.csv'
            : mode === 'pack'
              ? 'Confirmar e baixar ZIP'
              : 'Confirmar faxina'

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/40 flex items-end md:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nv-organize-title"
      onClick={() => { if (!applying) onCancel() }}
    >
      <div className="w-full max-w-[760px] max-h-[92vh] xp-window text-[var(--nv-ink)] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold shrink-0">
          <h2 id="nv-organize-title">{TITLES[mode]} · “{folderName}”</h2>
          <button type="button" className="xp-caption xp-caption-close" onClick={onCancel} disabled={applying} aria-label="Fechar">×</button>
        </div>
        <div className="p-4 text-[14px] space-y-3 overflow-auto min-h-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--win-accent-strong)]">Aprovação em lote</p>
          <p className="leading-relaxed">
            {plan?.summary || (loading ? 'A listar a pasta…' : 'A montar o plano…')}
          </p>
          <p className="text-[13px] text-[var(--nv-muted)] leading-relaxed">
            {plan?.note || 'Nada é movido sem confirmares.'}
          </p>
          {error && <p className="text-[#a00]">{error}</p>}

          {mode === 'junk' && !!plan?.changes.length && (
            <div className="flex flex-wrap gap-2 text-[13px]">
              <button
                type="button"
                className={`win-outset px-3 py-1.5 ${junkDest === 'archive' ? 'btn-accent !py-1.5' : ''}`}
                onClick={() => setJunkDest('archive')}
              >
                Arquivar
              </button>
              <button
                type="button"
                className={`win-outset px-3 py-1.5 ${junkDest === 'trash' ? 'btn-accent !py-1.5' : ''}`}
                onClick={() => setJunkDest('trash')}
              >
                Lixeira
              </button>
              <span className="text-[var(--nv-muted)] self-center">
                {junkDest === 'archive' ? 'Vai para Arquivo_Morto.' : 'Vai para a Lixeira do Drive.'}
              </span>
            </div>
          )}

          {mode === 'expenses' && !!plan?.expenseRows?.length && (
            <div className="win-inset overflow-auto max-h-[320px]">
              <table className="w-full min-w-[520px] text-left text-[13px]">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-[var(--nv-muted)]">
                    <th className="px-2 py-2">Agora</th>
                    <th className="px-2 py-2">Data</th>
                    <th className="px-2 py-2">Local</th>
                    <th className="px-2 py-2">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.expenseRows.map(row => (
                    <tr key={row.id} className="border-t border-[var(--nv-line)]">
                      <td className="px-2 py-2 break-all">{row.arquivo}</td>
                      <td className="px-2 py-2 whitespace-nowrap">{row.data || '—'}</td>
                      <td className="px-2 py-2">{row.local || '—'}</td>
                      <td className="px-2 py-2 whitespace-nowrap">{row.valor ? `R$ ${row.valor}` : 'sem valor no nome'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {mode === 'expenses' && (
            <p className="text-[13px] text-[var(--nv-muted)]">
              No OK, cria <strong>RESUMO_GASTOS.csv</strong> nesta pasta. Os comprovantes originais ficam onde estão.
            </p>
          )}

          {mode !== 'duplicates' && mode !== 'expenses' && plan && plan.changes.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allOn}
                    onChange={e => {
                      const on = e.target.checked
                      setPicked(Object.fromEntries(plan.changes.map(c => [c.id, on])))
                    }}
                  />
                  Incluir todos · {selectedChanges.length} de {plan.changes.length}
                </label>
                <span className="text-[var(--nv-muted)] hidden sm:inline">Desmarca o que não quiseres mudar</span>
              </div>
              <div className="win-inset overflow-auto max-h-[380px]">
                <div className="sticky top-0 z-10 grid grid-cols-[28px_1fr] sm:grid-cols-[28px_minmax(0,1fr)_28px_minmax(0,1fr)] gap-x-2 px-2 py-2 text-[11px] uppercase tracking-wide bg-[var(--win-face)] border-b border-[var(--nv-line)]">
                  <span />
                  <span>Agora</span>
                  <span className="hidden sm:block text-center opacity-60">→</span>
                  <span className="hidden sm:block">{mode === 'junk' && junkDest === 'trash' ? 'O que acontece' : 'Depois'}</span>
                </div>
                {plan.changes.map(change => (
                  <ChangeRow
                    key={change.id}
                    change={mode === 'junk' && junkDest === 'trash'
                      ? { ...change, toName: change.fromName, destFolder: null, reason: 'Lixeira' }
                      : change}
                    folderName={folderName}
                    afterLabel={mode === 'junk' && junkDest === 'trash' ? 'Lixeira' : undefined}
                    checked={picked[change.id] !== false}
                    onToggle={on => setPicked(prev => ({ ...prev, [change.id]: on }))}
                  />
                ))}
              </div>
            </div>
          )}
          {mode !== 'duplicates' && mode !== 'expenses' && plan && !plan.changes.length && !loading && (
            <p>Não há nada óbvio para mover ou renomear nesta vista.</p>
          )}
          {mode === 'duplicates' && plan && !plan.duplicates.length && !loading && (
            <p>Não achei arquivos repetidos nesta pasta (mesmo tamanho ou nome quase igual).</p>
          )}
          {!!plan?.duplicates.length && (
            <DuplicateBlock groups={plan.duplicates} trash={trash} setTrash={setTrash} />
          )}
        </div>
        <div className="p-3 flex justify-end gap-2 border-t border-[var(--nv-line)] shrink-0">
          <button type="button" className="win-outset nv-btn px-3" disabled={applying} onClick={onCancel}>Cancelar</button>
          <button
            type="button"
            className="btn-accent !py-2"
            disabled={applying || !canConfirm}
            onClick={() => onConfirm(mode === 'junk' && junkDest === 'trash' ? [] : selectedChanges, trashIds)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function ChangeRow({
  change,
  folderName,
  checked,
  onToggle,
  afterLabel,
}: {
  change: OrganizeChange
  folderName: string
  checked: boolean
  onToggle: (on: boolean) => void
  afterLabel?: string
}) {
  const renamed = change.toName !== change.fromName
  const dest = afterLabel || change.destFolder || folderName
  const afterFolder = change.destFolder || folderName

  return (
    <label className={`grid grid-cols-[28px_1fr] sm:grid-cols-[28px_minmax(0,1fr)_28px_minmax(0,1fr)] gap-x-2 gap-y-1 items-start px-2 py-2.5 border-b border-[var(--nv-line)] last:border-b-0 ${checked ? 'file-hover' : 'opacity-50'}`}>
      <input
        type="checkbox"
        className="mt-1"
        checked={checked}
        onChange={e => onToggle(e.target.checked)}
      />
      <span className="min-w-0">
        <span className="block text-[11px] text-[var(--nv-muted)] sm:hidden mb-0.5">Agora</span>
        <span className="block text-[12px] text-[var(--nv-muted)] truncate">pasta {folderName}</span>
        <span className={`block break-all leading-snug ${renamed ? 'line-through decoration-[var(--nv-muted)]' : ''}`}>
          {change.fromName}
        </span>
        <span className="block text-[12px] text-[var(--nv-muted)] mt-0.5">{change.reason}</span>
      </span>
      <span className="hidden sm:flex items-center justify-center pt-3 text-[16px] text-[var(--win-accent-strong)]" aria-hidden>→</span>
      <span className="min-w-0 col-start-2 sm:col-start-auto">
        <span className="block text-[11px] text-[var(--nv-muted)] sm:hidden mb-0.5">Depois</span>
        <span className="inline-flex items-center gap-1 max-w-full">
          <span className={`inline-block max-w-full truncate rounded-md px-1.5 py-0.5 text-[12px] ${change.destFolder || afterLabel ? 'bg-[#e8f0ff] text-[#1e4bb8]' : 'bg-[#eef1f6] text-[var(--nv-muted)]'}`}>
            {afterLabel ? afterLabel : change.destFolder ? `pasta ${dest}` : `continua em ${folderName}`}
          </span>
        </span>
        <span className={`block break-all leading-snug mt-0.5 ${renamed ? 'font-semibold' : ''}`}>
          {afterLabel ? change.fromName : change.toName}
        </span>
        {!afterLabel && <span className="block text-[12px] text-[var(--nv-muted)] mt-0.5">{actionLabel(change)}</span>}
        <span className="sr-only">
          {folderName}/{change.fromName} passa a {afterFolder}/{change.toName}
        </span>
      </span>
    </label>
  )
}

function DuplicateBlock({
  groups,
  trash,
  setTrash,
}: {
  groups: DuplicateHint[]
  trash: Record<string, boolean>
  setTrash: (next: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => void
}) {
  return (
    <div className="space-y-2">
      <div className="text-[13px] font-semibold">Possíveis repetidos</div>
      <p className="text-[12px] text-[var(--nv-muted)]">
        Mesmo tamanho ou nome quase igual. Não apagamos nada: podes mandar as cópias para a Lixeira.
      </p>
      {groups.map(group => (
        <div key={group.keepId} className="win-inset px-2 py-2 space-y-1">
          <div className="truncate">Manter: {group.label}</div>
          {group.extras.map(extra => (
            <label key={extra.id} className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={Boolean(trash[extra.id])}
                onChange={e => setTrash(prev => ({ ...prev, [extra.id]: e.target.checked }))}
              />
              <span className="truncate">Lixeira: {extra.name}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  )
}
