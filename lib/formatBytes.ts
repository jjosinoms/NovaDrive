export function formatBytes(n: number) {
  if (!Number.isFinite(n) || n < 0) return '-'
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

export function savingsLabel(original: number, output: number) {
  const saved = original - output
  if (saved <= 0 || original <= 0) return 'sem redução'
  const pct = Math.round((saved / original) * 100)
  return `${formatBytes(original)} → ${formatBytes(output)} (−${formatBytes(saved)}, ${pct}%)`
}
