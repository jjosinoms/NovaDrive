// Sanity-check the naming/category rules with the same fixtures as the demo Caixa.
function fold(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

const LABELS = [
  ['Conta_Luz', ['luz', 'energia', 'enel']],
  ['Pix', ['pix']],
  ['RG', ['rg', 'identidade']],
  ['CPF', ['cpf']],
  ['Residencia', ['residencia', 'endereco']],
]

function labelOf(name) {
  const n = fold(name)
  const hit = LABELS.find(([, words]) => words.some(w => n.includes(w)))
  return hit ? hit[0] : null
}

const cases = [
  ['comprovante_luz_enel.pdf', '2026-08-10', '2026-08-10_Conta_Luz.pdf'],
  ['comprovante_pix_mercado_R$85.90.pdf', '2026-08-18', '2026-08-18_Pix.pdf'],
  ['CPF.pdf', '2026-03-02', '2026-03-02_CPF.pdf'],
  ['foto RG.pdf', '2026-03-02', '2026-03-02_RG.pdf'],
  ['comprovante_residencia.pdf', '2026-04-15', '2026-04-15_Residencia.pdf'],
]

let failed = 0
for (const [name, date, want] of cases) {
  const label = labelOf(name)
  const ext = name.slice(name.lastIndexOf('.'))
  const got = date && label ? `${date}_${label}${ext}` : name
  if (got !== want) {
    console.error('FAIL', name, '=>', got, 'wanted', want)
    failed += 1
  }
}
if (failed) process.exit(1)
console.log('magic name rules ok', cases.length)