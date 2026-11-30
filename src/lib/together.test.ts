import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { editSession, lightCandle, pauseCandle, resumeCandle, saveEvening, snuffCandle, wipeGlass, writeOnGlass } from './actions'
import { COLD, fadeOf, marksOf, mists, shownMarks, simplify, toMark, withMark, type Point } from './glass'
import { refusal } from './limits'
import { isDark, showerNow, sunHeight } from './showers'
import type { Remote } from './sync/remote'
import { closeStore, getDb, openStore, save } from './sync/store'
import { anniversaryCandle, spansOf, spansSoFar, togetherNow, togetherTimes, trimSpans, yearCandles, type Vein } from './together'
import type { GlassMark, Profile, Reading, Session } from './types'

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }))

const events = { addEventListener() {}, removeEventListener() {} }
vi.stubGlobal('window', events)
vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

const MIN = 60
/** A moment in seconds that is not on the hour, as when someone lights a candle. */
const T = Date.UTC(2026, 10, 30, 20, 7, 13) / 1000
const iso = (seconds: number, ms = 417) => new Date(seconds * 1000 + ms).toISOString()

let n = 0
const session = (user_id: string, extra: Partial<Session>) =>
  ({ id: `s${++n}`, user_id, reading_id: 'r', day: '2026-11-30', started_at: null, minutes: null, created_at: iso(T + 9999), deleted_at: null, ...extra }) as Session
const lit = (user: string, ...spans: Array<[number, number]>) => session(user, { lit: spans })

describe('los ratos leyendo a la vez', () => {
  it('son solo los minutos con las dos velas encendidas', () => {
    const times = togetherTimes([lit('yo', [T, T + 40 * MIN]), lit('tu', [T + 25 * MIN, T + 90 * MIN])], 'yo', 'tu')
    expect(times).toEqual([{ at: T + 25 * MIN, day: expect.any(String), minutes: 15, rough: false }])
    // It is the same candle on both phones.
    expect(togetherTimes([lit('yo', [T, T + 40 * MIN]), lit('tu', [T + 25 * MIN, T + 90 * MIN])], 'tu', 'yo')).toEqual(times)
    expect(togetherTimes([lit('yo', [T, T + 40 * MIN])], 'yo', null)).toEqual([])
  })

  it('una pausa no cuenta, y si es corta el rato sigue siendo el mismo', () => {
    const theirs = lit('tu', [T, T + 180 * MIN])
    expect(togetherTimes([lit('yo', [T, T + 10 * MIN], [T + 20 * MIN, T + 30 * MIN]), theirs], 'yo', 'tu').map((v) => v.minutes)).toEqual([20])
    expect(togetherTimes([lit('yo', [T, T + 10 * MIN], [T + 60 * MIN, T + 75 * MIN]), theirs], 'yo', 'tu').map((v) => v.minutes)).toEqual([10, 15])
    // Each paused while the other read: never at once.
    expect(togetherTimes([lit('yo', [T, T + 600]), lit('tu', [T + 600, T + 1200])], 'yo', 'tu')).toEqual([])
  })

  it('cruzarse un momento no es un rato, y dos libros a la vez no cuentan doble', () => {
    expect(togetherTimes([lit('yo', [T, T + 600]), lit('tu', [T + 550, T + 2000])], 'yo', 'tu')).toEqual([])
    const twice = [lit('yo', [T, T + 20 * MIN]), lit('yo', [T + 5 * MIN, T + 20 * MIN]), lit('tu', [T, T + 20 * MIN])]
    expect(togetherTimes(twice, 'yo', 'tu').map((v) => v.minutes)).toEqual([20])
    expect(togetherTimes([...twice.slice(0, 2), { ...twice[2], deleted_at: 'x' }], 'yo', 'tu')).toEqual([])
  })

  it('las veladas de antes se calculan por sus horas, y se dice que es aproximado', () => {
    const old = (user: string, from: number) => session(user, { started_at: iso(from), minutes: 30 })
    expect(togetherTimes([old('yo', T), old('tu', T + 10 * MIN)], 'yo', 'tu')).toMatchObject([{ minutes: 20, rough: true }])
    expect(togetherTimes([lit('yo', [T, T + 30 * MIN]), old('tu', T + 10 * MIN)], 'yo', 'tu')).toMatchObject([{ minutes: 20, rough: true }])
  })

  it('las apuntadas a mano no inventan ratos juntos', () => {
    // Both written down later for the same night: the app put both at nine sharp.
    const nine = (user: string) => session(user, { started_at: '2026-11-20T20:00:00.000Z', minutes: 45 })
    expect(togetherTimes([nine('yo'), nine('tu')], 'yo', 'tu')).toEqual([])
    // Written down that same night: counted back from the moment it was written.
    const now = Date.parse(iso(T))
    const back = (user: string) => session(user, { started_at: new Date(now - 45 * 60_000).toISOString(), minutes: 45, created_at: new Date(now).toISOString() })
    expect(spansOf(back('yo'))).toEqual([])
    expect(togetherTimes([back('yo'), back('tu')], 'yo', 'tu')).toEqual([])
    expect(spansOf(session('yo', { lit: [], started_at: iso(T), minutes: 30 }))).toEqual([])
  })

  it('lo que no tiene forma de tramos no rompe nada', () => {
    expect(spansOf(session('yo', { lit: 'x' as never }))).toEqual([])
    expect(spansOf(session('yo', { lit: [[5, 1], null as never, [1, 5]] }))).toEqual([[1, 5]])
    expect(trimSpans([[0, 600], [900, 1500]], 15)).toEqual([[0, 600], [900, 1200]])
    expect(trimSpans([[0, 600]], null)).toEqual([])
  })
})

