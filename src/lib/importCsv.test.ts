import { afterEach, describe, expect, it, vi } from 'vitest'
import { isbnKey, parseCsv, planImport, readExport, runImport, starsOf, statusOf, textKey } from './importCsv'
import { closeStore, getDb, openStore, save } from './sync/store'
import type { Remote } from './sync/remote'
import { emptyDb, type Book, type Reading } from './types'

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }))
const events = { addEventListener() {}, removeEventListener() {} }
vi.stubGlobal('window', events)
vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

const GOODREADS = [
  '\uFEFFBook Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies',
  '1,"The Fellowship of the Ring (The Lord of the Rings, #1)",J.R.R. Tolkien,"Tolkien, J.R.R.",,"=""0618346252""","=""9780618346257""",5,4.38,Mariner,Paperback,398,2003,1954,2023/05/14,2023/01/02,,,read,"Una reseña con ""comillas"",',
  'y dos líneas",,,1,0',
  '2,Cien años de soledad,Gabriel García Márquez,"García Márquez, Gabriel",,"=""""","=""""",0,4.1,,Kindle Edition,,,1967,,2024/02/01,,,currently-reading,,,,0,0',
  '3,Rayuela,Julio Cortázar,"Cortázar, Julio",,,,0,4.0,,Paperback,600,1963,,,2024/03/01,dnf,,did-not-finish,,,,0,0',
  '4,Pendiente,Alguien,,,,,0,,,,,,,,2024/03/02,,,to-read,,,,0,0',
  '',
].join('\r\n')

const STORYGRAPH = [
  'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?',
  'Piranesi,Susanna Clarke,,9781526622426,paperback,read,2023/01/01,2023/02/10,2023/01/20-2023/02/10,1,,,,,,,,4.25,,,,,No',
  'Klara and the Sun,Kazuo Ishiguro,,5f3c-uid,audio,currently-reading,2023/03/01,,2023/03/05-,0,,,,,,,,,,,,,No',
  'Middlemarch,George Eliot,,,paperback,did-not-finish,2023/04/01,,,0,,,,,,,,2.5,,,,,No',
  'Dune,Frank Herbert,,,paperback,to-read,2023/05/01,,,0,,,,,,,,,,,,,No',
].join('\n')

