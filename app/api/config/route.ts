import { APP_NAME, displayAppName } from '../../../lib/product'
import { NextResponse } from 'next/server'
import { normalizeGoogleClientId } from '../../../lib/googleClientId'

export const dynamic = 'force-dynamic'

export async function GET() {
  const clientId = normalizeGoogleClientId(
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  )
  const company = displayAppName(process.env.NEXT_PUBLIC_COMPANY_NAME || APP_NAME).trim()
  return NextResponse.json({ clientId, company })
}
