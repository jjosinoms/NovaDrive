'use client'

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { displayAppName } from '../lib/product'
import {
  applyBrandToDocument,
  BRAND_STORAGE_KEY,
  DEFAULT_BRAND,
  loadBrandFromStorage,
  saveBrandToStorage,
  type BrandTheme,
} from '../lib/brand'

type BrandContextValue = {
  brand: BrandTheme
  setBrand: (next: BrandTheme) => void
  resetBrand: () => void
}

const BrandContext = createContext<BrandContextValue>({
  brand: DEFAULT_BRAND,
  setBrand: () => {},
  resetBrand: () => {},
})

export function useBrand() {
  return useContext(BrandContext)
}

export default function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrandState] = useState<BrandTheme>(DEFAULT_BRAND)

  useEffect(() => {
    let cancelled = false
    const stored = loadBrandFromStorage()
    if (stored) {
      setBrandState(stored)
      applyBrandToDocument(stored)
    }
    Promise.all([
      fetch('/tenant.json').then(r => r.ok ? r.json() as Promise<Partial<BrandTheme>> : null).catch(() => null),
      fetch('/api/config').then(r => r.ok ? r.json() as Promise<{ company?: string }> : null).catch(() => null),
    ]).then(([tenant, cfg]) => {
      if (cancelled) return
      const storedNow = loadBrandFromStorage()
      if (storedNow) {
        setBrandState(storedNow)
        applyBrandToDocument(storedNow)
        return
      }
      const next: BrandTheme = {
        ...DEFAULT_BRAND,
        ...(tenant || {}),
        company: displayAppName(tenant?.company || cfg?.company || DEFAULT_BRAND.company),
      }
      setBrandState(next)
      applyBrandToDocument(next)
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    applyBrandToDocument(brand)
  }, [brand])

  const value = useMemo<BrandContextValue>(() => ({
    brand,
    setBrand: (next) => {
      const clean = { ...next, company: displayAppName(next.company) }
      setBrandState(clean)
      saveBrandToStorage(clean)
      applyBrandToDocument(clean)
    },
    resetBrand: () => {
      localStorage.removeItem(BRAND_STORAGE_KEY)
      localStorage.removeItem('drivexp_company')
      localStorage.removeItem('drivexp_logo')
      setBrandState(DEFAULT_BRAND)
      applyBrandToDocument(DEFAULT_BRAND)
    },
  }), [brand])

  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>
}
