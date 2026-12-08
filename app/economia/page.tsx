'use client'

import { useEffect, useState } from 'react'
import PixDonate from '../PixDonate'
import { formatBytes } from '../../lib/formatBytes'
import { readSessionToken } from '../../lib/sessionToken'
import {
  bytesToGb,
  brlPerMonthFromGb,
  formatBrl,
  GOOGLE_ONE_100GB_BRL,
  loadSavings,
  savedBytesOf,
  type SavingsStats,
} from '../../lib/savings'

type Quota = { limit?: string, usage?: string, usageInDrive?: string }

export default function EconomiaPage() {
  const [savings, setSavings] = useState<SavingsStats>(loadSavings())
  const [quota, setQuota] = useState<Quota | null>(null)
  const [email, setEmail] = useState('')

  useEffect(() => {
    setSavings(loadSavings())
    const token = readSessionToken()?.token
    if (!token) return
    fetch('https://www.googleapis.com/drive/v3/about?fields=user,storageQuota', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(j => {
        if (j.user?.emailAddress) setEmail(j.user.emailAddress)
        if (j.storageQuota) setQuota(j.storageQuota)
      })
      .catch(() => {})
  }, [])

  const saved = savedBytesOf(savings)
  const originalGb = bytesToGb(savings.originalBytes)
  const storedGb = bytesToGb(savings.storedBytes)
  const savedGb = bytesToGb(saved)
  const money = brlPerMonthFromGb(savedGb)
  const maxBar = Math.max(savings.originalBytes, savings.storedBytes, 1)
  const usage = quota?.usage ? parseInt(quota.usage, 10) : 0
  const limit = quota?.limit ? parseInt(quota.limit, 10) : 0

  return (
    <main className="site-shell min-h-screen p-4 md:p-8 flex justify-center">
      <div className="w-full max-w-[720px] xp-window">
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-bold">
          <span>Dashboard de economia</span>
          <a href="/explorer" className="xp-caption xp-caption-close no-underline">×</a>
        </div>
        <div className="p-4 text-black text-[13px] space-y-3">
          {email && <div className="text-[12px] opacity-80">Conta: {email}</div>}

          <div className="win-inset bg-white p-3">
            <div className="font-bold text-[16px] mb-2">Compactação neste app</div>
            {savings.files === 0 ? (
              <p>
                Ainda não há uploads compactados neste navegador. Envie um vídeo ou imagem pelo Explorer:
                o MOV/MP4 vira AV1 na mesma resolução e a economia aparece aqui.
              </p>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed">
                  Seu Drive <b>tinha {formatBytes(savings.originalBytes)}</b> de originais,
                  agora ocupa <b>{formatBytes(savings.storedBytes)}</b>.
                  Você economizou <b>{formatBytes(saved)}</b>
                  {' = '}
                  <b>{formatBrl(money)}</b>
                  /mês de armazenamento.
                </p>
                <p className="text-[12px] mt-1 opacity-80">
                  Conta: {originalGb.toFixed(2)} GB → {storedGb.toFixed(2)} GB (−{savedGb.toFixed(2)} GB).
                  Referência Google One 100 GB a {formatBrl(GOOGLE_ONE_100GB_BRL)}/mês.
                  {savings.files} arquivo(s) compactado(s).
                </p>
              </>
            )}

            <div className="mt-3 space-y-2">
              <Bar label="Originais" color="#808080" value={savings.originalBytes} max={maxBar} />
              <Bar label="No Drive" color="#4f8cff" value={savings.storedBytes} max={maxBar} />
              <Bar label="Economizado" color="#008000" value={saved} max={maxBar} />
            </div>
          </div>

          <div className="win-inset bg-white p-3">
            <div className="font-bold mb-2">Cota do Google Drive</div>
            {quota ? (
              <>
                <p>
                  Uso atual: <b>{formatBytes(usage)}</b>
                  {limit ? <> de {formatBytes(limit)}</> : null}
                </p>
                {limit > 0 && (
                  <div className="win-inset h-[18px] mt-2 bg-white relative overflow-hidden">
                    <div className="h-full bg-[var(--win-accent)]" style={{ width: `${Math.min(100, (usage / limit) * 100)}%` }} />
                  </div>
                )}
              </>
            ) : (
              <p>Conecte no Explorer nesta mesma aba para ver a cota real. A sessão não atravessa outra aba nem fica salva depois que você fecha o site.</p>
            )}
          </div>

          <div className="flex gap-2">
            <a href="/explorer" className="win-outset px-4 py-1 no-underline text-black">Abrir Explorer</a>
            <a href="/admin" className="win-outset px-4 py-1 no-underline text-black">Admin</a>
          </div>
          <PixDonate compact />
        </div>
      </div>
    </main>
  )
}

function Bar({ label, color, value, max }: { label: string, color: string, value: number, max: number }) {
  const pct = max ? Math.max(2, Math.round((value / max) * 100)) : 0
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-0.5">
        <span>{label}</span>
        <span>{formatBytes(value)}</span>
      </div>
      <div className="win-inset h-[16px] bg-white overflow-hidden">
        <div className="h-full" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
      </div>
    </div>
  )
}
