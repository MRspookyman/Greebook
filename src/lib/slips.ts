import { isLocked, positionFor } from './lock'
import type { Book, Db, Reading, Slip, Thing } from './types'

/**
 * What is written in a book now: notes. The letters and predictions of the first versions are no longer
 * shown anywhere (they stay in the database, untouched).
 */
const liveSlips = (db: Db) => Object.values(db.slips).filter((slip) => !slip.deleted_at && (slip.kind === 'nota' || slip.kind === 'cita'))

const liveThings = (db: Db) => Object.values(db.slips).filter((slip) => !slip.deleted_at && slip.kind === 'cosa' && slip.at != null)

/** The things left between the pages of a book, in reading order. */
export function thingsOf(db: Db, bookId: string): Slip[] {
  return liveThings(db)
    .filter((slip) => slip.book_id === bookId)
    .sort((a, b) => a.at! - b.at! || a.created_at.localeCompare(b.created_at))
}

/** Whether I can see what it is: mine, or theirs once it is not hidden from me (and this phone has it). */
export const canSee = (slip: Slip, me: string): boolean =>
  (slip.kind !== 'cosa' || !!slip.thing) && (slip.user_id === me || (!slip.locked && slip.body != null))

/** A note or a thing of theirs that I can see and haven't opened. */
export const isNew = (slip: Slip, me: string): boolean => slip.user_id !== me && !slip.seen_at && canSee(slip, me)

/** What a thing is, in words: for whoever can't see it, and wherever it is only named. */
export function thingName(thing: Thing | null | undefined): string {
  if (!thing) return 'algo'
  if (thing.type === 'foto') return 'una foto'
  if (thing.type === 'dibujo') return 'un dibujo'
  if (thing.type === 'entrada') return `una entrada: ${thing.title}`
  return { amapola: 'una amapola', violeta: 'una violeta', helecho: 'un helecho' }[thing.flower] ?? 'una flor'
}

/** Where a slip sits, said in the reader's own terms: «p. 150», «36 %». Empty when it has no page. */
export function slipPlace(slip: Pick<Slip, 'at' | 'page'>, reader: Pick<Reading, 'unit' | 'total'> | undefined): string {
  if (slip.at == null) return ''
  if (!reader) return slip.page != null ? `p. ${slip.page}` : ''
  const position = positionFor(slip.at, reader.total)
  return reader.unit === 'porcentaje' ? `${position} %` : `p. ${position}`
}

/** The notes between the pages of a book, in reading order. Each belongs to a page. */
export function papersOf(db: Db, bookId: string): Slip[] {
  return liveSlips(db)
    .filter((slip) => slip.book_id === bookId && slip.at != null)
    .sort((a, b) => a.at! - b.at! || a.created_at.localeCompare(b.created_at))
}

/** A page of a book with something left on it. */
export interface Stop {
  /** «p. 96», «36 %»: in the terms of whoever looks. */
  place: string
  /** All that is there, notes and things. */
  slips: Slip[]
}

/** The pages of a book where either of you left something, in reading order: what there is to leaf through. */
export function stopsOf(db: Db, bookId: string, reader: Pick<Reading, 'unit' | 'total'> | undefined): Stop[] {
  const stops: Stop[] = []
  const all = [...papersOf(db, bookId), ...thingsOf(db, bookId)].sort((a, b) => a.at! - b.at! || a.created_at.localeCompare(b.created_at))
  for (const slip of all) {
    const place = slipPlace(slip, reader)
    const last = stops.at(-1)
    if (last?.place === place) last.slips.push(slip)
    else stops.push({ place, slips: [slip] })
  }
  return stops
}

/**
 * The reviews of a book: what each of you wrote about it as a whole. They are notes without a page, kept
 * apart from the ones between pages, and always open to both.
 */
export function reviewsOf(db: Db, bookId: string): Slip[] {
  return liveSlips(db)
    .filter((slip) => slip.book_id === bookId && slip.at == null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/** A note (or a thing) of theirs I can see and haven't opened. `opening` while this phone still waits for its text. */
export interface Waiting {
  kind: 'papel'
  book: Book
  slip: Slip
  opening: boolean
}

/** Every note or thing of theirs I can open now, newest first. This is what the room hands back to you. */
export function waitingFor(db: Db, me: string): Waiting[] {
  const out: Waiting[] = []
  for (const slip of [...liveSlips(db), ...liveThings(db)].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const book = db.books[slip.book_id]
    // Only notes between pages are handed over; a review is simply there, in its own place.
    if (slip.user_id === me || !book || book.deleted_at || slip.seen_at || slip.at == null) continue
    if (!slip.locked && slip.body != null) out.push({ kind: 'papel', book, slip, opening: false })
    // Hidden as far as this phone knows, but by my own bookmarks (any reading of it, as on the server) I can
    // read it: it opens at the next sync.
    else {
      const mine = Object.values(db.readings).filter((r) => r.user_id === me && r.book_id === slip.book_id && !r.deleted_at)
      if (!isLocked(slip, me, mine)) out.push({ kind: 'papel', book, slip, opening: true })
    }
  }
  return out
}

/** A book and what was left between its pages, notes and things, as the mailbox shows it. */
export interface Bundle {
  book: Book
  /** In reading order. */
  slips: Slip[]
  /** Theirs, readable now and not opened yet. */
  unread: number
  /** Theirs, still hidden further on. */
  ahead: number
  /** When the newest of them was written. */
  latest: string
}

/**
 * «Las notas»: everything between pages that the two of you have left, book by book. Books with something to
 * read come first; after that, wherever something was written last.
 */
export function mailbox(db: Db, me: string): Bundle[] {
  const bundles = new Map<string, Bundle>()
  for (const slip of [...liveSlips(db), ...liveThings(db)]) {
    const book = db.books[slip.book_id]
    if (slip.at == null || !book || book.deleted_at) continue
    let bundle = bundles.get(book.id)
    if (!bundle) bundles.set(book.id, (bundle = { book, slips: [], unread: 0, ahead: 0, latest: '' }))
    bundle.slips.push(slip)
    if (slip.created_at > bundle.latest) bundle.latest = slip.created_at
    if (slip.user_id === me) continue
    if (!canSee(slip, me)) bundle.ahead++
    else if (!slip.seen_at) bundle.unread++
  }
  for (const bundle of bundles.values()) bundle.slips.sort((a, b) => a.at! - b.at! || a.created_at.localeCompare(b.created_at))
  return [...bundles.values()].sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.latest.localeCompare(a.latest))
}
