import { NextResponse } from 'next/server'
import { runResultsScan } from '@/lib/results-scan/scan'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Daily: read results pages for comps whose awards just passed and store the club's medal
// rows as findings (never writes CompEntry.result). Same CRON_SECRET auth as track-shipments.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  const auth = req.headers.get('authorization')
  if (secret && auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const r = await runResultsScan()
    return NextResponse.json({ ok: true, ...r })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}
