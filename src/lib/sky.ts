import { live } from './model'
import { nightsOf, sharedNights } from './nights'
import { hash } from './shelf'
import { parseDay } from './time'
import type { Db, Session, SkyNote } from './types'

/**
 * «El cielo de vuestras noches»: one star for each night both of you read (each night you read, if you read
 * alone). A star never moves once it is lit: where it is depends on its night, and for the nights you both
 * spent on the same book, on that book. When both have finished it, its stars are joined into a figure.
 */

/** The sky is drawn this big; stars are placed in it. */
export const SKY_W = 350
export const SKY_H = 500
export const MOON = { x: 302, y: 46, r: 17 }

export interface Star {
  day: string
  x: number
  y: number
  /** 0–1, how bright among its own. */
  size: number
  /** The book you were both on, if it was the same. Its stars stand together. */
  book: string | null
  minutes: number
  /** What each was reading that night. */
  mine: string[]
  theirs: string[]
  /** The weather written down that night, mine first. */
  sky: SkyNote | null
}

export interface Figure {
  book: string
  title: string
  x: number
  y: number
  /** Pairs of stars to join, as positions in `stars`. */
  lines: Array<[number, number]>
}

export interface Sky {
  /** Oldest first. */
  stars: Star[]
  figures: Figure[]
}

/** A book's title as it is written under its figure, and where it fits between the edges of the sky. */
const TITLE_MAX = 29
const LETTER = 6.1
export function skyLabel(title: string, x: number): { text: string; x: number } {
  const text = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title
  const half = (text.length * LETTER) / 2 + 4
  return { text, x: Math.max(half, Math.min(SKY_W - half, x)) }
}

/** Fewer stars than this don't draw anything. */
const FIGURE_MIN = 3

/** The n-th point of a sequence that spreads evenly however many are taken, so earlier ones never move. */
const spread = (n: number): [number, number] => [(0.5 + n * 0.7548776662) % 1, (0.5 + n * 0.5698402909) % 1]

/** Where each shared book of the year has its stars, in the order they were begun. Clear of the moon. */
const PLACES = [[92, 62], [256, 142], [92, 182], [256, 262], [92, 302], [256, 382], [92, 422]] as const
const WIDE = 128
const TALL = 66

/** Nothing is ever hidden behind the moon: what would be is moved just beside it. */
function besideMoon(x: number, y: number): [number, number] {
  const away = MOON.r + 13
  const dx = x - MOON.x
  const dy = y - MOON.y
  const d = Math.hypot(dx, dy)
  if (d >= away) return [x, y]
  return d < 0.5 ? [MOON.x - away, MOON.y] : [MOON.x + (dx / d) * away, MOON.y + (dy / d) * away]
}

/** The shortest way to join some points: its lines never cross, which is what makes it look like a figure. */
export function joined(points: Array<[number, number]>): Array<[number, number]> {
  if (points.length < 2) return []
  const inside = [0]
  const outside = points.map((_, i) => i).slice(1)
  const lines: Array<[number, number]> = []
  while (outside.length) {
    let best = { from: 0, at: 0, d: Infinity }
    for (const from of inside) {
      outside.forEach((to, at) => {
        const d = Math.hypot(points[from][0] - points[to][0], points[from][1] - points[to][1])
        if (d < best.d) best = { from, at, d }
      })
    }
    const [to] = outside.splice(best.at, 1)
    lines.push([best.from, to])
    inside.push(to)
  }
  return lines
}

/** The nights that have a star, oldest first. */
export function starNights(sessions: Session[], me: string, partner: string | null): string[] {
  const mine = nightsOf(sessions, me)
  return partner ? sharedNights(mine, nightsOf(sessions, partner)) : [...mine].sort()
}

/** The years with any star, newest first. This year is always there: its sky is the one being lit. */
export function skyYears(nights: string[], thisYear: number): number[] {
  return [...new Set([thisYear, ...nights.map((day) => Number(day.slice(0, 4)))])].sort((a, b) => b - a)
}

