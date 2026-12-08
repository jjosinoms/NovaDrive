import Script from 'next/script'
import { Inter } from 'next/font/google'
import './globals.css'
import { APP_DESCRIPTION, APP_NAME } from '../lib/product'

const inter = Inter({ subsets: ['latin'], display: 'swap' })

export const viewport = { themeColor: '#14b887' }

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  manifest: '/manifest.json',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.className}>
      <body>
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
        <div className="de-root">{children}</div>
      </body>
    </html>
  )
}
