import { dropped, heldBy, pile, shelves, type BookView } from './model'
import { remembered } from './remembered'
import type { Bundle } from './slips'
import type { Slip } from './types'

/** How «Las notas» is looked at: the books, with what sticks out of them, or everything in a list. */
export type NotesView = 'libros' | 'lista'

export const [useNotesView, setNotesView] = remembered<NotesView>('gb.notas.vista', ['libros', 'lista'])

/** Whose things to see: all, theirs, mine, or the ones that reached the other's heart. */
export const LEFT_BY = ['todas', 'suyas', 'mias', 'queridas'] as const
export type LeftBy = (typeof LEFT_BY)[number]

export function isLeftBy(slip: Slip, by: LeftBy, me: string): boolean {
  if (by === 'suyas') return slip.user_id !== me
  if (by === 'mias') return slip.user_id === me
  return by === 'todas' || slip.loved
}

/** Some of the books with something inside. A book can be in several. */
export interface BookGroup {
  value: string
  label: string
  /** The books finished in a year, as they stand on the shelf. */
  year: boolean
  books: ReadonlySet<string>
}

/** What the books with something inside can be filtered by. Only what finds some book is offered. */
export function noteGroups(bundles: Bundle[], views: BookView[]): BookGroup[] {
  const inside = new Set(bundles.map((bundle) => bundle.book.id))
  const there = views.filter((view) => inside.has(view.book.id))
  const ids = (list: BookView[]) => new Set(list.map((view) => view.book.id))
  const group = (value: string, label: string, books: Set<string>, year = false): BookGroup => ({ value, label, year, books })
  return [
    group('nuevos', 'Por descubrir', new Set(bundles.filter((bundle) => bundle.unread > 0).map((bundle) => bundle.book.id))),
    group('leyendo', 'Leyendo', ids(there.filter((view) => heldBy(view, 'todos', 'leyendo')))),
    ...shelves(there).map(({ year, books }) => group(String(year), String(year), ids(books), true)),
    group('pendientes', 'Por leer', ids(pile(there))),
    group('dejados', 'Dejados', ids(dropped(there))),
  ].filter(({ books }) => books.size > 0)
}
