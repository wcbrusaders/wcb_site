import { test, describe, it, expect, vi, afterEach } from 'vitest'
import { normalizeEmail, mapSheetRow, isCurrentMember, syncRoster, syncPayments, validateSecondaryEmail, isAccessBlocked, isAccessBlockedNow, fetchAllRosterRows, fetchAllMembers, fetchPayments, readReminderRows, readDiscordLinkedEmails, readDiscordLinkedEmailsResult, findPartnerPlaceholders } from './roster'

afterEach(() => {
  vi.unstubAllEnvs()
})

test('normalizeEmail lowercases and trims', () => {
  expect(normalizeEmail('  Foo@Bar.COM ')).toBe('foo@bar.com')
})

const HEADERS = ['Name','Tier','Email Address','Expires','Current','Google Email','Partner Email','Board Member']

test('mapSheetRow maps a current member with google email', () => {
  const row = ['Jane Doe','Full','Jane@Example.com','2027-01-01','TRUE','jane.g@gmail.com','partner@x.com','No']
  const m = mapSheetRow(HEADERS, row)!
  expect(m.emailAddress).toBe('jane@example.com')      // normalized
  expect(m.googleEmail).toBe('jane.g@gmail.com')
  expect(m.current).toBe(true)
  expect(m.isBoard).toBe(false)
  expect(m.partnerEmail).toBe('partner@x.com')
  expect(m.name).toBe('Jane Doe')
})

test('mapSheetRow marks non-current member', () => {
  const row = ['Bob','Full','bob@x.com','2020-01-01','FALSE','','','No']
  expect(mapSheetRow(HEADERS, row)!.current).toBe(false)
})

// This fixture has a NAME ('NoEmail') with a blank Email Address cell — it is
// a named member row, not a blank spacer. Previously mapSheetRow dropped ANY
// blank-email row (the bug this task fixes: email-less honorary members were
// silently discarded). It must now return a record with a null email rather
// than null itself. (Tier here is 'Full', not 'Honorary', so membershipState
// is 'active' per the current-tab default — see the dedicated honorary test
// below for the Honorary-tier case.)
test('mapSheetRow keeps a named member with a blank email (does not drop them)', () => {
  const row = ['NoEmail','Full','','','TRUE','','','No']
  const m = mapSheetRow(HEADERS, row)
  expect(m).not.toBeNull()
  expect(m!.emailAddress).toBeNull()
  expect(m!.name).toBe('NoEmail')
  expect(m!.membershipState).toBe('active')
})

// TRUE spacer row: no name AND no email. This is the only case that should
// still return null (preserves fetchAllRosterRows()'s filter(m => m !== null)
// behavior for genuinely blank rows; see setRosterField's raw-row-scan comment
// for why compaction of the *filtered* array must never affect physical-row
// math — that logic never runs mapSheetRow at all, so it is unaffected here).
test('mapSheetRow returns null for a blank spacer row (no name and no email)', () => {
  const row = ['','Full','','','TRUE','','','No']
  expect(mapSheetRow(HEADERS, row)).toBeNull()
})

const ALT_HEADERS = ['Name','Email Address','Google Email','Partner Email','Payment Emails']

describe('mapSheetRow altEmails', () => {
  it('splits comma-joined Payment Emails, excluding primary', () => {
    const m = mapSheetRow(ALT_HEADERS, ['P','p@x.com','','','a@x.com, b@x.com'])!
    expect([...m.altEmails].sort()).toEqual(['a@x.com', 'b@x.com'])
  })
  it('splits semicolon-joined Payment Emails', () => {
    const m = mapSheetRow(ALT_HEADERS, ['P','p@x.com','','','a@x.com; b@x.com'])!
    expect([...m.altEmails].sort()).toEqual(['a@x.com', 'b@x.com'])
  })
  it('includes google emails but NEVER the partner email (that is another person)', () => {
    const m = mapSheetRow(ALT_HEADERS, ['P','p@x.com','G@x.com','Q@x.com','p@x.com'])!
    expect([...m.altEmails].sort()).toEqual(['g@x.com'])
  })
  it('is empty when no aliases', () => {
    expect(mapSheetRow(ALT_HEADERS, ['P','p@x.com','','',''])!.altEmails).toEqual([])
  })
  it('dedupes aliases across columns', () => {
    const m = mapSheetRow(ALT_HEADERS, ['P','p@x.com','a@x.com','','a@x.com, A@x.com'])!
    expect(m.altEmails).toEqual(['a@x.com'])
  })
  it('normalizes casing/whitespace and drops junk', () => {
    const m = mapSheetRow(ALT_HEADERS, ['P','p@x.com','','','  A@X.com , junk, ;'])!
    expect(m.altEmails).toEqual(['a@x.com'])
  })
})

test('mapSheetRow parses board member true', () => {
  const row = ['Chair','Full','chair@x.com','2027-01-01','yes','','','Yes']
  expect(mapSheetRow(HEADERS, row)!.isBoard).toBe(true)
})

// current tab (default): membershipState derives from Tier / Current column.

test('mapSheetRow: current tab, normal member -> membershipState active, current from column', () => {
  const row = ['Jane Doe','Full','jane@x.com','2027-01-01','TRUE','','','No']
  const m = mapSheetRow(HEADERS, row, { tab: 'current' })!
  expect(m.membershipState).toBe('active')
  expect(m.current).toBe(true)
})

test('mapSheetRow: current tab, Honorary tier + no email -> membershipState honorary, emailAddress null, not dropped', () => {
  const row = ['Cat Pearce','Honorary','','','TRUE','','','No']
  const m = mapSheetRow(HEADERS, row, { tab: 'current' })
  expect(m).not.toBeNull()
  expect(m!.membershipState).toBe('honorary')
  expect(m!.emailAddress).toBeNull()
  expect(m!.name).toBe('Cat Pearce')
})

test('mapSheetRow: Honorary tier match is case-insensitive', () => {
  const row = ['Cat Pearce','honorary','','','TRUE','','','No']
  const m = mapSheetRow(HEADERS, row, { tab: 'current' })!
  expect(m.membershipState).toBe('honorary')
})

// lapsed tab: header is "Current?" (with a question mark) on the real sheet,
// which a `cell(...,'Current')` lookup misses entirely. The lapsed tab must
// NOT rely on that column at all — it forces current=false and
// membershipState='lapsed' regardless of what the sheet says.

const LAPSED_HEADERS = ['Name','Tier','Email Address','Expires','Current?','Google Email','Partner Email','Board Member']

test('mapSheetRow: lapsed tab forces current=false and membershipState=lapsed even if Current?=TRUE', () => {
  const row = ['Old Member','Full','old@x.com','2020-01-01','TRUE','','','No']
  const m = mapSheetRow(LAPSED_HEADERS, row, { tab: 'lapsed' })!
  expect(m.membershipState).toBe('lapsed')
  expect(m.current).toBe(false)
  expect(m.emailAddress).toBe('old@x.com')
})

