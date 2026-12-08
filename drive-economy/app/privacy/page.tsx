import { APP_NAME, dePath } from '../../lib/product'

export const metadata = { title: `Privacidade — ${APP_NAME}` }

export default function PrivacyPage() {
  return (
    <main className="max-w-2xl mx-auto px-5 py-10 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold mb-4">Privacidade</h1>
      <p className="text-[var(--muted)] mb-3">
        O {APP_NAME} compacta arquivos do seu Google Drive no navegador. O acesso só acontece depois que você clica em Conectar e autoriza no Google.
      </p>
      <p className="text-[var(--muted)] mb-3">
        Pedimos permissão para listar, baixar, enviar e mover arquivos para a lixeira. As chamadas vão direto para a API do Google. Não enviamos o conteúdo do Drive para um servidor nosso.
      </p>
      <p className="text-[var(--muted)] mb-3">
        O token fica nesta aba (sessionStorage). Fechar o site encerra a sessão. O log de economia fica só neste navegador até você ligar um banco (Supabase/Firebase).
      </p>
      <p className="text-[var(--muted)] mb-6">
        Revogue o acesso em https://myaccount.google.com/permissions
      </p>
      <a className="underline" href={dePath('/')}>Home</a>
    </main>
  )
}
