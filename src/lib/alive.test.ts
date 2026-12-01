import { describe, expect, it } from 'vitest'
import { canLeaveEmber, emberCaught, emberWaiting } from './ember'
import { refusal } from './limits'
import { serverKnows } from './model'
import { joined, MOON, moonName, moonPhase, skyFor, skyYears, SKY_H, SKY_W, starNights } from './sky'
import { thingsOf, waitingFor } from './slips'
import { emptyDb, type Book, type Db, type Profile, type Reading, type Session, type Slip } from './types'
import { isAnniversary, pastUrl, seasonOf, tenAtNight, weatherOf } from './weather'
import { wearFor, wearOfAll } from './wear'
import { bookViews } from './model'

const book = (id: string) => ({ id, title: `Libro ${id}`, author: '', pages: 200, deleted_at: null }) as Book
const reading = (id: string, user_id: string, book_id: string, extra: Partial<Reading> = {}) =>
  ({ id, user_id, book_id, unit: 'paginas', total: 200, position: 50, status: 'leyendo', finished_on: null, created_at: id, updated_at: id, deleted_at: null, ...extra }) as Reading
let n = 0
const session = (user_id: string, reading_id: string, day: string, extra: Partial<Session> = {}) =>
  ({ id: `s${++n}`, user_id, reading_id, day, minutes: 30, deleted_at: null, ...extra }) as Session

/** Yo and tú, both on book a; tú also on book b. */
function room(): Db {
  const db = emptyDb()
  db.books = { a: book('a'), b: book('b') }
  db.readings = { ya: reading('ya', 'yo', 'a'), ta: reading('ta', 'tu', 'a'), tb: reading('tb', 'tu', 'b') }
  return db
}
const night = (db: Db, day: string, theirs = 'ta') => {
  for (const s of [session('yo', 'ya', day), session('tu', theirs, day)]) db.sessions[s.id] = s
}

