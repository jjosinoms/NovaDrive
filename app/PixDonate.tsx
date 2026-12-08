'use client'

import { useMemo, useState } from 'react'
import { PIX_KEY, pixPayload, pixQrUrl } from '../lib/pix'
import { APP_NAME } from '../lib/product'

export default function PixDonate({ compact = false }: { compact?: boolean }) {
  const payload = useMemo(() => pixPayload(), [])
  const qr = useMemo(() => pixQrUrl(payload), [payload])
  const [copied, setCopied] = useState('')

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(label)
    window.setTimeout(() => setCopied(''), 2500)
  }

  return (
    <section className={`text-black win-outset ${compact ? 'p-3' : 'p-4 md:p-5'}`}>
      <div className="font-bold text-[14px] mb-1">Apoie o {APP_NAME}</div>
      <p className="text-[12px] mb-3">
        Se o projeto te ajuda, um PIX de qualquer valor mantém o app no ar. Escaneie o QR no app do banco ou copie a chave.
      </p>
      <div className={`flex ${compact ? 'flex-col' : 'flex-col sm:flex-row'} gap-3 items-start`}>
        <div className="win-inset bg-white p-2 shrink-0">
          <img src={qr} alt="QR Code PIX para jonasjosinoms@gmail.com" width={220} height={220} className="w-[180px] h-[180px] md:w-[220px] md:h-[220px]" />
        </div>
        <div className="text-[12px] space-y-2 min-w-0">
          <div>
            <div className="opacity-70">Chave PIX (e-mail)</div>
            <div className="font-bold break-all">{PIX_KEY}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(PIX_KEY, 'chave')} className="win-outset px-3 py-1">Copiar chave</button>
            <button type="button" onClick={() => copy(payload, 'copia e cola')} className="win-outset px-3 py-1">PIX Copia e Cola</button>
          </div>
          {copied && <div className="win-inset bg-white px-2 py-1">Copiado: {copied}</div>}
          <p className="opacity-70">
            Nome no PIX: Jonas Josino. O QR segue o padrão Banco Central (BR Code).
          </p>
        </div>
      </div>
    </section>
  )
}
