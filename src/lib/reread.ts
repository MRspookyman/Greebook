import { fractionOf } from './lock'
import { currentReading, live } from './model'
import { canSee, papersOf, thingsOf } from './slips'
import { fmtDay, isoDate } from './time'
import type { Db, Reading, Slip } from './types'

/**
 * Reading a book again: what was left in it the other times comes back on reaching its page. Until then it is
 * tucked away, only for whoever is reading it again, and they can always look before.
 */

export const ORDINALS = ['primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta']

export interface Again {
  /** The bookmark of this time. */
  reading: Reading
  /** How many times they had finished it before. */
  before: number
}

/** The book someone has open, if they had already finished it. */
export function readingAgain(db: Db, user: string, bookId: string): Again | null {
  const reading = currentReading(db, user, bookId)
  if (reading?.status !== 'leyendo') return null
  const before = live(db.readings).filter((r) => r.user_id === user && r.book_id === bookId && r.id !== reading.id && r.status === 'terminado').length
  return before ? { reading, before } : null
}

/**
 * Whether it was there, and known, when this reading began: what they left themselves, and what the other had
 * left and they had already found. What is found this time is new, whenever it was left.
 */
export function isFromBefore(slip: Slip, reading: Reading): boolean {
  if (slip.at == null || !canSee(slip, reading.user_id)) return false
  const began = Date.parse(reading.created_at)
  if (Date.parse(slip.created_at) >= began) return false
  return slip.user_id === reading.user_id || (!!slip.seen_at && Date.parse(slip.seen_at) < began)
}

/** What was left before in the pages between two positions of this reading, in reading order. */
export function comesBack(db: Db, reading: Reading, from: number, to: number): Slip[] {
  if (readingAgain(db, reading.user_id, reading.book_id)?.reading.id !== reading.id) return []
  // The first page has nothing before it.
  const after = from > 0 ? fractionOf(from, reading.total) : -1
  const until = to >= reading.total ? 1 : fractionOf(to, reading.total)
  return [...papersOf(db, reading.book_id), ...thingsOf(db, reading.book_id)]
    .filter((slip) => isFromBefore(slip, reading) && slip.at! > after && slip.at! <= until)
    .sort((a, b) => a.at! - b.at! || a.created_at.localeCompare(b.created_at))
}

/** How it is written down that something was looked at before its page: it only holds for that reading. */
export const earlyKey = (reading: Reading, slip: Slip) => `${reading.id} ${slip.id}`

/** For each slip of any book: the reading that keeps it tucked away until its page, or null. */
export function tuckedBy(db: Db, user: string, early: ReadonlySet<string>): (slip: Slip) => Reading | null {
  const books = new Map<string, Reading | null>()
  return (slip) => {
    let reading = books.get(slip.book_id)
    if (reading === undefined) books.set(slip.book_id, (reading = readingAgain(db, user, slip.book_id)?.reading ?? null))
    if (!reading || !isFromBefore(slip, reading) || slip.at! <= fractionOf(reading.position, reading.total)) return null
    return early.has(earlyKey(reading, slip)) ? null : reading
  }
}

/** «en 2024», «el 3 de marzo» if it was this same year. */
export function fmtThen(iso: string, today = isoDate(new Date())): string {
  const day = isoDate(new Date(iso))
  return day.slice(0, 4) === today.slice(0, 4) ? `el ${fmtDay(day, today)}` : `en ${day.slice(0, 4)}`
}
