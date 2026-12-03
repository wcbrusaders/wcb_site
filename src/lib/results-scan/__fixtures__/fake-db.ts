// Tiny in-memory stand-in for the Prisma calls the results-scan code makes (tests only).
// Supports equality, { in }, { not } where-clauses (OR is ignored — callers re-filter in memory).
/* eslint-disable @typescript-eslint/no-explicit-any */

type Row = Record<string, any>

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === 'OR' || k === 'AND') return true
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('in' in v) return v.in.includes(row[k])
      if ('not' in v) return row[k] !== v.not
      if ('some' in v) return true
      return true
    }
    return row[k] === v
  })
}

let seq = 0
function table(rows: Row[], extra: (r: Row, args: any) => Row = (r) => r) {
  return {
    rows,
    findMany: async (args: any = {}) => rows.filter((r) => matches(r, args.where)).map((r) => extra({ ...r }, args)),
    findUnique: async (args: any) => { const r = rows.find((x) => matches(x, args.where)); return r ? extra({ ...r }, args) : null },
    create: async (args: any) => { const r = { id: `new${++seq}`, ...args.data }; rows.push(r); return { ...r } },
    createMany: async (args: any) => { for (const d of args.data) rows.push({ id: `new${++seq}`, ...d }); return { count: args.data.length } },
    update: async (args: any) => { const r = rows.find((x) => matches(x, args.where)); if (!r) throw new Error('not found'); Object.assign(r, args.data); return { ...r } },
    updateMany: async (args: any) => { const hit = rows.filter((x) => matches(x, args.where)); hit.forEach((r) => Object.assign(r, args.data)); return { count: hit.length } },
  }
}

export function fakeDb(seed: { competitions?: Row[]; entries?: Row[]; members?: Row[]; findings?: Row[] } = {}) {
  const competitions = seed.competitions ?? []
  const entries = seed.entries ?? []
  const members = seed.members ?? []
  const findings = seed.findings ?? []
  const db: any = {
    competition: table(competitions, (c, args) => {
      if (args?.include?.entries) c.entries = entries.filter((e) => e.competitionId === c.id)
      if (args?.include?.findings) c.findings = findings.filter((f) => f.competitionId === c.id)
      return c
    }),
    compEntry: table(entries),
    member: table(members),
    resultFinding: table(findings, (f, args) => {
      if (args?.include?.competition) f.competition = competitions.find((c) => c.id === f.competitionId)
      return f
    }),
  }
  return db
}
