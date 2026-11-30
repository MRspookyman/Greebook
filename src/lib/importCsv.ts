import { addBook, placeBookmark } from './actions'
import { ISBN_MAX, RATING_MAX, pagesOrNull, yearOrNull } from './limits'
import { live } from './model'
import { getDb, getMe, patch } from './sync/store'
import type { Book, Db, Reading, Status, Unit } from './types'

/**
 * Bringing a library over from Goodreads or StoryGraph: both export a CSV. It is read here into books and
 * bookmarks of mine, checked against the shelf so nothing is added twice, and only then written down.
 */

// ── CSV ──

/**
 * The rows of a CSV file (RFC 4180): quoted fields may hold commas, quotes ("") and line breaks.
 * A byte order mark is dropped and blank lines are skipped.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0
  const endRow = () => {
    row.push(field)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    field = ''
  }
  for (; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endRow()
    } else field += c
  }
  if (field !== '' || row.length) endRow()
  return rows
}

// ── Telling books apart ──

/** Text as it is compared: no accents, no case, no punctuation. «El Señor de los Anillos» = «el senor de los anillos». */
export function textKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('es')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** An ISBN as it is compared: always the 13-digit form, or null when it is not an ISBN at all. */
export function isbnKey(isbn: string | null | undefined): string | null {
  const raw = (isbn ?? '').toUpperCase().replace(/[^0-9X]/g, '')
  if (/^\d{13}$/.test(raw)) return raw
  if (!/^\d{9}[\dX]$/.test(raw)) return null
  const body = `978${raw.slice(0, 9)}`
  const sum = [...body].reduce((total, digit, at) => total + Number(digit) * (at % 2 ? 3 : 1), 0)
  return `${body}${(10 - (sum % 10)) % 10}`
}

const bookKey = (title: string, author: string) => `${textKey(title)}|${textKey(author)}`

/** Finds books by ISBN or by title and author, however they are written. */
export function bookIndex(books: Iterable<Pick<Book, 'id' | 'title' | 'author' | 'isbn'>>) {
  const byIsbn = new Map<string, string>()
  const byName = new Map<string, string>()
  for (const book of books) {
    const isbn = isbnKey(book.isbn)
    if (isbn && !byIsbn.has(isbn)) byIsbn.set(isbn, book.id)
    const name = bookKey(book.title, book.author)
    if (!byName.has(name)) byName.set(name, book.id)
  }
  return {
    find: (book: Pick<Book, 'title' | 'author' | 'isbn'>): string | undefined => {
      const isbn = isbnKey(book.isbn)
      return (isbn && byIsbn.get(isbn)) || byName.get(bookKey(book.title, book.author))
    },
    add(book: Pick<Book, 'id' | 'title' | 'author' | 'isbn'>) {
      const isbn = isbnKey(book.isbn)
      if (isbn) byIsbn.set(isbn, book.id)
      byName.set(bookKey(book.title, book.author), book.id)
    },
  }
}

// ── Reading the exports ──

export type Source = 'goodreads' | 'storygraph'

/** One line of the other app's export, as a book and my bookmark in it. */
export interface Imported {
  title: string
  author: string
  isbn: string | null
  pages: number | null
  year: number | null
  status: Status
  /** «porcentaje» for audiobooks and ebooks; otherwise pages, when the shelf knows how many. */
  unit: Unit
  /** 1–5, already rounded. */
  rating: number | null
  started_on: string | null
  finished_on: string | null
}

export class ImportError extends Error {}

