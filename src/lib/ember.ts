import { isLit, serverKnows } from './model'
import { nightOf } from './time'
import type { Profile, Session } from './types'

/**
 * «Dejar la lumbre»: on blowing out your candle you can leave the other an ember. If they read before the
 * night turns, their candle catches from it. Nothing is said if they don't: it is simply gone by morning.
 *
 * An ember is named by the moment it was left. Catching it writes that same moment down, so nothing depends
 * on the two phones' clocks agreeing.
 */

type Person = Profile | null | undefined

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && Date.parse(a) === Date.parse(b)

/** Whether this person's ember is from tonight. */
const fresh = (giver: Person, now: number): giver is Profile =>
  !!giver?.ember_left_at && nightOf(new Date(giver.ember_left_at)) === nightOf(new Date(now))

/** Whether `taker`'s candle caught tonight from the ember `giver` left. */
export function emberCaught(taker: Person, giver: Person, now: number): boolean {
  return fresh(giver, now) && same(taker?.ember_caught_at, giver.ember_left_at)
}

/** Whether an ember of `giver`'s is there for `taker` to light their candle from. */
export function emberWaiting(taker: Person, giver: Person, now: number): boolean {
  return serverKnows(taker) && fresh(giver, now) && !same(taker?.ember_caught_at, giver.ember_left_at) && !isLit(taker, now)
}

/** An ember is for someone who has not read yet tonight, and there is one a night. */
export function canLeaveEmber(me: Person, partner: Person, sessions: Session[], now: number): me is Profile {
  if (!serverKnows(me) || !partner || fresh(me, now) || isLit(partner, now)) return false
  const tonight = nightOf(new Date(now))
  return !sessions.some((session) => session.user_id === partner.id && session.day === tonight && !session.deleted_at)
}
