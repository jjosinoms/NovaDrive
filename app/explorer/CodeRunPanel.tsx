'use client'

import { useEffect, useRef } from 'react'
import type { RunLine } from '../../lib/codeRun'

type Props = {
  lines: RunLine[]
  running: boolean
  hint?: string
  onRun: () => void
  onStop: () => void
  onClear: () => void
  onClose: () => void
}

export function CodeRunPanel({ lines, running, hint, onRun, onStop, onClear, onClose }: Props) {
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [lines, running])

  return (
    <div className="h-[168px] shrink-0 flex flex-col border-t border-black/60 bg-[#1e1e1e]">
      <div className="flex items-center gap-2 px-2 py-1 bg-[#252526] text-[11px]">
        <span className="font-semibold">Terminal</span>
        <button type="button" className="px-2 py-0.5 bg-[#0e639c] hover:bg-[#1177bb] text-white disabled:opacity-50" disabled={running} onClick={onRun}>
          ▶ Executar
        </button>
        <button type="button" className="px-2 py-0.5 bg-[#3c3c3c] hover:bg-[#505050] disabled:opacity-50" disabled={!running} onClick={onStop}>
          Parar
        </button>
        <button type="button" className="px-2 py-0.5 hover:bg-[#3c3c3c]" onClick={onClear}>Limpar</button>
        {hint && <span className="opacity-70 truncate">{hint}</span>}
        <button type="button" className="ml-auto px-1 hover:bg-[#444]" onClick={onClose} title="Fechar">×</button>
      </div>
      <div ref={listRef} className="flex-1 min-h-0 overflow-auto px-2 py-1 font-mono text-[12px] leading-relaxed">
        {!lines.length && !running && (
          <div className="opacity-50">F5, ▶ Executar ou o menu Scripts prontos · .js e .py na pasta atual do Drive.</div>
        )}
        {lines.map((line, i) => (
          <div
            key={i}
            className={
              line.stream === 'stderr'
                ? 'text-[#f48771] whitespace-pre-wrap'
                : line.stream === 'info'
                  ? 'text-[#9cdcfe] whitespace-pre-wrap'
                  : 'text-[#d4d4d4] whitespace-pre-wrap'
            }
          >
            {line.text}
          </div>
        ))}
        {running && <div className="text-[#6a9955]">● a executar…</div>}
      </div>
    </div>
  )
}
