import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ configured: false, disabled: true })
}

export async function POST() {
  return NextResponse.json({ error: 'A IA está desligada neste site.' }, { status: 503 })
}
