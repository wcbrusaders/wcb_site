import { test, expect, vi, beforeEach } from 'vitest'

const authMock = vi.fn()
const core = {
  addCompetition: vi.fn(), editCompetition: vi.fn(), deleteCompetition: vi.fn(),
  addEntryFor: vi.fn(), editEntry: vi.fn(), deleteEntry: vi.fn(),
}
vi.mock('@/lib/auth', () => ({ auth: () => authMock(), signOut: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/db', () => ({ prisma: {} }))
vi.mock('@/lib/competitions', async (orig) => {
  const actual = await (orig as any)()
  return { ...actual, ...Object.fromEntries(Object.entries(core).map(([k, fn]) => [k, (...a: any[]) => (fn as any)(...a)])) }
})

beforeEach(() => { authMock.mockReset(); Object.values(core).forEach((f) => f.mockReset()) })

test('all actions reject a logged-out caller', async () => {
  authMock.mockResolvedValue(null)
  const a = await import('./competition-actions')
  await expect(a.addCompetitionAction({} as any)).rejects.toThrow('unauthorized')
  await expect(a.deleteCompetitionAction('x')).rejects.toThrow('unauthorized')
})

test('deleteCompetitionAction requires board', async () => {
  const a = await import('./competition-actions')
  authMock.mockResolvedValue({ user: { memberId: 'm1', isBoard: false } })
  await expect(a.deleteCompetitionAction('c1')).rejects.toThrow('forbidden')
  authMock.mockResolvedValue({ user: { memberId: 'm1', isBoard: true } })
  core.deleteCompetition.mockResolvedValue({ ok: true })
  expect(await a.deleteCompetitionAction('c1')).toEqual({ ok: true })
  expect(core.deleteCompetition).toHaveBeenCalledWith('c1')
})

test('editCompetitionAction passes actor {memberId,isBoard} to the core (core enforces adder-or-board)', async () => {
  const a = await import('./competition-actions')
  authMock.mockResolvedValue({ user: { memberId: 'm7', isBoard: false } })
  core.editCompetition.mockResolvedValue({ ok: true })
  await a.editCompetitionAction('c1', { name: 'X' })
  expect(core.editCompetition).toHaveBeenCalledWith('c1', { name: 'X' }, { memberId: 'm7', isBoard: false })
})

test('entry actions pass the caller memberId as owner (core enforces owner-only)', async () => {
  const a = await import('./competition-actions')
  authMock.mockResolvedValue({ user: { memberId: 'm3', isBoard: false } })
  core.addEntryFor.mockResolvedValue({ ok: true, id: 'e1' })
  core.editEntry.mockResolvedValue({ ok: true })
  core.deleteEntry.mockResolvedValue({ ok: true })
  await a.addEntryAction('c1', { beerName: 'B', style: 'S', channel: 'dropoff', registered: false })
  expect(core.addEntryFor).toHaveBeenCalledWith('c1', { beerName: 'B', style: 'S', channel: 'dropoff', registered: false }, { memberId: 'm3', isBoard: false }, undefined)
  await a.editEntryAction('e1', { beerName: 'X' })
  expect(core.editEntry).toHaveBeenCalledWith('e1', { beerName: 'X' }, { memberId: 'm3', isBoard: false })
  await a.deleteEntryAction('e1')
  expect(core.deleteEntry).toHaveBeenCalledWith('e1', 'm3')
})

test('editEntryAction passes the board flag so the core can allow board result entry (core gates the rest)', async () => {
  const a = await import('./competition-actions')
  authMock.mockResolvedValue({ user: { memberId: 'b1', isBoard: true } })
  core.editEntry.mockResolvedValue({ ok: true })
  await a.editEntryAction('e9', { result: 'gold', score: 41 })
  expect(core.editEntry).toHaveBeenCalledWith('e9', { result: 'gold', score: 41 }, { memberId: 'b1', isBoard: true })
})

test('addEntryAction forwards the optional brewerId + the SESSION actor (core decides who may log for whom)', async () => {
  const a = await import('./competition-actions')
  authMock.mockResolvedValue({ user: { memberId: 'm3', isBoard: false } })
  core.addEntryFor.mockResolvedValue({ ok: false, reason: 'forbidden' })
  const input = { beerName: 'B', style: 'S', channel: 'dropoff' as const, registered: false }
  expect(await a.addEntryAction('c1', input, 'm9')).toEqual({ ok: false, reason: 'forbidden' })
  expect(core.addEntryFor).toHaveBeenCalledWith('c1', input, { memberId: 'm3', isBoard: false }, 'm9')
})
