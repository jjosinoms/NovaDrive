import BrandIntro from './BrandIntro'
import { APP_DESCRIPTION_PT, APP_NAME } from '../lib/product'

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION_PT
}

export default function HomePage() {
  return (
    <main className="site-shell min-h-screen p-6 md:p-10 flex items-start justify-center">
      <BrandIntro />
    </main>
  )
}
