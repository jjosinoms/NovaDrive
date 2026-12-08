'use client'

import { useState } from 'react'
import { useBrand } from '../BrandProvider'
import { useTheme } from '../ThemeProvider'
import { DEFAULT_BRAND } from '../../lib/brand'

type Props = { onClose: () => void }

export function AppearanceDialog({ onClose }: Props) {
  const { brand, setBrand, resetBrand } = useBrand()
  const { theme, setTheme } = useTheme()
  const [desktop, setDesktop] = useState(brand.desktop)
  const [titleStart, setTitleStart] = useState(brand.titleStart)
  const [wallpaper, setWallpaper] = useState(brand.wallpaper)

  const apply = () => {
    setBrand({ ...brand, desktop, titleStart, titleEnd: titleStart, wallpaper })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[110] bg-black/40 flex items-end md:items-center justify-center p-3" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-[420px] xp-window text-[var(--nv-ink)]" onClick={e => e.stopPropagation()}>
        <div className="win-title flex items-center justify-between px-3 text-[13px] font-semibold">
          <span>Aparência</span>
          <button type="button" onClick={onClose} className="xp-caption xp-caption-close" aria-label="Fechar">×</button>
        </div>
        <div className="p-4 text-[14px] space-y-3">
          <div className="flex gap-2">
            <button type="button" className={`flex-1 nv-btn win-outset ${theme === 'light' ? 'file-selected' : ''}`} onClick={() => setTheme('light')}>Claro</button>
            <button type="button" className={`flex-1 nv-btn win-outset ${theme === 'dark' ? 'file-selected' : ''}`} onClick={() => setTheme('dark')}>Escuro</button>
          </div>
          <label className="flex items-center justify-between gap-2">
            Cor de destaque
            <input type="color" value={titleStart} onChange={e => setTitleStart(e.target.value)} aria-label="Cor de destaque" />
          </label>
          <label className="block text-[13px] text-[var(--nv-muted)]">
            Papel de parede (opcional)
            <input value={wallpaper} onChange={e => setWallpaper(e.target.value)} className="win-inset w-full px-3 py-2 mt-1" placeholder="https://..." />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="win-outset nv-btn px-3" onClick={() => { resetBrand(); setDesktop(DEFAULT_BRAND.desktop); setTitleStart(DEFAULT_BRAND.titleStart); setWallpaper(''); setTheme('light') }}>Padrão</button>
            <button type="button" className="win-outset nv-btn px-3" onClick={onClose}>Cancelar</button>
            <button type="button" className="btn-accent !py-2" onClick={apply}>OK</button>
          </div>
        </div>
      </div>
    </div>
  )
}
