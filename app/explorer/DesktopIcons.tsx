'use client'

import { useState } from 'react'
import { XpIcon, type XpIconName } from './XpIcon'
import { isPhone } from '../../lib/xpShell'

export type DesktopPlace = 'root' | 'starred' | 'recent' | 'trash' | 'vscode' | 'dos'

const ICONS: { id: DesktopPlace, label: string, icon: XpIconName }[] = [
  { id: 'root', label: 'Meu Drive', icon: 'drive' },
  { id: 'starred', label: 'Favoritos', icon: 'starred' },
  { id: 'recent', label: 'Recentes', icon: 'recent' },
  { id: 'trash', label: 'Lixeira', icon: 'trash' },
  { id: 'vscode', label: 'Visual Studio Code', icon: 'vscode' },
  { id: 'dos', label: 'Prompt de comando', icon: 'dos' },
]

type Props = {
  onOpen: (place: DesktopPlace) => void
}

export function DesktopIcons({ onOpen }: Props) {
  const [picked, setPicked] = useState('')
  return (
    <div className="xp-desktop-icons">
      {ICONS.map(item => (
        <button
          key={item.id}
          type="button"
          className={`xp-desktop-icon${picked === item.id ? ' xp-desktop-icon-on' : ''}`}
          onClick={() => {
            if (isPhone()) onOpen(item.id)
            else setPicked(item.id)
          }}
          onDoubleClick={() => onOpen(item.id)}
          title={`Abrir ${item.label}`}
        >
          <XpIcon name={item.icon} size={48} />
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  )
}