export function skyFor(db: Db, me: string, partner: string | null, year: number): Sky {
  const sessions = live(db.sessions)
  const days = starNights(sessions, me, partner).filter((day) => day.startsWith(`${year}-`))
  const byDay = new Map<string, Session[]>(days.map((day) => [day, []]))
  for (const session of sessions) {
    if (session.user_id === me || session.user_id === partner) byDay.get(session.day)?.push(session)
  }
  const bookOf = (session: Session) => db.readings[session.reading_id]?.book_id
  const booksOf = (evenings: Session[], user: string) =>
    [...new Set(evenings.filter((s) => s.user_id === user).map(bookOf))].filter((id): id is string => !!id && !!db.books[id])

  // The book of each night, and those books in the order their first night came.
  const bookOfNight = new Map<string, string>()
  const order: string[] = []
  for (const day of days) {
    const evenings = byDay.get(day)!
    const theirs = partner ? booksOf(evenings, partner) : null
    const both = booksOf(evenings, me).filter((id) => !theirs || theirs.includes(id)).sort()
    // A night with two books in common belongs to the one already begun.
    const book = order.find((id) => both.includes(id)) ?? both[0]
    if (!book) continue
    bookOfNight.set(day, book)
    if (!order.includes(book)) order.push(book)
  }

  const count = new Map<string, number>()
  const stars = days.map((day): Star => {
    const evenings = byDay.get(day)!
    const book = bookOfNight.get(day) ?? null
    let x: number
    let y: number
    if (book) {
      const n = count.get(book) ?? 0
      count.set(book, n + 1)
      const turn = order.indexOf(book)
      const [cx, cy] = PLACES[turn % PLACES.length]
      const [u, v] = spread((hash(book) % 97) + n)
      // Past the last place they begin again, in the gaps.
      const lower = Math.floor(turn / PLACES.length) * 34
      x = cx + (u - 0.5) * WIDE
      y = Math.min(SKY_H - 14, cy + lower + (v - 0.5) * TALL)
    } else {
      const start = new Date(year, 0, 1)
      const [u, v] = spread(Math.round((parseDay(day).getTime() - start.getTime()) / 86_400_000))
      x = 12 + u * (SKY_W - 24)
      y = 12 + v * (SKY_H - 24)
    }
    ;[x, y] = besideMoon(x, y)
    const title = (id: string) => db.books[id].title
    return {
      day, x, y, book,
      size: (hash(day) % 100) / 100,
      minutes: evenings.reduce((sum, s) => sum + (s.minutes ?? 0), 0),
      mine: booksOf(evenings, me).map(title),
      theirs: partner ? booksOf(evenings, partner).map(title) : [],
      sky: evenings.find((s) => s.user_id === me && s.sky)?.sky ?? evenings.find((s) => s.sky)?.sky ?? null,
    }
  })

  const finished = (user: string, book: string) =>
    live(db.readings).some((r) => r.user_id === user && r.book_id === book && r.status === 'terminado')
  const figures = order.flatMap((book): Figure[] => {
    const own = stars.flatMap((star, i) => (star.book === book ? [i] : []))
    if (own.length < FIGURE_MIN || !finished(me, book) || (partner && !finished(partner, book))) return []
    const xs = own.map((i) => stars[i].x)
    const ys = own.map((i) => stars[i].y)
    return [{
      book,
      title: db.books[book].title,
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: Math.min(SKY_H - 4, Math.max(...ys) + 20),
      lines: joined(own.map((i) => [stars[i].x, stars[i].y])).map(([a, b]) => [own[a], own[b]]),
    }]
  })
  return { stars, figures }
}

// ── The moon ──

const SYNODIC = 29.530588853

/** The real age of the moon: 0 new, 0.5 full, 1 new again. */
export function moonPhase(at: Date): number {
  const days = (at.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000
  return (((days % SYNODIC) + SYNODIC) % SYNODIC) / SYNODIC
}

const MOONS = ['luna nueva', 'luna creciente', 'cuarto creciente', 'luna casi llena', 'luna llena', 'luna menguante', 'cuarto menguante', 'luna casi nueva']
export const moonName = (phase: number) => MOONS[Math.round(phase * 8) % 8]

/** The moment a night's moon is told for: ten in the evening. */
export function eveningOf(day: string): Date {
  const at = parseDay(day)
  at.setHours(22)
  return at
}
