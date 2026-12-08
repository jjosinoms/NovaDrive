import Script from 'next/script'
import { Inter } from 'next/font/google'
import './globals.css'
import BrandProvider from './BrandProvider'
import ThemeProvider from './ThemeProvider'
import PwaRegister from './PwaRegister'
import { APP_DESCRIPTION_PT, APP_NAME } from '../lib/product'

const inter = Inter({ subsets: ['latin'], display: 'swap' })

const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
  '5J59MkVLBxdVSfXbyylLJIcuw3gUgjEYYm1qmRDVhxI'

export const viewport = {
  themeColor: '#4f8cff',
}

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION_PT,
  verification: { google: googleVerification },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: 'default' as const,
  },
  icons: {
    icon: '/logo.png',
    apple: '/logo.png'
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.className}>
      <body>
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
        <BrandProvider>
          <ThemeProvider>
            <PwaRegister />
            {children}
          </ThemeProvider>
        </BrandProvider>
      </body>
    </html>
  )
}
