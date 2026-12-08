import { SYSTEM_CATALOG, SYSTEM_LIMITS } from '../lib/systemCatalog'

type Props = {
  tone?: 'home' | 'window'
}

export function SystemCatalog({ tone = 'home' }: Props) {
  const home = tone === 'home'
  return (
    <div className={home ? 'catalog' : 'space-y-4'}>
      {home && (
        <div className="mb-6">
          <p className="hero-kicker">Lista do sistema</p>
          <h2 className="mt-3 text-[28px] sm:text-[34px] font-semibold tracking-tight">Tudo o que o NovaDrive faz</h2>
          <p className="mt-2 text-white/70 max-w-[640px] leading-relaxed">
            Uma lista só, do que está no ar hoje. Sem IA. Sem prometer o que o Drive não consegue.
          </p>
        </div>
      )}
      <div className={home ? 'catalog-grid' : 'space-y-4'}>
        {SYSTEM_CATALOG.map(section => (
          <section key={section.title} className={home ? 'catalog-card' : 'win-inset p-3'}>
            <h3 className={home ? 'text-[15px] font-semibold mb-3' : 'text-[14px] font-semibold mb-2'}>
              {section.title}
            </h3>
            <ul className={home ? 'space-y-2.5' : 'space-y-2 text-[13px]'}>
              {section.items.map(item => (
                <li key={item.name} className={home ? 'text-[14px] leading-relaxed' : 'leading-snug'}>
                  <span className={home ? 'font-medium text-white' : 'font-semibold'}>{item.name}</span>
                  <span className={home ? 'text-white/45' : ''}> — </span>
                  <span className={home ? 'text-white/70' : 'text-[var(--nv-muted)]'}>{item.does}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className={home ? 'catalog-limits mt-6' : 'win-inset p-3'}>
        <h3 className={home ? 'text-[15px] font-semibold mb-2' : 'text-[14px] font-semibold mb-2'}>
          O que isto não faz
        </h3>
        <ul className={home ? 'space-y-1.5 text-[14px] text-white/70' : 'space-y-1.5 text-[13px] text-[var(--nv-muted)]'}>
          {SYSTEM_LIMITS.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