describe('el cielo', () => {
  it('hay una estrella por cada noche que leísteis los dos, y ninguna por las demás', () => {
    const db = room()
    night(db, '2026-01-10')
    night(db, '2026-01-12', 'tb')
    const alone = session('yo', 'ya', '2026-01-11')
    db.sessions[alone.id] = alone
    const { stars } = skyFor(db, 'yo', 'tu', 2026)
    expect(stars.map((star) => star.day)).toEqual(['2026-01-10', '2026-01-12'])
    expect(stars[0]).toMatchObject({ book: 'a', mine: ['Libro a'], theirs: ['Libro a'], minutes: 60 })
    expect(stars[1]).toMatchObject({ book: null, mine: ['Libro a'], theirs: ['Libro b'] })
    // Reading alone, each night of yours is one.
    expect(skyFor(db, 'yo', null, 2026).stars).toHaveLength(3)
    expect(skyFor(db, 'yo', 'tu', 2025).stars).toEqual([])
  })

  it('una estrella encendida no se mueve cuando llegan otras, ni al terminar el libro', () => {
    const db = room()
    for (let day = 10; day < 20; day++) night(db, `2026-02-${day}`, day % 3 ? 'ta' : 'tb')
    const before = skyFor(db, 'yo', 'tu', 2026).stars.map(({ day, x, y }) => ({ day, x, y }))
    for (let day = 10; day < 28; day++) night(db, `2026-05-${day}`, day % 2 ? 'ta' : 'tb')
    for (const id of ['ya', 'ta']) db.readings[id] = { ...db.readings[id], status: 'terminado' }
    const after = skyFor(db, 'yo', 'tu', 2026).stars.map(({ day, x, y }) => ({ day, x, y }))
    expect(after.slice(0, before.length)).toEqual(before)
  })

  it('un libro terminado por los dos, con tres noches juntos, es una constelación', () => {
    const db = room()
    night(db, '2026-03-01')
    night(db, '2026-03-02')
    for (const id of ['ya', 'ta']) db.readings[id] = { ...db.readings[id], status: 'terminado' }
    expect(skyFor(db, 'yo', 'tu', 2026).figures).toEqual([])
    night(db, '2026-03-03')
    const [figure] = skyFor(db, 'yo', 'tu', 2026).figures
    expect(figure).toMatchObject({ book: 'a', title: 'Libro a' })
    expect(figure.lines).toHaveLength(2)
    db.readings.ta = { ...db.readings.ta, status: 'leyendo' }
    expect(skyFor(db, 'yo', 'tu', 2026).figures).toEqual([])
  })

  it('un año entero cabe, sin estrellas repetidas, fuera del cielo ni detrás de la luna', () => {
    const db = room()
    for (let i = 0; i < 365; i++) {
      night(db, new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), i % 4 ? 'tb' : 'ta')
    }
    const { stars } = skyFor(db, 'yo', 'tu', 2026)
    expect(stars).toHaveLength(365)
    expect(new Set(stars.map((star) => `${star.x.toFixed(3)},${star.y.toFixed(3)}`)).size).toBe(365)
    for (const star of stars) {
      expect(star.x).toBeGreaterThan(0)
      expect(star.x).toBeLessThan(SKY_W)
      expect(star.y).toBeGreaterThan(0)
      expect(star.y).toBeLessThan(SKY_H)
      expect(Math.hypot(star.x - MOON.x, star.y - MOON.y)).toBeGreaterThan(MOON.r)
    }
  })

  it('sigue en pie si ya no está el libro o el marcapáginas de una noche', () => {
    const db = room()
    night(db, '2026-01-10')
    db.books = {}
    expect(skyFor(db, 'yo', 'tu', 2026).stars[0]).toMatchObject({ book: null, mine: [], theirs: [] })
    db.readings = {}
    expect(skyFor(db, 'yo', 'tu', 2026).stars).toHaveLength(1)
  })

  it('une los puntos por el camino más corto, y este año siempre tiene cielo', () => {
    expect(joined([[0, 0], [10, 0], [1, 0]])).toEqual([[0, 2], [2, 1]])
    expect(joined([[0, 0]])).toEqual([])
    expect(skyYears(['2024-05-01', '2024-06-01'], 2026)).toEqual([2026, 2024])
    expect(starNights([session('yo', 'r', '2026-01-02'), session('yo', 'r', '2026-01-01')], 'yo', null)).toEqual(['2026-01-01', '2026-01-02'])
  })

  it('la luna es la de verdad', () => {
    // Full on 3 January 2026; new on 18 January 2026.
    expect(moonName(moonPhase(new Date('2026-01-03T10:00:00Z')))).toBe('luna llena')
    expect(moonName(moonPhase(new Date('2026-01-18T20:00:00Z')))).toBe('luna nueva')
  })
})