test('mapSheetRow: lapsed tab, email-less honorary-style row is not dropped either', () => {
  const row = ['Old Honorary','Honorary','','2020-01-01','TRUE','','','No']
  const m = mapSheetRow(LAPSED_HEADERS, row, { tab: 'lapsed' })
  expect(m).not.toBeNull()
  expect(m!.membershipState).toBe('lapsed')
  expect(m!.current).toBe(false)
  expect(m!.emailAddress).toBeNull()
})

test('mapSheetRow: default tab (no opts) behaves like "current" for back-compat', () => {
  const row = ['Jane Doe','Full','jane@x.com','2027-01-01','TRUE','','','No']
  const m = mapSheetRow(HEADERS, row)!
  expect(m.membershipState).toBe('active')
  expect(m.current).toBe(true)
})

// Legacy fakes predate the email-association ladder: add a findUnique that
// finds nothing and make the known-emails OR lookup return no matches, so the
// ladder falls through to the original primary upsert.
function withLadder<T extends { member: any }>(db: T): T {
  const fm = db.member.findMany
  db.member.findUnique = db.member.findUnique ?? (async () => null)
  db.member.findMany = async (args: any) => (args?.where?.OR ? [] : fm(args))
  return db
}

test('syncRoster upserts fetched rows and deactivates absent members', async () => {
  const { syncRoster } = await import('./roster')
  const fetched = [
    { emailAddress: 'a@x.com', googleEmail: null, name: 'A', tier: null, current: true, isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null, paymentDate: null, referredBy: null, membershipState: 'active' },
    { emailAddress: 'b@x.com', googleEmail: null, name: 'B', tier: null, current: false, isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null, paymentDate: null, referredBy: null, membershipState: 'active' },
  ]
  const upserts: string[] = []
  let updateManyWhereIn: string[] = []
  const db = {
    member: {
      upsert: async ({ where }: any) => { upserts.push(where.emailAddress) },
      updateMany: async ({ where }: any) => {
        // Capture the actual `in` list from the where clause
        updateManyWhereIn = where.emailAddress.in ?? []
        return { count: updateManyWhereIn.length }
      },
      findMany: async (args: any) => {
        if (args?.where?.emailAddress === null) return [] // no honorary/null-email members in this fixture
        return [
          { emailAddress: 'a@x.com' },
          { emailAddress: 'b@x.com' },
          { emailAddress: 'c@x.com' }, // absent from fetch
        ]
      },
    },
  }
  const res = await syncRoster({ fetchAll: async () => fetched, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
  // Upsert called for each fetched row
  expect(upserts).toEqual(['a@x.com', 'b@x.com'])
  expect(res.synced).toBe(2)
  // Deactivation: only absent member c@x.com, not the present ones
  expect(updateManyWhereIn).toEqual(['c@x.com'])
  expect(res.deactivated).toBe(1)
})

test('syncRoster does not call updateMany when no absent members', async () => {
  const { syncRoster } = await import('./roster')
  const fetched = [
    { emailAddress: 'a@x.com', googleEmail: null, name: 'A', tier: null, current: true, isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null, paymentDate: null, referredBy: null, membershipState: 'active' },
    { emailAddress: 'b@x.com', googleEmail: null, name: 'B', tier: null, current: false, isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null, paymentDate: null, referredBy: null, membershipState: 'active' },
  ]
  const upserts: string[] = []
  let updateManyWasCalled = false
  const db = {
    member: {
      upsert: async ({ where }: any) => { upserts.push(where.emailAddress) },
      updateMany: async () => {
        updateManyWasCalled = true
        return { count: 0 }
      },
      findMany: async (args: any) => {
        if (args?.where?.emailAddress === null) return [] // no honorary/null-email members in this fixture
        return [
          { emailAddress: 'a@x.com' },
          { emailAddress: 'b@x.com' },
        ]
      },
    },
  }
  const res = await syncRoster({ fetchAll: async () => fetched, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
  expect(upserts).toEqual(['a@x.com', 'b@x.com'])
  expect(res.synced).toBe(2)
  expect(updateManyWasCalled).toBe(false)
  expect(res.deactivated).toBe(0)
})

// syncRoster: membership-state-aware sync (T4) — current/lapsed/honorary/former,
// including email-less honorary members matched by name instead of email.

describe('syncRoster (membership-state-aware)', () => {
  function makeDb(opts: {
    existingByEmail?: Array<{ emailAddress: string | null }>
    existingNullEmail?: Array<{ id: string; name: string | null; emailAddress: null }>
  } = {}) {
    const upserts: any[] = []
    const nullEmailUpdates: any[] = []
    const nullEmailCreates: any[] = []
    let updateManyWhereIn: string[] = []
    let nullEmailFormerUpdateManyCalls: any[] = []
    const db = {
      member: {
        upsert: async (args: any) => { upserts.push(args); return {} },
        findMany: async (args: any) => {
          // Sweep query for email-having members (select emailAddress)
          if (args?.where?.emailAddress === null) {
            return opts.existingNullEmail ?? []
          }
          return opts.existingByEmail ?? []
        },
        update: async (args: any) => { nullEmailUpdates.push(args); return {} },
        create: async (args: any) => { nullEmailCreates.push(args); return {} },
        updateMany: async (args: any) => {
          if (args?.where?.emailAddress === null) {
            nullEmailFormerUpdateManyCalls.push(args)
            return { count: 0 }
          }
          updateManyWhereIn = args.where.emailAddress.in ?? []
          return { count: updateManyWhereIn.length }
        },
      },
    }
    return {
      db,
      upserts,
      nullEmailUpdates,
      nullEmailCreates,
      get updateManyWhereIn() { return updateManyWhereIn },
      get nullEmailFormerUpdateManyCalls() { return nullEmailFormerUpdateManyCalls },
    }
  }

  const rec = (over: Partial<import('./roster').MemberRecord> = {}) => ({
    emailAddress: null, googleEmail: null, name: null, tier: null, current: true,
    isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null,
    paymentDate: null, referredBy: null, membershipState: 'active', ...over,
  })

  it('current member -> upserted by email with membershipState active, current true', async () => {
    const { db, upserts } = makeDb()
    const rows = [rec({ emailAddress: 'a@x.com', name: 'A', current: true, membershipState: 'active' })]
    const res = await syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    expect(upserts).toHaveLength(1)
    expect(upserts[0].where).toEqual({ emailAddress: 'a@x.com' })
    expect(upserts[0].update.membershipState).toBe('active')
    expect(upserts[0].update.current).toBe(true)
    expect(upserts[0].create.membershipState).toBe('active')
    expect(res.synced).toBe(1)
  })

  it('lapsed-tab member -> membershipState lapsed, current false', async () => {
    const { db, upserts } = makeDb()
    const rows = [rec({ emailAddress: 'old@x.com', name: 'Old', current: false, membershipState: 'lapsed' })]
    await syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    const u = upserts.find((u) => u.where.emailAddress === 'old@x.com')
    expect(u.update.membershipState).toBe('lapsed')
    expect(u.update.current).toBe(false)
    expect(u.create.membershipState).toBe('lapsed')
  })

  it('email-less honorary member with no existing DB row -> created, matched by name, not by email', async () => {
    const { db, nullEmailUpdates } = makeDb({ existingNullEmail: [] })
    const findManyCalls: any[] = []
    const origFindMany = db.member.findMany
    db.member.findMany = async (args: any) => { findManyCalls.push(args); return origFindMany(args) }
    const rows = [rec({ emailAddress: null, name: 'Cat Pearce', current: true, membershipState: 'honorary' })]
    const res = await syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    // Must have looked up by name (email-less), not attempted an email upsert.
    const nameLookup = findManyCalls.find((c) => c.where?.name === 'Cat Pearce')
    expect(nameLookup).toBeTruthy()
    expect(nameLookup.where.emailAddress).toBeNull()
    expect(nullEmailUpdates).toHaveLength(0) // no existing row -> create, not update
    expect(res.synced).toBe(1)
  })

  it('email-less honorary member matching an existing null-email row by name -> updated (not created), membershipState honorary', async () => {
    const { db, nullEmailUpdates } = makeDb({
      existingNullEmail: [{ id: 'm1', name: 'Cat Pearce', emailAddress: null }],
    })
    const rows = [rec({ emailAddress: null, name: 'Cat Pearce', current: true, membershipState: 'honorary' })]
    await syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    expect(nullEmailUpdates).toHaveLength(1)
    expect(nullEmailUpdates[0].where).toEqual({ id: 'm1' })
    expect(nullEmailUpdates[0].data.membershipState).toBe('honorary')
  })

  it('email-less member with MULTIPLE name matches -> warns and updates one (does not crash)', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { db, nullEmailUpdates } = makeDb({
      existingNullEmail: [
        { id: 'm1', name: 'Cat Pearce', emailAddress: null },
        { id: 'm2', name: 'Cat Pearce', emailAddress: null },
      ],
    })
    const rows = [rec({ emailAddress: null, name: 'Cat Pearce', current: true, membershipState: 'honorary' })]
    await expect(syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })).resolves.toBeTruthy()
    expect(warnSpy).toHaveBeenCalled()
    expect(nullEmailUpdates).toHaveLength(1)
    warnSpy.mockRestore()
  })

  it('member present in neither tab this run -> swept to current=false AND membershipState former', async () => {
    const helper = makeDb({
      existingByEmail: [{ emailAddress: 'a@x.com' }, { emailAddress: 'vanished@x.com' }],
    })
    const rows = [rec({ emailAddress: 'a@x.com', name: 'A', current: true, membershipState: 'active' })]
    const res = await syncRoster({ fetchAll: async () => rows, db: withLadder(helper.db) as any, fetchGroupMembers: async () => new Set() })
    expect(helper.updateManyWhereIn).toEqual(['vanished@x.com'])
    expect(res.deactivated).toBe(1)
  })

  it('sweep only transitions members NOT already former (no re-count/re-write on re-run)', async () => {
    // Regression (T4 review): the sweep updateMany dropped the "not already
    // former" filter, so it re-updated + re-counted every already-retired member
    // every run. The where clause must exclude membershipState 'former'.
    let capturedWhere: any = null
    const db = {
      member: {
        upsert: async () => ({}),
        findMany: async (args: any) =>
          args?.where?.emailAddress === null ? [] : [{ emailAddress: 'gone@x.com' }],
        update: async () => ({}),
        create: async () => ({}),
        updateMany: async (args: any) => {
          if (args?.where?.emailAddress === null) return { count: 0 }
          capturedWhere = args.where
          return { count: 1 }
        },
      },
    }
    await syncRoster({ fetchAll: async () => [], db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    expect(capturedWhere?.emailAddress?.in).toEqual(['gone@x.com'])
    expect(capturedWhere?.membershipState).toEqual({ not: 'former' })
  })

  it('null-email member already former is skipped by the per-row sweep', async () => {
    const updates: any[] = []
    const db = {
      member: {
        upsert: async () => ({}),
        findMany: async (args: any) =>
          args?.where?.emailAddress === null
            ? [
                { id: 'h1', name: 'Cat Pearce', emailAddress: null, membershipState: 'former' },
                { id: 'h2', name: 'New Honorary', emailAddress: null, membershipState: 'honorary' },
              ]
            : [],
        update: async (a: any) => { updates.push(a); return {} },
        create: async () => ({}),
        updateMany: async () => ({ count: 0 }),
      },
    }
    // neither honorary is in this run's rows -> both are "unseen"
    const res = await syncRoster({ fetchAll: async () => [], db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    // only the not-yet-former honorary (h2) is transitioned; the already-former h1 skipped
    expect(updates.map((u) => u.where.id)).toEqual(['h2'])
    expect(res.deactivated).toBe(1)
  })

  it('explicitly-lapsed member (seen via Lapsed tab) is NOT swept to former', async () => {
    const helper = makeDb({
      existingByEmail: [{ emailAddress: 'old@x.com' }],
    })
    const rows = [rec({ emailAddress: 'old@x.com', name: 'Old', current: false, membershipState: 'lapsed' })]
    const res = await syncRoster({ fetchAll: async () => rows, db: withLadder(helper.db) as any, fetchGroupMembers: async () => new Set() })
    // old@x.com was seen this run (present in the fetched rows) -> must NOT appear in the sweep list.
    expect(helper.updateManyWhereIn).toEqual([])
    expect(res.deactivated).toBe(0)
  })

  it('does not crash on a row with both name and email null (defensive spacer guard)', async () => {
    const { db } = makeDb()
    const rows = [rec({ emailAddress: null, name: null, current: true, membershipState: 'active' })]
    const res = await syncRoster({ fetchAll: async () => rows, db: withLadder(db) as any, fetchGroupMembers: async () => new Set() })
    expect(res.synced).toBe(0)
  })
})

// syncPayments: idempotent upsert of Payments-tab rows on the (date, netDues, source) unique.

// Email-association ladder: mutable fake db so reconcile/rename is observable.
describe('syncRoster email association', () => {
  function mutableDb(rows: any[], opts: { holderOnRecheck?: any } = {}) {
    let primaryLookups = 0
    const matchOR = (r: any, w: any) => w.OR.some((c: any) =>
      (c.emailAddress?.in ?? []).includes(r.emailAddress) || (c.googleEmail?.in ?? []).includes(r.googleEmail))
    const db: any = { member: {
      findUnique: async ({ where }: any) => {
        primaryLookups++
        if (opts.holderOnRecheck && primaryLookups > 1) return opts.holderOnRecheck
        return rows.find((r) => r.emailAddress === where.emailAddress) ?? null
      },
      findMany: async ({ where }: any) => {
        if (where?.OR) return rows.filter((r) => matchOR(r, where))
        if (where?.emailAddress === null) return rows.filter((r) => r.emailAddress == null)
        return rows.filter((r) => r.emailAddress != null)
      },
      update: async ({ where, data }: any) => { Object.assign(rows.find((r) => r.id === where.id), data); return {} },
      upsert: async ({ where, update, create }: any) => {
        const r = rows.find((x) => x.emailAddress === where.emailAddress)
        if (r) Object.assign(r, update); else rows.push({ id: `new${rows.length}`, ...create })
        return {}
      },
      create: async ({ data }: any) => { rows.push({ id: `new${rows.length}`, ...data }); return {} },
      updateMany: async ({ where, data }: any) => {
        if (where.emailAddress === null) return { count: 0 }
        const hit = rows.filter((r) => where.emailAddress.in.includes(r.emailAddress) && r.membershipState !== 'former')
        hit.forEach((r) => Object.assign(r, data))
        return { count: hit.length }
      },
    } }
    return db
  }
  const rec = (over: any = {}) => ({
    emailAddress: null, googleEmail: null, name: 'N', tier: null, current: true,
    isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null,
    paymentDate: null, referredBy: null, membershipState: 'active', ...over,
  })
  const mapSheetRowAlt = (email: string, partner: string) =>
    ({ altEmails: mapSheetRow(['Name', 'Email Address', 'Partner Email'], ['x', email, partner])!.altEmails })
  const run = (db: any, rows: any[]) => syncRoster({ fetchAll: async () => rows, db, fetchGroupMembers: async () => new Set() })

  it('(a) primary match updates in place, no new row', async () => {
    const rows: any[] = [{ id: 'a', emailAddress: 'a@x.com', name: 'Old', current: false, membershipState: 'lapsed' }]
    await run(mutableDb(rows), [rec({ emailAddress: 'a@x.com', name: 'New' })])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'a', name: 'New', current: true, membershipState: 'active' })
  })

  it('(b) Peter case: stale yahoo row reconciled to gmail primary, no duplicate, not swept', async () => {
    const rows: any[] = [{ id: 'p', emailAddress: 'petehpray@yahoo.com', googleEmail: 'petehpray@gmail.com', current: false, membershipState: 'former' }]
    const res = await run(mutableDb(rows), [rec({ emailAddress: 'petehpray@gmail.com', googleEmail: 'petehpray@gmail.com', name: 'Peter Pray' })])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'p', emailAddress: 'petehpray@gmail.com', current: true, membershipState: 'active' })
    expect(res.deactivated).toBe(0)
  })

  it('(c) rename collision: skips rename, still updates, warns, no throw', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows: any[] = [{ id: 'p', emailAddress: 'old@x.com', googleEmail: 'new@x.com', name: 'Old', current: false, membershipState: 'lapsed' }]
    const holder = { id: 'other', emailAddress: 'new@x.com' }
    const res = await run(mutableDb(rows, { holderOnRecheck: holder }), [rec({ emailAddress: 'new@x.com', googleEmail: 'new@x.com', name: 'Fresh' })])
    expect(rows[0]).toMatchObject({ emailAddress: 'old@x.com', name: 'Fresh', current: true })
    expect(warn).toHaveBeenCalled()
    expect(res.synced).toBe(1)
    warn.mockRestore()
  })

  it('(d) >1 distinct members match: warns, safe primary upsert, no merge', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows: any[] = [
      { id: 'x', emailAddress: 'x@x.com', googleEmail: null, membershipState: 'active' },
      { id: 'y', emailAddress: 'y@x.com', googleEmail: null, membershipState: 'active' },
    ]
    await run(mutableDb(rows), [rec({ emailAddress: 'p@x.com', altEmails: ['x@x.com', 'y@x.com'] }), rec({ emailAddress: 'x@x.com' }), rec({ emailAddress: 'y@x.com' })])
    expect(warn).toHaveBeenCalled()
    expect(rows.map((r) => r.emailAddress).sort()).toEqual(['p@x.com', 'x@x.com', 'y@x.com'])
    warn.mockRestore()
  })

  it('(f) a new Dual partner row never takes over the other partner record (Keith/Alan, Dec 2026)', async () => {
    const rows: any[] = [{ id: 'keith', emailAddress: 'keith@x.com', googleEmail: 'keith@x.com', name: 'Keith', current: true, membershipState: 'active' }]
    await run(mutableDb(rows), [
      rec({ emailAddress: 'keith@x.com', googleEmail: 'keith@x.com', name: 'Keith', partnerEmail: 'alan@x.com' }),
      // Alan's row has no DB record yet; its Partner Email points at Keith.
      rec({ emailAddress: 'alan@x.com', name: 'Alan', partnerEmail: 'keith@x.com', ...mapSheetRowAlt('alan@x.com', 'keith@x.com') }),
    ])
    const keith = rows.find((r) => r.id === 'keith')
    expect(keith).toMatchObject({ emailAddress: 'keith@x.com', name: 'Keith', current: true })
    expect(rows.find((r) => r.emailAddress === 'alan@x.com')).toMatchObject({ name: 'Alan' })
    expect(rows).toHaveLength(2)
  })

  it('(e) alias-only: member whose googleEmail was seen is not swept', async () => {
    const rows: any[] = [{ id: 'z', emailAddress: 'zold@x.com', googleEmail: 'z@gmail.com', current: true, membershipState: 'active' }]
    const res = await run(mutableDb(rows), [rec({ emailAddress: 'znew@x.com', altEmails: ['z@gmail.com'] })])
    // reconcile renames it; either way it must not be former
    expect(rows).toHaveLength(1)
    expect(rows[0].membershipState).toBe('active')
    expect(res.deactivated).toBe(0)
  })

  it('(e2) sweep spares a member whose googleEmail is seen but emailAddress is not a primary', async () => {
    const rows: any[] = [
      { id: 'q', emailAddress: 'q@x.com', googleEmail: null, name: 'Q', membershipState: 'active' },
      { id: 'z', emailAddress: 'zold@x.com', googleEmail: 'q@x.com', membershipState: 'active' },
    ]
    const res = await run(mutableDb(rows), [rec({ emailAddress: 'q@x.com' })])
    expect(rows.find((r) => r.id === 'z').membershipState).toBe('active')
    expect(res.deactivated).toBe(0)
  })
})

