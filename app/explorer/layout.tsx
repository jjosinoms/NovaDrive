import { APP_DESCRIPTION_EN, APP_NAME } from '../../lib/product'

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION_EN
}

export default function ExplorerLayout({ children }: { children: React.ReactNode }) {
  return children
}