describe('las velas de cada año', () => {
  const vein = (day: string) => ({ at: Date.parse(day) / 1000, day, minutes: 10, rough: false }) as Vein

  it('hay una por año, y la de este está siempre', () => {
    const candles = yearCandles([vein('2024-05-01'), vein('2026-02-01'), vein('2026-03-01')], 2026)
    expect(candles.map(({ year, veins, done }) => [year, veins.length, done])).toEqual([[2024, 1, true], [2026, 2, false]])
    expect(yearCandles([], 2026)).toEqual([{ year: 2026, veins: [], done: false }])
  })

  it('en el aniversario arde la última terminada o, el primer año, la que se está haciendo', () => {
    expect(anniversaryCandle(yearCandles([vein('2024-05-01'), vein('2025-05-01'), vein('2026-02-01')], 2026))?.year).toBe(2025)
    expect(anniversaryCandle(yearCandles([vein('2026-02-01')], 2026))?.year).toBe(2026)
    expect(anniversaryCandle(yearCandles([], 2026))).toBeNull()
  })
})

describe('una velada de verdad', () => {
  const start = new Date(2026, 10, 30, 21, 7, 13, 417)
  const profile = (extra: Partial<Profile> = {}) =>
    ({ id: 'yo', name: 'Yo', partner_id: 'tu', candle_lit_at: null, candle_reading_id: null, candle_paused_at: null, ...extra }) as Profile
  const reading = { id: 'r', user_id: 'yo', book_id: 'b', unit: 'paginas', total: 200, position: 10, status: 'leyendo', started_on: '2026-11-01' } as Reading
  const me = () => getDb().profiles.yo
  const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000)
  const open = async (extra: Partial<Profile>) => {
    const remote = { ensayo: true, pull: () => new Promise(() => {}), push: async () => {}, notify: async () => {}, channel: () => ({ send() {}, close() {} }) }
    void openStore(remote as unknown as Remote, 'yo', () => {})
    await vi.advanceTimersByTimeAsync(0)
    save('profiles', profile(extra))
    save('readings', reading)
  }
  const migrated = { glass: null, candle_spans: null, ember_left_at: null }
  const finish = (minutes: number | null) => saveEvening({ reading, position: 30, minutes, place: null, startedAt: me().candle_lit_at })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(start)
  })
  afterEach(() => {
    closeStore()
    vi.useRealTimers()
  })
  const at = (minutes: number) => Math.round(start.getTime() / 1000) + minutes * 60

  it('guarda cuándo ardió la vela, sin las pausas', async () => {
    await open(migrated)
    lightCandle(reading)
    wait(10)
    pauseCandle()
    wait(45)
    resumeCandle()
    wait(20)
    const saved = finish(30)
    expect(saved.lit).toEqual([[at(0), at(10)], [at(55), at(75)]])
    expect(me()).toMatchObject({ candle_lit_at: null, candle_spans: null })
  })

  it('apagada en pausa no cuenta la pausa, y con menos minutos se recorta', async () => {
    await open(migrated)
    lightCandle(reading)
    wait(30)
    pauseCandle()
    wait(90)
    const saved = finish(12)
    expect(saved.lit).toEqual([[at(0), at(12)]])
    editSession(getDb().sessions[saved.id], { position: 30, minutes: 5, place: null })
    expect(getDb().sessions[saved.id].lit).toEqual([[at(0), at(5)]])
    editSession(getDb().sessions[saved.id], { position: 30, minutes: 5, place: null, day: '2026-11-20' })
    expect(getDb().sessions[saved.id].lit).toEqual([])
  })

  it('sin vela, o sin saber cuánto se leyó, no ardió nunca', async () => {
    await open(migrated)
    expect(saveEvening({ reading, position: 20, minutes: 30, place: null, startedAt: null }).lit).toEqual([])
    expect(saveEvening({ reading, position: 20, minutes: 30, place: null, startedAt: null, day: '2026-11-20' }).lit).toEqual([])
    lightCandle(reading)
    wait(30)
    expect(finish(null).lit).toEqual([])
  })

  it('muchas pausas caben siempre en lo que admite el servidor', async () => {
    await open(migrated)
    lightCandle(reading)
    for (let i = 0; i < 70; i++) {
      wait(1)
      pauseCandle()
      wait(0.1)
      resumeCandle()
    }
    expect(refusal('profiles', me())).toBeNull()
    expect(refusal('sessions', finish(70))).toBeNull()
  })

  it('si la vela la movió la app de antes, no se fía de los tramos', async () => {
    await open(migrated)
    lightCandle(reading)
    save('profiles', { ...me(), candle_lit_at: new Date(start.getTime() - 60 * 60_000).toISOString() })
    wait(10)
    expect(spansSoFar(me(), Date.now())).toBeNull()
    expect('lit' in finish(70)).toBe(false)
  })

  it('sin la migración 0011 no se guarda ni se manda nada de esto', async () => {
    await open({})
    lightCandle(reading)
    writeOnGlass([[100, 100], [150, 120]])
    wipeGlass()
    pauseCandle()
    resumeCandle()
    wait(20)
    expect('lit' in finish(20)).toBe(false)
    snuffCandle()
    expect('candle_spans' in me() || 'glass' in me()).toBe(false)
  })

  it('cuenta lo que lleváis a la vez desde la última pausa de cualquiera', async () => {
    await open(migrated)
    lightCandle(reading)
    const theirs = { ...me(), id: 'tu' }
    wait(10)
    pauseCandle()
    expect(togetherNow(me(), theirs, Date.now())).toBeNull()
    wait(10)
    resumeCandle()
    wait(12)
    expect(togetherNow(me(), theirs, Date.now())).toBe(12)
    expect(togetherNow(me(), null, Date.now())).toBeNull()
    wait(5 * 60)
    expect(togetherNow(me(), theirs, Date.now())).toBeNull()
  })

  it('escribir en el cristal se suma a lo de esa noche, y al cambiar la noche ya no está', async () => {
    await open(migrated)
    writeOnGlass([[100, 100], [150, 120]])
    writeOnGlass([[110, 100], [160, 120]])
    expect(marksOf(me(), Date.now())).toHaveLength(2)
    expect(marksOf(me(), new Date(2026, 11, 1, 3, 59).getTime())).toHaveLength(2)
    expect(marksOf(me(), new Date(2026, 11, 1, 4, 1).getTime())).toEqual([])
    vi.setSystemTime(new Date(2026, 11, 1, 22))
    writeOnGlass([[110, 100], [160, 120]])
    expect(me().glass?.marks).toHaveLength(1)
    wipeGlass()
    expect(me().glass).toBeNull()
  })
})

