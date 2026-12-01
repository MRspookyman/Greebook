import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finishReading, lightCandle, openBook, restoreReading, setStatus } from './actions'
import { bookViews, pile, shelves } from './model'
import type { Book, Profile, Reading } from './types'
import { closeStore, getDb, openStore, save } from './sync/store'
import type { Remote } from './sync/remote'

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

const stamp = '2024-04-01T10:00:00.000Z'
const finished: Reading = {
  id: 'r1', user_id: 'me', book_id: 'a', unit: 'paginas', total: 300, position: 300, status: 'terminado',
  started_on: '2024-04-01', finished_on: '2024-05-03', rating: 4, next_at: null, created_at: stamp, updated_at: stamp, deleted_at: null,
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-20T21:00:00Z'))
  await openStore(remote, 'me', () => {})
  save('profiles', { id: 'me', name: 'Yo', color: 'salvia', partner_id: null, timezone: 'Europe/Madrid', welcomed_at: null, candle_lit_at: null, candle_reading_id: null, updated_at: stamp } as Profile)
  save('books', { id: 'a', title: 'Nada', author: '', cover_url: null, pages: 300, year: null, isbn: null, added_by: 'me', created_at: stamp, updated_at: stamp, deleted_at: null } as Book)
  save('readings', finished)
})
afterEach(() => {
  closeStore()
  vi.useRealTimers()
})

const view = () => bookViews(getDb(), 'me')[0]

describe('volver a leer un libro', () => {
  it('pone un marcapáginas nuevo y deja la lectura terminada como estaba', () => {
    const again = openBook(finished)
    expect(again.id).not.toBe('r1')
    expect(getDb().readings.r1).toMatchObject({ status: 'terminado', finished_on: '2024-05-03', rating: 4, position: 300 })
    expect(view().mine).toMatchObject({ id: again.id, status: 'leyendo', position: 0, started_on: '2026-11-20', rating: null })
    expect(view().myPast?.map((r) => r.id)).toEqual(['r1'])

    finishReading(view().mine!, 5, '2026-11-25')
    expect(view().mine).toMatchObject({ id: again.id, status: 'terminado', finished_on: '2026-11-25', rating: 5 })
    expect(getDb().readings.r1.finished_on).toBe('2024-05-03')
  })

  it('deshacer quita la relectura recién empezada', () => {
    setStatus(finished, 'leyendo')
    expect(view().mine?.id).not.toBe('r1')
    restoreReading(finished)
    expect(view().mine?.id).toBe('r1')
    expect(view().myPast).toBeUndefined()
  })

  it('«Para más adelante» lo pone en la pila desde el principio, y sigue en su año con sus estrellas', () => {
    setStatus(finished, 'pendiente')
    expect(getDb().readings.r1).toEqual(expect.objectContaining({ status: 'terminado', finished_on: '2024-05-03', rating: 4, position: 300 }))
    expect(view().mine).toMatchObject({ status: 'pendiente', position: 0, started_on: null, finished_on: null, rating: null })
    expect([pile([view()]).length, shelves([view()]).map(({ year }) => year)]).toEqual([1, [2024]])
    expect(openBook(view().mine!)).toMatchObject({ status: 'leyendo', position: 0, started_on: '2026-11-20' })
    expect(Object.keys(getDb().readings)).toHaveLength(2)
  })

  it('y se puede deshacer', () => {
    setStatus(finished, 'pendiente')
    restoreReading(finished)
    expect([view().mine?.id, view().mine?.status, view().myPast]).toEqual(['r1', 'terminado', undefined])
  })

  it('uno que se quedó en la última página sin estar terminado empieza desde el principio', () => {
    for (const status of ['pendiente', 'dejado'] as const) {
      save('readings', { ...finished, status, finished_on: null })
      expect(openBook(getDb().readings.r1)).toMatchObject({ id: 'r1', status: 'leyendo', position: 0 })
    }
    save('readings', { ...finished, status: 'dejado', finished_on: null, position: 120 })
    expect(openBook(getDb().readings.r1).position).toBe(120)
  })

  it('la vela de un libro terminado se enciende para la relectura', () => {
    lightCandle(finished)
    const open = view().mine!
    expect(open.id).not.toBe('r1')
    expect(getDb().profiles.me.candle_reading_id).toBe(open.id)
  })
})