describe('la lumbre', () => {
  // 22:30 in this machine's time, whatever its zone.
  const now = new Date(2026, 10, 30, 22, 30).getTime()
  const person = (id: string, extra: Partial<Profile> = {}) => ({ id, candle_lit_at: null, ember_left_at: null, ember_caught_at: null, ...extra }) as Profile
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString()

  it('espera a quien aún no ha encendido, solo esa noche', () => {
    expect(emberWaiting(person('tu'), person('yo', { ember_left_at: ago(1) }), now)).toBe(true)
    expect(emberWaiting(person('tu'), person('yo', { ember_left_at: ago(24) }), now)).toBe(false)
    expect(emberWaiting(person('tu', { candle_lit_at: ago(0.5) }), person('yo', { ember_left_at: ago(1) }), now)).toBe(false)
    expect(emberWaiting(person('tu'), null, now)).toBe(false)
    // At half past three it is still the same night; at four it is gone.
    const left = person('yo', { ember_left_at: ago(1) })
    expect(emberWaiting(person('tu'), left, new Date(2026, 11, 1, 3, 30).getTime())).toBe(true)
    expect(emberWaiting(person('tu'), left, new Date(2026, 11, 1, 4, 1).getTime())).toBe(false)
  })

  it('una vez prendida, no vuelve a esperar, la escriba como la escriba el servidor', () => {
    const giver = person('yo', { ember_left_at: '2026-11-30T20:00:00.123+00:00' })
    const taker = person('tu', { ember_caught_at: '2026-11-30T20:00:00.123Z' })
    const then = Date.parse('2026-11-30T20:30:00Z')
    expect(emberCaught(taker, giver, then)).toBe(true)
    expect(emberWaiting(taker, giver, then)).toBe(false)
  })

  it('se deja una por noche, y solo a quien no ha leído ni está leyendo', () => {
    const today = '2026-11-30'
    expect(canLeaveEmber(person('yo'), person('tu'), [], now)).toBe(true)
    expect(canLeaveEmber(person('yo', { ember_left_at: ago(1) }), person('tu'), [], now)).toBe(false)
    expect(canLeaveEmber(person('yo', { ember_left_at: ago(30) }), person('tu'), [], now)).toBe(true)
    expect(canLeaveEmber(person('yo'), person('tu', { candle_lit_at: ago(1) }), [], now)).toBe(false)
    expect(canLeaveEmber(person('yo'), person('tu'), [session('tu', 'r', today)], now)).toBe(false)
    expect(canLeaveEmber(person('yo'), person('tu'), [session('yo', 'r', today)], now)).toBe(true)
    expect(canLeaveEmber(person('yo'), null, [], now)).toBe(false)
  })

  it('sin la migración 0010 no se ofrece nada', () => {
    const old = { id: 'yo', candle_lit_at: null } as Profile
    expect(serverKnows(old)).toBe(false)
    expect(canLeaveEmber(old, person('tu'), [], now)).toBe(false)
    expect(emberWaiting(old, person('tu', { ember_left_at: ago(1) }), now)).toBe(false)
  })
})

describe('la ventana', () => {
  it('traduce los códigos del tiempo', () => {
    expect([0, 1, 3, 45, 55, 65, 82, 75, 86, 95, 99].map((code) => weatherOf(code))).toEqual([
      'despejado', 'despejado', 'nubes', 'niebla', 'lluvia', 'lluvia', 'lluvia', 'nieve', 'nieve', 'tormenta', 'tormenta',
    ])
    expect(weatherOf(1, 50)).toBe('viento')
    expect(weatherOf(61, 50)).toBe('lluvia')
  })

  it('sabe la estación, también al otro lado del ecuador', () => {
    expect(seasonOf(new Date(2026, 2, 20))).toBe('invierno')
    expect(seasonOf(new Date(2026, 2, 21))).toBe('primavera')
    expect(seasonOf(new Date(2026, 6, 1))).toBe('verano')
    expect(seasonOf(new Date(2026, 10, 30))).toBe('otono')
    expect(seasonOf(new Date(2026, 11, 25))).toBe('invierno')
    expect(seasonOf(new Date(2026, 11, 25), -34)).toBe('verano')
  })

  it('las luciérnagas salen en el aniversario, también si fue un 29 de febrero', () => {
    expect(isAnniversary('2020-06-13', '2026-06-13')).toBe(true)
    expect(isAnniversary('2020-06-13', '2026-06-14')).toBe(false)
    expect(isAnniversary('2026-06-13', '2026-06-13')).toBe(false)
    expect(isAnniversary('2020-02-29', '2026-02-28')).toBe(true)
    expect(isAnniversary('2020-02-29', '2028-02-28')).toBe(false)
    expect(isAnniversary('2020-02-29', '2028-02-29')).toBe(true)
    expect(isAnniversary(null, '2026-06-13')).toBe(false)
  })

  it('pregunta por una noche pasada donde toca, sin mandar dónde estás exactamente', () => {
    const city = { name: 'Cádiz', lat: 36.5298, lon: -6.2926 }
    expect(pastUrl(city, '2026-11-01', '2026-11-30')).toContain('archive-api.open-meteo.com/v1/archive?latitude=36.5&longitude=-6.3&start_date=2026-11-01')
    expect(pastUrl(city, '2026-11-28', '2026-11-30')).toContain('//api.open-meteo.com/v1/forecast?latitude=36.5&longitude=-6.3&past_days=8')
    expect(pastUrl(city, '2026-11-28', '2026-11-30')).not.toContain('diz')
    const data = { hourly: { time: ['2026-11-28T21:00', '2026-11-28T22:00'], weather_code: [0, 61], temperature_2m: [9, 10.6] } }
    expect(tenAtNight(data, '2026-11-28')).toEqual({ code: 61, temp: 11 })
    expect(tenAtNight(data, '2026-11-27')).toBeNull()
    expect(tenAtNight({ hourly: { time: ['2026-11-28T22:00'], weather_code: [null], temperature_2m: [null] } }, '2026-11-28')).toBeNull()
    expect(tenAtNight(null, '2026-11-28')).toBeNull()
  })
})

