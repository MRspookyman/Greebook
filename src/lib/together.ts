import { burnedMs, candleForgotten, isBurning } from './model'
import { nightOf } from './time'
import type { CandleSpans, Profile, Session } from './types'

/**
 * «La vela de los dos»: every time your two candles burn at once adds a vein of wax to the year's candle.
 *
 * An evening keeps the stretches its candle really burned, without the pauses. Evenings from before that only
 * have when they began and how long was read: for those it is a guess, and one written down by hand, with no
 * candle, never counts (its hour was made up by the app).
 */

/** From and to, in seconds since 1970. */
export type Span = [from: number, to: number]

const seconds = (iso: string) => Math.round(Date.parse(iso) / 1000)
const MAX_SPANS = 40

// ── What a candle has burned ──

/** The stretches tonight's candle has burned up to now. Null if nothing was kept about it, or it doesn't add up. */
export function spansSoFar(me: Profile, now: number): Span[] | null {
  const kept = me.candle_spans
  if (!kept || !me.candle_lit_at) return null
  const spans: Span[] = [...kept.done]
  if (!me.candle_paused_at) spans.push([seconds(kept.from), Math.round(now / 1000)])
  const total = spans.reduce((sum, [from, to]) => sum + to - from, 0)
  // Lit or paused from a phone with the app from before, they tell of another candle.
  return Math.abs(total - burnedMs(me, now) / 1000) > 120 ? null : spans
}

/** The stretches, cut short to as long as was really read. */
export function trimSpans(spans: Span[], minutes: number | null): Span[] {
  let left = (minutes ?? 0) * 60
  const kept: Span[] = []
  for (const [from, to] of spans) {
    if (left <= 0 || kept.length === MAX_SPANS) break
    if (to <= from) continue
    const end = Math.min(to, from + left)
    kept.push([from, end])
    left -= end - from
  }
  return kept
}

export const litSpans = (now: Date): CandleSpans => ({ from: now.toISOString(), done: [] })

/** The flame goes out for a while: the stretch it was burning is closed. */
export function pausedSpans(kept: CandleSpans | null | undefined, now: Date): CandleSpans | null {
  if (!kept) return null
  const span: Span = [seconds(kept.from), seconds(now.toISOString())]
  // Many tiny pauses: the last stretches become one, so it never outgrows what the server takes.
  if (kept.done.length >= MAX_SPANS) return { ...kept, done: [...kept.done.slice(0, -1), [kept.done[MAX_SPANS - 1][0], span[1]]] }
  return { ...kept, done: span[1] > span[0] ? [...kept.done, span] : kept.done }
}

export const resumedSpans = (kept: CandleSpans | null | undefined, now: Date): CandleSpans | null => (kept ? { ...kept, from: now.toISOString() } : null)

// ── When both burned ──

/** An evening from before, written down with no candle: the app made up its hour, so it says nothing. */
function byHand(session: Session): boolean {
  const began = Date.parse(session.started_at!)
  // For a past night it was put at nine sharp; a candle is never lit on the very millisecond.
  if (began % (15 * 60_000) === 0) return true
  // For tonight it was counted back from the moment it was written.
  return Math.abs(Date.parse(session.created_at) - began - session.minutes! * 60_000) < 5
}

export function spansOf(session: Session): Span[] {
  if (session.lit) {
    return Array.isArray(session.lit) ? session.lit.filter((span) => Array.isArray(span) && span[1] > span[0]) : []
  }
  if (!session.started_at || !session.minutes || byHand(session)) return []
  const from = seconds(session.started_at)
  return [[from, from + session.minutes * 60]]
}

/** The stretches of someone, in order and without overlaps: the same evening may be on two books. */
function union(sessions: Session[], user: string): Span[] {
  const spans = sessions
    .filter((session) => session.user_id === user && !session.deleted_at)
    .flatMap(spansOf)
    .sort((a, b) => a[0] - b[0])
  const out: Span[] = []
  for (const [from, to] of spans) {
    const last = out.at(-1)
    if (last && from <= last[1]) last[1] = Math.max(last[1], to)
    else out.push([from, to])
  }
  return out
}

/** A while reading at once: one vein of the candle. */
export interface Vein {
  /** When it began, in seconds: what it is known by. */
  at: number
  /** The night it belongs to. */
  day: string
  minutes: number
  /** Some of it is a guess, from evenings that did not keep when their candle burned. */
  rough: boolean
}

/** A short break in between is still the same while. */
const SAME_WHILE = 30 * 60
/** Less than this is only crossing paths. */
const SHORTEST = 2 * 60

/** Every while you have read at once, oldest first. */
export function togetherTimes(sessions: Session[], me: string, partner: string | null): Vein[] {
  if (!partner) return []
  const mine = union(sessions, me)
  const theirs = union(sessions, partner)
  const whiles: Array<{ at: number; to: number; read: number }> = []
  for (let i = 0, j = 0; i < mine.length && j < theirs.length; ) {
    const from = Math.max(mine[i][0], theirs[j][0])
    const to = Math.min(mine[i][1], theirs[j][1])
    if (to > from) {
      const last = whiles.at(-1)
      if (last && from - last.to <= SAME_WHILE) {
        last.to = to
        last.read += to - from
      } else whiles.push({ at: from, to, read: to - from })
    }
    if (mine[i][1] < theirs[j][1]) i++
    else j++
  }
  const guesses = sessions.filter((s) => !s.deleted_at && !s.lit && (s.user_id === me || s.user_id === partner)).flatMap(spansOf)
  return whiles
    .filter(({ read }) => read >= SHORTEST)
    .map(({ at, to, read }) => ({
      at,
      day: nightOf(new Date(at * 1000)),
      minutes: Math.round(read / 60),
      rough: guesses.some((span) => span[0] < to && span[1] > at),
    }))
}

/** How long both have been burning without a break, in minutes. Null if they aren't. */
export function togetherNow(me: Profile, partner: Profile | null, now: number): number | null {
  if (!partner) return null
  const since = [me, partner].map((person) => {
    if (!isBurning(person, now) || candleForgotten(person, now)) return null
    return spansSoFar(person, now) ? Date.parse(person.candle_spans!.from) : Date.parse(person.candle_lit_at!)
  })
  return since[0] == null || since[1] == null ? null : Math.max(0, Math.floor((now - Math.max(since[0], since[1])) / 60_000))
}

// ── The candles of each year ──

export interface YearCandle {
  year: number
  veins: Vein[]
  /** Its year is over: it has its wick. */
  done: boolean
}

/** One candle for each year with any wax, oldest first. This year's is always there, even if it is still an empty dish. */
export function yearCandles(veins: Vein[], thisYear: number): YearCandle[] {
  const years = new Map<number, Vein[]>()
  for (const vein of veins) {
    const year = Number(vein.day.slice(0, 4))
    years.set(year, [...(years.get(year) ?? []), vein])
  }
  if (!years.has(thisYear)) years.set(thisYear, [])
  return [...years].sort(([a], [b]) => a - b).map(([year, own]) => ({ year, veins: own, done: year < thisYear }))
}

/** The one that burns on your anniversary: the last one finished or, the first year, the one being made. */
export function anniversaryCandle(candles: YearCandle[]): YearCandle | null {
  return candles.findLast((candle) => candle.done && candle.veins.length > 0) ?? candles.findLast((candle) => candle.veins.length > 0) ?? null
}
