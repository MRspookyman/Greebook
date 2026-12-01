import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, Photo, Reading, Row, Session, Slip, Table } from '../types'
import { keyOf, type Pulled } from './merge'
import { RemoteError, type Remote } from './remote'
import { openSlip } from '../actions'
import { closeStore, discardRefused, forgetRow, getDb, getSyncStatus, openStore, retryRefused, save, sync } from './store'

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

describe('las fotos', () => {
  const thing = (id: string, extra: Partial<Slip> = {}) =>
    ({ id, user_id: 'tu', book_id: 'b', kind: 'cosa', thing: { type: 'foto' }, body: '', deleted_at: null, ...extra }) as Slip

  it('se piden una sola vez, y nunca las de lo que sigue escondido ni las de una flor', async () => {
    const { remote } = server(() => null)
    const asked: string[] = []
    Object.assign(remote, {
      pull: async () => ({
        ...nothing,
        slips: [thing('foto'), thing('escondida', { locked: true, thing: null }), thing('flor', { thing: { type: 'flor', flower: 'violeta' } })],
      }),
      photo: async (id: string) => {
        asked.push(id)
        return 'data:image/jpeg;base64,AAAA'
      },
    })
    await openStore(remote, 'u', () => {})
    await sync()
    await sync()
    expect(asked).toEqual(['foto'])
    expect(getDb().photos.foto.data).toContain('AAAA')
  })

  it('si aún no está subida se vuelve a pedir más tarde, y mientras tanto las demás llegan', async () => {
    const { remote } = server(() => null)
    let uploaded = false
    const asked: string[] = []
    const many = Array.from({ length: 8 }, (_, i) => thing(`t${i}`))
    Object.assign(remote, {
      pull: async () => ({ ...nothing, slips: many }),
      photo: async (id: string) => {
        asked.push(id)
        return id === 't0' && !uploaded ? null : 'data:image/png;base64,AAAA'
      },
    })
    await openStore(remote, 'u', () => {})
    await sync()
    expect(Object.keys(getDb().photos)).toHaveLength(7)
    expect(asked.filter((id) => id === 't0')).toHaveLength(1)
    uploaded = true
    await vi.advanceTimersByTimeAsync(61_000)
    expect(getDb().photos.t0).toBeDefined()
  })

  it('un fallo al pedirlas no estropea la sincronización', async () => {
    const { remote } = server(() => null)
    Object.assign(remote, {
      pull: async () => ({ ...nothing, slips: [thing('foto')] }),
      photo: async () => {
        throw new RemoteError('photo_for_me no existe', true)
      },
    })
    await openStore(remote, 'u', () => {})
    await sync()
    expect(getDb().slips.foto).toBeDefined()
    expect(getSyncStatus()).toMatchObject({ offline: false, failing: false })
  })

  it('una foto sube detrás de su papel, y si lo quitas antes ya no sube', async () => {
    const { remote, pushed } = server(() => null)
    await openStore(remote, 'u', () => {})
    save('photos', { id: 'x' } as Photo)
    save('slips', thing('x'))
    save('photos', { id: 'y' } as Photo)
    save('slips', thing('y'))
    forgetRow('photos', 'y')
    await sync()
    expect(pushed).toEqual(['slips:x', 'slips:y', 'photos:x'])
    expect(getSyncStatus()).toMatchObject({ pending: 0, refused: [] })
  })
})

describe('abrir una nota', () => {
  it('si el servidor falla, sigue abierta con su corazón y se lo dice después, con un solo aviso', async () => {
    const { remote } = server(() => null)
    let down = true
    let there = { id: 'n', user_id: 'tu', book_id: 'b', kind: 'nota', body: 'hola', seen_at: null, loved: false, deleted_at: null } as unknown as Slip
    const told: string[] = []
    Object.assign(remote, {
      pull: async () => ({ ...nothing, slips: [there] }),
      openSlip: async (_: string, loved: boolean | null) => {
        if (down) throw new RemoteError('500', false)
        there = { ...there, seen_at: 'servidor', loved: loved ?? there.loved }
      },
      notify: async (what: string) => void told.push(what),
    })
    await openStore(remote, 'u', () => {})
    openSlip(getDb().slips.n)
    openSlip(getDb().slips.n, true)
    await sync()
    expect(getDb().slips.n).toMatchObject({ seen_at: expect.any(String), loved: true })
    openSlip(getDb().slips.n)
    down = false
    await vi.advanceTimersByTimeAsync(10_000)
    expect(getDb().slips.n).toMatchObject({ seen_at: 'servidor', loved: true })
    expect([told, getSyncStatus().pending]).toEqual([['hallazgo'], 0])
  })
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
