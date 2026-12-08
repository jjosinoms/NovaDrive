'use client'

type FileRef = { id: string, name: string }

type Props = {
  files: FileRef[]
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ShareConfirm({ files, busy, onCancel, onConfirm }: Props) {
  const many = files.length > 1
  return (
    <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-3" role="dialog" aria-modal="true" onClick={e => { e.stopPropagation(); onCancel() }}>
      <div className="w-full max-w-[480px] xp-window text-black" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[12px] font-bold">
          <span>Publicar link — atenção</span>
          <button type="button" onClick={onCancel} className="win-outset w-[16px] h-[16px] flex items-center justify-center text-black text-[10px]">X</button>
        </div>
        <div className="p-3 text-[12px] space-y-2">
          <p className="font-bold">
            {many
              ? `Isso vai deixar ${files.length} arquivos públicos.`
              : `Isso vai deixar “${files[0]?.name}” público.`}
          </p>
          <ul className="list-disc ml-5 space-y-1">
            <li>Qualquer pessoa com o link abre o arquivo, mesmo sem conta Google.</li>
            <li>O link pode ser encaminhado. Não dá para controlar quem viu.</li>
            <li>Isso não é um link interno do app: é permissão real no seu Google Drive.</li>
          </ul>
          {many && (
            <div className="win-inset bg-white p-2 max-h-[90px] overflow-auto text-[11px]">
              {files.map(f => <div key={f.id} className="truncate">{f.name}</div>)}
            </div>
          )}
          <p>
            Só continue se o arquivo puder ser visto por estranhos. Para documento interno, cancele.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onCancel} className="win-outset px-4 py-1" disabled={busy}>Cancelar</button>
            <button type="button" onClick={onConfirm} className="btn-accent !py-1.5 !px-4 !bg-[#c42b1c] !shadow-none" disabled={busy}>
              {busy ? 'Publicando...' : 'Publicar e copiar link'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
