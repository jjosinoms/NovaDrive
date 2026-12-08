'use client'
import { useBrand } from './BrandProvider'
import { APP_NAME, APP_TAGLINE } from '../lib/product'
import { SystemCatalog } from './SystemCatalog'

export default function BrandIntro() {
  const { brand } = useBrand()
  const name = brand.company || APP_NAME
  return (
    <div className="w-full max-w-[1180px] text-white">
      <div className="flex items-center justify-between gap-3 mb-10">
        <div className="flex items-center gap-3 min-w-0">
          <img src={brand.logo || '/logo.png'} alt="" width={40} height={40} className="rounded-xl bg-white/90 object-cover h-10 w-10" />
          <div className="min-w-0">
            <div className="font-semibold truncate">{name}</div>
            <div className="text-xs text-white/70">{APP_TAGLINE}</div>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-sm text-white/75">
          <a href="/privacy" className="hover:text-white">Privacidade</a>
          <a href="/explorer" className="btn-accent !py-2 !px-4 text-sm">Abrir Drive</a>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 items-center">
        <div>
          <span className="hero-kicker">{APP_NAME} · Google Drive</span>
          <h1 className="mt-5 text-[40px] sm:text-[52px] leading-[1.05] font-semibold tracking-tight">
            Seu Google Drive, com cara de agora.
          </h1>
          <p className="mt-4 text-[16px] sm:text-[18px] leading-relaxed text-white/78 max-w-[540px]">
            Conecte a conta Google e gerencie pastas, docs, código e uploads numa interface clara.
            No computador, vários arquivos abrem em janelas distintas; no celular, um toque basta.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href="/explorer" className="btn-accent text-[15px]">Conectar ao Meu Drive</a>
          </div>
          <p className="mt-4 text-xs text-white/55">
            O login usa o Google OAuth deste site na Vercel. Você só autoriza a conta e pronto.
          </p>
        </div>

        <div className="hero-mock" aria-hidden="true">
          <div className="h-11 flex items-center gap-3 px-3 border-b border-[#d5deea] bg-white">
            <span className="h-3 w-3 rounded-full bg-[#4f8cff]" />
            <div className="text-[12px] font-semibold text-[#172033]">{APP_NAME}</div>
            <div className="flex-1 h-7 rounded-lg bg-[#f4f6fb] text-[11px] text-[#5b6b82] px-3 flex items-center">Buscar no Drive...</div>
            <div className="h-7 px-3 rounded-lg bg-[#4f8cff] text-white text-[11px] grid place-items-center">Conectar</div>
          </div>
          <div className="grid grid-cols-[120px_1fr] min-h-[260px]">
            <div className="bg-[#eef2f8] p-3 text-[11px] space-y-2 border-r border-[#d5deea]">
              <div className="font-semibold text-[#5b6b82]">Locais</div>
              <div className="rounded-lg bg-white px-2 py-1.5">Meu Drive</div>
              <div className="px-2 py-1.5 text-[#5b6b82]">Favoritos</div>
              <div className="px-2 py-1.5 text-[#5b6b82]">Recentes</div>
              <div className="px-2 py-1.5 text-[#5b6b82]">Lixeira</div>
            </div>
            <div className="p-4 grid grid-cols-3 gap-3 content-start bg-white">
              {['Projetos', 'Fotos', 'Docs', 'Planilhas', 'Código', 'Backup'].map((label, i) => (
                <div key={label} className={`rounded-xl p-3 text-center ${i === 0 ? 'bg-[#d9e7ff]' : 'bg-[#f4f6fb]'}`}>
                  <div className="mx-auto mb-2 h-8 w-10 rounded-md bg-[#7aa3ff]" />
                  <div className="text-[11px] truncate text-[#172033]">{label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="h-8 bg-[#eef2f8] text-[11px] text-[#5b6b82] flex items-center px-3">6 objetos · Google Drive</div>
        </div>
      </div>

      <SystemCatalog tone="home" />

      <p className="mt-10 text-xs text-white/50">
        <a href="/privacy" className="underline">Privacidade</a>
        {' · '}
        <a href="/terms" className="underline">Termos</a>
        {' · '}
        <a href="/admin" className="underline">Admin</a>
      </p>
    </div>
  )
}
