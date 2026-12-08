import type { Monaco } from '@monaco-editor/react'

let configured = false

export function setupMonaco(monacoApi: Monaco) {
  if (configured) return
  configured = true
  const monaco = monacoApi as Monaco & {
    typescript?: {
      javascriptDefaults: LangDefaults
      typescriptDefaults: LangDefaults
      ScriptTarget: { ES2020: number }
      ModuleKind: { ESNext: number }
      ModuleResolutionKind: { NodeJs: number }
      JsxEmit: { React: number }
    }
    languages: Monaco['languages'] & {
      typescript?: {
        javascriptDefaults: LangDefaults
        typescriptDefaults: LangDefaults
        ScriptTarget: { Latest: number, ES2020: number }
        ModuleKind: { ESNext: number }
        ModuleResolutionKind: { NodeJs: number }
        JsxEmit: { React: number }
      }
    }
  }
  const tsNs = monaco.typescript || monaco.languages.typescript
  if (!tsNs?.javascriptDefaults) return
  const compiler = {
    target: tsNs.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    module: tsNs.ModuleKind.ESNext,
    moduleResolution: tsNs.ModuleResolutionKind.NodeJs,
    noEmit: true,
    lib: ['es2020'],
    allowJs: true,
  }
  tsNs.javascriptDefaults.setCompilerOptions(compiler)
  tsNs.typescriptDefaults.setCompilerOptions({ ...compiler, jsx: tsNs.JsxEmit.React })
  const diag = {
    noSemanticValidation: true,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: true,
  }
  tsNs.javascriptDefaults.setDiagnosticsOptions(diag)
  tsNs.typescriptDefaults.setDiagnosticsOptions(diag)
}

type LangDefaults = {
  setCompilerOptions: (opts: object) => void
  setDiagnosticsOptions: (opts: object) => void
}

export const monacoBaseOptions = {
  fontFamily: 'Consolas, "Courier New", monospace',
  fontSize: 13,
  automaticLayout: true,
  scrollBeyondLastLine: false,
  tabSize: 2,
  fixedOverflowWidgets: true,
  minimap: { enabled: true },
  quickSuggestions: { other: true, comments: false, strings: false },
  suggestOnTriggerCharacters: true,
  wordBasedSuggestions: 'off' as const,
  snippetSuggestions: 'inline' as const,
}
