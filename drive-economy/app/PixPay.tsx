'use client'

import { useMemo, useState } from 'react'
import { PIX_KEY, pixPayload, pixQrUrl } from '../lib/pix'
import { PLANS, type PlanId } from '../lib/plans'

export default function PixPay({ onUnlock }: { onUnlock: (plan: PlanId) => void }) {
  const payload = useMemo(() => pixPayload(), [])
  const qr = useMemo(() => pixQrUrl(payload), [payload])
  const [copied, setCopied] = useState('')

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(label)
    window.setTimeout(() => setCopied(''), 2000)
  }

  return (
    <div className="card p-5 space-y-4">
      <h2 className="text-lg font-semibold">Pagar com PIX</h2>
      <p className="text-sm text-[var(--muted)]">
        Stripe e Mercado Pago entram quando você ligar as chaves em <code>.env.local</code>.
        Enquanto isso, o PIX libera o plano neste navegador depois que você confirmar.
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <img src={qr} alt="QR PIX" width={180} height={180} className="rounded-xl bg-white p-2" />
        <div className="text-sm space-y-2">
          <div className="text-[var(--muted)]">Chave PIX</div>
          <div className="font-semibold break-all">{PIX_KEY}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost !py-2" onClick={() => copy(PIX_KEY, 'chave')}>Copiar chave</button>
            <button type="button" className="btn btn-ghost !py-2" onClick={() => copy(payload, 'copia e cola')}>PIX Copia e Cola</button>
          </div>
          {copied && <div>Copiado: {copied}</div>}
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" className="btn btn-primary" onClick={() => onUnlock('once')}>Já paguei Limpeza Única</button>
            <button type="button" className="btn btn-ghost" onClick={() => onUnlock('pro')}>Já paguei PRO</button>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Limpeza Única {PLANS[1].priceLabel} · PRO {PLANS[2].priceLabel}
          </p>
        </div>
      </div>
    </div>
  )
}
