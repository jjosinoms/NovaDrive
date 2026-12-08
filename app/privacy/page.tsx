import { APP_NAME } from '../../lib/product'

export const metadata = { title: `Privacidade - ${APP_NAME}` }

export default function PrivacyPage() {
  return (
    <main className="site-shell min-h-screen p-6 md:p-10 flex justify-center">
      <article className="site-panel w-full max-w-[720px] p-6 md:p-8 text-[15px] leading-relaxed">
        <div className="flex items-center gap-3 mb-5">
          <img src="/logo.png" alt={`${APP_NAME} logo`} width={48} height={48} className="rounded-xl bg-white" />
          <h1 className="text-[26px] font-semibold leading-tight">Política de privacidade</h1>
        </div>
        <p className="mb-3 text-white/80">
          O {APP_NAME} é um explorador visual do Google Drive com interface moderna. O acesso aos seus arquivos só acontece depois que você clica em Conectar e autoriza no Google.
        </p>
        <p className="mb-3 text-white/80">
          Pedimos permissão para ver e gerenciar arquivos do seu Google Drive (listar, abrir, enviar, criar pastas, criar documentos e planilhas, importar arquivos já existentes, renomear e mover para a lixeira), além do seu e-mail para mostrar quem está conectado.
        </p>
        <p className="mb-3 text-white/80">
          O acesso ao Drive fica só nesta aba do navegador (não usamos localStorage para o token).
          Fechar o site encerra a sessão. As chamadas vão direto para a API do Google. Não enviamos
          o conteúdo do seu Drive para um servidor nosso.
        </p>
        <p className="mb-3 text-white/80">
          Você pode revogar o acesso a qualquer momento em Conectar → Desconectar, e também em https://myaccount.google.com/permissions
        </p>
        <p className="mb-6 text-white/80">
          Contato: use o e-mail de suporte cadastrado na tela de consentimento OAuth deste projeto no Google Cloud.
        </p>
        <p className="text-sm text-white/60">
          <a className="underline" href="/">Home</a> · <a className="underline" href="/terms">Terms of Service</a> · <a className="underline" href="/explorer">Abrir app</a>
        </p>
      </article>
    </main>
  )
}
