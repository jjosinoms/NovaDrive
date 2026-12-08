import { APP_NAME } from '../../lib/product'

export const metadata = { title: `Terms of Service - ${APP_NAME}` }

export default function TermsPage() {
  return (
    <main className="site-shell min-h-screen p-6 md:p-10 flex justify-center">
      <article className="site-panel w-full max-w-[720px] p-6 md:p-8 text-[15px] leading-relaxed">
        <div className="flex items-center gap-3 mb-5">
          <img src="/logo.png" alt={`${APP_NAME} logo`} width={48} height={48} className="rounded-xl bg-white" />
          <h1 className="text-[26px] font-semibold leading-tight">Terms of Service</h1>
        </div>

        <p className="mb-3 text-white/80">
          These Terms of Service govern use of the {APP_NAME} web application.
          By using {APP_NAME} you agree to these terms.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">1. The service</h2>
        <p className="mb-3 text-white/80">
          {APP_NAME} is a Google Drive explorer with a modern desktop interface. It lets
          you connect your own Google account and then list, open, upload, create folders, create
          Google Docs and Sheets, import existing Drive documents, rename, and move your Drive files
          to trash. The app is provided as-is, for personal use of your own Google Drive.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">2. Google account and permissions</h2>
        <p className="mb-3 text-white/80">
          You must authorize {APP_NAME} in Google&apos;s consent screen. You can disconnect
          in the app or revoke access at https://myaccount.google.com/permissions at any time.
          You are responsible for the Google account you use and for the files you open, upload,
          rename, or delete.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">3. Your data</h2>
        <p className="mb-3 text-white/80">
          Drive files stay in your Google Drive. Access tokens stay in this browser tab only and are
          cleared when you close it. {APP_NAME} does not host your files on our servers. Details are
          in the <a className="underline" href="/privacy">{APP_NAME} privacy policy</a>.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">4. Acceptable use</h2>
        <p className="mb-3 text-white/80">
          Do not use {APP_NAME} to access Drive accounts you are not allowed to use, to
          break the law, or to violate Google&apos;s terms. We may stop offering the service at any
          time.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">5. Disclaimer</h2>
        <p className="mb-3 text-white/80">
          {APP_NAME} is provided without warranties. We are not liable for lost files,
          interrupted access, or Google API changes.           Google Drive is a product of Google LLC. {APP_NAME} is not affiliated with Google.
        </p>

        <h2 className="text-[16px] font-semibold mt-6 mb-2">6. Termos em português</h2>
        <p className="mb-3 text-white/80">
          Ao usar o {APP_NAME}, você concorda em conectar só a sua conta Google, usar o
          explorador para gerenciar o seu próprio Drive e poder revogar o acesso a qualquer momento.
          O serviço é oferecido no estado em que se encontra, sem garantia. A política de privacidade
          completa está em <a className="underline" href="/privacy">/privacy</a>.
        </p>

        <p className="mb-6 text-white/80">
          Contact: use the support email listed on the {APP_NAME} OAuth consent screen in
          Google Cloud.
        </p>
        <p className="text-sm text-white/60">
          <a className="underline" href="/">Home</a>
          {' · '}
          <a className="underline" href="/privacy">Privacy policy</a>
          {' · '}
          <a className="underline" href="/explorer">Open app</a>
        </p>
      </article>
    </main>
  )
}
