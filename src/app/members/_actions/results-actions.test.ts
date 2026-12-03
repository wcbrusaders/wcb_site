/* eslint-disable @typescript-eslint/no-explicit-any -- loose test doubles */
import { test, expect, vi, beforeEach } from 'vitest'

const authMock = vi.fn()
const core = {
  confirmFinding: vi.fn(), rejectFinding: vi.fn(), assignFinding: vi.fn(), dismissFinding: vi.fn(),
  setResultsUrl: vi.fn(), checkCompNow: vi.fn(),
}
vi.mock('@/lib/auth', () => ({ auth: () => authMock(), signOut: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/db', () => ({ prisma: {} }))
vi.mock('@/lib/results-scan/findings', () => Object.fromEntries(Object.entries(core).map(([k, fn]) => [k, (...a: any[]) => (fn as any)(...a)])))

beforeEach(() => { authMock.mockReset(); Object.values(core).forEach((f) => f.mockReset()) })
const member = { user: { memberId: 'm1', isBoard: false } }
const board = { user: { memberId: 'b1', isBoard: true } }

test('logged-out callers are rejected', async () => {
  authMock.mockResolvedValue(null)
  const a = await import('./results-actions')
  await expect(a.confirmFindingAction('f')).rejects.toThrow('unauthorized')
  await expect(a.rejectFindingAction('f')).rejects.toThrow('unauthorized')
  await expect(a.assignFindingAction('f', 'm')).rejects.toThrow('unauthorized')
})

test('member actions pass the SESSION member id (not a client one)', async () => {
  authMock.mockResolvedValue(member)
  core.confirmFinding.mockResolvedValue({ ok: true })
  core.rejectFinding.mockResolvedValue({ ok: true })
  const a = await import('./results-actions')
  await a.confirmFindingAction('f1')
  await a.rejectFindingAction('f1')
  expect(core.confirmFinding).toHaveBeenCalledWith('f1', 'm1')
  expect(core.rejectFinding).toHaveBeenCalledWith('f1', 'm1')
})

test('board actions require isBoard', async () => {
  authMock.mockResolvedValue(member)
  const a = await import('./results-actions')
  await expect(a.assignFindingAction('f1', 'm2')).rejects.toThrow('forbidden')
  await expect(a.dismissFindingAction('f1')).rejects.toThrow('forbidden')
  await expect(a.checkCompNowAction('c1')).rejects.toThrow('forbidden')
  await expect(a.setResultsUrlAction('c1', 'https://x.example')).rejects.toThrow('forbidden')
  expect(Object.values(core).every((f) => f.mock.calls.length === 0)).toBe(true)
})

test('board: assign records resolvedBy = the board member; check reports the outcome', async () => {
  authMock.mockResolvedValue(board)
  core.assignFinding.mockResolvedValue({ ok: true })
  core.setResultsUrl.mockResolvedValue({ ok: true, summary: { compId: 'c1', status: 'manual', reason: 'pdf', medals: 0, created: 0 } })
  const a = await import('./results-actions')
  await a.assignFindingAction('f1', 'm2')
  expect(core.assignFinding).toHaveBeenCalledWith('f1', 'm2', { memberId: 'b1' })
  expect(await a.setResultsUrlAction('c1', 'https://x.example/r.pdf')).toEqual({ ok: true, status: 'manual', reason: 'pdf', medals: 0 })
})
