'use client'
// Friendly fallback for any members-page crash (most often the Fly DB momentarily
// unreachable) — replaces Next's raw "Application error: a server-side exception".
import { useEffect } from 'react'
import { Button, ButtonLink } from '@/components/ui'

export default function MembersError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="max-w-xl mx-auto px-4 md:px-6 py-16 text-center">
      <div aria-hidden className="text-5xl">🍺💥</div>
      <h1 className="text-2xl font-bold mt-4">That page spilled</h1>
      <p className="text-foreground/60 mt-2">Something hiccuped on our end — usually the database taking a breath. Try again in a moment.</p>
      <div className="mt-6 flex gap-3 justify-center">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/members" variant="secondary">Members home</ButtonLink>
      </div>
      {error.digest && <p className="text-xs text-foreground/30 mt-6">ref {error.digest}</p>}
    </div>
  )
}
