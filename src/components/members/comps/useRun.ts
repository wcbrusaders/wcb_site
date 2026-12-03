'use client'
import { useState, useTransition } from 'react'

/** Run a server action in a transition; surfaces a short error if it returns { ok: false }. */
export function useRun() {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  function run(fn: () => Promise<{ ok: boolean }>) {
    setErr(null)
    start(async () => { const r = await fn(); if (!r.ok) setErr('Action failed — refresh.') })
  }
  return { pending, err, run }
}
