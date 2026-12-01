import { describe, expect, it } from 'vitest'
import { bookViews } from './model'
import { isLeftBy, noteGroups } from './noteBooks'
import { guessPosition, paceOf } from './pace'
import { fmtAgo, recallFor } from './recall'
import { canSee, isNew, mailbox, stopsOf } from './slips'
import { emptyDb, type Book, type Db, type Reading, type Session, type Slip } from './types'
import { wearOfAll } from './wear'

const book = (id: string) => ({ id, title: `Libro ${id}`, author: '', pages: 600, deleted_at: null }) as Book
const reading = (extra: Partial<Reading> = {}) =>
  ({ id: 'r', user_id: 'yo', book_id: 'b', unit: 'paginas', total: 600, position: 142, status: 'leyendo', finished_on: null, rating: null, created_at: '1', updated_at: '1', deleted_at: null, ...extra }) as Reading
let n = 0
const session = (day: string, from_pos: number, to_pos: number, minutes: number | null, extra: Partial<Session> = {}) =>
  ({ id: `s${++n}`, reading_id: 'r', user_id: 'yo', day, started_at: `${day}T20:00:00.000Z`, from_pos, to_pos, minutes, place: null, created_at: `${day}T21:00:00.000Z`, deleted_at: null, ...extra }) as Session
const slip = (extra: Partial<Slip> = {}) =>
  ({ id: `n${++n}`, user_id: 'yo', book_id: 'b', kind: 'nota', page: 100, at: 100 / 600, body: 'texto', seen_at: null, loved: false, hidden: false, created_at: '2026-11-01T20:00:00Z', deleted_at: null, ...extra }) as Slip
function room(sessions: Session[], slips: Slip[] = [], readings: Reading[] = [reading()]): Db {
  return {
    ...emptyDb(),
    books: { b: book('b') },
    readings: Object.fromEntries(readings.map((r) => [r.id, r])),
    sessions: Object.fromEntries(sessions.map((s) => [s.id, s])),
    slips: Object.fromEntries(slips.map((s) => [s.id, s])),
  }
}

describe('tu ritmo', () => {
  const three = () => [session('2026-11-01', 0, 40, 80), session('2026-11-03', 40, 90, 50), session('2026-11-05', 90, 142, 104)]

  it('es el de en medio de tus veladas con ese libro', () => {
    expect(paceOf(room(three()), reading())).toBe(0.5)
    expect(paceOf(room([session('2026-10-30', 0, 10, 10), session('2026-11-01', 10, 40, 60), session('2026-11-03', 40, 90, 50), session('2026-11-05', 90, 142, 104)]), reading())).toBe(0.75)
  })
  it('con pocas veladas, o sin minutos apuntados, no se sabe', () => {
    expect(paceOf(room([]), reading())).toBeNull()
    expect(paceOf(room(three().slice(1)), reading())).toBeNull()
    expect(paceOf(room([...three().slice(1), session('2026-11-01', 0, 40, null)]), reading())).toBeNull()
  })
  it('no mezcla páginas con porcentajes: las veladas de antes de cambiar cómo se cuenta no valen', () => {
    // It was counted in pages up to the 142, which is 24 %. Since then, in %.
    expect(paceOf(room(three()), reading({ unit: 'porcentaje', total: 100, position: 24 }))).toBeNull()
    const since = [session('2026-11-07', 24, 28, 40), session('2026-11-08', 28, 32, 40), session('2026-11-09', 32, 36, 40)]
    expect(paceOf(room([...three(), ...since.slice(0, 2)]), reading({ unit: 'porcentaje', total: 100, position: 32 }))).toBeNull()
    expect(paceOf(room([...three(), ...since]), reading({ unit: 'porcentaje', total: 100, position: 36 }))).toBeCloseTo(0.1)
  })
  it('una velada antigua apuntada después ni cuenta ni estorba; las quitadas y las de otra lectura tampoco', () => {
    expect(paceOf(room([
      ...three(), session('2026-11-04', 95, 95, 30), session('2026-11-06', 142, 300, 10, { deleted_at: 'x' }),
      session('2026-11-06', 142, 400, 10, { reading_id: 'otra' }),
    ]), reading())).toBe(0.5)
  })
  it('solo cuentan las ocho últimas', () => {
    const slow = Array.from({ length: 10 }, (_, i) => session(`2026-10-${10 + i}`, i, i + 1, 10))
    const quick = Array.from({ length: 8 }, (_, i) => session(`2026-11-${10 + i}`, 10 + i * 10, 20 + i * 10, 10))
    expect(paceOf(room([...slow, ...quick]), reading({ position: 90 }))).toBe(1)
  })

  it('el cálculo parte de donde lo dejaste y nunca da el libro por terminado', () => {
    expect(guessPosition({ position: 142, total: 600 }, 0.6, 40)).toBe(166)
    expect(guessPosition({ position: 142, total: 600 }, 0.001, 1)).toBe(142)
    expect(guessPosition({ position: 590, total: 600 }, 1, 200)).toBe(599)
    expect(guessPosition({ position: 600, total: 600 }, 1, 20)).toBe(600)
  })
})

