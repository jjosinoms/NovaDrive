import { NextResponse } from 'next/server'
import { APP_NAME } from '../../../lib/product'
import { normalizeGoogleClientId } from '../../../lib/googleClientId'

export const dynamic = 'force-dynamic'

export async function GET() {
  const clientId = normalizeGoogleClientId(
    process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '',
  )
  const company = (process.env.NEXT_PUBLIC_COMPANY_NAME || APP_NAME).trim()
  return NextResponse.json({ clientId, company })
}
