import { APP_NAME, dePath } from '../../lib/product'

export const metadata = { title: `Termos — ${APP_NAME}` }

export default function TermsPage() {
  return (
    <main className="max-w-2xl mx-auto px-5 py-10 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold mb-4">Termos de uso</h1>
      <p className="text-[var(--muted)] mb-3">
        O {APP_NAME} é um economizador do Google Drive. Ele comprime fotos e vídeos no seu navegador e pode enviar o original para a lixeira do Drive. Nada é apagado de forma permanente pelo app.
      </p>
      <p className="text-[var(--muted)] mb-3">
        Você é responsável por conferir o resultado antes de esvaziar a lixeira do Google. A estimativa de economia é aproximada até a compressão real.
      </p>
      <p className="text-[var(--muted)] mb-6">
        Planos pagos (Limpeza Única e PRO) serão cobrados via PIX, Stripe ou Mercado Pago quando configurados.
      </p>
      <a className="underline" href={dePath('/')}>Home</a>
    </main>
  )
}
