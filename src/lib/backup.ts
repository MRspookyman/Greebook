import { bookIndex, breathe } from './importCsv'
import { refusal } from './limits'
import { live } from './model'
import { save } from './sync/store'
import type { Book, Db, Photo, Reading, Row, Session, Slip, Table } from './types'

/**
 * A whole copy of the room in one JSON file, and the way back from it. Restoring only writes what this
 * account may write on the server (see the policies in `supabase/migrations`): books on the shared shelf,
 * and my own bookmarks, evenings and notes. Nothing newer here is overwritten.
 */

export const BACKUP_FORMAT = 1

export interface Backup {
  app: 'greenbook'
  format: typeof BACKUP_FORMAT
  exported_at: string
  /** Whose copy it is. */
  by: string
  db: Db
}

/** Everything on this phone. A note of the partner's still folded goes without its words, as it is here. */
export function makeBackup(db: Db, me: string, now = new Date()): Backup {
  const slips = Object.fromEntries(
    Object.entries(db.slips).map(([id, slip]) => [id, slip.user_id !== me && slip.locked ? { ...slip, body: null, thing: null } : slip]),
  )
  return { app: 'greenbook', format: BACKUP_FORMAT, exported_at: now.toISOString(), by: me, db: { ...db, slips } }
}

export function backupFile(backup: Backup): File {
  return new File([JSON.stringify(backup)], `greenbook-copia-${backup.exported_at.slice(0, 10)}.json`, { type: 'application/json' })
}

/**
 * Hands a file over: the share sheet where it can take files (an iPhone app on the home screen cannot
 * download), a plain download elsewhere. Resolves false if the person closed the share sheet.
 */
export async function deliverFile(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return true
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return false
      // Any other refusal (no user gesture left, say): the download below still works.
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  return true
}

// ── Reading a copy ──

export class BackupError extends Error {}

const TABLES = ['profiles', 'books', 'readings', 'sessions', 'slips', 'photos'] as const satisfies readonly Table[]

/** The fields every row of a table must have, as strings, for the row to be taken. */
const NEEDS: Record<Table, string[]> = {
  profiles: ['id', 'name', 'updated_at'],
  books: ['id', 'title', 'added_by', 'created_at', 'updated_at'],
  readings: ['id', 'user_id', 'book_id', 'unit', 'status', 'created_at', 'updated_at'],
  sessions: ['id', 'user_id', 'reading_id', 'day', 'created_at', 'updated_at'],
  slips: ['id', 'user_id', 'book_id', 'kind', 'created_at', 'updated_at'],
  photos: ['id', 'user_id', 'data', 'created_at', 'updated_at'],
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads a copy made by `makeBackup`. Throws BackupError, in words, if it is not one. Malformed rows are left out. */
export function readBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new BackupError('Este archivo no es una copia de Greenbook.')
  }
  if (!isObject(data) || data.app !== 'greenbook' || !isObject(data.db)) throw new BackupError('Este archivo no es una copia de Greenbook.')
  if (typeof data.format !== 'number' || data.format > BACKUP_FORMAT) {
    throw new BackupError('Esta copia es de una versión más nueva de Greenbook. Actualiza la aplicación y prueba otra vez.')
  }
  if (data.format !== BACKUP_FORMAT) throw new BackupError('Esta copia es de un formato que ya no se puede leer.')
  const source = data.db
  const db = Object.fromEntries(
    TABLES.map((table) => {
      const rows = isObject(source[table]) ? Object.values(source[table]) : []
      const kept = rows.filter((row): row is Record<string, unknown> => isObject(row) && NEEDS[table].every((key) => typeof row[key] === 'string'))
      return [table, Object.fromEntries(kept.map((row) => [row.id, row]))]
    }),
  ) as unknown as Db
  return {
    app: 'greenbook',
    format: BACKUP_FORMAT,
    exported_at: typeof data.exported_at === 'string' ? data.exported_at : '',
    by: typeof data.by === 'string' ? data.by : '',
    db,
  }
}

// ── Restoring ──

type Restorable = Exclude<Table, 'profiles'>
export type Counts = Record<Restorable, number>

export interface RestorePlan {
  /** What the copy holds, still on the shelf. */
  inCopy: Counts
  /** Missing here (or taken off since), and coming back. */
  missing: Counts
  /** Here, but older than in the copy. */
  newer: Counts
  /** Missing here but someone else's to write: their own account keeps it. */
  notMine: number
  /** The copy was made by another account. */
  foreign: boolean
  /** What will be written, parents first. */
  rows: Array<{ table: Restorable; row: Row<Restorable> }>
}

const zero = (): Counts => ({ books: 0, readings: 0, sessions: 0, slips: 0, photos: 0 })
/** Compared as instants: the server writes `+00:00` with microseconds, the phone writes `Z`. */
const time = (iso: string) => Date.parse(iso) || 0

/**
 * What restoring `backup` over `local` would write, without writing it. Only rows `me` may write: shelf
 * books added by me or my partner, and my own bookmarks, evenings and notes. A row alive here and at
 * least as new as in the copy is left alone; one missing or taken off here comes back if the copy has it
 * alive. A book that is on the shelf under another id (added again since) takes the copy's rows in, and so does
 * a bookmark of mine put in again since. Every other time I read a book comes back with its own evenings.
 */
