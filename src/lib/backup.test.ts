import { describe, expect, it } from 'vitest'
import { BackupError, countsText, makeBackup, planRestore, readBackup } from './backup'
import { emptyDb, type Book, type Db, type Profile, type Reading, type Session, type Slip } from './types'

const OLD = '2025-01-01T10:00:00.000Z'
const NEW = '2025-06-01T10:00:00.000+00:00'

const profile = (id: string, partner_id: string | null) => ({ id, name: id, color: 'salvia', partner_id, updated_at: OLD }) as Profile
const book = (id: string, added_by: string, extra: Partial<Book> = {}): Book => ({
  id, title: `Libro ${id}`, author: 'Autora', cover_url: null, pages: 200, year: null, isbn: null, added_by, created_at: OLD, updated_at: OLD, deleted_at: null, ...extra,
})
const reading = (id: string, user_id: string, book_id: string, extra: Partial<Reading> = {}): Reading => ({
  id, user_id, book_id, unit: 'paginas', total: 200, position: 10, status: 'leyendo', started_on: null, finished_on: null, rating: null, created_at: OLD, updated_at: OLD, deleted_at: null, ...extra,
})
const session = (id: string, user_id: string, reading_id: string): Session => ({
  id, user_id, reading_id, day: '2025-01-01', started_at: null, minutes: 30, from_pos: 0, to_pos: 10, place: null, created_at: OLD, updated_at: OLD, deleted_at: null,
})
const slip = (id: string, user_id: string, book_id: string, extra: Partial<Slip> = {}): Slip => ({
  id, user_id, book_id, kind: 'nota', page: 5, at: 0.1, body: 'Qué bonito', seen_at: null, loved: false, created_at: OLD, updated_at: OLD, deleted_at: null, ...extra,
})

/** Two of us, yo and tu; ella is someone else entirely. */
function room(): Db {
  const db = emptyDb()
  db.profiles.yo = profile('yo', 'tu')
  db.profiles.tu = profile('tu', 'yo')
  return db
}

describe('las cosas entre páginas en la copia', () => {
  const photo = (id: string, user_id: string) => ({ id, user_id, data: 'data:image/jpeg;base64,AAAA', created_at: OLD, updated_at: OLD, deleted_at: null })
  const thing = (id: string, user_id: string, extra: Partial<Slip> = {}) => slip(id, user_id, 'a', { kind: 'cosa', body: '', thing: { type: 'foto' }, ...extra })

  it('vuelven con su foto, aunque no lleven palabras; las de la pareja son cosa suya', () => {
    const db = room()
    db.books.a = book('a', 'yo')
    db.slips = { mia: thing('mia', 'yo'), suya: thing('suya', 'tu') }
    db.photos = { mia: photo('mia', 'yo'), suya: photo('suya', 'tu') }
    const here = room()
    here.books.a = book('a', 'yo')
    const plan = planRestore(here, readBackup(JSON.stringify(makeBackup(db, 'yo'))), 'yo')
    expect(plan.rows.map(({ table, row }) => `${table}:${row.id}`)).toEqual(['slips:mia', 'photos:mia'])
    expect(plan.missing).toMatchObject({ slips: 1, photos: 1 })
    expect(plan.notMine).toBe(2)
  })

  it('una copia de antes se lee igual, y lo escondido no dice ni qué es', () => {
    const old = JSON.parse(JSON.stringify(makeBackup(room(), 'yo')))
    delete old.db.photos
    expect(readBackup(JSON.stringify(old)).db.photos).toEqual({})
    const db = room()
    db.slips.suya = thing('suya', 'tu', { locked: true })
    expect(makeBackup(db, 'yo').db.slips.suya).toMatchObject({ body: null, thing: null })
  })
})

