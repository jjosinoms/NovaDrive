'use client'

import { useEffect, useRef, useState } from 'react'
import { useBrand } from '../BrandProvider'
import { DEFAULT_BRAND, brandToTenantJson, type BrandTheme } from '../../lib/brand'

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo'))
    reader.readAsDataURL(file)
  })
}

export default function AdminPage() {
  const { brand, setBrand, resetBrand } = useBrand()
  const [draft, setDraft] = useState<BrandTheme>(brand)
  const [msg, setMsg] = useState('')
  const importRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setDraft(brand) }, [brand])

  const patch = (partial: Partial<BrandTheme>) => setDraft(prev => ({ ...prev, ...partial }))

  const save = () => {
    setBrand(draft)
    setMsg('Marca salva neste navegador (localStorage). Exporte o JSON para publicar em /tenant.json no deploy.')
  }

  const exportJson = () => {
    const blob = new Blob([brandToTenantJson(draft)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'tenant.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const onImport = async (file: File) => {
    const text = await file.text()
    const parsed = JSON.parse(text) as Partial<BrandTheme>
    setDraft({ ...DEFAULT_BRAND, ...parsed })
    setMsg('JSON importado. Clique em Salvar para aplicar.')
  }

  const onAsset = async (file: File | undefined, key: 'logo' | 'favicon' | 'wallpaper') => {
    if (!file) return
    const data = await readAsDataUrl(file)
    patch({ [key]: data })
  }

  return (
    <main className="site-shell min-h-screen p-4 md:p-8 flex justify-center">
      <div className="w-full max-w-[820px] xp-window">
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-bold">
          <span>Painel Admin Whitelabel</span>
          <a href="/explorer" className="xp-caption xp-caption-close no-underline">×</a>
        </div>
        <div className="p-4 text-[13px] text-black space-y-3">
          <p>
            Troque nome, logo, favicon, cor da barra de título e papel de parede.
            A configuração fica no <b>localStorage</b> deste browser. Para um tenant no deploy, salve o JSON como <code>public/tenant.json</code>.
          </p>

          <div className="grid md:grid-cols-2 gap-3">
            <label className="block">
              Nome da marca
              <input value={draft.company} onChange={e => patch({ company: e.target.value })} className="win-inset w-full px-2 py-1 mt-1" />
            </label>
            <label className="block">
              Logo URL
              <input value={draft.logo} onChange={e => patch({ logo: e.target.value })} className="win-inset w-full px-2 py-1 mt-1" />
              <input type="file" accept="image/*" className="mt-1 text-[11px]" onChange={e => onAsset(e.target.files?.[0], 'logo')} />
            </label>
            <label className="block">
              Favicon URL
              <input value={draft.favicon} onChange={e => patch({ favicon: e.target.value })} className="win-inset w-full px-2 py-1 mt-1" />
              <input type="file" accept="image/*" className="mt-1 text-[11px]" onChange={e => onAsset(e.target.files?.[0], 'favicon')} />
            </label>
            <label className="block">
              Papel de parede (URL ou arquivo)
              <input value={draft.wallpaper} onChange={e => patch({ wallpaper: e.target.value })} placeholder="https://... ou vazio" className="win-inset w-full px-2 py-1 mt-1" />
              <input type="file" accept="image/*" className="mt-1 text-[11px]" onChange={e => onAsset(e.target.files?.[0], 'wallpaper')} />
            </label>
            <label className="block">
              Cor da title bar (início)
              <input type="color" value={draft.titleStart} onChange={e => patch({ titleStart: e.target.value })} className="w-full h-[32px] mt-1" />
            </label>
            <label className="block">
              Cor da title bar (fim)
              <input type="color" value={draft.titleEnd} onChange={e => patch({ titleEnd: e.target.value })} className="w-full h-[32px] mt-1" />
            </label>
            <label className="block">
              Cor do desktop
              <input type="color" value={draft.desktop} onChange={e => patch({ desktop: e.target.value })} className="w-full h-[32px] mt-1" />
            </label>
          </div>

          <div className="win-inset bg-white p-3">
            <div className="text-[11px] mb-1">Prévia</div>
            <div className="win-outset">
              <div className="h-[24px] flex items-center gap-2 px-2 text-white text-[12px] font-bold" style={{ background: `linear-gradient(90deg, ${draft.titleStart}, ${draft.titleEnd})` }}>
                <img src={draft.logo || '/logo.png'} alt="" className="h-[14px] w-[14px]" />
                {draft.company}
              </div>
              <div className="h-[72px]" style={{ backgroundColor: draft.desktop, backgroundImage: draft.wallpaper ? `url(${draft.wallpaper})` : undefined, backgroundSize: 'cover' }} />
            </div>
          </div>

          {msg && <div className="win-inset bg-white p-2 text-[12px]">{msg}</div>}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} className="win-outset px-4 py-1">💾 Salvar</button>
            <button type="button" onClick={exportJson} className="win-outset px-4 py-1">⬇ Exportar tenant.json</button>
            <button type="button" onClick={() => importRef.current?.click()} className="win-outset px-4 py-1">⬆ Importar JSON</button>
            <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={e => e.target.files?.[0] && onImport(e.target.files[0])} />
            <button type="button" onClick={() => { resetBrand(); setDraft(DEFAULT_BRAND); setMsg('Restaurado o visual moderno padrão.') }} className="win-outset px-4 py-1">Restaurar padrão</button>
            <a href="/explorer" className="win-outset px-4 py-1 no-underline text-black">Voltar ao Explorer</a>
          </div>
        </div>
      </div>
    </main>
  )
}