export function planRestore(local: Db, backup: Backup, me: string): RestorePlan {
  const partner = local.profiles[me]?.partner_id ?? null
  const copy = backup.db
  const plan: RestorePlan = { inCopy: zero(), missing: zero(), newer: zero(), notMine: 0, foreign: !!backup.by && backup.by !== me, rows: [] }
  const alive = <T extends { deleted_at?: string | null }>(row: T | undefined): row is T => !!row && !row.deleted_at

  /** Decides one row of mine: comes back, updates, or stays as it is here. Returns whether it is there afterwards. */
  const take = <T extends Restorable>(table: T, row: Row<T>): boolean => {
    if (refusal(table, row)) return false
    const here = local[table][row.id] as Row<T> | undefined
    if (alive(here)) {
      if (time(row.updated_at) > time(here.updated_at)) {
        plan.newer[table]++
        plan.rows.push({ table, row })
      }
      return true
    }
    plan.missing[table]++
    plan.rows.push({ table, row: { ...row, deleted_at: null } })
    return true
  }

  // Books: copy id → the id it has on the shelf afterwards.
  const books = new Map<string, string>()
  const shelf = bookIndex(live(local.books))
  for (const book of live(copy.books) as Book[]) {
    plan.inCopy.books++
    if (!alive(local.books[book.id])) {
      const twin = shelf.find(book)
      if (twin) {
        books.set(book.id, twin)
        continue
      }
    }
    if (book.added_by !== me && book.added_by !== partner) {
      if (!local.books[book.id]) plan.notMine++
      continue
    }
    if (take('books', book)) books.set(book.id, book.id)
  }
  const bookAfter = (id: string) => books.get(id) ?? (alive(local.books[id]) ? id : undefined)

  // Bookmarks: copy id → the id it has here afterwards. One put in again since the copy stands for one of the
  // copy's that is gone, and takes its evenings: the open one or, for a finished one, one finished that same year.
  const readings = new Map<string, string>()
  const since = live(local.readings)
    .filter((r) => r.user_id === me && !alive(copy.readings[r.id]))
    .sort((a, b) => time(a.created_at) - time(b.created_at))
  const standIn = (gone: Reading, bookId: string): Reading | undefined => {
    const at = since.findIndex(
      (r) =>
        r.book_id === bookId &&
        (gone.status !== 'terminado' || (r.status === 'terminado' && r.finished_on?.slice(0, 4) === gone.finished_on?.slice(0, 4))),
    )
    return at < 0 ? undefined : since.splice(at, 1)[0]
  }
  // Oldest first, as they were read: the open one is the last to look for the one that stands for it.
  for (const reading of (live(copy.readings) as Reading[]).sort((a, b) => time(a.created_at) - time(b.created_at))) {
    plan.inCopy.readings++
    if (reading.user_id !== me) {
      if (!local.readings[reading.id]) plan.notMine++
      continue
    }
    const bookId = bookAfter(reading.book_id)
    if (!bookId) continue
    const other = alive(local.readings[reading.id]) ? undefined : standIn(reading, bookId)
    if (other) readings.set(reading.id, other.id)
    else if (take('readings', { ...reading, book_id: bookId })) readings.set(reading.id, reading.id)
  }
  const readingAfter = (id: string) => readings.get(id) ?? (alive(local.readings[id]) && local.readings[id].user_id === me ? id : undefined)

  for (const session of live(copy.sessions) as Session[]) {
    plan.inCopy.sessions++
    if (session.user_id !== me) {
      if (!local.sessions[session.id]) plan.notMine++
      continue
    }
    const readingId = readingAfter(session.reading_id)
    if (readingId) take('sessions', { ...session, reading_id: readingId })
  }

  const slips = new Set<string>()
  for (const slip of live(copy.slips) as Slip[]) {
    plan.inCopy.slips++
    if (slip.user_id !== me) {
      if (!local.slips[slip.id]) plan.notMine++
      continue
    }
    const bookId = bookAfter(slip.book_id)
    if (!bookId || slip.body == null) continue
    const { locked: _, ...rest } = slip
    if (take('slips', { ...rest, book_id: bookId })) slips.add(slip.id)
  }
  // A picture only means something with its thing.
  for (const photo of live(copy.photos) as Photo[]) {
    plan.inCopy.photos++
    if (photo.user_id === me && slips.has(photo.id)) take('photos', photo)
    else if (photo.user_id !== me && !local.photos[photo.id]) plan.notMine++
  }
  return plan
}

/** Writes a plan into this phone's copy, marked to go up, a batch at a time so the screen keeps breathing. */
export async function applyRestore(plan: RestorePlan, onProgress?: (done: number, total: number) => void): Promise<void> {
  for (const [at, { table, row }] of plan.rows.entries()) {
    if (at && at % 50 === 0) {
      onProgress?.(at, plan.rows.length)
      await breathe()
    }
    save(table, row)
  }
  onProgress?.(plan.rows.length, plan.rows.length)
}

const WORDS: Record<Restorable, [string, string]> = {
  books: ['libro', 'libros'],
  readings: ['marcapáginas', 'marcapáginas'],
  sessions: ['velada', 'veladas'],
  slips: ['nota', 'notas'],
  photos: ['foto', 'fotos'],
}

/** «32 libros, 120 veladas y 1 nota»: a set of counts in words, leaving out what there is none of. */
export function countsText(counts: Counts): string {
  const parts = (Object.keys(WORDS) as Restorable[])
    .filter((table) => counts[table] > 0)
    .map((table) => `${counts[table]} ${WORDS[table][counts[table] === 1 ? 0 : 1]}`)
  if (!parts.length) return 'nada'
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`
}

export const total = (counts: Counts) => counts.books + counts.readings + counts.sessions + counts.slips + counts.photos
