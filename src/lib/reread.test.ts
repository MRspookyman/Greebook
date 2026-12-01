import { describe, expect, it } from 'vitest'
import { letterFor } from './letter'
import { comesBack, earlyKey, fmtThen, isFromBefore, readingAgain, tuckedBy } from './reread'
import { fmtStamp } from './time'
import { emptyDb, type Book, type Db, type Profile, type Reading, type Slip } from './types'

const T2024 = '2024-02-01T20:00:00.000Z'
const AGAIN = '2026-11-20T20:00:00.000Z'

const reading = (changes: Partial<Reading>): Reading => ({
  id: 'again', user_id: 'yo', book_id: 'canto', unit: 'paginas', total: 200, position: 60, status: 'leyendo',
  started_on: null, finished_on: null, rating: null, created_at: AGAIN, updated_at: '', deleted_at: null, ...changes,
})
const slip = (id: string, page: number, changes: Partial<Slip> = {}): Slip => ({
  id, user_id: 'yo', book_id: 'canto', kind: 'nota', page, at: page / 200, body: id, seen_at: null, loved: false,
  created_at: '2024-02-10T20:00:00+00:00', updated_at: '', deleted_at: null, ...changes,
})
const theirs = (id: string, page: number, seen: string | null, changes: Partial<Slip> = {}) => slip(id, page, { user_id: 'tu', seen_at: seen, ...changes })

const now = reading({})
const first = reading({ id: 'first', status: 'terminado', position: 200, finished_on: '2024-02-22', created_at: T2024 })
const world = (slips: Slip[], readings: Reading[] = [first, now]): Db => ({
  ...emptyDb(),
  profiles: { yo: { id: 'yo', partner_id: 'tu' } as Profile, tu: { id: 'tu', partner_id: 'yo' } as Profile },
  books: { canto: { id: 'canto', title: 'Canto', author: '', deleted_at: null, created_at: '' } as Book },
  readings: Object.fromEntries(readings.map((one) => [one.id, one])),
  slips: Object.fromEntries(slips.map((one) => [one.id, one])),
})
const ids = (slips: Slip[]) => slips.map(({ id }) => id)

describe('releer', () => {
  it('es tener abierto un libro que ya se había terminado', () => {
    expect(readingAgain(world([]), 'yo', 'canto')).toEqual({ reading: now, before: 1 })
    expect(readingAgain(world([], [now]), 'yo', 'canto')).toBeNull()
    expect(readingAgain(world([], [{ ...first, status: 'dejado' }, now]), 'yo', 'canto')).toBeNull()
    expect(readingAgain(world([], [first, { ...now, status: 'terminado' }]), 'yo', 'canto')).toBeNull()
    // The other is reading it for the first time, whatever I have done.
    expect(readingAgain(world([], [first, { ...now, user_id: 'tu' }]), 'tu', 'canto')).toBeNull()
  })

  it('lo de entonces es lo que ya estaba y ya conocía', () => {
    const before = (one: Slip) => isFromBefore(one, now)
    expect(before(slip('mia', 70))).toBe(true)
    expect(before(slip('de ahora', 70, { created_at: '2026-11-21T20:00:00Z' }))).toBe(false)
    expect(before(theirs('encontrada entonces', 70, '2024-02-11T20:00:00Z'))).toBe(true)
    expect(before(theirs('sin encontrar', 70, null))).toBe(false)
    expect(before(theirs('encontrada en esta', 70, '2026-11-22T20:00:00Z'))).toBe(false)
    expect(before(theirs('escondida', 70, null, { body: null, locked: true }))).toBe(false)
    expect(before(slip('opinión', 0, { page: null, at: null }))).toBe(false)
    // Even in the same instant, however it is written down.
    expect(before(slip('justo', 70, { created_at: '2026-11-20T20:00:00+00:00' }))).toBe(false)
  })

  it('vuelve solo lo de las páginas de esa noche, en orden', () => {
    const thing = slip('flor', 90, { kind: 'cosa', thing: { type: 'flor', flower: 'violeta' } })
    const db = world([slip('96', 96), thing, theirs('77', 77, '2024-02-11T20:00:00Z'), slip('60', 60), slip('97', 97), slip('primera', 0), slip('200', 200), theirs('nueva', 80, null)])
    expect(ids(comesBack(db, now, 60, 96))).toEqual(['77', 'flor', '96'])
    expect(ids(comesBack(db, now, 0, 60))).toEqual(['primera', '60'])
    expect(ids(comesBack(db, now, 97, 200))).toEqual(['200'])
    expect(comesBack(db, now, 96, 60)).toEqual([])
    expect(comesBack(world([slip('77', 77)], [now]), now, 60, 96)).toEqual([])
  })

  it('en otra edición o en Kindle, vuelve en el mismo punto del libro', () => {
    const kindle = { ...now, unit: 'porcentaje' as const, total: 100, position: 30 }
    expect(ids(comesBack(world([slip('77', 77), slip('97', 97)], [first, kindle]), kindle, 30, 45))).toEqual(['77'])
  })

  it('lo que queda por delante se guarda hasta llegar, solo para quien relee y solo esta vez', () => {
    const db = world([slip('atrás', 40), slip('aquí', 60), slip('delante', 61), theirs('suya', 90, '2024-02-11T20:00:00Z'), theirs('nueva', 90, null)])
    const tucked = (user: string, early = new Set<string>(), where = db) => Object.values(where.slips).filter((one) => tuckedBy(where, user, early)(one)).map(({ id }) => id)
    expect(tucked('yo')).toEqual(['delante', 'suya'])
    expect(tucked('tu')).toEqual([])
    expect(tucked('yo', new Set([earlyKey(now, db.slips.delante)]))).toEqual(['suya'])
    expect(tucked('yo', new Set([earlyKey(first, db.slips.delante)]))).toEqual(['delante', 'suya'])
    expect(tucked('yo', new Set(), { ...db, readings: { first, again: { ...now, status: 'terminado' } } })).toEqual([])
  })

  it('se dice cuándo fue', () => {
    expect([fmtThen('2024-02-10T12:00:00', '2026-12-01'), fmtThen('2026-03-03T12:00:00', '2026-12-01'), fmtStamp('2024-02-09')]).toEqual(['en 2024', 'el 3 de marzo', '9 feb 2024'])
  })
})

describe('las cosas de la carta', () => {
  const flower = { kind: 'cosa' as const, thing: { type: 'flor' as const, flower: 'violeta' as const } }
  const db = world([
    slip('mía y encontrada', 10, { ...flower, seen_at: 'x' }), slip('mía, aún sorpresa', 20, flower), theirs('suya y encontrada', 30, 'x', flower),
    theirs('suya, por encontrar', 40, null, flower), theirs('escondida', 50, null, { ...flower, thing: null, body: null, locked: true }),
    slip('de otro año', 60, { ...flower, seen_at: 'x', created_at: '2025-01-01T10:00:00Z' }), slip('nota', 70, { seen_at: 'x' }),
  ])

  it('son las que ya no son sorpresa para nadie', () => {
    expect(ids(letterFor(db, 'yo', 2024)!.things)).toEqual(['mía y encontrada', 'suya y encontrada'])
  })

  it('a solas no hay a quién sorprender', () => {
    const alone = { ...db, profiles: { yo: { ...db.profiles.yo, partner_id: null } } }
    expect(ids(letterFor(alone, 'yo', 2024)!.things)).toContain('mía, aún sorpresa')
  })
})
