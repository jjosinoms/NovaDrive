/** Where a keydown landed — used so Explorer shortcuts do not steal editor keys. */

function asElement(target: EventTarget | null): HTMLElement | null {
  if (target instanceof HTMLElement) return target
  if (target instanceof Node) return target.parentElement
  return null
}

function isNonTextInput(el: HTMLElement): boolean {
  if (!(el instanceof HTMLInputElement)) return false
  return /^(button|submit|reset|checkbox|radio|file|color|range|hidden)$/i.test(el.type)
}

export function typingElement(target: EventTarget | null): HTMLElement | null {
  const el = asElement(target)
  if (!el) return null
  const field = el.closest('input, textarea, select') as HTMLElement | null
  if (field && !isNonTextInput(field)) return field
  if (el.isContentEditable) return el
  const editable = el.closest('[contenteditable="true"]') as HTMLElement | null
  if (editable) return editable
  const monaco = el.closest('.monaco-editor') as HTMLElement | null
  if (monaco) return monaco
  return null
}

export function isInsideAppWindow(target: EventTarget | null): boolean {
  const el = asElement(target)
  return Boolean(el?.closest('.nv-float, .nv-overlay, [role="dialog"]'))
}

export function eventInside(root: HTMLElement | null | undefined, target: EventTarget | null): boolean {
  if (!root) return false
  const node = target instanceof Node ? target : null
  return Boolean(node && root.contains(node))
}

/** Explorer Del/Backspace/Ctrl+A must not run while typing in a document, sheet, VS Code or dialog. */
export function shouldIgnoreExplorerShortcut(e: KeyboardEvent): boolean {
  if (typingElement(e.target)) return true
  if (isInsideAppWindow(e.target)) return true
  return false
}