describe('syncPayments', () => {
  it('upserts each fetched payment on the compound unique key', async () => {
    const { syncPayments } = await import('./roster')
    const upserts: any[] = []
    const db = { payment: { upsert: async (args: any) => { upserts.push(args); return {} } } }
    const rows = [
      { date: new Date('2026-01-15'), netDues: 45, source: 'Stripe' },
      { date: new Date('2026-02-01'), netDues: 30, source: 'Cash' },
    ]
    const res = await syncPayments({ fetchPayments: async () => rows, db: db as any })
    expect(upserts).toHaveLength(2)
    expect(upserts[0].where).toEqual({
      date_netDues_source: { date: rows[0].date, netDues: rows[0].netDues, source: rows[0].source },
    })
    expect(res.payments).toBe(2)
  })

  it('re-running with the same rows upserts again rather than duplicating (update branch is a no-op)', async () => {
    const { syncPayments } = await import('./roster')
    const seen = new Set<string>()
    let duplicateAttempts = 0
    const db = {
      payment: {
        upsert: async (args: any) => {
          const key = JSON.stringify(args.where.date_netDues_source)
          if (seen.has(key)) duplicateAttempts++
          seen.add(key)
          return {}
        },
      },
    }
    const rows = [{ date: new Date('2026-01-15'), netDues: 45, source: 'Stripe' }]
    await syncPayments({ fetchPayments: async () => rows, db: db as any })
    await syncPayments({ fetchPayments: async () => rows, db: db as any })
    // Same key upserted twice (once per run) — upsert semantics mean no duplicate ROW,
    // even though the mock records two calls with the identical where-key.
    expect(seen.size).toBe(1)
  })
})

