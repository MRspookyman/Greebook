import { addDays, NIGHT_TURNS_AT, nightOf, parseDay } from './time'
import type { GlassMark, Profile } from './types'
import { weatherOf, type Now } from './weather'

/**
 * «Vaho en el cristal»: on a rainy or cold day the window mists over, and what one of you writes on it with a
 * finger is on the other's window too. It closes over little by little, and when the night turns it is gone.
 */

/** The box everything in the window is drawn in, and the arch of glass in its middle. */
export const GLASS_W = 360
export const GLASS_H = 280
export const ARCH = 'M54 274V150a126 126 0 0 1 252 0v124Z'

export type Point = [x: number, y: number]

/** Whether the server already has what migration 0011 adds. Until then nothing of it is offered or sent. */
export const serverHasGlass = (me: Profile | null | undefined): me is Profile => !!me && 'glass' in me

/** At this temperature or below, breath shows. */
export const COLD = 8

/** Whether the weather alone mists the glass over: rain, or cold. */
export function mists(now: Now | null): boolean {
  if (!now) return false
  const weather = weatherOf(now.code, now.wind)
  return weather === 'lluvia' || weather === 'tormenta' || weather === 'nieve' || now.temp <= COLD
}

// ── Keeping it small ── it travels with the profile, so a long scribble must not grow without end.

/** Kept in half units, as whole numbers. */
const FINE = 2
const MAX_POINTS = 1_400
const MAX_MARKS = 60

/** Leaves out the points that a line through the others already passes by (Ramer–Douglas–Peucker). */
export function simplify(points: Point[], tolerance = 0.5): Point[] {
  if (points.length < 3) return points
  const keep = new Set([0, points.length - 1])
  const pending: Array<[number, number]> = [[0, points.length - 1]]
  while (pending.length) {
    const [from, to] = pending.pop()!
    const [ax, ay] = points[from]
    const [bx, by] = points[to]
    const length = Math.hypot(bx - ax, by - ay)
    let far = 0
    let at = -1
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i]
      // A loop ends where it began: there is no line to measure from, only a point.
      const away = length < 0.01 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length
      if (away > far) [far, at] = [away, i]
    }
    if (far > tolerance) {
      keep.add(at)
      pending.push([from, at], [at, to])
    }
  }
  return points.filter((_, i) => keep.has(i))
}

/** A stroke as it is kept. Null if nothing of it is on the glass. */
export function toMark(points: Point[], now: Date): GlassMark | null {
  const inside = points.map(([x, y]): Point => [Math.max(0, Math.min(GLASS_W, x)), Math.max(0, Math.min(GLASS_H, y))])
  const flat = simplify(inside).slice(0, MAX_POINTS / 2).flatMap(([x, y]) => [Math.round(x * FINE), Math.round(y * FINE)])
  return flat.length >= 4 ? { at: now.toISOString(), points: flat } : null
}

/** Tonight's strokes with one more. If there is no room, the oldest have misted over. */
export function withMark(marks: GlassMark[], mark: GlassMark): GlassMark[] {
  const all = [...marks, mark].slice(-MAX_MARKS)
  while (all.length > 1 && all.reduce((sum, { points }) => sum + points.length / 2, 0) > MAX_POINTS) all.shift()
  return all
}

// ── Reading it ──

const isMark = (mark: unknown): mark is GlassMark => {
  const { at, points } = (mark ?? {}) as Partial<GlassMark>
  return typeof at === 'string' && Array.isArray(points) && points.length >= 4 && points.length % 2 === 0 && points.every((n) => Number.isFinite(n))
}

/** What someone has written tonight. */
export function marksOf(person: Profile | null | undefined, now: number): GlassMark[] {
  const marks: unknown = person?.glass?.marks
  if (!Array.isArray(marks)) return []
  const tonight = nightOf(new Date(now))
  return marks.filter((mark): mark is GlassMark => isMark(mark) && nightOf(new Date(mark.at)) === tonight)
}

/** By the end it has almost closed over; when the night turns, it is gone. */
const ALMOST = 0.88

/** How much of a stroke has misted over again: 0 just written. */
export function fadeOf(at: string, now: number): number {
  const turns = parseDay(addDays(nightOf(new Date(now)), 1)).setHours(NIGHT_TURNS_AT)
  const written = Date.parse(at)
  if (turns <= written) return 0
  return Math.max(0, Math.min(1, (now - written) / (turns - written))) * ALMOST
}

/** A stroke ready to be drawn. */
export interface ShownMark {
  points: Point[]
  fade: number
}

export function shownMarks(people: Array<Profile | null | undefined>, now: number): ShownMark[] {
  return people
    .flatMap((person) => marksOf(person, now))
    .map(({ at, points }) => ({
      fade: fadeOf(at, now),
      points: Array.from({ length: points.length / 2 }, (_, i): Point => [points[i * 2] / FINE, points[i * 2 + 1] / FINE]),
    }))
}
