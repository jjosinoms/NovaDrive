'use client'

type Props = {
  html: string
  label?: string
  hint?: string
  onRefresh: () => void
  onStop: () => void
}

export function SiteServerPreview({ html, label, hint, onRefresh, onStop }: Props) {
  return (
    <div className="h-full min-h-0 flex flex-col bg-white text-black">
      <div className="flex items-center gap-2 px-2 py-1 bg-[#2d2d2d] text-[#cccccc] text-[11px] border-b border-black/40">
        <span className="font-semibold shrink-0">Servidor</span>
        <span className="truncate font-mono opacity-80" title={label}>{label || '/'}</span>
        <button type="button" className="px-2 py-0.5 bg-[#3c3c3c] hover:bg-[#505050]" onClick={onRefresh}>Atualizar</button>
        <button type="button" className="px-2 py-0.5 bg-[#3c3c3c] hover:bg-[#505050]" onClick={onStop}>Parar</button>
      </div>
      {hint && <div className="px-2 py-0.5 text-[10px] bg-[#1e3a5f] text-[#9cdcfe]">{hint}</div>}
      <iframe
        title="Servidor do projeto"
        sandbox="allow-scripts allow-forms allow-modals allow-popups"
        srcDoc={html || '<!doctype html><meta charset="utf-8"><body></body>'}
        className="w-full flex-1 min-h-0 border-0 bg-white"
      />
    </div>
  )
}
