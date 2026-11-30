import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finishReading, lightCandle, openBook, restoreReading, setStatus } from './actions'
import { bookViews } from './model'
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

  it('la vela de un libro terminado se enciende para la relectura', () => {
    lightCandle(finished)
    const open = view().mine!
    expect(open.id).not.toBe('r1')
    expect(getDb().profiles.me.candle_reading_id).toBe(open.id)
  })
})
