'use client'

export default function GeminiStandby() {
  return (
    <section className="space-standby gemini-standby" aria-labelledby="gemini-standby-title">
      <div className="space-standby-glow" aria-hidden="true" />
      <div className="relative grid lg:grid-cols-[1.15fr_0.85fr] gap-6 items-center">
        <div>
          <span className="space-standby-kicker">
            <span className="space-standby-dot" aria-hidden="true" />
            Em espera · clica em IA e pergunta
          </span>
          <h2 id="gemini-standby-title" className="mt-3 text-[26px] sm:text-[32px] font-semibold leading-tight tracking-tight">
            Gemini no NovaDrive
          </h2>
          <p className="mt-3 text-[15px] sm:text-[16px] leading-relaxed text-white/78 max-w-[540px]">
            Abre o modo IA e pergunta, como no Google — sem colar chave. Os arquivos do Drive entram no contexto.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2 text-[12px] text-white/80">
            <li className="space-chip">Gemini 2.5</li>
            <li className="space-chip">Pesquisa Google</li>
            <li className="space-chip">Clica e pergunta</li>
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a href="/explorer?gemini=1" className="btn-accent text-[15px]">
              Abrir o assistente
            </a>
            <span className="text-[12px] text-white/55">Abre no explorador, com o arquivo em contexto.</span>
          </div>
        </div>

        <div className="space-gauge gemini-chat-mock" aria-hidden="true">
          <div className="flex items-center gap-2 text-[12px] text-white/70 mb-3">
            <span className="gemini-spark">✦</span>
            <span>Gemini</span>
            <span className="ml-auto text-violet-200">em espera</span>
          </div>
          <div className="gemini-bubble gemini-bubble-user">Resuma o documento da reunião</div>
          <div className="gemini-bubble">Três pontos: revisar atalhos do editor, melhorar o compartilhamento e avaliar o Gemini no explorador.</div>
          <div className="gemini-bubble gemini-bubble-user">Tem prazo nisso?</div>
          <div className="mt-3 h-9 rounded-lg bg-white/10 border border-white/10 px-3 flex items-center text-[12px] text-white/45">
            Pergunte sobre estes arquivos...
          </div>
        </div>
      </div>
    </section>
  )
}
