import { byNewest, live } from './model'
import type { Db, Reading } from './types'

/** Fewer evenings than these say little about how fast a book is read. */
export const ENOUGH = 3
/** Only the last ones count: a book is not read at the same pace from end to end. */
const LAST = 8

/**
 * How fast this book is being read, in its own units (pages or %) a minute; null until it is known.
 *
 * Going back from the bookmark, each evening has to end where the next one began. Changing how a book is
 * counted converts its bookmark but not its evenings: those are in other units, and the thread breaks there.
 * The middle value of them all, so one odd evening does not shift it.
 */
export function paceOf(db: Db, reading: Reading): number | null {
  const paces: number[] = []
  let next = reading.position
  for (const session of byNewest(live(db.sessions).filter((s) => s.reading_id === reading.id))) {
    const read = session.to_pos - session.from_pos
    // Nothing read in it (an evening from before, written down later): it says nothing and breaks nothing.
    if (read <= 0) continue
    if (session.to_pos !== next) break
    next = session.from_pos
    if (session.minutes) paces.push(read / session.minutes)
    if (paces.length === LAST) break
  }
  if (paces.length < ENOUGH) return null
  paces.sort((a, b) => a - b)
  const half = paces.length >> 1
  return paces.length % 2 ? paces[half] : (paces[half - 1] + paces[half]) / 2
}

/** Where the bookmark probably is after reading this long. Never the end: only its reader can say it is finished. */
export function guessPosition(reading: Pick<Reading, 'position' | 'total'>, pace: number, minutes: number): number {
  return Math.max(reading.position, Math.min(reading.total - 1, Math.round(reading.position + pace * minutes)))
}
