import { finishedReadings, live, type BookView } from './model'
import { isNew } from './slips'
import type { Db, Slip } from './types'

/** A slip of paper sticking out of a book: whose it is, and whether I still have to find it. */
export interface Paper {
  mine: boolean
  fresh: boolean
}

/** What reading has done to a book, for whoever draws its spine. */
export interface Wear {
  /** 0 as new, about 1.9 read to pieces. */
  amount: number
  /** The slips of paper that stick out of its top, in reading order. */
  papers: Paper[]
}

const MAX_PAPERS = 4
/** Evenings stop wearing a book out after this many; reading it again goes on doing so. */
const MANY = 30
/** «Muy vividos»: how much of it shows. */
const FORCE = 1.5

export function wearFor(evenings: number, rereads: number): number {
  return Math.min(1.25, (Math.min(MANY, evenings) / MANY) * 0.5 + rereads * 0.26) * FORCE
}

/** What sticks out of a book with all this inside. There is no room for all: what is still to be found comes first. */
export function papersOfBook(slips: Slip[], me: string): Paper[] {
  return [...slips]
    .sort((a, b) => Number(isNew(b, me)) - Number(isNew(a, me)) || a.at! - b.at!)
    .slice(0, MAX_PAPERS)
    .sort((a, b) => a.at! - b.at!)
    .map((slip) => ({ mine: slip.user_id === me, fresh: isNew(slip, me) }))
}

/** How worn each book is: by the evenings either of you spent on it, the times it was read again, and what you left in it. */
export function wearOfAll(db: Db, views: BookView[], me: string): Map<string, Wear> {
  const evenings = new Map<string, number>()
  for (const session of live(db.sessions)) {
    const book = db.readings[session.reading_id]?.book_id
    if (book) evenings.set(book, (evenings.get(book) ?? 0) + 1)
  }
  const inside = new Map<string, Slip[]>()
  for (const slip of live(db.slips)) {
    if (slip.at == null || slip.kind === 'carta' || slip.kind === 'prediccion') continue
    const there = inside.get(slip.book_id)
    if (there) there.push(slip)
    else inside.set(slip.book_id, [slip])
  }
  return new Map(
    views.map((view) => {
      const again = (who: 'mine' | 'theirs') => Math.max(0, finishedReadings(view, who).length - 1)
      return [view.book.id, {
        amount: wearFor(evenings.get(view.book.id) ?? 0, again('mine') + again('theirs')),
        papers: papersOfBook(inside.get(view.book.id) ?? [], me),
      }]
    }),
  )
}
