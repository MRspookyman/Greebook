import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addBook, chooseCandle, editSession, finishReading, lightCandle, openBook, pauseCandle, placeBookmark, removeSession, resizeReading, restoreReading,
  restoreSession, restoreSize, resumeCandle, saveEvening, setDates, setStatus,
} from './actions'
import { pausedOvernight } from './model'
import type { Book, Profile, Reading } from './types'
import { closeStore, getDb, openStore, save } from './sync/store'
import type { Remote } from './sync/remote'
import { stillInPages } from './thread'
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
    // As it was done before: the bookmark was converted, and its evenings were not.
    save('readings', { ...reading(), unit: 'porcentaje', total: 100, position: 50 })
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

describe('cambiar cómo se cuenta un libro', () => {
  it('sus veladas pasan a % con el marcapáginas, siguen el hilo, y se puede deshacer', () => {
    read(150)
    read(211)
    const resized = resizeReading(reading(), 'porcentaje', 100)
    expect([thread(), reading().position]).toEqual([['20–50', '50–70'], 70])
    restoreSize(resized)
    expect([thread(), reading().unit, reading().total, reading().position]).toEqual([['60–150', '150–211'], 'paginas', 300, 211])
  })

  it('si se ha leído después, deshacer no toca nada', () => {
    read(150)
    const resized = resizeReading(reading(), 'porcentaje', 100)
    read(60)
    restoreSize(resized)
    expect([thread(), reading().unit, reading().position]).toEqual([['20–50', '50–60'], 'porcentaje', 60])
  })

  it('con otras páginas, las veladas conservan las que se apuntaron', () => {
    read(150)
    resizeReading(reading(), 'paginas', 400)
    expect([thread(), reading().position]).toEqual([['60–150'], 200])
  })

  it('las que se quedaron en páginas se reconocen, y al volver a páginas siguen exactas', () => {
    const first = read(90)
    const second = read(210)
    save('readings', { ...reading(), unit: 'porcentaje', total: 100, position: 70 })
    const third = read(80)
    const evenings = [third, second, first]
    expect(stillInPages(evenings, reading())).toEqual(new Set([first.id, second.id]))
    expect(stillInPages(evenings, { unit: 'paginas' })).toEqual(new Set())
    resizeReading(reading(), 'paginas', 300)
    expect([thread(), reading().position]).toEqual([['60–90', '90–210', '210–240'], 240])
  })

  it('corregir otra cosa de una velada no le recorta las páginas', () => {
    const inPages = read(210)
    save('readings', { ...reading(), unit: 'porcentaje', total: 100, position: 70 })
    editSession(inPages, { position: 210, minutes: 30, place: 'en la cama' })
    expect([thread(), getDb().sessions[inPages.id].place]).toEqual([['60–210'], 'en la cama'])
    editSession(getDb().sessions[inPages.id], { position: 215, minutes: 30, place: null })
    expect([thread(), reading().position]).toEqual([['60–215'], 70])
  })

  it('tampoco si ahora la edición tiene menos páginas', () => {
    const before = read(280)
    resizeReading(reading(), 'paginas', 250)
    editSession(before, { position: 280, minutes: 30, place: 'en la cama' })
    expect(thread()).toEqual(['60–280'])
  })
})

