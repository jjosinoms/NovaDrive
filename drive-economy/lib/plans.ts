export type PlanId = 'free' | 'once' | 'pro'

export type Plan = {
  id: PlanId
  name: string
  priceLabel: string
  blurb: string
  features: string[]
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Grátis',
    priceLabel: 'R$ 0',
    blurb: 'Analisa o Drive e mostra quanto dá para economizar.',
    features: ['Scan completo', 'Estimativa em GB e R$', 'Lista de fotos, vídeos e duplicados'],
  },
  {
    id: 'once',
    name: 'Limpeza Única',
    priceLabel: 'R$ 29,90',
    blurb: 'Comprime até 20 GB uma vez. Original vai para a lixeira.',
    features: ['Fotos → AVIF/WebP', 'Vídeos → AV1 (mesma resolução)', 'Backup na lixeira', 'Relatório em PDF'],
  },
  {
    id: 'pro',
    name: 'PRO',
    priceLabel: 'R$ 19,90/mês ou R$ 97/ano',
    blurb: 'Economia ilimitada + OCR + suporte.',
    features: ['Compressão ilimitada', 'OCR PT-BR ilimitado', 'Relatórios', 'Suporte'],
  },
]

const KEY = 'drive_economy_plan'
const ONCE_BYTES_KEY = 'drive_economy_once_used'

export function loadPlan(): PlanId {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'once' || v === 'pro') return v
  } catch {}
  return 'free'
}

export function savePlan(id: PlanId) {
  localStorage.setItem(KEY, id)
}

export function onceUsedBytes() {
  try { return Number(localStorage.getItem(ONCE_BYTES_KEY) || 0) } catch { return 0 }
}

export function addOnceUsedBytes(n: number) {
  localStorage.setItem(ONCE_BYTES_KEY, String(onceUsedBytes() + n))
}

export const ONCE_LIMIT_BYTES = 20 * 1024 * 1024 * 1024

export function canCompress(plan: PlanId, extraOriginalBytes: number) {
  if (plan === 'pro') return { ok: true as const }
  if (plan === 'once') {
    if (onceUsedBytes() + extraOriginalBytes > ONCE_LIMIT_BYTES) {
      return { ok: false as const, reason: 'O plano Limpeza Única cobre até 20 GB. Assine o PRO para continuar.' }
    }
    return { ok: true as const }
  }
  return { ok: false as const, reason: 'O plano grátis só analisa. Desbloqueie Limpeza Única ou PRO para comprimir.' }
}

export function canOcr(plan: PlanId) {
  return plan === 'pro'
}
