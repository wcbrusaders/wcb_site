// Minimal notice for members whose status is interim/banned. No data fetch —
// the members-area layout has already done the status lookup and redirected
// here; this page must stay simple and always renderable (it's the landing
// spot the guard sends blocked members to, so it can't itself depend on
// anything that could fail or re-trigger the guard).
import { ButtonLink } from '@/components/ui'

export default function SuspendedPage() {
  return (
    <div className="max-w-xl mx-auto px-4 md:px-6 py-16 text-center">
      <div aria-hidden className="mx-auto w-16 h-16 rounded-2xl grid place-items-center text-3xl bg-accent/15">⏸️</div>
      <h1 className="text-2xl font-bold mt-4">Access paused</h1>
      <p className="text-foreground/60 mt-2">Your members-area access is paused for now. The board can sort it out with you.</p>
      <div className="mt-6 flex gap-3 justify-center flex-wrap">
        <ButtonLink href="/board">Contact the board</ButtonLink>
        <ButtonLink href="/" variant="secondary">Club homepage</ButtonLink>
      </div>
    </div>
  )
}
