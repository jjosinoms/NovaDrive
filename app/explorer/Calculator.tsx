'use client'

import { useState } from 'react'

const KEYS = [
  ['7', '8', '9', '/'],
  ['4', '5', '6', '*'],
  ['1', '2', '3', '-'],
  ['0', '.', '=', '+'],
]

export function Calculator() {
  const [display, setDisplay] = useState('0')
  const [acc, setAcc] = useState<number | null>(null)
  const [op, setOp] = useState<string | null>(null)
  const [fresh, setFresh] = useState(true)

  const apply = (nextOp: string) => {
    const n = parseFloat(display.replace(',', '.'))
    if (acc === null || op === null) {
      setAcc(n)
    } else {
      const a = acc
      const r = op === '+' ? a + n : op === '-' ? a - n : op === '*' ? a * n : n === 0 ? a : a / n
      setAcc(r)
      setDisplay(String(r))
    }
    setOp(nextOp === '=' ? null : nextOp)
    setFresh(true)
  }

  const press = (key: string) => {
    if (key === 'C') {
      setDisplay('0'); setAcc(null); setOp(null); setFresh(true)
      return
    }
    if ('+-*/='.includes(key)) {
      apply(key)
      return
    }
    if (key === '.' && display.includes('.')) return
    setDisplay(fresh || display === '0' && key !== '.' ? (key === '.' ? '0.' : key) : display + key)
    setFresh(false)
  }

  return (
    <div className="bg-[var(--win-face)] p-3 text-[13px] flex flex-col gap-2">
      <div className="win-inset bg-white px-2 py-1 text-right text-[20px] font-mono">{display}</div>
      <div className="grid grid-cols-4 gap-1">
        <button type="button" className="win-outset py-2.5 rounded-xl col-span-4" onClick={() => press('C')}>C</button>
        {KEYS.flat().map(k => (
          <button key={k} type="button" className="win-outset py-2.5 rounded-xl" onClick={() => press(k)}>{k}</button>
        ))}
      </div>
    </div>
  )
}
