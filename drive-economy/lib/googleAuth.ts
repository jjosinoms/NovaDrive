export const DRIVE_SCOPES =
  'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email'

type TokenClient = { requestAccessToken: (opts?: { prompt?: string }) => void }

function gis() {
  if (typeof window === 'undefined') return undefined
  return (window as any).google?.accounts?.oauth2 as
    | { initTokenClient: (cfg: Record<string, unknown>) => TokenClient }
    | undefined
}

export function googleAuthHelp(error?: string) {
  const blocked = /access_denied|access blocked|authorization error|403/i.test(error || '')
  if (blocked) {
    return (
      'O Google bloqueou o login: o app ainda está em Testing. ' +
      'Adicione o e-mail em Público-alvo > Usuários de teste, ou publique o app.'
    )
  }
  return `Erro do Google: ${error || 'desconhecido'}. Confira as origens JavaScript autorizadas.`
}

export function waitForGoogle(timeoutMs = 10000): Promise<boolean> {
  return new Promise(resolve => {
    if (gis()) {
      resolve(true)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => {
      if (gis()) {
        window.clearInterval(timer)
        resolve(true)
      } else if (Date.now() - started > timeoutMs) {
        window.clearInterval(timer)
        resolve(false)
      }
    }, 50)
  })
}

export function initGoogleTokenClient(cfg: Record<string, unknown>): TokenClient {
  const api = gis()
  if (!api) throw new Error('Google Identity Services não carregou')
  return api.initTokenClient(cfg)
}