describe('¿por dónde iba?', () => {
  const lit = '2026-12-01T21:00:00'
  const last = (day: string, place: string | null = 'en el tren') => session(day, 100, 142, 40, { place })

  it('aparece cuando hace una semana que no lo lees, con el sitio', () => {
    expect(recallFor(room([last('2026-11-25')]), reading(), lit)).toBeNull()
    expect(recallFor(room([last('2026-11-24')]), reading(), lit)).toEqual({ nights: 7, place: 'en el tren', note: null })
    expect(recallFor(room([last('2026-11-19', null)]), reading(), lit)?.place).toBeNull()
  })
  it('cuenta por noches: de madrugada sigue siendo la noche de antes', () => {
    expect(recallFor(room([last('2026-11-24')]), reading(), '2026-12-01T01:30:00')).toBeNull()
    expect(recallFor(room([last('2026-11-24')]), reading(), '2026-12-01T05:00:00')?.nights).toBe(7)
  })
  it('vale la última velada con esa lectura, aunque otra se apuntara después', () => {
    const past = session('2026-11-10', 142, 142, 20, { created_at: '2026-11-30T20:00:00Z', started_at: null, place: 'en la cama' })
    expect(recallFor(room([last('2026-11-19'), past]), reading(), lit)).toMatchObject({ nights: 12, place: 'en el tren' })
    expect(recallFor(room([last('2026-11-19'), session('2026-11-30', 0, 10, 5, { reading_id: 'otra' })]), reading(), lit)?.nights).toBe(12)
  })
  it('sin veladas, o en la primera página, no hay nada que recordar', () => {
    expect(recallFor(room([]), reading(), lit)).toBeNull()
    expect(recallFor(room([last('2026-11-01')]), reading({ position: 0 }), lit)).toBeNull()
  })
  it('enseña tu última nota de lo que ya has leído, y nunca las suyas ni las de más adelante', () => {
    const slips = [
      slip({ id: 'vieja', at: 0.2, created_at: '2026-11-02T20:00:00Z' }),
      slip({ id: 'ultima', at: 0.1, created_at: '2026-11-10T20:00:00Z' }),
      slip({ id: 'suya', user_id: 'tu', at: 0.15, created_at: '2026-11-20T20:00:00Z' }),
      slip({ id: 'adelante', at: 0.5, created_at: '2026-11-21T20:00:00Z' }),
      slip({ id: 'valoracion', at: null, page: null, created_at: '2026-11-22T20:00:00Z' }),
      slip({ id: 'cosa', kind: 'cosa', thing: { type: 'foto' }, at: 0.1, created_at: '2026-11-23T20:00:00Z' }),
      slip({ id: 'rota', at: 0.1, created_at: '2026-11-24T20:00:00Z', deleted_at: 'x' }),
    ]
    expect(recallFor(room([last('2026-11-19')], slips), reading(), lit)?.note?.id).toBe('ultima')
    // The one written on the very page where it was left counts.
    expect(recallFor(room([last('2026-11-19')], [slip({ id: 'aqui', page: 142, at: 0.23667 })]), reading(), lit)?.note?.id).toBe('aqui')
  })

  it('dice cuánto hace con palabras', () => {
    expect([7, 44, 45, 61, 300, 349, 350, 540, 600, 1100].map(fmtAgo)).toEqual([
      'Hace 7 días', 'Hace 44 días', 'Hace dos meses', 'Hace dos meses', 'Hace diez meses', 'Hace once meses',
      'Hace un año', 'Hace un año', 'Hace 2 años', 'Hace 3 años',
    ])
  })
})

