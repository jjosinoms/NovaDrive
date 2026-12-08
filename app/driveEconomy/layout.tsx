import type { ReactNode } from 'react'
import { APP_DESCRIPTION, APP_NAME } from '../../drive-economy/lib/product'
import './economy.css'

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
}

export default function DriveEconomyLayout({ children }: { children: ReactNode }) {
  return <div className="de-root">{children}</div>
}