describe('leer un CSV', () => {
  it('quita la marca BOM y respeta comillas, comas y saltos de línea dentro de un campo', () => {
    const rows = parseCsv('\uFEFFa,b,c\r\n"uno, dos","con ""comillas""","dos\nlíneas"\r\n\r\nx,,\n')
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['uno, dos', 'con "comillas"', 'dos\nlíneas'],
      ['x', '', ''],
    ])
  })

  it('aguanta un archivo sin salto de línea final', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('Goodreads', () => {
  const { source, books } = readExport(GOODREADS)

  it('se reconoce y lee cada libro, aunque la reseña tenga saltos de línea', () => {
    expect(source).toBe('goodreads')
    expect(books.map((book) => book.title)).toEqual(['The Fellowship of the Ring', 'Cien años de soledad', 'Rayuela', 'Pendiente'])
  })

  it('saca el ISBN de ="…", las páginas, el año original, la fecha y las estrellas', () => {
    expect(books[0]).toMatchObject({
      author: 'J.R.R. Tolkien', isbn: '9780618346257', pages: 398, year: 1954, status: 'terminado', rating: 5, finished_on: '2023-05-14', unit: 'paginas',
    })
  })

  it('campos vacíos quedan vacíos; un ebook va en porcentaje; un estante «did-not-finish» es dejado', () => {
    expect(books[1]).toMatchObject({ isbn: null, pages: null, rating: null, status: 'leyendo', finished_on: null, unit: 'porcentaje' })
    expect(books[2]).toMatchObject({ status: 'dejado', pages: 600, isbn: null })
    expect(books[3]).toMatchObject({ status: 'pendiente', rating: null })
  })
})

describe('StoryGraph', () => {
  const { source, books } = readExport(STORYGRAPH)

  it('lee estados, estrellas con decimales, fechas y formato', () => {
    expect(source).toBe('storygraph')
    expect(books[0]).toMatchObject({ title: 'Piranesi', author: 'Susanna Clarke', isbn: '9781526622426', status: 'terminado', rating: 4, started_on: '2023-01-20', finished_on: '2023-02-10' })
    expect(books[1]).toMatchObject({ isbn: null, status: 'leyendo', unit: 'porcentaje', started_on: '2023-03-05', finished_on: null })
    expect(books[2]).toMatchObject({ status: 'dejado', rating: 3 })
    expect(books[3]).toMatchObject({ status: 'pendiente', started_on: null })
  })
})

describe('estados, estrellas y nombres', () => {
  it('mapea los estantes', () => {
    expect(['read', 'currently-reading', 'to-read', 'did-not-finish', 'favoritos'].map(statusOf)).toEqual(['terminado', 'leyendo', 'pendiente', 'dejado', 'pendiente'])
  })

  it('redondea a estrellas enteras de 1 a 5, y 0 es sin estrellas', () => {
    expect(['0', '', '0.25', '3.5', '4.75', '7'].map(starsOf)).toEqual([null, null, 1, 4, 5, 5])
  })

  it('compara sin acentos ni mayúsculas, e ISBN-10 igual a ISBN-13', () => {
    expect(textKey('  García  MÁRQUEZ, Gabriel ')).toBe(textKey('garcia marquez gabriel'))
    expect(isbnKey('0-618-34625-2')).toBe('9780618346257')
    expect(isbnKey('5f3c-uid')).toBeNull()
  })
})

describe('antes de importar', () => {
  const shelf = (id: string, title: string, author: string, isbn: string | null = null) =>
    ({ id, title, author, isbn, added_by: 'pareja', deleted_at: null, created_at: '', updated_at: '' }) as Book

  it('no duplica libros de la estantería ni líneas repetidas, y no toca los que ya tienen mi marcapáginas', () => {
    const db = emptyDb()
    db.books.a = shelf('a', 'CIEN AÑOS DE SOLEDAD', 'Gabriel Garcia Marquez')
    db.books.b = shelf('b', 'La comunidad del anillo', 'Tolkien', '0618346252')
    db.readings.r = { id: 'r', user_id: 'yo', book_id: 'b', deleted_at: null } as Reading
    const { books } = readExport(GOODREADS)
    const planned = planImport(db, 'yo', [...books, books[3]])
    expect(planned.map((entry) => [entry.item.title, entry.fate, entry.bookId])).toEqual([
      ['The Fellowship of the Ring', 'ya', 'b'],
      ['Cien años de soledad', 'marcapaginas', 'a'],
      ['Rayuela', 'nuevo', undefined],
      ['Pendiente', 'nuevo', undefined],
    ])
  })
})

describe('importar', () => {
  afterEach(() => closeStore())

  it('pone libro y marcapáginas con estado, fechas y estrellas, sin repetir el libro que ya estaba', async () => {
    const remote = { ensayo: false, pull: async () => ({ profiles: [], books: [], readings: [], sessions: [], slips: [] }), push: async () => {} } as unknown as Remote
    await openStore(remote, 'yo', () => {})
    save('books', { id: 'a', title: 'Cien años de soledad', author: 'Gabriel García Márquez', isbn: null, pages: 500, year: null, cover_url: null, added_by: 'pareja', created_at: '', updated_at: '', deleted_at: null })
    const planned = planImport(getDb(), 'yo', readExport(GOODREADS).books)
    expect(await runImport(planned)).toBe(4)

    const db = getDb()
    expect(Object.keys(db.books)).toHaveLength(4)
    const mine = (title: string) => {
      const book = Object.values(db.books).find((b) => b.title === title)!
      return Object.values(db.readings).find((r) => r.book_id === book.id && r.user_id === 'yo')!
    }
    expect(mine('The Fellowship of the Ring')).toMatchObject({ status: 'terminado', unit: 'paginas', total: 398, position: 398, finished_on: '2023-05-14', rating: 5 })
    expect(mine('Cien años de soledad')).toMatchObject({ book_id: 'a', status: 'leyendo', unit: 'porcentaje', total: 100 })
    expect(mine('Rayuela')).toMatchObject({ status: 'dejado', finished_on: null, rating: null })
    expect(mine('Pendiente')).toMatchObject({ status: 'pendiente', started_on: null })
  })
})
