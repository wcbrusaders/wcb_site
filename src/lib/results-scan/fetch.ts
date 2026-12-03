// Polite, SSRF-guarded page fetch for the results scanner. Server-only.
//  - http(s) only; refuses loopback/private/link-local/metadata hosts (checked on every
//    redirect hop, after DNS resolution)
//  - follows at most MAX_REDIRECTS redirects manually (so each hop is re-checked)
//  - hard timeout + response-size cap
//  - generic club User-Agent, no cookies/credentials, no member data in the request
import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export const USER_AGENT = 'WCB-ResultsCheck/1.0 (+https://www.wcbrusaders.com; homebrew club medal lookup, once a day)'
const TIMEOUT_MS = 15_000
const MAX_BYTES = 3 * 1024 * 1024
const MAX_REDIRECTS = 4

export type FetchedPage =
  | { ok: true; status: number; contentType: string | null; url: string; body: string }
  | { ok: false; status?: number; contentType?: string | null; url: string; error: string; body?: string }

/** True for an http(s) URL string (the only schemes the board may set or we will fetch). */
export function isHttpUrl(s: string): boolean {
  try { const u = new URL(s); return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname } catch { return false }
}

/** Is this IP literal somewhere we must never fetch from (loopback, private, link-local, CGNAT, metadata, ULA…)? */
export function isBlockedIp(ip: string): boolean {
  const v = isIP(ip)
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) || a >= 224
  }
  if (v === 6) {
    const x = ip.toLowerCase().replace(/^\[|\]$/g, '')
    if (x === '::' || x === '::1') return true
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x)
    if (mapped) return isBlockedIp(mapped[1])
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x)
  }
  return true // not an IP at all → treat as blocked (caller resolves names first)
}

type Lookup = (host: string) => Promise<{ address: string }[]>
const realLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true })

/** Throws if the URL isn't http(s) or its host is / resolves to a blocked address. */
export async function assertPublicUrl(raw: string, lookup: Lookup = realLookup): Promise<URL> {
  if (!isHttpUrl(raw)) throw new Error('blocked_scheme')
  const u = new URL(raw)
  if (u.username || u.password) throw new Error('blocked_credentials')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('blocked_host')
  if (isIP(host)) { if (isBlockedIp(host)) throw new Error('blocked_host'); return u }
  const addrs = await lookup(host)
  if (addrs.length === 0 || addrs.some((a) => isBlockedIp(a.address))) throw new Error('blocked_host')
  return u
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return ''
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); throw new Error('too_large') }
    chunks.push(value)
  }
  const buf = new Uint8Array(total)
  let off = 0
  for (const c of chunks) { buf.set(c, off); off += c.byteLength }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf)
}

export async function fetchPage(url: string, deps: { fetch?: typeof fetch; lookup?: Lookup; timeoutMs?: number } = {}): Promise<FetchedPage> {
  const doFetch = deps.fetch ?? fetch
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), deps.timeoutMs ?? TIMEOUT_MS)
  let current = url
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicUrl(current, deps.lookup)
      const res = await doFetch(current, {
        redirect: 'manual', signal: ctrl.signal, credentials: 'omit', cache: 'no-store',
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
      })
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        current = new URL(res.headers.get('location')!, current).toString()
        continue
      }
      const contentType = res.headers.get('content-type')
      // Don't download big binaries just to classify them.
      if (contentType?.toLowerCase().includes('application/pdf')) {
        await res.body?.cancel().catch(() => {})
        return { ok: false, status: res.status, contentType, url: current, error: 'pdf', body: '%PDF' }
      }
      const body = await readCapped(res)
      if (!res.ok) return { ok: false, status: res.status, contentType, url: current, error: `http_${res.status}`, body }
      return { ok: true, status: res.status, contentType, url: current, body }
    }
    return { ok: false, url: current, error: 'too_many_redirects' }
  } catch (e) {
    const msg = e instanceof Error ? (e.name === 'AbortError' ? 'timeout' : e.message) : String(e)
    return { ok: false, url: current, error: msg }
  } finally {
    clearTimeout(timer)
  }
}