/** 'yyyy-mm-dd' from «2023/05/14» or «2023-05-14», or null. */
function dayOf(text: string | undefined): string | null {
  const match = /(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(text ?? '')
  if (!match) return null
  const [y, m, d] = match.slice(1).map(Number)
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Goodreads writes ISBNs as `="9780451526342"` so Excel keeps the digits. */
const unwrap = (text: string | undefined) => (text ?? '').trim().replace(/^="?(.*?)"?$/, '$1').trim()

const numberOf = (text: string | undefined): number | null => {
  const value = Number((text ?? '').trim().replace(',', '.'))
  return (text ?? '').trim() && Number.isFinite(value) ? value : null
}

/** Stars as whole stars: 4.25 → 4, 3.5 → 4; 0 or nothing is «no stars». */
export function starsOf(text: string | undefined): number | null {
  const value = numberOf(text)
  return value && value > 0 ? Math.min(RATING_MAX, Math.max(1, Math.round(value))) : null
}

/** «read», «currently-reading», «to-read», «did-not-finish», and a few homemade shelves for giving up. */
export function statusOf(shelf: string | undefined): Status {
  const name = (shelf ?? '').trim().toLowerCase()
  if (name === 'read') return 'terminado'
  if (name === 'currently-reading' || name === 'paused') return 'leyendo'
  if (/did-not-finish|dnf|abandon|dejad|gave-up/.test(name)) return 'dejado'
  return 'pendiente'
}

/** «The Fellowship of the Ring (The Lord of the Rings, #1)» → «The Fellowship of the Ring». */
const withoutSeries = (title: string) => title.replace(/\s*\([^()]*#\s*\d+(?:\.\d+)?\)\s*$/, '').trim()

const isbnOrNothing = (text: string) => (isbnKey(text) ? text.replace(/[^0-9Xx]/g, '').slice(0, ISBN_MAX) : null)

/** Which app made this file, from its first line. */
export function sourceOf(header: string[]): Source | null {
  const names = new Set(header.map((name) => name.trim()))
  if (names.has('Exclusive Shelf') && names.has('Title')) return 'goodreads'
  if (names.has('Read Status') && names.has('Title')) return 'storygraph'
  return null
}

/** Reads a Goodreads or StoryGraph export. Throws ImportError, in words, when it is neither. */
export function readExport(text: string): { source: Source; books: Imported[] } {
  const [header, ...rows] = parseCsv(text)
  const source = header && sourceOf(header)
  if (!source) throw new ImportError('Este archivo no parece una exportación de Goodreads ni de StoryGraph.')
  const at = new Map(header.map((name, index) => [name.trim(), index]))
  const books: Imported[] = []
  for (const row of rows) {
    const cell = (name: string) => (at.has(name) ? (row[at.get(name)!] ?? '').trim() : '')
    const read = source === 'goodreads' ? goodreads(cell) : storygraph(cell)
    if (read) books.push(read)
  }
  return { source, books }
}

type Cell = (name: string) => string

function goodreads(cell: Cell): Imported | null {
  const title = withoutSeries(cell('Title'))
  if (!title) return null
  const status = statusOf(cell('Exclusive Shelf'))
  const pages = pagesOrNull(numberOf(cell('Number of Pages')))
  const finished = status === 'terminado' ? (dayOf(cell('Date Read')) ?? dayOf(cell('Date Added'))) : null
  return {
    title,
    author: cell('Author'),
    isbn: isbnOrNothing(unwrap(cell('ISBN13'))) ?? isbnOrNothing(unwrap(cell('ISBN'))),
    pages,
    year: yearOrNull(numberOf(cell('Original Publication Year'))) ?? yearOrNull(numberOf(cell('Year Published'))),
    status,
    unit: digital(cell('Binding')),
    rating: status === 'terminado' || status === 'dejado' ? starsOf(cell('My Rating')) : null,
    started_on: null,
    finished_on: finished,
  }
}

function storygraph(cell: Cell): Imported | null {
  const title = cell('Title')
  if (!title) return null
  const status = statusOf(cell('Read Status'))
  // «2023/01/02-2023/02/10, 2024/03/01-»: the last reading is the one that counts.
  const lastRange = cell('Dates Read').split(',').at(-1) ?? ''
  const [startText, endText] = lastRange.split(/\s*-\s*(?=\d{4}|$)/)
  const finished = status === 'terminado' ? (dayOf(cell('Last Date Read')) ?? dayOf(endText) ?? dayOf(cell('Date Added'))) : null
  return {
    title,
    author: cell('Authors'),
    isbn: isbnOrNothing(unwrap(cell('ISBN/UID'))),
    pages: null,
    year: null,
    status,
    unit: digital(cell('Format')),
    rating: status === 'terminado' || status === 'dejado' ? starsOf(cell('Star Rating')) : null,
    started_on: status === 'pendiente' ? null : dayOf(startText),
    finished_on: finished,
  }
}

const digital = (format: string): Unit => (/audio|audible|digital|ebook|kindle|e-book/i.test(format) ? 'porcentaje' : 'paginas')

// ── Before importing ──

export type Fate = 'nuevo' | 'marcapaginas' | 'ya'

export interface Planned {
  item: Imported
  /** nuevo: book and bookmark; marcapaginas: the book is on the shelf, my bookmark goes in; ya: nothing to do. */
  fate: Fate
  /** The shelf's book when it is already there. */
  bookId?: string
}

/** What importing would do, without doing it: lines repeated in the file count once. */
export function planImport(db: Db, me: string, items: Imported[]): Planned[] {
  const index = bookIndex(live(db.books))
  const mine = new Set(live(db.readings).filter((reading) => reading.user_id === me).map((reading) => reading.book_id))
  const seen = bookIndex([])
  const planned: Planned[] = []
  items.forEach((item, at) => {
    const probe = { ...item, id: `#${at}` }
    if (seen.find(probe)) return
    seen.add(probe)
    const bookId = index.find(item)
    planned.push({ item, fate: !bookId ? 'nuevo' : mine.has(bookId) ? 'ya' : 'marcapaginas', bookId })
  })
  return planned
}

/** Lets the screen paint between batches of writes. */
export const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Writes the plan down a few books at a time, letting the screen breathe in between.
 * Returns how many books got a bookmark of mine.
 */
export async function runImport(planned: Planned[], onProgress?: (done: number, total: number) => void): Promise<number> {
  const work = planned.filter((entry) => entry.fate !== 'ya')
  const me = getMe()
  let placed = 0
  for (const [at, { item, bookId }] of work.entries()) {
    if (at && at % 20 === 0) {
      onProgress?.(at, work.length)
      await breathe()
    }
    const shelved = bookId ? getDb().books[bookId] : undefined
    const book = shelved && !shelved.deleted_at ? shelved : addBook({ ...item, cover_url: null })
    // Mine by now (the same book twice under different names, or placed meanwhile): my bookmark stays as it is.
    if (Object.values(getDb().readings).some((reading) => reading.user_id === me && reading.book_id === book.id && !reading.deleted_at)) continue
    const pages = item.unit === 'paginas' ? (item.pages ?? book.pages) : null
    const already = item.status === 'leyendo' && item.started_on ? { position: 0, startedOn: item.started_on } : undefined
    const reading = placeBookmark(book, { status: item.status, unit: pages ? 'paginas' : 'porcentaje', total: pages ?? 100, already })
    const changes: Partial<Reading> = {}
    if (item.finished_on && item.status === 'terminado') changes.finished_on = item.finished_on
    if (item.started_on && item.status !== 'pendiente') changes.started_on = item.started_on
    if (item.rating) changes.rating = item.rating
    if (Object.keys(changes).length) patch('readings', reading.id, changes)
    placed++
  }
  onProgress?.(work.length, work.length)
  return placed
}