describe('hojear lo que dejasteis', () => {
  const flower = { type: 'flor', flower: 'violeta' } as const
  const mineNote = slip({ id: 'mia', page: 38, at: 38 / 600, created_at: '2026-11-08T20:00:00Z' })
  const theirThing = slip({ id: 'suya', user_id: 'tu', kind: 'cosa', thing: flower, body: '', page: 38, at: 38 / 600, created_at: '2026-11-06T20:00:00Z' })
  const locked = slip({ id: 'cerrada', user_id: 'tu', kind: 'cosa', thing: null, body: null, locked: true, hidden: true, page: 310, at: 310 / 600 })
  const theirNote = slip({ id: 'nota', user_id: 'tu', page: 96, at: 96 / 600, seen_at: '2026-11-20T20:00:00Z' })
  const db = room([], [locked, theirNote, mineNote, theirThing, slip({ id: 'valoracion', at: null, page: null }), slip({ id: 'rota', deleted_at: 'x' })])

  it('solo las páginas con algo, en orden, con las notas y las cosas juntas', () => {
    expect(stopsOf(db, 'b', { unit: 'paginas', total: 600 }).map(({ place, slips }) => [place, slips.map((s) => s.id)])).toEqual([
      ['p. 38', ['suya', 'mia']], ['p. 96', ['nota']], ['p. 310', ['cerrada']],
    ])
  })
  it('en la edición de quien hojea: lo que allí cae en el mismo punto va junto', () => {
    const close = room([], [slip({ id: 'x', at: 0.101 }), slip({ id: 'y', at: 0.109 })])
    expect(stopsOf(close, 'b', { unit: 'porcentaje', total: 100 }).map(({ place, slips }) => [place, slips.length])).toEqual([['11 %', 2]])
    expect(stopsOf(close, 'b', { unit: 'paginas', total: 1000 })).toHaveLength(2)
    expect(stopsOf(close, 'otro', undefined)).toEqual([])
  })
  it('lo escondido no se ve, y solo es nuevo lo suyo que puedes ver y no has abierto', () => {
    expect([mineNote, theirThing, theirNote, locked].map((s) => canSee(s, 'yo'))).toEqual([true, true, true, false])
    expect([mineNote, theirThing, theirNote, locked].map((s) => isNew(s, 'yo'))).toEqual([false, true, false, false])
    // Its words have arrived but not yet what it is.
    expect(canSee({ ...theirThing, thing: null }, 'yo')).toBe(false)
  })
  it('las cosas también cuentan en «Las notas»', () => {
    const [bundle] = mailbox(db, 'yo')
    expect(bundle.slips.map((s) => s.id)).toEqual(['suya', 'mia', 'nota', 'cerrada'])
    expect([bundle.unread, bundle.ahead]).toEqual([1, 1])
  })
  it('del lomo asoma un papel de cada uno; si no caben, antes los que faltan por descubrir', () => {
    expect(wearOfAll(db, bookViews(db, 'yo'), 'yo').get('b')?.papers).toEqual([
      { mine: false, fresh: true }, { mine: true, fresh: false }, { mine: false, fresh: false }, { mine: false, fresh: false },
    ])
    const many = room([], [...Array.from({ length: 6 }, (_, i) => slip({ at: 0.1 + i / 100 })), slip({ user_id: 'tu', at: 0.9 })])
    expect(wearOfAll(many, bookViews(many, 'yo'), 'yo').get('b')?.papers.map((p) => p.fresh)).toEqual([false, false, false, true])
  })
})

describe('los libros de «Las notas»', () => {
  const now = reading({ id: 'now', book_id: 'leyendo' })
  const db = {
    ...emptyDb(),
    books: Object.fromEntries(['leyendo', 'releido', 'pila', 'dejado', 'vacio', 'suyo'].map((id) => [id, book(id)])),
    readings: Object.fromEntries([
      now,
      reading({ id: 'r1', book_id: 'releido', status: 'terminado', finished_on: '2025-03-01', created_at: '1' }),
      reading({ id: 'r2', book_id: 'releido', status: 'terminado', finished_on: '2026-03-01', created_at: '2' }),
      reading({ id: 'p', book_id: 'pila', status: 'pendiente', position: 0 }),
      reading({ id: 'd', book_id: 'dejado', status: 'dejado' }),
      reading({ id: 'v', book_id: 'vacio', status: 'terminado', finished_on: '2024-03-01' }),
      reading({ id: 's', book_id: 'suyo', user_id: 'tu', status: 'terminado', finished_on: '2026-05-01' }),
    ].map((r) => [r.id, r])),
    slips: Object.fromEntries([
      slip({ id: '1', book_id: 'leyendo', user_id: 'tu' }), slip({ id: '2', book_id: 'releido' }), slip({ id: '3', book_id: 'pila' }),
      slip({ id: '4', book_id: 'dejado' }), slip({ id: '5', book_id: 'suyo', user_id: 'tu', seen_at: 'x', loved: true }),
    ].map((s) => [s.id, s])),
  }
  const groups = () => noteGroups(mailbox(db, 'yo'), bookViews(db, 'yo'))

  it('se filtran por lo que falta, cómo los tenéis y el año en que se terminaron, como en la estantería', () => {
    expect(groups().map(({ value, books }) => [value, [...books].sort()])).toEqual([
      ['nuevos', ['leyendo']], ['leyendo', ['leyendo']], ['2026', ['releido', 'suyo']], ['2025', ['releido']],
      ['pendientes', ['pila']], ['dejados', ['dejado']],
    ])
  })
  it('lo que no encuentra ningún libro no se ofrece, y los libros sin nada dentro no cuentan', () => {
    expect(groups().some(({ value }) => value === '2024')).toBe(false)
    expect(noteGroups([], bookViews(db, 'yo'))).toEqual([])
    const seen = { ...db, slips: { ...db.slips, 1: { ...db.slips['1'], seen_at: 'x' } } }
    expect(noteGroups(mailbox(seen, 'yo'), bookViews(seen, 'yo')).some(({ value }) => value === 'nuevos')).toBe(false)
  })
  it('y dentro, por quién lo dejó o por lo que llegó', () => {
    const ids = (by: Parameters<typeof isLeftBy>[1]) => Object.values(db.slips).filter((s) => isLeftBy(s, by, 'yo')).map((s) => s.id)
    expect([ids('todas'), ids('suyas'), ids('mias'), ids('queridas')]).toEqual([['1', '2', '3', '4', '5'], ['1', '5'], ['2', '3', '4'], ['5']])
  })
})
