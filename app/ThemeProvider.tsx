'use client'

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyTheme, readTheme, saveTheme, type ColorTheme } from '../lib/theme'

type ThemeContextValue = {
  theme: ColorTheme
  setTheme: (theme: ColorTheme) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ColorTheme>('light')

  useEffect(() => {
    const next = readTheme()
    setThemeState(next)
    applyTheme(next)
  }, [])

  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    setTheme: (next) => {
      setThemeState(next)
      saveTheme(next)
    },
  }), [theme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