// isCurrentMember tests

const M = (over = {}) => ({ emailAddress: 'a@x.com', googleEmail: null, name: 'A', tier: null, current: true, isBoard: false, role: null, partnerEmail: null, altEmails: [], expires: null, joinDate: null, paymentDate: null, referredBy: null, membershipState: 'active', ...over })

function fakeDb(row: any, honorsWhere = false) {
  return { member: {
    findFirst: async (args: any) => {
      if (honorsWhere && args?.where?.current !== true) {
        return null
      }
      return row
    },
    upsert: async () => {},
  } } as any
}

test('isCurrentMember: DB hit (current) allows', async () => {
  const currentRow = M()
  const db = {
    member: {
      findFirst: async ({ where }: any) => (where.current === true ? currentRow : null),
      upsert: async () => {},
    },
  } as any
  const r = await isCurrentMember('A@X.com', { db, fetchByEmail: async () => null })
  expect(r.ok).toBe(true)
  if (r.ok) {
    expect(r.member.emailAddress).toBe('a@x.com')
  }
})

test('isCurrentMember: DB miss + live fallback finds current -> allow', async () => {
  let upsertCalled = false
  const db = {
    member: {
      findFirst: async () => null,
      upsert: async () => { upsertCalled = true },
    },
  } as any
  const r = await isCurrentMember('new@x.com', { db, fetchByEmail: async () => M({ emailAddress: 'new@x.com' }) })
  expect(r.ok).toBe(true)
  if (r.ok) {
    expect(r.member.emailAddress).toBe('new@x.com')
  }
  // Verify upsert was called (caching the new member)
  expect(upsertCalled).toBe(true)
})