describe('la vela cuando se hace otra cosa con los libros', () => {
  beforeEach(() => {
    lightCandle(reading())
    at('2026-11-17T21:50:00Z')
  })
  const saved = () => Object.values(getDb().sessions).filter((s) => !s.deleted_at).map((s) => [s.reading_id, s.day, s.minutes])

  it('apuntar otro libro la deja como estaba, encendida o en pausa', () => {
    const other = () => saveEvening({ reading: getDb().readings.r2, position: 80, minutes: 5, place: null, startedAt: null })
    other()
    expect([me().candle_lit_at, me().candle_reading_id]).toEqual(['2026-11-17T21:00:00.000Z', 'r1'])
    pauseCandle()
    other()
    expect([me().candle_lit_at, me().candle_paused_at]).toEqual(['2026-11-17T21:00:00.000Z', '2026-11-17T21:50:00.000Z'])
  })

  it('apuntar su propio libro la apaga', () => {
    read(80)
    expect(me().candle_lit_at).toBeNull()
  })

  it('terminar el libro guarda antes su velada, hasta el final', () => {
    const left = finishReading(reading(), 5)
    expect(left?.saved).toMatchObject({ day: '2026-11-17', minutes: 50, from_pos: 60, to_pos: 300 })
    expect(me().candle_lit_at).toBeNull()
    expect(reading()).toMatchObject({ status: 'terminado', position: 300, finished_on: '2026-11-17', rating: 5 })
  })

  it('si se terminó otro día, esa velada no llega al final', () => {
    expect(finishReading(reading(), null, '2026-11-15')?.saved).toMatchObject({ day: '2026-11-17', minutes: 50, from_pos: 60, to_pos: 60 })
    expect(reading().position).toBe(300)
  })

  it('dejarlo o guardarlo para más adelante también guarda la velada, y deshacer la quita y vuelve a encender', () => {
    for (const status of ['dejado', 'pendiente', 'terminado'] as const) {
      const before = reading()
      const left = setStatus(before, status)
      expect([saved(), reading().status, me().candle_lit_at]).toEqual([[['r1', '2026-11-17', 50]], status, null])
      restoreReading(before, left)
      expect([saved(), me().candle_lit_at, me().candle_reading_id]).toEqual([[], '2026-11-17T21:00:00.000Z', 'r1'])
      expect(reading()).toMatchObject({ status: 'leyendo', position: 60, finished_on: null })
    }
  })

  it('una olvidada o recién encendida se apaga sin inventar nada', () => {
    at('2026-11-18T09:00:00Z')
    const before = reading()
    const left = setStatus(before, 'terminado')
    expect([left?.saved, saved(), me().candle_lit_at]).toEqual([null, [], null])
    restoreReading(before, left)
    expect(me().candle_lit_at).toBe('2026-11-17T21:00:00.000Z')
    save('profiles', { ...me(), candle_lit_at: new Date(Date.now() - 20_000).toISOString() })
    expect([finishReading(reading(), null)?.saved, saved(), me().candle_lit_at]).toEqual([null, [], null])
  })

  it('la que se quedó en pausa otra noche se guarda en la suya, y lo de después conserva sus páginas', () => {
    pauseCandle()
    at('2026-11-20T20:00:00Z')
    read(300)
    finishReading(reading(), null)
    expect(saved().sort()).toEqual([['r1', '2026-11-17', 50], ['r1', '2026-11-20', 30]])
    expect([thread(), reading().position, me().candle_lit_at]).toEqual([['60–60', '60–300'], 300, null])
  })

  it('terminar otro libro no la toca', () => {
    expect(finishReading(getDb().readings.r2, null)).toBeNull()
    expect([saved(), me().candle_lit_at]).toEqual([[], '2026-11-17T21:00:00.000Z'])
  })
})

describe('entre las doce y las cuatro', () => {
  const placed = (status: 'leyendo' | 'terminado') =>
    placeBookmark(addBook({ title: status, author: '', cover_url: null, pages: 10, year: null, isbn: null }), { status, unit: 'paginas', total: 10, finishedYear: 2026 })

  it('un libro se empieza y se termina en la noche que sigue abierta', () => {
    at('2026-11-18T00:30:00Z')
    expect([placed('leyendo').started_on, placed('terminado').finished_on]).toEqual(['2026-11-17', '2026-11-17'])
    save('readings', { ...reading(), status: 'pendiente', started_on: null })
    expect(openBook(reading()).started_on).toBe('2026-11-17')
  })

  it('y su fecha se puede corregir sin esperar', () => {
    at('2026-11-18T00:30:00Z')
    const { id, finished_on } = placed('terminado')
    setDates(getDb().readings[id], '2026-11-10', finished_on!)
    expect(getDb().readings[id].started_on).toBe('2026-11-10')
  })

  it('en Nochevieja sigue siendo del año que termina', () => {
    at('2027-01-01T00:30:00Z')
    expect(placed('terminado').finished_on).toBe('2026-12-31')
  })
})

describe('cuándo se terminó', () => {
  it('con una vela olvidada, la noche de su velada', () => {
    at('2026-12-31T21:00:00Z')
    lightCandle(reading())
    const litAt = me().candle_lit_at
    at('2027-01-01T10:00:00Z')
    const evening = saveEvening({ reading: reading(), position: 300, minutes: 40, place: null, startedAt: litAt })
    finishReading(reading(), null, evening.day)
    expect(reading().finished_on).toBe('2026-12-31')
  })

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
