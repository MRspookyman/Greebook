import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, Reading, Row, Session, Table } from '../types'
import { keyOf, type Pulled } from './merge'
import { RemoteError, type Remote } from './remote'
import { closeStore, discardRefused, getDb, getSyncStatus, openStore, retryRefused, save, sync } from './store'

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }))

const events = { addEventListener() {}, removeEventListener() {} }
vi.stubGlobal('window', events)
vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

const nothing: Pulled = { profiles: [], books: [], readings: [], sessions: [], slips: [] }
const book = (id: string) => ({ id, title: id, deleted_at: null }) as Book
const reading = (id: string, book_id: string) => ({ id, book_id, deleted_at: null }) as Reading
const session = (id: string, reading_id: string) => ({ id, reading_id, deleted_at: null }) as Session

/** A server that takes everything except what `refuse` says. */
function server(refuse: (table: Table, row: Row) => RemoteError | null) {
  const pushed: string[] = []
  const remote = {
    ensayo: false,
    pull: async () => nothing,
    push: async (table: Table, row: Row) => {
      const error = refuse(table, row)
      if (error) throw error
      pushed.push(keyOf(table, row.id))
    },
    openSlip: async () => {},
    notify: async () => {},
    channel: () => ({ send() {}, close() {} }),
  } as unknown as Remote
  return { remote, pushed }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  closeStore()
  vi.useRealTimers()
})

describe('subir los cambios', () => {
  it('lo que el servidor rechaza se queda aquí, con lo que depende de ello, hasta que decidas', async () => {
    const { remote, pushed } = server((table) => (table === 'books' ? new RemoteError('pages check', true) : null))
    await openStore(remote, 'u', () => {})
    save('books', book('b'))
    save('readings', reading('r', 'b'))
    save('sessions', session('s', 'r'))
    await sync()

    expect(pushed).toEqual([])
    expect(getDb().books.b).toBeDefined()
    expect(getDb().sessions.s).toBeDefined()
    const status = getSyncStatus()
    expect(status.pending).toBe(0)
    expect(status.refused).toEqual([{ key: 'books:b', table: 'books', id: 'b', reason: 'pages check', waiting: 2 }])

    discardRefused('books:b')
    await sync()
    expect(getDb().books.b).toBeUndefined()
    expect(getDb().sessions.s).toBeUndefined()
    expect(getSyncStatus().refused).toEqual([])
  })

  it('reintentar lo rechazado lo sube en orden si el servidor ya lo acepta', async () => {
    let refuse = true
    const { remote, pushed } = server(() => (refuse ? new RemoteError('no', true) : null))
    await openStore(remote, 'u', () => {})
    save('books', book('b'))
    save('readings', reading('r', 'b'))
    await sync()
    refuse = false
    retryRefused('books:b')
    await sync()
    expect(pushed).toEqual(['books:b', 'readings:r'])
    expect(getSyncStatus().refused).toEqual([])
  })

  it('un servidor caído no dice «sin conexión» ni frena lo que no depende de lo que falla', async () => {
    let down = true
    const { remote, pushed } = server((table) => (down && table === 'books' ? new RemoteError('503', false) : null))
    await openStore(remote, 'u', () => {})
    save('books', book('b'))
    save('readings', reading('r', 'b'))
    save('sessions', session('s', 'otra'))
    await sync()

    expect(pushed).toEqual(['sessions:s'])
    expect(getSyncStatus()).toMatchObject({ offline: false, failing: true, pending: 2 })

    // Not due yet: nothing is retried in a loop.
    await sync()
    expect(pushed).toEqual(['sessions:s'])

    down = false
    await vi.advanceTimersByTimeAsync(2_000)
    expect(pushed).toEqual(['sessions:s', 'books:b', 'readings:r'])
    expect(getSyncStatus()).toMatchObject({ offline: false, failing: false, pending: 0 })
  })

  it('sin red se para y lo dice', async () => {
    const { remote, pushed } = server(() => new RemoteError('Failed to fetch', false, true))
    await openStore(remote, 'u', () => {})
    save('books', book('b'))
    save('books', book('c'))
    await sync()
    expect(pushed).toEqual([])
    expect(getSyncStatus()).toMatchObject({ offline: true, failing: false, pending: 2 })
  })
})
