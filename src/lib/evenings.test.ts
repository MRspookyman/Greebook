import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chooseCandle, editSession, finishReading, lightCandle, pauseCandle, removeSession, resizeReading, restoreSession, resumeCandle, saveEvening, setDates, setStatus,
} from './actions'
import { pausedOvernight } from './model'
import type { Book, Profile, Reading } from './types'
import { closeStore, getDb, openStore, save } from './sync/store'
import type { Remote } from './sync/remote'
import { whichNight } from './time'

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }))

const events = { addEventListener() {}, removeEventListener() {} }
vi.stubGlobal('window', events)
vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

const remote = {
  ensayo: false,
  pull: async () => ({ profiles: [], books: [], readings: [], sessions: [], slips: [] }),
  push: async () => {},
  openSlip: async () => {},
  notify: async () => {},
  channel: () => ({ send() {}, close() {} }),
} as unknown as Remote

const stamp = '2026-11-01T10:00:00.000Z'
const open = (id: string): Reading => ({
  id, user_id: 'me', book_id: id, unit: 'paginas', total: 300, position: 60, status: 'leyendo',
  started_on: '2026-11-01', finished_on: null, rating: null, next_at: null, created_at: stamp, updated_at: stamp, deleted_at: null,
})
const at = (moment: string) => vi.setSystemTime(new Date(moment))
const me = () => getDb().profiles.me
const reading = () => getDb().readings.r1
/** «60–150», oldest first. */
const thread = () =>
  Object.values(getDb().sessions)
    .filter((s) => !s.deleted_at)
    .sort((a, b) => Date.parse(a.started_at!) - Date.parse(b.started_at!) || Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((s) => `${s.from_pos}–${s.to_pos}`)
/** An evening without a candle, tonight or on a past night. */
const read = (position: number, day?: string) => {
  vi.advanceTimersByTime(1000)
  return saveEvening({ reading: reading(), position, minutes: 30, place: null, startedAt: null, day })
}

beforeEach(async () => {
  vi.useFakeTimers()
  at('2026-11-17T21:00:00Z')
  await openStore(remote, 'me', () => {})
  save('profiles', { id: 'me', name: 'Yo', color: 'salvia', partner_id: null, timezone: 'Europe/Madrid', welcomed_at: null, candle_lit_at: null, candle_reading_id: null, updated_at: stamp } as Profile)
  for (const id of ['r1', 'r2']) {
    save('books', { id, title: id, author: '', cover_url: null, pages: 300, year: null, isbn: null, added_by: 'me', created_at: stamp, updated_at: stamp, deleted_at: null } as Book)
    save('readings', open(id))
  }
})
afterEach(() => {
  closeStore()
  vi.useRealTimers()
})

describe('una pausa olvidada', () => {
  beforeEach(() => {
    lightCandle(reading())
    at('2026-11-17T21:35:00Z')
    pauseCandle()
  })
  const litAt = () => me().candle_lit_at!

  it('la misma noche se retoma como siempre', () => {
    at('2026-11-17T22:00:00Z')
    expect(pausedOvernight(me(), Date.now())).toBe(false)
    resumeCandle()
    expect(me().candle_paused_at).toBeNull()
    expect(litAt()).toBe('2026-11-17T21:25:00.000Z')
  })

  it('otra noche ya no se retoma: se guarda en la suya, con lo que se leyó', () => {
    at('2026-11-20T20:00:00Z')
    expect(pausedOvernight(me(), Date.now())).toBe(true)
    resumeCandle()
    expect(litAt()).toBe('2026-11-17T21:00:00.000Z')
    const saved = saveEvening({ reading: reading(), position: 90, minutes: 35, place: null, startedAt: litAt() })
    expect(saved).toMatchObject({ day: '2026-11-17', from_pos: 60, to_pos: 90 })
    expect([reading().position, me().candle_lit_at]).toEqual([90, null])
  })

  it('mientras tanto, ni encender ni elegir otro libro le quitan el suyo', () => {
    at('2026-11-20T20:00:00Z')
    lightCandle(getDb().readings.r2)
    chooseCandle(getDb().readings.r2)
    expect([me().candle_reading_id, litAt()]).toEqual(['r1', '2026-11-17T21:00:00.000Z'])
  })

  it('lo apuntado a mano después no la borra, y cada una se queda con sus páginas', () => {
    at('2026-11-20T20:00:00Z')
    read(150)
    expect(litAt()).toBe('2026-11-17T21:00:00.000Z')
    saveEvening({ reading: reading(), position: 90, minutes: 35, place: null, startedAt: litAt() })
    expect(thread()).toEqual(['60–90', '90–150'])
    expect([reading().position, me().candle_lit_at]).toEqual([150, null])
  })

  it('y si llega más lejos que lo apuntado después, el marcapáginas la sigue', () => {
    at('2026-11-20T20:00:00Z')
    read(80)
    saveEvening({ reading: reading(), position: 120, minutes: 35, place: null, startedAt: litAt() })
    expect(reading().position).toBe(120)
  })

  it('se nombra por su noche', () => {
    expect([whichNight('2026-11-19', '2026-11-20'), whichNight('2026-11-17', '2026-11-20')]).toEqual(['de ayer', 'del 17 de noviembre'])
  })
})

describe('quitar una velada', () => {
  it('si es la última, el marcapáginas vuelve a donde estaba, y se puede deshacer', () => {
    const removed = removeSession(read(250))
    expect(reading().position).toBe(60)
    restoreSession(removed)
    expect([reading().position, thread()]).toEqual([250, ['60–250']])
  })

  it('también si la página apuntada se quedó corta', () => {
    read(150)
    removeSession(read(15))
    expect(reading().position).toBe(150)
  })

  it('no toca el marcapáginas si se ha movido después o el libro ya está terminado', () => {
    const moved = read(100)
    save('readings', { ...reading(), position: 120 })
    removeSession(moved)
    expect(reading().position).toBe(120)
    const last = read(300)
    finishReading(reading(), null)
    removeSession(last)
    expect([reading().position, reading().status]).toEqual([300, 'terminado'])
  })

  it('si hay otra después, empieza donde empezaba la quitada, y se puede deshacer', () => {
    const first = read(100)
    read(150)
    const removed = removeSession(first)
    expect([thread(), reading().position]).toEqual([['60–150'], 150])
    restoreSession(removed)
    expect(thread()).toEqual(['60–100', '100–150'])
  })

  it('una guardada por el servidor se ordena igual que una de este móvil', () => {
    const first = read(100)
    const second = read(150)
    save('sessions', { ...second, started_at: second.started_at!.replace('.000Z', '+00:00').replace(/\.\d+Z/, '+00:00') })
    removeSession(getDb().sessions[second.id])
    expect([thread(), reading().position]).toEqual([['60–100'], 100])
    removeSession(getDb().sessions[first.id])
    expect(reading().position).toBe(60)
  })
})

describe('una velada apuntada tarde', () => {
  it('se queda con sus páginas, y la siguiente con las suyas', () => {
    read(150)
    read(100, '2026-11-15')
    expect([thread(), reading().position]).toEqual([['60–100', '100–150'], 150])
  })

  it('con varias, reparte la que la contiene; y quitarla lo deja como estaba', () => {
    read(150)
    read(100, '2026-11-15')
    const between = read(80, '2026-11-14')
    expect(thread()).toEqual(['60–80', '80–100', '100–150'])
    removeSession(between)
    expect(thread()).toEqual(['60–100', '100–150'])
  })

  it('dos de la misma noche van en el orden en que se apuntan', () => {
    read(150)
    read(80, '2026-11-15')
    read(110, '2026-11-15')
    expect(thread()).toEqual(['60–80', '80–110', '110–150'])
  })

  it('no reparte nada si no cuadra con la siguiente o si el libro se contaba de otra forma', () => {
    read(150)
    read(200, '2026-11-15')
    expect([thread()[1], reading().position]).toEqual(['60–150', 150])
    resizeReading(reading(), 'porcentaje', 100)
    read(70)
    read(40, '2026-11-13')
    expect(thread().slice(-2)).toEqual(['60–150', '50–70'])
  })
})

describe('corregir una velada', () => {
  it('la siguiente empieza en la página corregida', () => {
    const first = read(100)
    read(150)
    editSession(first, { position: 110, minutes: 30, place: null })
    expect([thread(), reading().position]).toEqual([['60–110', '110–150'], 150])
  })

  it('una página que se quedó corta recupera las que faltaban', () => {
    read(100)
    editSession(read(15), { position: 150, minutes: 30, place: null })
    expect([thread(), reading().position]).toEqual([['60–100', '100–150'], 150])
  })

  it('cambiada de noche sin cruzarse con otra, sigue el hilo; si la cruza, deja lo demás como está', () => {
    const first = read(100, '2026-11-10')
    const second = read(150, '2026-11-12')
    editSession(first, { position: 90, minutes: 30, place: null, day: '2026-11-11' })
    expect(thread()).toEqual(['60–90', '90–150'])
    editSession(getDb().sessions[first.id], { position: 95, minutes: 30, place: null, day: '2026-11-14' })
    expect(getDb().sessions[second.id].from_pos).toBe(90)
  })
})

describe('cuándo se terminó', () => {
  it('se dice al cambiar el estado, y hoy si no se dice nada', () => {
    setStatus(reading(), 'terminado', '2024-05-03')
    setStatus(getDb().readings.r2, 'terminado')
    expect([reading().finished_on, getDb().readings.r2.finished_on]).toEqual(['2024-05-03', '2026-11-17'])
  })

  it('terminado antes de cuando consta que se empezó, ese comienzo ya no vale', () => {
    finishReading(reading(), null, '2024-05-03')
    finishReading(getDb().readings.r2, null, '2026-11-01')
    expect([reading().started_on, getDb().readings.r2.started_on]).toEqual([null, '2026-11-01'])
  })

  it('y se corrige después, con sentido y solo en libros terminados', () => {
    setDates(reading(), null, '2025-01-02')
    expect(reading().finished_on).toBeNull()
    finishReading(reading(), 5)
    setDates(reading(), null, '2025-01-02')
    expect(reading()).toMatchObject({ started_on: null, finished_on: '2025-01-02', rating: 5 })
    setDates(reading(), '2025-02-01', '2025-01-31')
    setDates(reading(), null, '2026-11-18')
    expect(reading().finished_on).toBe('2025-01-02')
  })
})