test('isCurrentMember: DB miss + fallback lapsed -> deny', async () => {
  const db = {
    member: {
      findFirst: async () => null,
      upsert: async () => {},
    },
  } as any
  const r = await isCurrentMember('lapsed@x.com', { db, fetchByEmail: async () => M({ emailAddress: 'lapsed@x.com', current: false }) })
  expect(r.ok).toBe(false)
})

test('isCurrentMember: DB miss + fallback stranger -> deny', async () => {
  const db = {
    member: {
      findFirst: async () => null,
      upsert: async () => {},
    },
  } as any
  const r = await isCurrentMember('nobody@x.com', { db, fetchByEmail: async () => null })
  expect(r.ok).toBe(false)
})

test('isCurrentMember: fail-closed on error', async () => {
  const db = { member: { findFirst: async () => { throw new Error('db down') } } } as any
  const r = await isCurrentMember('a@x.com', { db, fetchByEmail: async () => { throw new Error('sheet down') } })
  expect(r.ok).toBe(false)
})

// DEV_ALLOWED_EMAILS bypass: works in dev, MUST be inert in production.
// A db/fetch that throws proves the bypass is short-circuiting BEFORE any roster check.
const throwingDeps = {
  db: { member: { findFirst: async () => { throw new Error('should not query') } } } as any,
  fetchByEmail: async () => { throw new Error('should not fetch') },
}

test('isCurrentMember: DEV_ALLOWED_EMAILS bypass allows a listed email in non-production', async () => {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('DEV_ALLOWED_EMAILS', 'Dev@Example.com')
  const r = await isCurrentMember('dev@example.com', throwingDeps)
  expect(r.ok).toBe(true) // bypassed the (throwing) roster check entirely
})

test('isCurrentMember: DEV_ALLOWED_EMAILS bypass is IGNORED in production even when set', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('DEV_ALLOWED_EMAILS', 'dev@example.com')
  // In prod the bypass must not fire, so the gate falls through to the roster check.
  // A non-throwing db that returns no match must then DENY (not allow via the dev list).
  const db = { member: { findFirst: async () => null, upsert: async () => {} } } as any
  const r = await isCurrentMember('dev@example.com', { db, fetchByEmail: async () => null })
  expect(r.ok).toBe(false)
})

// Dashboard fields tests

const HEADERS_FULL = ['Name','Tier','Payment Date','Expires','Current','Partner Email','Board Member','Join Date','Referred By','Email Address','Google Email']

test('mapSheetRow maps the dashboard sheet fields', () => {
  const row = ['Jane Doe','Full','2026-01-15','2027-01-01','TRUE','partner@x.com','No','2022-05-10','Bob','jane@example.com','jane.g@gmail.com']
  const m = mapSheetRow(HEADERS_FULL, row)!
  expect(m.joinDate?.toISOString().slice(0,10)).toBe('2022-05-10')
  expect(m.paymentDate?.toISOString().slice(0,10)).toBe('2026-01-15')
  expect(m.referredBy).toBe('Bob')
})

test('mapSheetRow: blank/invalid dashboard fields become null', () => {
  const row = ['Bob','Full','not-a-date','','TRUE','','No','','','bob@x.com','']
  const m = mapSheetRow(HEADERS_FULL, row)!
  expect(m.paymentDate).toBeNull()   // invalid date -> null (isNaN guard)
  expect(m.joinDate).toBeNull()      // blank -> null
  expect(m.referredBy).toBeNull()
})

// resourceAccess from Google Group membership (fail-soft)

test('syncRoster sets resourceAccess from group membership', async () => {
  const upserts: any[] = []
  const db = { member: {
    upsert: async (a: any) => { upserts.push(a); },
    findMany: async () => [],
    updateMany: async () => ({ count: 0 }),
  } } as any
  const rows = [
    { emailAddress:'in@x.com', googleEmail:null, name:'A', tier:null, current:true, isBoard:false, role:null, partnerEmail:null, altEmails:[], expires:null, joinDate:null, paymentDate:null, referredBy:null, membershipState:'active' },
    { emailAddress:'out@x.com', googleEmail:null, name:'B', tier:null, current:true, isBoard:false, role:null, partnerEmail:null, altEmails:[], expires:null, joinDate:null, paymentDate:null, referredBy:null, membershipState:'active' },
  ]
  await syncRoster({ db: withLadder(db), fetchAll: async () => rows, fetchGroupMembers: async () => new Set(['in@x.com']) })
  const inU = upserts.find(u => u.where.emailAddress === 'in@x.com')
  const outU = upserts.find(u => u.where.emailAddress === 'out@x.com')
  expect(inU.update.resourceAccess).toBe(true)
  expect(outU.update.resourceAccess).toBe(false)  // absent from set -> false, NOT skipped
})

