'use client'

import dynamic from 'next/dynamic'
import { loader } from '@monaco-editor/react'
import { monacoBaseOptions, setupMonaco } from '../../lib/monacoSetup'

loader.config({ paths: { vs: '/monaco/vs' } })

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

type Props = {
  value: string
  language: string
  path?: string
  height?: string
  readOnly?: boolean
  wordWrap?: 'on' | 'off'
  fontSize?: number
  minimap?: boolean
  extraOptions?: Record<string, unknown>
  onMount?: (editor: { getAction: (id: string) => { run: () => Promise<void> } | null, focus?: () => void }) => void
  onChange?: (value: string) => void
}

export function MonacoField({
  value,
  language,
  path,
  height = '100%',
  readOnly,
  wordWrap = 'on',
  fontSize = 13,
  minimap = true,
  extraOptions,
  onMount,
  onChange,
}: Props) {
  return (
    <Editor
      height={height}
      language={language}
      value={value}
      theme="vs-dark"
      path={path}
      beforeMount={setupMonaco}
      loading={<div className="h-full p-3 text-[12px] bg-[#1e1e1e] text-[#ccc]">Carregando editor...</div>}
      options={{
        ...monacoBaseOptions,
        readOnly: Boolean(readOnly),
        wordWrap,
        fontSize,
        minimap: { enabled: minimap },
        ...(extraOptions || {}),
      }}
      onMount={editor => onMount?.(editor)}
      onChange={v => onChange?.(v || '')}
    />
  )
}
