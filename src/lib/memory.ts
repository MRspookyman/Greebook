import { finishedReadings, type BookView } from './model'
import type { Book } from './types'

export interface Memory {
  book: Book
  /** How many years ago, today. */
  years: number
  who: 'mine' | 'theirs' | 'both'
}

/**
 * «Hoy hace un año terminabais Patria»: a book one of you finished on this same day in an earlier year.
 * A book read more than once is remembered for each time.
 */
export function memoryFor(views: BookView[], today: string, withEvenings: ReadonlySet<string>): Memory | null {
  const monthDay = today.slice(4)
  const found: Memory[] = []
  for (const view of views) {
    const hits = (who: 'mine' | 'theirs') =>
      finishedReadings(view, who)
        .filter((r) => r.finished_on!.slice(4) === monthDay && r.finished_on! < today && withEvenings.has(r.id))
        .map((r) => r.finished_on!)
    const mine = hits('mine')
    const theirs = hits('theirs')
    for (const day of new Set([...mine, ...theirs])) {
      const who = mine.includes(day) && theirs.includes(day) ? 'both' : mine.includes(day) ? 'mine' : 'theirs'
      found.push({ book: view.book, years: Number(today.slice(0, 4)) - Number(day.slice(0, 4)), who })
    }
  }
  // The most recent one, and one read by both before one read alone.
  return found.sort((a, b) => a.years - b.years || Number(b.who === 'both') - Number(a.who === 'both'))[0] ?? null
}

export function memoryLine(memory: Memory, partner: string): string {
  const ago = memory.years === 1 ? 'Hoy hace un año' : `Hoy hace ${memory.years} años`
  const verb = memory.who === 'both' ? 'terminabais' : memory.who === 'mine' ? 'terminabas' : `${partner} terminaba`
  return `${ago} ${verb}`
}