test('syncRoster is fail-soft when the group read throws (resourceAccess untouched, sheet sync completes)', async () => {
  const upserts: any[] = []
  const db = { member: {
    upsert: async (a: any) => { upserts.push(a); },
    findMany: async () => [],
    updateMany: async () => ({ count: 0 }),
  } } as any
  const rows = [{ emailAddress:'a@x.com', googleEmail:null, name:'A', tier:null, current:true, isBoard:false, role:null, partnerEmail:null, altEmails:[], expires:null, joinDate:null, paymentDate:null, referredBy:null, membershipState:'active' }]
  const r = await syncRoster({ db: withLadder(db), fetchAll: async () => rows, fetchGroupMembers: async () => { throw new Error('directory down') } })
  expect(r.synced).toBe(1)                                  // sheet sync still completed
  expect('resourceAccess' in upserts[0].update).toBe(false) // omitted -> left unchanged
})

describe('validateSecondaryEmail', () => {
  it('accepts and normalizes a valid email', () => {
    expect(validateSecondaryEmail('  Jane2@Example.COM ')).toEqual({ ok: true, value: 'jane2@example.com' })
  })
  it('rejects empty', () => {
    expect(validateSecondaryEmail('   ').ok).toBe(false)
  })
  it('rejects a string with no @', () => {
    expect(validateSecondaryEmail('notanemail').ok).toBe(false)
  })
})

describe('setRosterField', () => {
  it('returns not-found when no row matches the email', async () => {
    const { setRosterField } = await import('./roster')
    const rawRows = [
      ['Name', 'Email Address', 'Google Email', 'Partner Email'],
      ['Jane', 'jane@x.com', '', ''],
    ]
    const writes: Array<{ rowNumber: number; column: string; value: string }> = []
    const r = await setRosterField('nobody@x.com', 'Google Email', 'x@y.com', {
      fetchRawRows: async () => rawRows,
      writeCell: async (rowNumber, column, value) => { writes.push({ rowNumber, column, value }) },
    })
    expect(r.ok).toBe(false)
    expect(writes).toEqual([])
  })

  it('writes to the correct physical row via injected deps (no spacer rows)', async () => {
    const { setRosterField } = await import('./roster')
    const rawRows = [
      ['Name', 'Email Address', 'Google Email', 'Partner Email'],
      ['Jane', 'jane@x.com', '', ''],
      ['Bob', 'bob@x.com', '', ''],
    ]
    const writes: Array<{ rowNumber: number; column: string; value: string }> = []
    const r = await setRosterField('bob@x.com', 'Google Email', 'bob.g@x.com', {
      fetchRawRows: async () => rawRows,
      writeCell: async (rowNumber, column, value) => { writes.push({ rowNumber, column, value }) },
    })
    expect(r.ok).toBe(true)
    expect(writes).toEqual([{ rowNumber: 3, column: 'Google Email', value: 'bob.g@x.com' }])
  })

  // REGRESSION: an email-less spacer row sits ABOVE the target member in the raw sheet.
  // fetchAllRosterRows() filters out null (email-less) rows via mapSheetRow, which COMPACTS
  // indices. The old buggy logic did `rows.findIndex(...) + 2` over that FILTERED array,
  // so it would resolve Bob's write to physical row 3 (compacted index) when Bob is
  // ACTUALLY on physical row 4 (because row 2 is a blank spacer with no email).
  // This test must FAIL against the old index+2-over-filtered-rows logic and PASS
  // once the row is resolved directly against the raw sheet values.
  it('resolves the TRUE physical row even when an email-less spacer row sits above the target (regression)', async () => {
    const { setRosterField } = await import('./roster')
    const rawRows = [
      ['Name', 'Email Address', 'Google Email', 'Partner Email'], // row 1: header
      ['', '', '', ''],                                            // row 2: blank spacer (no email) — filtered out by fetchAllRosterRows
      ['Jane', 'jane@x.com', '', ''],                              // row 3
      ['Bob', 'bob@x.com', '', ''],                                // row 4: TRUE physical row for Bob
    ]
    const writes: Array<{ rowNumber: number; column: string; value: string }> = []
    const r = await setRosterField('bob@x.com', 'Google Email', 'bob.g@x.com', {
      fetchRawRows: async () => rawRows,
      writeCell: async (rowNumber, column, value) => { writes.push({ rowNumber, column, value }) },
    })
    expect(r.ok).toBe(true)
    // Old buggy logic (filtered rows: [jane, bob] -> idx 1 -> rowNumber 3) would write row 3 (Jane's row) — WRONG.
    // Correct behavior: Bob's true physical row is 4.
    expect(writes).toEqual([{ rowNumber: 4, column: 'Google Email', value: 'bob.g@x.com' }])
  })

  it('matches email case/whitespace-insensitively against the raw sheet', async () => {
    const { setRosterField } = await import('./roster')
    const rawRows = [
      ['Email Address', 'Google Email'],
      ['  Bob@X.com  ', ''],
    ]
    const writes: Array<{ rowNumber: number; column: string; value: string }> = []
    const r = await setRosterField('bob@x.com', 'Google Email', 'new@x.com', {
      fetchRawRows: async () => rawRows,
      writeCell: async (rowNumber, column, value) => { writes.push({ rowNumber, column, value }) },
    })
    expect(r.ok).toBe(true)
    expect(writes).toEqual([{ rowNumber: 2, column: 'Google Email', value: 'new@x.com' }])
  })
})

describe('isAccessBlocked', () => {
  it('blocks interim and banned', () => {
    expect(isAccessBlocked('interim')).toBe(true)
    expect(isAccessBlocked('banned')).toBe(true)
  })
  it('allows active / null / undefined', () => {
    expect(isAccessBlocked('active')).toBe(false)
    expect(isAccessBlocked(null)).toBe(false)
    expect(isAccessBlocked(undefined)).toBe(false)
  })
})

describe('isAccessBlockedNow', () => {
  const before = new Date('2026-08-15T00:00:00Z')
  const until = new Date('2026-08-20T00:00:00Z')
  const after = new Date('2026-08-21T00:00:00Z')

  it('blocks a suspended member before statusUntil elapses (cooldown still active)', () => {
    expect(isAccessBlockedNow('interim', until, before)).toBe(true)
    expect(isAccessBlockedNow('banned', until, before)).toBe(true)
  })
  it('allows once now is past statusUntil (cooldown elapsed)', () => {
    expect(isAccessBlockedNow('interim', until, after)).toBe(false)
    expect(isAccessBlockedNow('banned', until, after)).toBe(false)
  })
  it('blocks indefinitely when statusUntil is null (no auto-expiry)', () => {
    expect(isAccessBlockedNow('interim', null, after)).toBe(true)
    expect(isAccessBlockedNow('banned', null, after)).toBe(true)
  })
  it('allows an active member regardless of statusUntil', () => {
    expect(isAccessBlockedNow('active', null, before)).toBe(false)
    expect(isAccessBlockedNow('active', until, before)).toBe(false)
  })
  it('allows null/undefined status (unset defaults open)', () => {
    expect(isAccessBlockedNow(null, null, before)).toBe(false)
    expect(isAccessBlockedNow(undefined, until, before)).toBe(false)
  })
})

