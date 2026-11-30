import type { Reading, Slip } from './types'

/**
 * When a note is hidden from the person looking at it: only if its author chose to hide it until its page,
 * and the reader hasn't got there yet — including when they haven't got a bookmark in that book at all. A note
 * found once stays found: reading the book again does not hide it. The server applies the same rule
 * (`slip_locked()` in supabase/migrations/0009_relecturas.sql) and is the one that withholds the text; this
 * copy lets the app say what will open, and runs the «ensayo» server.
 */

type Mark = Pick<Reading, 'status' | 'position' | 'total'> | null | undefined

export const round5 = (n: number) => Math.round(n * 1e5) / 1e5

/** Where a bookmark is in its book, 0–1, with the precision slips are stored at. */
export function fractionOf(position: number, total: number): number {
  return total > 0 ? round5(Math.min(1, Math.max(0, position / total))) : 0
}

export function isLocked(
  slip: Pick<Slip, 'user_id' | 'at' | 'hidden'>,
  viewer: string,
  /** The viewer's readings of that book, if any: the current one and those before a reread. */
  marks: Mark | readonly Mark[],
): boolean {
  if (slip.user_id === viewer || !slip.hidden || slip.at == null) return false
  const at = slip.at
  // Still ahead of them: no bookmark yet, or none of their readings has closed the book or got to that page.
  return [marks].flat().every(
    (mark) => !mark || ((mark.status === 'pendiente' || mark.status === 'leyendo') && fractionOf(mark.position, mark.total) < at),
  )
}

/**
 * The first position in a book of `total` units from which a slip at `at` can be read: the same point
 * of the book, said in the reader's own edition (or in their Kindle's %).
 */
export function positionFor(at: number, total: number): number {
  return Math.max(0, Math.min(total, Math.ceil((at - 0.000005) * total)))
}
