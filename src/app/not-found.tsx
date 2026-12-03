import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center px-6 text-center">
      <div aria-hidden className="text-6xl">🫙</div>
      <h1 className="text-3xl font-bold mt-4">Empty fermenter</h1>
      <p className="text-foreground/60 mt-2 max-w-md">There&apos;s nothing brewing at this address.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="bg-accent hover:bg-accent-hover text-background font-medium px-5 py-2 rounded-full text-sm">Home</Link>
        <Link href="/members" className="border border-border/60 hover:border-accent/50 px-5 py-2 rounded-full text-sm">Members area</Link>
      </div>
    </main>
  )
}