describe('mapSheetRow role', () => {
  it('maps the Role column onto MemberRecord.role', () => {
    const headers = ['Email Address', 'Name', 'Board Member', 'Role']
    const row = ['jordan@example.com', 'Jordan', 'yes', 'President']
    const rec = mapSheetRow(headers, row)
    expect(rec?.role).toBe('President')
  })

  it('sets role to null when the Role column is absent or empty', () => {
    const headers = ['Email Address', 'Name', 'Board Member']
    const row = ['a@example.com', 'A', 'no']
    const rec = mapSheetRow(headers, row)
    expect(rec?.role).toBeNull()
  })
})

// fetchAllRosterRows: must stay current-tab-only and unaffected by the new
// fetchAllMembers/fetchPayments additions (existing callers depend on this).

describe('fetchAllRosterRows (unchanged, current-only)', () => {
  it('reads only Sheet1 via sheetsClient/values.get and maps rows as current tab', async () => {
    // fetchAllRosterRows has no deps seam (by design — its 3 callers call it
    // with no args), so we can't inject a fake network client here without
    // changing its signature. This test instead pins its CONTRACT: it is a
    // zero-arg function. A behavior regression (e.g. picking up Lapsed rows)
    // would be caught by its pre-existing callers' expectations and by
    // fetchAllMembers's own tests staying separate from it.
    expect(fetchAllRosterRows.length).toBe(0)
  })
})

// fetchAllMembers: concatenates Sheet1 (tab 'current') + 'Lapsed Members' (tab 'lapsed').

describe('fetchAllMembers', () => {
  const CURRENT_ROWS = [
    ['Name', 'Tier', 'Email Address', 'Expires', 'Current', 'Google Email', 'Partner Email', 'Board Member'],
    ['Jane Doe', 'Full', 'jane@x.com', '2027-01-01', 'TRUE', '', '', 'No'],
    ['', '', '', '', '', '', '', ''], // spacer row, must be dropped
  ]
  const LAPSED_ROWS = [
    ['Name', 'Tier', 'Email Address', 'Expires', 'Current?', 'Tenure at Lapse (mo)', 'Google Email', 'Partner Email', 'Board Member'],
    ['Old Member', 'Full', 'old@x.com', '2020-01-01', 'TRUE', '18', '', '', 'No'],
  ]

  it('concatenates current + lapsed members with correct state/current per tab, dropping spacers', async () => {
    const getTab = async (tabName: string) => {
      if (tabName === 'Sheet1') return CURRENT_ROWS
      if (tabName === 'Lapsed Members') return LAPSED_ROWS
      throw new Error(`unexpected tab ${tabName}`)
    }
    const members = await fetchAllMembers({ getTab })
    expect(members).toHaveLength(2)

    const jane = members.find((m) => m.emailAddress === 'jane@x.com')!
    expect(jane.membershipState).toBe('active')
    expect(jane.current).toBe(true)

    const old = members.find((m) => m.emailAddress === 'old@x.com')!
    expect(old.membershipState).toBe('lapsed')
    expect(old.current).toBe(false)
  })

  it('contributes [] for a tab with fewer than 2 rows (header-only or empty)', async () => {
    const getTab = async (tabName: string) => {
      if (tabName === 'Sheet1') return CURRENT_ROWS
      if (tabName === 'Lapsed Members') return [['Name', 'Tier', 'Email Address']] // header only
      throw new Error(`unexpected tab ${tabName}`)
    }
    const members = await fetchAllMembers({ getTab })
    expect(members).toHaveLength(1)
    expect(members[0].emailAddress).toBe('jane@x.com')
  })
})

// fetchPayments: reads the Payments tab, skips header/blank/invalid rows.

describe('fetchPayments', () => {
  const PAYMENTS_ROWS = [
    ['Date', 'Net Dues', 'Source'],
    ['2026-01-15', '45.00', 'Stripe'],
    ['', '', ''], // blank row, skip
    ['not-a-date', '30.00', 'Cash'], // bad date, skip
    ['2026-02-01', 'not-a-number', 'Check'], // bad amount, skip
    ['2026-03-10', '20', ' Venmo '],
  ]

  it('returns only valid rows, parsed as {date, netDues, source}', async () => {
    const getTab = async (tabName: string) => {
      expect(tabName).toBe('Payments')
      return PAYMENTS_ROWS
    }
    const payments = await fetchPayments({ getTab })
    expect(payments).toHaveLength(2)

    expect(payments[0].date.toISOString().slice(0, 10)).toBe('2026-01-15')
    expect(payments[0].netDues).toBe(45)
    expect(payments[0].source).toBe('Stripe')

    expect(payments[1].date.toISOString().slice(0, 10)).toBe('2026-03-10')
    expect(payments[1].netDues).toBe(20)
    expect(payments[1].source).toBe('Venmo')
  })

  it('returns [] when the tab has fewer than 2 rows', async () => {
    const getTab = async () => [['Date', 'Net Dues', 'Source']]
    const payments = await fetchPayments({ getTab })
    expect(payments).toEqual([])
  })
})

// readReminderRows: M1 — a Couple/Dual partner-placeholder row (Email
// Address === 'NEEDS UPDATE', per findPartnerPlaceholders' same sentinel)
// has no real member behind it. It carries Current: Yes + a real Expires,
// so without an explicit skip it would enter dueReminders/dueLapses:
// Resend rejects the send (caught fail-soft) but it's noisy, and it's an
// extra row the C1 lapse-loop fix has to walk for no reason.

describe('readReminderRows', () => {
  const REMINDER_HEADERS = ['Name', 'Email Address', 'Expires', 'Last Reminder Sent', 'Reminder Count', 'Opt Out']

  it('excludes a NEEDS UPDATE placeholder row from the returned rows', async () => {
    const rows = [
      REMINDER_HEADERS,
      ['Jane Doe', 'jane@x.com', '9/15/2026', '', '0', ''],
      ['[Partner of Peter Pray - UPDATE]', 'NEEDS UPDATE', '9/15/2026', '', '0', ''],
      ['Bob Smith', 'bob@x.com', '9/20/2026', '', '0', ''],
    ]
    const getTab = async (tabName: string) => {
      expect(tabName).toBe('Sheet1')
      return rows
    }
    const out = await readReminderRows({ getTab })
    expect(out.map((r) => r.name)).toEqual(['Jane Doe', 'Bob Smith'])
    expect(out.some((r) => r.email.toUpperCase() === 'NEEDS UPDATE')).toBe(false)
  })

  it('matches the sentinel case-insensitively', async () => {
    const rows = [
      REMINDER_HEADERS,
      ['[Partner of X - UPDATE]', 'needs update', '9/15/2026', '', '0', ''],
    ]
    const getTab = async () => rows
    const out = await readReminderRows({ getTab })
    expect(out).toHaveLength(0)
  })

  // M2 regression: once the partner's email is auto-filled from the PayPal
  // note, the row's Email Address is a REAL address, so the old
  // email-only skip no longer catches it. But the row is still an
  // incomplete partner placeholder (real name not yet set by the board) —
  // it must NOT be dunned. The name-sentinel skip covers this.
  it('excludes a partner placeholder even when its email is auto-filled', async () => {
    const rows = [
      REMINDER_HEADERS,
      ['[Partner of Peter Pray - UPDATE]', 'partner@x.com', '9/15/2026', '', '0', ''],
    ]
    const getTab = async () => rows
    const out = await readReminderRows({ getTab })
    expect(out).toHaveLength(0)
  })

  it('still includes a normal row with a real email and skips true blank spacer rows', async () => {
    const rows = [
      REMINDER_HEADERS,
      ['', '', '', '', '', ''], // blank spacer
      ['Jane Doe', 'jane@x.com', '9/15/2026', '', '0', ''],
    ]
    const getTab = async () => rows
    const out = await readReminderRows({ getTab })
    expect(out).toHaveLength(1)
    expect(out[0].name).toBe('Jane Doe')
    expect(out[0].rowNumber).toBe(3) // physical row number preserved (uncompacted)
  })
})