describe('el vaho', () => {
  it('sale con lluvia o con frío', () => {
    expect(mists({ code: 61, temp: 18, wind: 0 })).toBe(true)
    expect(mists({ code: 95, temp: 24, wind: 0 })).toBe(true)
    expect(mists({ code: 0, temp: COLD, wind: 0 })).toBe(true)
    expect(mists({ code: 0, temp: COLD + 1, wind: 0 })).toBe(false)
    expect(mists({ code: 3, temp: 20, wind: 60 })).toBe(false)
    expect(mists(null)).toBe(false)
  })

  it('se va cerrando poco a poco hasta las cuatro', () => {
    const at = (h: number, day = 30) => new Date(2026, 10, day, h).getTime()
    const written = new Date(at(20)).toISOString()
    expect(fadeOf(written, at(20))).toBe(0)
    expect(fadeOf(written, at(24))).toBeCloseTo(0.44)
    expect(fadeOf(written, at(28) - 1)).toBeCloseTo(0.88)
    // A clock a little behind the other phone's.
    expect(fadeOf(written, at(20) - 60_000)).toBe(0)
  })

  it('guarda el dibujo con pocos puntos sin cambiarlo, también si acaba donde empezó', () => {
    const straight = Array.from({ length: 100 }, (_, i): Point => [100 + i, 100])
    expect(simplify(straight)).toEqual([[100, 100], [199, 100]])
    const loop = Array.from({ length: 61 }, (_, i): Point => [180 + 30 * Math.cos((i / 30) * Math.PI), 120 + 30 * Math.sin((i / 30) * Math.PI)])
    const kept = simplify(loop)
    expect(kept.length).toBeGreaterThan(8)
    expect(kept.length).toBeLessThan(61)
    expect(toMark([[50, 60.3], [90, 80]], new Date(0))).toEqual({ at: '1970-01-01T00:00:00.000Z', points: [100, 121, 180, 160] })
  })

  it('por mucho que se escriba, cabe en lo que admite el servidor', () => {
    let marks: GlassMark[] = []
    for (let k = 0; k < 120; k++) {
      const scribble = Array.from({ length: 900 }, (_, i): Point => [355 - (i % 2) * 100, 275 - ((i * 7 + k) % 90)])
      marks = withMark(marks, toMark(scribble, new Date())!)
    }
    expect(marks.length).toBeGreaterThan(0)
    expect(refusal('profiles', { name: 'Yo', glass: { marks } } as Profile)).toBeNull()
    // As Postgres writes it, with a space after each comma and colon.
    expect(JSON.stringify({ marks }).replace(/([,:])(?=[\d"{[])/g, '$1 ').length).toBeLessThan(24_000)
  })

  it('lo que llega roto del otro móvil se ignora', () => {
    const now = Date.now()
    const at = new Date(now).toISOString()
    const marks = [null, { at }, { at, points: [1, 2] }, { at, points: [1, 2, 3] }, { at, points: [1, 2, 'x', 4] }, { at, points: [100, 100, 120, 140] }]
    const person = { id: 'tu', glass: { marks } } as unknown as Profile
    expect(shownMarks([person, null, undefined], now)).toEqual([{ points: [[50, 50], [60, 70]], fade: expect.any(Number) }])
    expect(marksOf({ id: 'tu', glass: { marks: 'x' } } as unknown as Profile, now)).toEqual([])
  })
})

describe('las estrellas fugaces', () => {
  const madrid = { name: 'Madrid', lat: 40.4, lon: -3.7 }
  const night = Date.UTC(2026, 11, 13, 22)

  it('el sol está donde tiene que estar', () => {
    // Noon over Greenwich at the equator on an equinox, and midnight on the other side.
    expect(sunHeight(Date.UTC(2026, 2, 20, 12, 7), 0, 0)).toBeGreaterThan(89)
    expect(sunHeight(Date.UTC(2026, 2, 20, 0, 7), 0, 0)).toBeLessThan(-89)
    // Madrid: in December it is dark by seven in the evening; in August it isn't yet at nine.
    expect(isDark(madrid, Date.UTC(2026, 11, 13, 18, 30))).toBe(true)
    expect(isDark(madrid, Date.UTC(2026, 7, 12, 19))).toBe(false)
    expect(isDark(madrid, Date.UTC(2026, 7, 12, 20, 30))).toBe(true)
  })

  it('cruzan en sus noches, de noche y con el cielo despejado', () => {
    expect(showerNow('2026-12-13', madrid, 'despejado', night)).toBe('Gemínidas')
    expect(showerNow('2031-08-12', madrid, 'viento', Date.UTC(2031, 7, 12, 22))).toBe('Perseidas')
    expect(showerNow('2026-12-13', madrid, null, night)).toBe('Gemínidas')
    expect(showerNow('2026-12-13', madrid, 'nubes', night)).toBeNull()
    expect(showerNow('2026-12-13', madrid, 'despejado', Date.UTC(2026, 11, 13, 12))).toBeNull()
    expect(showerNow('2026-11-30', madrid, 'despejado', Date.UTC(2026, 10, 30, 22))).toBeNull()
  })

  it('solo donde se pueden ver; sin ciudad, a las horas que siempre son de noche', () => {
    const buenosAires = { name: 'Buenos Aires', lat: -34.6, lon: -58.4 }
    expect(showerNow('2026-08-12', buenosAires, 'despejado', Date.UTC(2026, 7, 13, 2))).toBeNull()
    expect(showerNow('2026-12-13', buenosAires, 'despejado', Date.UTC(2026, 11, 14, 3))).toBe('Gemínidas')
    expect(showerNow('2026-12-13', null, null, new Date(2026, 11, 13, 23, 30).getTime())).toBe('Gemínidas')
    expect(showerNow('2026-12-13', null, null, new Date(2026, 11, 13, 20).getTime())).toBeNull()
  })
})