describe('hacer la copia', () => {
  it('lleva todo con versión y fecha, pero no el texto de las notas de la pareja que aún están dobladas', () => {
    const db = room()
    db.books.a = book('a', 'yo')
    db.slips.mia = slip('mia', 'yo', 'a', { hidden: true })
    db.slips.suya = slip('suya', 'tu', 'a', { locked: true, body: 'secreto' })
    db.slips.abierta = slip('abierta', 'tu', 'a', { locked: false })
    const copy = makeBackup(db, 'yo', new Date(NEW))
    expect(copy).toMatchObject({ app: 'greenbook', format: 1, by: 'yo', exported_at: '2025-06-01T10:00:00.000Z' })
    expect(copy.db.slips.suya.body).toBeNull()
    expect(copy.db.slips.mia.body).toBe('Qué bonito')
    expect(copy.db.slips.abierta.body).toBe('Qué bonito')
    expect(db.slips.suya.body).toBe('secreto')
  })

  it('al leerla de vuelta comprueba que es una copia y de qué versión', () => {
    const copy = makeBackup(room(), 'yo')
    expect(readBackup(`\uFEFF${JSON.stringify(copy)}`).db.profiles.yo.name).toBe('yo')
    expect(() => readBackup('no es json')).toThrow(BackupError)
    expect(() => readBackup(JSON.stringify({ app: 'otra', format: 1, db: {} }))).toThrow(BackupError)
    expect(() => readBackup(JSON.stringify({ ...copy, format: 2 }))).toThrow(/más nueva/)
  })

  it('deja fuera las filas sin forma', () => {
    const copy = makeBackup(room(), 'yo')
    const text = JSON.stringify({ ...copy, db: { ...copy.db, books: { a: book('a', 'yo'), roto: { id: 'roto' } }, readings: 'nada' } })
    const read = readBackup(text)
    expect(Object.keys(read.db.books)).toEqual(['a'])
    expect(read.db.readings).toEqual({})
  })
})

