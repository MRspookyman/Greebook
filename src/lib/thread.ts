import type { Reading, Session } from './types'

/**
 * The evenings of a reading follow one another like a thread: each one begins where the bookmark was, which is
 * where the one before it ended. Writing one down late, correcting it or taking it away has to leave the next
 * one beginning where it should.
 */

type When = Pick<Session, 'started_at' | 'created_at'>

// As times, not as text: the server and the phone don't write them the same way.
const order = (a: When, b: When) =>
  Date.parse(a.started_at ?? a.created_at) - Date.parse(b.started_at ?? b.created_at) || Date.parse(a.created_at) - Date.parse(b.created_at)

/** The evenings just before and just after one of them, or after a moment. They are all of the same reading. */
export function neighbours(evenings: Session[], one: When & { id?: string }): { before?: Session; after?: Session } {
  const others = evenings.filter((session) => session.id !== one.id).sort(order)
  return {
    before: others.filter((session) => order(session, one) <= 0).at(-1),
    after: others.find((session) => order(session, one) > 0),
  }
}

/**
 * Where the bookmark was before an evening. One that went backwards (a page typed wrong, most likely) begins
 * where it ends, and only the one before it remembers.
 */
export function beganAt(session: Session, before: Session | undefined, total: number): number {
  if (session.from_pos < session.to_pos || !before || before.to_pos > total) return session.from_pos
  return Math.max(session.from_pos, before.to_pos)
}

/**
 * Whether the evenings from this one on follow one another up to the bookmark. Changing how a book is counted
 * converts its bookmark but not its evenings, and the thread breaks there: before that, they are other units.
 */
export function reachesBookmark(evenings: Session[], from: Session, reading: Pick<Reading, 'position'>): boolean {
  let next = reading.position
  for (const session of evenings.filter((one) => order(one, from) >= 0).sort((a, b) => order(b, a))) {
    if (session.to_pos !== next) return false
    next = session.from_pos
  }
  return true
}
