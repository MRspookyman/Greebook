import { finishedReadings, live, type BookView } from './model'
import type { Db } from './types'

/** What reading has done to a book, for whoever draws its spine. */
export interface Wear {
  /** 0 as new, about 1.9 read to pieces. */
  amount: number
  /** How many slips of paper stick out of its top. */
  papers: number
}

const MAX_PAPERS = 4
/** Evenings stop wearing a book out after this many; reading it again goes on doing so. */
const MANY = 30
/** «Muy vividos»: how much of it shows. */
const FORCE = 1.5

export function wearFor(evenings: number, rereads: number): number {
  return Math.min(1.25, (Math.min(MANY, evenings) / MANY) * 0.5 + rereads * 0.26) * FORCE
}

/** How worn each book is: by the evenings either of you spent on it, the times it was read again, and what you left in it. */
export function wearOfAll(db: Db, views: BookView[]): Map<string, Wear> {
  const evenings = new Map<string, number>()
  for (const session of live(db.sessions)) {
    const book = db.readings[session.reading_id]?.book_id
    if (book) evenings.set(book, (evenings.get(book) ?? 0) + 1)
  }
  const papers = new Map<string, number>()
  for (const slip of live(db.slips)) {
    if (slip.at != null && slip.kind !== 'carta' && slip.kind !== 'prediccion') papers.set(slip.book_id, (papers.get(slip.book_id) ?? 0) + 1)
  }
  return new Map(
    views.map((view) => {
      const again = (who: 'mine' | 'theirs') => Math.max(0, finishedReadings(view, who).length - 1)
      return [view.book.id, {
        amount: wearFor(evenings.get(view.book.id) ?? 0, again('mine') + again('theirs')),
        papers: Math.min(MAX_PAPERS, papers.get(view.book.id) ?? 0),
      }]
    }),
  )
}