describe('recuperar una copia', () => {
  it('recupera solo lo que falta y yo puedo escribir; no pisa lo más nuevo de aquí', () => {
    const copy = room()
    copy.books.a = book('a', 'yo')
    copy.books.b = book('b', 'tu')
    copy.books.c = book('c', 'ella')
    copy.readings.ra = reading('ra', 'yo', 'a')
    copy.readings.rb = reading('rb', 'tu', 'b')
    copy.readings.rc = reading('rc', 'yo', 'c')
    copy.sessions.s1 = session('s1', 'yo', 'ra')
    copy.sessions.s2 = session('s2', 'tu', 'rb')
    copy.slips.n1 = slip('n1', 'yo', 'a')
    copy.slips.n2 = slip('n2', 'tu', 'a', { locked: true, body: null })

    const here = room()
    // The book is here and newer: it stays as it is.
    here.books.a = book('a', 'yo', { title: 'Cambiado después', updated_at: NEW })
    // My bookmark is older here than in the copy: the copy's version comes back.
    here.readings.ra = reading('ra', 'yo', 'a', { position: 2, updated_at: '2024-01-01T00:00:00Z' })

    const plan = planRestore(here, { ...makeBackup(copy, 'yo'), db: copy }, 'yo')
    const written = plan.rows.map(({ table, row }) => `${table}:${row.id}`)
    expect(written).toEqual(['books:b', 'readings:ra', 'sessions:s1', 'slips:n1'])
    expect(plan.missing).toEqual({ books: 1, readings: 0, sessions: 1, slips: 1, photos: 0 })
    expect(plan.newer).toEqual({ books: 0, readings: 1, sessions: 0, slips: 0, photos: 0 })
    // c was added by someone who is not the two of us; rb, s2 and n2 are the partner's.
    expect(plan.notMine).toBe(4)
    expect(plan.inCopy).toEqual({ books: 3, readings: 3, sessions: 2, slips: 2, photos: 0 })
    expect(countsText(plan.missing)).toBe('1 libro, 1 velada y 1 nota')
  })

  it('compara fechas como instantes, aunque el servidor y el móvil las escriban distinto', () => {
    const copy = room()
    copy.books.a = book('a', 'yo', { updated_at: '2025-06-01T10:00:00.000Z' })
    const here = room()
    here.books.a = book('a', 'yo', { updated_at: '2025-06-01T10:00:00.000123+00:00' })
    expect(planRestore(here, { ...makeBackup(copy, 'yo'), db: copy }, 'yo').rows).toEqual([])
  })

  it('revive lo borrado aquí si en la copia está vivo, y no revive lo que la copia ya tenía borrado', () => {
    const copy = room()
    copy.books.a = book('a', 'yo')
    copy.books.z = book('z', 'yo', { deleted_at: OLD })
    copy.readings.ra = reading('ra', 'yo', 'a')
    const here = room()
    here.books.a = book('a', 'yo', { deleted_at: NEW, updated_at: NEW })
    const plan = planRestore(here, { ...makeBackup(copy, 'yo'), db: copy }, 'yo')
    expect(plan.rows.map(({ table, row }) => [table, row.id, row.deleted_at])).toEqual([
      ['books', 'a', null],
      ['readings', 'ra', null],
    ])
  })

  it('un libro que volvió a la estantería con otro id se queda uno solo, y lo mío de la copia va a él', () => {
    const copy = room()
    copy.books.viejo = book('viejo', 'yo', { title: 'Rayuela', author: 'Julio Cortázar' })
    copy.readings.rv = reading('rv', 'yo', 'viejo')
    copy.sessions.s = session('s', 'yo', 'rv')
    copy.slips.n = slip('n', 'yo', 'viejo')
    const here = room()
    here.books.nuevo = book('nuevo', 'tu', { title: 'RAYUELA', author: 'Julio Cortazar' })
    here.readings.rn = reading('rn', 'yo', 'nuevo')
    const plan = planRestore(here, { ...makeBackup(copy, 'yo'), db: copy }, 'yo')
    expect(plan.rows.map(({ table, row }) => [table, row.id])).toEqual([
      ['sessions', 's'],
      ['slips', 'n'],
    ])
    expect((plan.rows[0].row as Session).reading_id).toBe('rn')
    expect((plan.rows[1].row as Slip).book_id).toBe('nuevo')
  })

  describe('con relecturas', () => {
    const first = reading('primera', 'yo', 'a', { status: 'terminado', position: 200, finished_on: '2024-05-01', rating: 5, created_at: '2024-04-01T10:00:00Z' })
    const second = reading('segunda', 'yo', 'a', { position: 40, created_at: '2026-10-01T10:00:00Z' })
    const copy = (readings: Reading[]) => {
      const db = room()
      db.books.a = book('a', 'yo')
      for (const one of readings) db.readings[one.id] = one
      db.sessions.s1 = session('s1', 'yo', 'primera')
      db.sessions.s2 = session('s2', 'yo', 'segunda')
      return db
    }
    const here = (...readings: Reading[]) => {
      const db = room()
      db.books.a = book('a', 'yo')
      for (const one of readings) db.readings[one.id] = one
      return db
    }
    /** «segunda», «s1→primera»: what would be written, apart from the book. */
    const restored = (local: Db, from: Db) =>
      planRestore(local, makeBackup(from, 'yo'), 'yo')
        .rows.filter(({ table }) => table !== 'books')
        .map(({ table, row }) => (table === 'sessions' ? `${row.id}→${(row as Session).reading_id}` : row.id))
    const all = ['primera', 'segunda', 's1→primera', 's2→segunda']

    it('vuelven todas, cada una con sus veladas, vengan en el orden que vengan', () => {
      expect(restored(room(), copy([first, second]))).toEqual(all)
      expect(restored(room(), copy([second, first]))).toEqual(all)
      const plan = planRestore(room(), makeBackup(copy([second, first]), 'yo'), 'yo')
      expect(plan.rows.find(({ row }) => row.id === 'primera')?.row).toMatchObject({ status: 'terminado', finished_on: '2024-05-01', rating: 5 })
      expect(plan.missing).toMatchObject({ readings: 2, sessions: 2 })
    })

    it('si solo falta una velada, vuelve a su lectura; si falta una lectura, no se mezcla con la otra', () => {
      const local = copy([first, second])
      delete local.sessions.s1
      expect(restored(local, copy([first, second]))).toEqual(['s1→primera'])
      expect(restored(here(second), copy([first, second]))).toEqual(['primera', 's1→primera', 's2→segunda'])
      expect(restored(here(first), copy([first, second]))).toEqual(['segunda', 's1→primera', 's2→segunda'])
    })

    it('la abierta de nuevo después ocupa el sitio de la abierta, no el de la terminada', () => {
      const again = reading('nueva', 'yo', 'a', { created_at: '2026-11-01T10:00:00Z' })
      expect(restored(here(again), copy([second, first]))).toEqual(['primera', 's1→primera', 's2→nueva'])
    })

    it('una terminada que se volvió a apuntar ese año no se repite; la de otro año es otra lectura', () => {
      const added = (finished_on: string) => here(reading('a mano', 'yo', 'a', { status: 'terminado', finished_on, created_at: '2026-11-01T10:00:00Z' }))
      expect(restored(added('2024-12-31'), copy([first, second]))).toEqual(['segunda', 's1→a mano', 's2→segunda'])
      expect(restored(added('2025-12-31'), copy([first]))).toEqual(['primera', 's1→primera'])
    })
  })

  it('una copia de otra cuenta se nota, y de ella no se recupera nada de esa persona', () => {
    const copy = emptyDb()
    copy.books.a = book('a', 'ella')
    copy.readings.r = reading('r', 'ella', 'a')
    const plan = planRestore(room(), { ...makeBackup(copy, 'ella'), db: copy }, 'yo')
    expect(plan.foreign).toBe(true)
    expect(plan.rows).toEqual([])
  })
})
