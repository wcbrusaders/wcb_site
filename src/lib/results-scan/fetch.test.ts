/* eslint-disable @typescript-eslint/no-explicit-any -- loose test doubles */
import { describe, it, expect, vi } from 'vitest'
import { isBlockedIp, assertPublicUrl, fetchPage, isHttpUrl, USER_AGENT } from './fetch'

const publicLookup = async () => [{ address: '93.184.216.34' }]

describe('isHttpUrl', () => {
  it.each([
    ['https://x.org/a', true], ['http://x.org', true], ['ftp://x.org', false], ['javascript:alert(1)', false],
    ['file:///etc/passwd', false], ['data:text/html,hi', false], ['not a url', false],
  ])('%s → %s', (u, want) => expect(isHttpUrl(u)).toBe(want))
})

describe('isBlockedIp', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '0.0.0.0',
    '100.64.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '224.0.0.1',
  ])('blocks %s', (ip) => expect(isBlockedIp(ip)).toBe(true))
  it.each(['93.184.216.34', '172.32.0.1', '8.8.8.8', '2606:4700::1111'])('allows %s', (ip) => expect(isBlockedIp(ip)).toBe(false))
})

describe('assertPublicUrl', () => {
  it('refuses non-http(s), credentials, localhost and private literals', async () => {
    await expect(assertPublicUrl('ftp://x.org', publicLookup)).rejects.toThrow('blocked_scheme')
    await expect(assertPublicUrl('https://u:p@x.org', publicLookup)).rejects.toThrow('blocked_credentials')
    await expect(assertPublicUrl('http://localhost:3000', publicLookup)).rejects.toThrow('blocked_host')
    await expect(assertPublicUrl('http://127.0.0.1/', publicLookup)).rejects.toThrow('blocked_host')
    await expect(assertPublicUrl('http://[::1]/', publicLookup)).rejects.toThrow('blocked_host')
    await expect(assertPublicUrl('http://169.254.169.254/latest/meta-data', publicLookup)).rejects.toThrow('blocked_host')
  })
  it('refuses a name that RESOLVES to a private address', async () => {
    await expect(assertPublicUrl('https://evil.example', async () => [{ address: '10.0.0.5' }])).rejects.toThrow('blocked_host')
  })
  it('allows a public host', async () => {
    await expect(assertPublicUrl('https://brewingcompetitions.com/x/', publicLookup)).resolves.toBeInstanceOf(URL)
  })
})

function res(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(body, { status: init.status ?? 200, headers: init.headers })
}

describe('fetchPage', () => {
  it('sends the club UA, no redirect auto-follow, returns body', async () => {
    const f = vi.fn(async () => res('<html>ok</html>', { headers: { 'content-type': 'text/html' } }))
    const r = await fetchPage('https://x.org/', { fetch: f as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: true, status: 200, body: '<html>ok</html>' })
    const init = (f.mock.calls[0] as any[])[1]
    expect(init.redirect).toBe('manual')
    expect(init.headers['user-agent']).toBe(USER_AGENT)
  })
  it('follows a redirect but re-checks the target (blocks redirect to internal)', async () => {
    const f = vi.fn(async () => res('', { status: 302, headers: { location: 'http://127.0.0.1/admin' } }))
    const r = await fetchPage('https://x.org/', { fetch: f as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: false, error: 'blocked_host' })
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('follows a public redirect', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(res('', { status: 301, headers: { location: '/new/' } }))
      .mockResolvedValueOnce(res('done'))
    const r = await fetchPage('https://x.org/old', { fetch: f as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: true, url: 'https://x.org/new/', body: 'done' })
  })
  it('refuses a non-http scheme without fetching', async () => {
    const f = vi.fn()
    const r = await fetchPage('file:///etc/passwd', { fetch: f as any, lookup: publicLookup })
    expect(r.ok).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
  it('caps the response size', async () => {
    const big = 'x'.repeat(3 * 1024 * 1024 + 10)
    const r = await fetchPage('https://x.org/', { fetch: (async () => res(big)) as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: false, error: 'too_large' })
  })
  it('flags a PDF without downloading it', async () => {
    const r = await fetchPage('https://x.org/r', { fetch: (async () => res('%PDF-1.4', { headers: { 'content-type': 'application/pdf' } })) as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: false, error: 'pdf' })
  })
  it('reports HTTP errors with status', async () => {
    const r = await fetchPage('https://x.org/', { fetch: (async () => res('no', { status: 403 })) as any, lookup: publicLookup })
    expect(r).toMatchObject({ ok: false, status: 403 })
  })
  it('times out', async () => {
    const f = (_u: string, init: any) => new Promise<Response>((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    const r = await fetchPage('https://x.org/', { fetch: f as any, lookup: publicLookup, timeoutMs: 20 })
    expect(r).toMatchObject({ ok: false, error: 'timeout' })
  })
})