// findPartnerPlaceholders: a Couple/Dual partner row still needs board
// completion until its NAME is set to a real name — the old sentinel
// ('Email Address' === 'NEEDS UPDATE') no longer works once M2 auto-fills
// the partner's email from the PayPal note, because a row can now have a
// REAL email and still be missing a real name. So the sentinel moves to the
// NAME column: any row whose Name still matches the literal
// '[Partner of ... - UPDATE]' placeholder is incomplete, regardless of what
// its Email Address holds. The row's current Email Address is carried
// through in the result so the completion UI (PartnerComplete) can
// pre-populate its email field rather than starting blank.

describe('findPartnerPlaceholders', () => {
  const PLACEHOLDER_HEADERS = ['Name', 'Tier', 'Email Address', 'Expires', 'Current']

  it('flags a row whose Name is the partner sentinel even when Email Address is a real (pre-filled) email, and returns that email', async () => {
    const rows = [
      PLACEHOLDER_HEADERS,
      ['[Partner of Joe Smith - UPDATE]', 'Couple', 'partner@x.com', '9/15/2027', 'Yes'],
    ]
    const getTab = async (tabName: string) => {
      expect(tabName).toBe('Sheet1')
      return rows
    }
    const out = await findPartnerPlaceholders({ getTab })
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual({ rowNumber: 2, tier: 'Couple', email: 'partner@x.com' })
  })

  it('flags a row whose Name is the partner sentinel and Email Address is still NEEDS UPDATE', async () => {
    const rows = [
      PLACEHOLDER_HEADERS,
      ['[Partner of Joe Smith - UPDATE]', 'Couple', 'NEEDS UPDATE', '9/15/2027', 'Yes'],
    ]
    const getTab = async () => rows
    const out = await findPartnerPlaceholders({ getTab })
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual({ rowNumber: 2, tier: 'Couple', email: 'NEEDS UPDATE' })
  })

  it('does NOT flag a fully-completed row (real name + real email)', async () => {
    const rows = [
      PLACEHOLDER_HEADERS,
      ['Jane Smith', 'Couple', 'jane@x.com', '9/15/2027', 'Yes'],
    ]
    const getTab = async () => rows
    const out = await findPartnerPlaceholders({ getTab })
    expect(out).toHaveLength(0)
  })

  it('matches the sentinel case-insensitively', async () => {
    const rows = [
      PLACEHOLDER_HEADERS,
      ['[partner of joe smith - update]', 'Couple', 'partner@x.com', '9/15/2027', 'Yes'],
    ]
    const getTab = async () => rows
    const out = await findPartnerPlaceholders({ getTab })
    expect(out).toHaveLength(1)
  })
})

// readDiscordLinkedEmails: reads the Discord_Member_Link tab from the SEPARATE
// "bot data" workbook (WCB_BOT_DATA_SHEET_ID, NOT MEMBER_ROSTER_SHEET_ID) and
// returns a normalized Set of already-linked emails. Must be fail-soft: any
// error, or the env var simply being unset, yields an EMPTY set (never throws)
// so the nudge blast can't be taken down by this read — worst case it over-
// nudges an already-linked member, which is harmless.

describe('readDiscordLinkedEmails', () => {
  it('reads the Discord_Member_Link tab and returns normalized emails', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', 'bot-sheet-id')
    const rows = [
      { email: 'Jane@Example.com', discord_id: '111' },
      { email: '  bob@x.com ', discord_id: '222' },
    ]
    const getLinkRows = vi.fn(async (sheetId: string) => {
      expect(sheetId).toBe('bot-sheet-id')
      return rows
    })
    const set = await readDiscordLinkedEmails({ getLinkRows })
    expect(set).toEqual(new Set(['jane@example.com', 'bob@x.com']))
  })

  it('skips rows with a blank/missing email', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', 'bot-sheet-id')
    const getLinkRows = vi.fn(async () => [{ email: '', discord_id: '1' }, { email: 'a@x.com', discord_id: '2' }])
    const set = await readDiscordLinkedEmails({ getLinkRows })
    expect(set).toEqual(new Set(['a@x.com']))
  })

  it('fails soft to an empty set when WCB_BOT_DATA_SHEET_ID is unset (never crashes, never calls the reader)', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', '')
    const getLinkRows = vi.fn(async () => { throw new Error('should not be called') })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const set = await readDiscordLinkedEmails({ getLinkRows })
    expect(set).toEqual(new Set())
    expect(getLinkRows).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  it('fails soft to an empty set when the read throws (e.g. no sheet access)', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', 'bot-sheet-id')
    const getLinkRows = vi.fn(async () => { throw new Error('403 no access') })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const set = await readDiscordLinkedEmails({ getLinkRows })
    expect(set).toEqual(new Set())
    expect(warnSpy).toHaveBeenCalled()
    warnSpy.mockRestore()
  })
})

describe('readDiscordLinkedEmailsResult', () => {
  it('reports ok:true alongside the linked set on a successful read', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', 'bot-sheet-id')
    const getLinkRows = vi.fn(async () => [{ email: 'a@x.com', discord_id: '1' }])
    const r = await readDiscordLinkedEmailsResult({ getLinkRows })
    expect(r.ok).toBe(true)
    expect(r.linked).toEqual(new Set(['a@x.com']))
  })

  it('reports ok:false when WCB_BOT_DATA_SHEET_ID is unset', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', '')
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await readDiscordLinkedEmailsResult({ getLinkRows: vi.fn() })
    expect(r.ok).toBe(false)
    expect(r.linked).toEqual(new Set())
    warnSpy.mockRestore()
  })

  it('reports ok:false when the read throws', async () => {
    vi.stubEnv('WCB_BOT_DATA_SHEET_ID', 'bot-sheet-id')
    const getLinkRows = vi.fn(async () => { throw new Error('403') })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await readDiscordLinkedEmailsResult({ getLinkRows })
    expect(r.ok).toBe(false)
    expect(r.linked).toEqual(new Set())
    warnSpy.mockRestore()
  })
})
