export const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest',
  'gemini-2.5-pro',
]

export const GEMINI_QUOTA_MSG =
  'O Gemini chegou ao limite gratuito. Espera um minuto e pergunta outra vez. ' +
  'O Pro esgota rápido; o NovaDrive passa sozinho para o Flash. ' +
  'Se continuar, vê a cota em https://ai.dev/rate-limit'

export function isGeminiQuotaError(status: number, message: string) {
  if (status === 429) return true
  return /quota|rate.?limit|resource.?exhausted|check your plan and billing/i.test(message || '')
}

export function isGeminiKeyError(status: number, message: string) {
  if (status === 401) return true
  return (status === 400 || status === 403) && /api.?key|invalid.*key|API_KEY_INVALID/i.test(message || '')
}

export const GEMINI_SYSTEM =
  'Você é o Gemini, o assistente de IA da Google, a trabalhar dentro do NovaDrive (explorador do Google Drive). ' +
  'Comporte-se como o Gemini em gemini.google.com: inteligente, completo, útil, com raciocínio claro. Não seja um bot curto de FAQ. ' +
  'Responda no idioma do utilizador (português por omissão). ' +
  'Pode explicar, raciocinar, escrever, planear, comparar, gerar texto, analisar dados e código. ' +
  'Quando houver arquivos em contexto, leia-os a fundo e use o conteúdo real. Cite o nome do arquivo. ' +
  'Se o texto extraído estiver incompleto, diga o que falta em vez de inventar. ' +
  'Não invente IDs do Drive, links de partilha ou permissões. ' +
  'Para factos atuais, notícias ou coisas que mudam, use a pesquisa Google quando estiver disponível. ' +
  'Seja honesto sobre incerteza. Prefira respostas úteis e bem estruturadas a respostas mínimas.'

export function geminiContents(opts: {
  question: string
  context: string
  history: { role: string, text: string }[]
}) {
  const contents: { role: string, parts: { text: string }[] }[] = []
  for (const turn of opts.history.slice(-24)) {
    const role = turn.role === 'model' ? 'model' : 'user'
    const text = String(turn.text || '').slice(0, 8000)
    if (text) contents.push({ role, parts: [{ text }] })
  }
  const question = opts.question
  const context = opts.context
  contents.push({
    role: 'user',
    parts: [{
      text: context
        ? `Arquivos do Google Drive em contexto (texto extraído pelo NovaDrive):\n${context}\n\nPergunta do utilizador:\n${question}`
        : question,
    }],
  })
  return contents
}

export function geminiPayload(opts: {
  contents: { role: string, parts: { text: string }[] }[]
  search: boolean
}) {
  const payload: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: GEMINI_SYSTEM }] },
    contents: opts.contents,
    generationConfig: {
      temperature: 1,
      topP: 0.95,
      maxOutputTokens: 8192,
    },
  }
  if (opts.search) {
    payload.tools = [{ googleSearch: {} }]
  }
  return payload
}

export function geminiDeltaText(json: unknown) {
  const parts = (json as { candidates?: { content?: { parts?: { text?: string }[] } }[] })?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return ''
  return parts.map(p => p.text || '').join('')
}

export async function* readSseJson(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
    const blocks = buf.split('\n\n')
    buf = blocks.pop() || ''
    for (const block of blocks) {
      const line = block.split('\n').find(l => l.startsWith('data:'))
      if (!line) continue
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') continue
      try {
        yield JSON.parse(data) as Record<string, unknown>
      } catch { /* ignore broken chunk */ }
    }
  }
}