describe('los libros que envejecen', () => {
  it('cuentan las veladas de los dos, las relecturas y lo que hay dentro', () => {
    const db = room()
    night(db, '2026-01-10')
    const done = { status: 'terminado' as const, finished_on: '2025-01-01' }
    db.readings.antes = reading('antes', 'yo', 'a', { ...done, created_at: '1' })
    db.readings.ya = { ...db.readings.ya, ...done, created_at: '2' }
    for (let i = 0; i < 6; i++) db.slips[i] = { id: String(i), book_id: 'a', kind: i % 2 ? 'nota' : 'cosa', at: 0.1 * i, deleted_at: null } as Slip
    const wear = wearOfAll(db, bookViews(db, 'yo'), 'yo')
    expect(wear.get('a')?.amount).toBe(wearFor(2, 1))
    expect(wear.get('a')?.papers).toHaveLength(4)
    expect(wear.get('b')).toEqual({ amount: 0, papers: [] })
  })

  it('releer gasta más que las veladas, y todo tiene un tope', () => {
    expect(wearFor(0, 0)).toBe(0)
    expect(wearFor(10, 1)).toBeGreaterThan(wearFor(10, 0))
    expect(wearFor(300, 0)).toBe(wearFor(30, 0))
    expect(wearFor(300, 50)).toBe(1.25 * 1.5)
  })
})

describe('cosas entre páginas', () => {
  const thing = (id: string, extra: Partial<Slip> = {}) =>
    ({ id, user_id: 'tu', book_id: 'a', kind: 'cosa', page: 100, at: 0.5, body: '', seen_at: null, hidden: true, thing: { type: 'flor', flower: 'violeta' }, created_at: id, deleted_at: null, ...extra }) as Slip

  it('se encuentran al llegar, aunque no lleven palabras, y no se mezclan con las notas', () => {
    const db = room()
    db.slips = { x: thing('x'), y: thing('y', { locked: true, body: null, thing: null, at: 0.9 }) }
    expect(thingsOf(db, 'a').map((slip) => slip.id)).toEqual(['x', 'y'])
    expect(waitingFor(db, 'yo').map((waiting) => waiting.slip.id)).toEqual(['x'])
  })

  it('el modo ensayo rechaza lo mismo que el servidor', () => {
    expect(refusal('slips', thing('x'))).toBeNull()
    expect(refusal('slips', thing('x', { at: null }))).toBe('thing')
    expect(refusal('slips', thing('x', { thing: null }))).toBe('thing')
    expect(refusal('slips', thing('x', { kind: 'nota', body: 'Hola' }))).toBe('thing')
    expect(refusal('slips', thing('x', { kind: 'nota', thing: null }))).toBe('body')
    const photo = { id: 'x', user_id: 'yo', data: 'data:image/jpeg;base64,AAAA', created_at: '', updated_at: '', deleted_at: null }
    expect(refusal('photos', photo)).toBeNull()
    expect(refusal('photos', { ...photo, data: 'https://example.com/a.jpg' })).toBe('data')
    expect(refusal('photos', { ...photo, data: `data:image/png;base64,${'A'.repeat(120_000)}` })).toBe('data')
  })
})
