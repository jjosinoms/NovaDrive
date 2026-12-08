import Link from 'next/link'
import { APP_BASE, APP_NAME, APP_TAGLINE, dePath } from '../lib/product'
import { PLANS } from '../lib/plans'

export default function HomePage() {
  return (
    <main className="max-w-5xl mx-auto px-5 py-10">
      <header className="flex items-center justify-between gap-3 mb-14">
        <div>
          <div className="font-semibold">{APP_NAME}</div>
          <div className="text-xs text-[var(--muted)]">{APP_TAGLINE}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={dePath('/dashboard')} className="btn btn-primary">Ver quanto posso economizar</Link>
          {APP_BASE && <Link href="/explorer" className="btn btn-ghost">Abrir Explorador</Link>}
        </div>
      </header>

      <section className="max-w-3xl">
        <p className="text-[var(--accent)] text-sm font-semibold mb-3">Não apaga. Comprime.</p>
        <h1 className="text-4xl sm:text-5xl font-semibold leading-tight">
          Seu Google Drive lotado? Economize 70% sem apagar nada.
        </h1>
        <p className="mt-5 text-lg text-[var(--muted)] max-w-2xl">
          Transforme fotos em AVIF ou WebP, vídeos em AV1 na mesma resolução e PDFs escaneados em pesquisáveis.
          Tudo no seu navegador, 100% privado.
          {APP_BASE ? ' Mesmo site e mesmo login Google do Explorador.' : ''}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href={dePath('/dashboard')} className="btn btn-primary">Ver quanto posso economizar — Grátis</Link>
          <a href="#precos" className="btn btn-ghost">Ver planos</a>
        </div>
      </section>

      <section className="grid sm:grid-cols-3 gap-4 mt-16">
        {[
          { t: 'Não é o Filerev', d: 'Não apagamos duplicado no automático. Original vai para a lixeira ou vira .backup.' },
          { t: 'Roda no navegador', d: 'A compressão acontece no seu computador. O arquivo não sobe para servidor nosso.' },
          { t: 'Dor de 15 GB', d: 'Quem não quer pagar Google One vê quanto libera em GB e em R$ por ano.' },
        ].map(item => (
          <article key={item.t} className="card p-5">
            <h2 className="font-semibold mb-2">{item.t}</h2>
            <p className="text-sm text-[var(--muted)] leading-relaxed">{item.d}</p>
          </article>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold mb-4">Para quem</h2>
        <ul className="text-[var(--muted)] space-y-2">
          <li>Agências, produtoras, fotógrafos e arquitetos com foto/vídeo pesado</li>
          <li>Empresas com NF e contrato escaneado em PDF</li>
          <li>Gmail lotado porque o Drive comeu os 15 GB grátis</li>
        </ul>
      </section>

      <section id="precos" className="mt-16">
        <h2 className="text-2xl font-semibold mb-6">Planos</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {PLANS.map(plan => (
            <article key={plan.id} className="card p-5 flex flex-col">
              <div className="text-sm text-[var(--accent)]">{plan.name}</div>
              <div className="text-2xl font-semibold mt-1">{plan.priceLabel}</div>
              <p className="text-sm text-[var(--muted)] mt-2 flex-1">{plan.blurb}</p>
              <ul className="mt-4 text-sm space-y-1">
                {plan.features.map(f => <li key={f}>· {f}</li>)}
              </ul>
              <Link href={dePath('/dashboard')} className="btn btn-primary mt-5">Começar</Link>
            </article>
          ))}
        </div>
        <p className="text-xs text-[var(--muted)] mt-4">
          100 GB do Google One custa cerca de R$ 9,99/mês. Se você libera 50 GB, já cabe o plano.
        </p>
      </section>

      <footer className="mt-16 text-xs text-[var(--muted)] flex gap-4">
        <Link href={dePath('/privacy')} className="underline">Privacidade</Link>
        <Link href={dePath('/terms')} className="underline">Termos</Link>
        <Link href={dePath('/dashboard')} className="underline">Abrir app</Link>
      </footer>
    </main>
  )
}
