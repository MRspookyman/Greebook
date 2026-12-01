import type { Book, Db, Profile, Reading, Session, Slip } from './types'
import { fractionOf } from './lock'
import { nightOf } from './time'

/** Whether the server already has what migration 0010 adds. Until then nothing of it is offered or sent. */
export const serverKnows = (me: Profile | null | undefined): me is Profile => !!me && 'ember_left_at' in me

/**
 * A candle takes an hour and a half to burn down to its stub. It does not go out there: it stays lit, as small
 * as it gets, for as long as the reading lasts, until whoever lit it blows it out.
 */
export const MELT_MS = 90 * 60 * 1000

export function live<T extends { deleted_at?: string | null }>(rows: Record<string, T>): T[] {
  return Object.values(rows).filter((row) => !row.deleted_at)
}

type Candle = Pick<Profile, 'candle_lit_at'> & Partial<Pick<Profile, 'candle_paused_at'>>

/**
 * Whether this person's candle is lit: their evening is open, burning or paused. A few minutes of clock
 * difference are tolerated.
 */
export function isLit(person: Candle | null | undefined, now: number): boolean {
  if (!person?.candle_lit_at) return false
  const elapsed = now - new Date(person.candle_lit_at).getTime()
  return elapsed > -5 * 60_000
}

/** Lit, and paused: the evening is open but the flame is out and the time stands still. */
export function isPaused(person: Candle | null | undefined, now: number): boolean {
  return isLit(person, now) && !!person?.candle_paused_at
}

/**
 * Paused, and the night it was lit on is over. That evening can't be taken up again, or what was read would
 * change nights: it is saved in its own, and reading on is another evening.
 */
export function pausedOvernight(person: Candle | null | undefined, now: number): boolean {
  return isPaused(person, now) && nightOf(new Date(person!.candle_lit_at!)) !== nightOf(new Date(now))
}

/** The flame is burning right now: lit and not paused. */
export function isBurning(person: Candle | null | undefined, now: number): boolean {
  return isLit(person, now) && !person?.candle_paused_at
}

/** How long the candle has burned, in ms: up to the pause while it is paused, so a pause does not count. */
export function burnedMs(person: Candle | null | undefined, now: number): number {
  if (!person?.candle_lit_at) return 0
  const end = person.candle_paused_at ? new Date(person.candle_paused_at).getTime() : now
  return Math.max(0, end - new Date(person.candle_lit_at).getTime())
}

/** Longer than any evening: a flame burning this long (pauses aside) was most likely left lit. */
export const FORGOTTEN_MS = 4 * 60 * 60 * 1000

/**
 * The candle was most likely left lit and forgotten: it has burned for more than four hours, or it is still
 * burning on a later night than the one it was lit on. Nobody knows how long was really read then: it is asked.
 */
export function candleForgotten(person: Candle | null | undefined, now: number): boolean {
  if (!isLit(person, now)) return false
  if (burnedMs(person, now) > FORGOTTEN_MS) return true
  return !person!.candle_paused_at && nightOf(new Date(person!.candle_lit_at!)) !== nightOf(new Date(now))
}

/** Whether someone is reading right now: a flame that is not a forgotten one, on a book that is still there. */
export function isReading(db: Pick<Db, 'readings' | 'books'>, person: Profile | null | undefined, now: number): boolean {
  if (!isBurning(person, now) || candleForgotten(person, now)) return false
  const reading = db.readings[person?.candle_reading_id ?? '']
  const book = reading && !reading.deleted_at ? db.books[reading.book_id] : undefined
  return !!book && !book.deleted_at
}

/**
 * How long someone has read tonight, in minutes: the evenings already saved (as they were written down), plus
 * the one whose candle is burning now, if it belongs to tonight. A forgotten candle adds nothing: how much of
 * it was reading is only known when it is blown out. The night turns at 4 a.m., like everything else.
 */
export function minutesTonight(
  sessions: Session[],
  person: (Candle & Pick<Profile, 'id'>) | null | undefined,
  tonight: string,
  now: number,
): number {
  if (!person) return 0
  let minutes = 0
  for (const session of sessions) if (session.user_id === person.id && session.day === tonight && !session.deleted_at) minutes += session.minutes ?? 0
  const candle = person.candle_lit_at
  if (candle && isLit(person, now) && !candleForgotten(person, now) && nightOf(new Date(candle)) === tonight) {
    minutes += Math.floor(burnedMs(person, now) / 60_000)
  }
  return minutes
}

/**
 * What is left of tonight's candle after that much reading: 1 → 0 over an hour and a half, and 0 (the stub)
 * from then on. It is one candle per night: blown out and lit again, it goes on from where it was.
 */
export function waxAfter(minutes: number): number {
  return Math.min(1, Math.max(0, 1 - (minutes * 60_000) / MELT_MS))
}

/**
 * A book as the two of you see it: one object, up to two bookmarks. Each of you can have read it more than
 * once: the bookmark is the newest reading, and the earlier ones (finished before a reread) stay as history.
 */
export interface BookView {
  book: Book
  mine?: Reading
  theirs?: Reading
  /** My earlier readings of this book, oldest first. */
  myPast?: Reading[]
  /** Their earlier readings of this book, oldest first. */
  theirPast?: Reading[]
}

/** Oldest reading first: a reread starts after the reading it repeats. */
const byStart = (a: Reading, b: Reading) =>
  (a.created_at ?? '').localeCompare(b.created_at ?? '') || (a.updated_at ?? '').localeCompare(b.updated_at ?? '') || a.id.localeCompare(b.id)

export function bookViews(db: Db, me: string): BookView[] {
  const views = new Map<string, BookView>()
  for (const book of live(db.books)) views.set(book.id, { book })
  const held = new Map<BookView, { mine: Reading[]; theirs: Reading[] }>()
  for (const reading of live(db.readings)) {
    const view = views.get(reading.book_id)
    if (!view) continue
    const lists = held.get(view) ?? { mine: [], theirs: [] }
    held.set(view, lists)
    ;(reading.user_id === me ? lists.mine : lists.theirs).push(reading)
  }
  for (const [view, { mine, theirs }] of held) {
    mine.sort(byStart)
    theirs.sort(byStart)
    view.mine = mine.pop()
    view.theirs = theirs.pop()
    if (mine.length) view.myPast = mine
    if (theirs.length) view.theirPast = theirs
  }
  return [...views.values()]
}

/** The newest live reading of a person in a book: their bookmark in it. */
export function currentReading(db: Db, user: string, bookId: string): Reading | undefined {
  return live(db.readings)
    .filter((r) => r.user_id === user && r.book_id === bookId)
    .sort(byStart)
    .pop()
}

const finished = (r?: Reading): r is Reading => r?.status === 'terminado' && !!r.finished_on

/** Every time one of you finished this book (or only me, or only them), oldest first. */
export function finishedReadings(view: BookView, who: 'both' | 'mine' | 'theirs' = 'both'): Reading[] {
  const mine = who === 'theirs' ? [] : [...(view.myPast ?? []), view.mine]
  const theirs = who === 'mine' ? [] : [...(view.theirPast ?? []), view.theirs]
  return [...mine, ...theirs].filter(finished).sort((a, b) => a.finished_on!.localeCompare(b.finished_on!))
}

/** The last reading of mine (or theirs) that was finished: its stars are the ones the book shows. */
export function lastFinished(view: BookView, who: 'mine' | 'theirs'): Reading | undefined {
  return finishedReadings(view, who).pop()
}

/** When each reading was last read, to order the nightstand. */
function lastRead(sessions: Session[]): Map<string, string> {
  const last = new Map<string, string>()
  for (const s of sessions) {
    const at = s.started_at ?? s.created_at
    if ((last.get(s.reading_id) ?? '') < at) last.set(s.reading_id, at)
  }
  return last
}

/** Books open right now by either of you; yours first, most recently read first. */
export function nightstand(views: BookView[], sessions: Session[]): BookView[] {
  const last = lastRead(sessions)
  const stamp = (r?: Reading) => (r?.status === 'leyendo' ? (last.get(r.id) ?? r.updated_at) : '')
  return views
    .filter((v) => v.mine?.status === 'leyendo' || v.theirs?.status === 'leyendo')
    .sort((a, b) => {
      const mine = Number(b.mine?.status === 'leyendo') - Number(a.mine?.status === 'leyendo')
      if (mine) return mine
      return (stamp(b.mine) || stamp(b.theirs)).localeCompare(stamp(a.mine) || stamp(a.theirs))
    })
}

/** The nightstand sorted by whose book it is: open for both, only for me, only for the other. */
export interface Stand {
  both: BookView[]
  mine: BookView[]
  theirs: BookView[]
}

export function standGroups(stand: BookView[]): Stand {
  const open = (r?: Reading) => r?.status === 'leyendo'
  return {
    both: stand.filter((v) => open(v.mine) && open(v.theirs)),
    mine: stand.filter((v) => open(v.mine) && !open(v.theirs)),
    theirs: stand.filter((v) => !open(v.mine) && open(v.theirs)),
  }
}

/** Whose books the shelf shows: everything, what both have, what I have, what the other has. */
export type Whose = 'todos' | 'dos' | 'yo' | 'tu'

/**
 * Whether a book counts for that filter, looking only at bookmarks in the given status. A book read before
 * counts as finished even while it is being read again.
 */
export function heldBy(view: BookView, whose: Whose, status: Reading['status']): boolean {
  const done = status === 'terminado'
  const mine = done ? finishedReadings(view, 'mine').length > 0 : view.mine?.status === status
  const theirs = done ? finishedReadings(view, 'theirs').length > 0 : view.theirs?.status === status
  if (whose === 'dos') return mine && theirs
  if (whose === 'yo') return mine
  if (whose === 'tu') return theirs
  return mine || theirs
}

/** Waiting to be read by someone, and open for no one. */
/** Whether this bookmark is its owner's «siguiente»: the book of the pile they mean to read next. */
export const isNext = (reading?: Reading) => reading?.status === 'pendiente' && !!reading.next_at

export function pile(views: BookView[]): BookView[] {
  // Whoever's «siguiente» it is, it stands first on the plank; mine before theirs.
  const rank = (v: BookView) => Number(isNext(v.mine)) * 2 + Number(isNext(v.theirs))
  return views
    .filter((v) => (v.mine?.status === 'pendiente' || v.theirs?.status === 'pendiente') &&
      v.mine?.status !== 'leyendo' && v.theirs?.status !== 'leyendo')
    .sort((a, b) =>
      rank(b) - rank(a) || a.book.created_at.localeCompare(b.book.created_at))
}

/**
 * The days a book went onto the shelf: the first time one of you finished it, and again each time one of you
 * finished reading it once more. Oldest first.
 */
export function shelvedDays(view: BookView): string[] {
  const mine = finishedReadings(view, 'mine').map((r) => r.finished_on!)
  const theirs = finishedReadings(view, 'theirs').map((r) => r.finished_on!)
  const first = [mine[0], theirs[0]].filter(Boolean).sort()[0]
  return first ? [first, ...mine.slice(1), ...theirs.slice(1)].sort() : []
}

export interface YearShelf {
  year: number
  books: BookView[]
}

/**
 * Finished books by the year they joined the shelf, newest year first; each year fills left to right. A book
 * read again in a later year stands in that year too.
 */
export function shelves(views: BookView[]): YearShelf[] {
  const byYear = new Map<number, Array<{ view: BookView; day: string }>>()
  for (const view of views) {
    const years = new Set<number>()
    for (const day of shelvedDays(view)) {
      const year = Number(day.slice(0, 4))
      if (years.has(year)) continue
      years.add(year)
      byYear.set(year, [...(byYear.get(year) ?? []), { view, day }])
    }
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, books]) => ({
      year,
      books: books.sort((a, b) => a.day.localeCompare(b.day)).map(({ view }) => view),
    }))
}

/** Books neither of you is reading, has pending or finished: left halfway. */
export function dropped(views: BookView[]): BookView[] {
  const active = (r?: Reading) => !!r && r.status !== 'dejado'
  return views.filter((v) => (v.mine || v.theirs) && !active(v.mine) && !active(v.theirs))
}

/** The reading the candle would be lit for: the one you were reading last. */
export function candleReading(db: Db, me: string, views: BookView[], sessions: Session[]): BookView | undefined {
  const lit = db.profiles[me]?.candle_reading_id
  const open = nightstand(views, sessions).filter((v) => v.mine?.status === 'leyendo')
  return open.find((v) => v.mine!.id === lit) ?? open[0]
}

/** «p. 142», «36 %». */
export function fmtPosition(reading: Pick<Reading, 'unit' | 'position'>): string {
  return reading.unit === 'porcentaje' ? `${reading.position} %` : `p. ${reading.position}`
}

/** «página 142 de 384», «36 % del libro». */
export function fmtProgress(reading: Pick<Reading, 'unit' | 'position' | 'total'>): string {
  return reading.unit === 'porcentaje'
    ? `${reading.position} % del libro`
    : `página ${reading.position} de ${reading.total}`
}

/** A place in a book with its article: «la p. 142», «el 36 %». */
export const withArticle = (place: string) => `${place.includes('%') ? 'el' : 'la'} ${place}`

export const progressOf = (reading: Pick<Reading, 'position' | 'total'>) => fractionOf(reading.position, reading.total)

/** Sessions newest first. */
export function byNewest(sessions: Session[]): Session[] {
  const at = (s: Session) => s.started_at ?? s.created_at
  return [...sessions].sort((a, b) => at(b).localeCompare(at(a)))
}

/** What a set of sessions adds up to. */
export function tally(sessions: Session[]): { nights: number; minutes: number; place: string | null } {
  const nights = new Set(sessions.map((s) => s.day)).size
  const minutes = sessions.reduce((sum, s) => sum + (s.minutes ?? 0), 0)
  const places = new Map<string, number>()
  for (const s of sessions) if (s.place) places.set(s.place, (places.get(s.place) ?? 0) + 1)
  const place = [...places.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return { nights, minutes, place }
}

/** The places you have read in, most used first. */
export function knownPlaces(sessions: Session[], userId: string): string[] {
  const counts = new Map<string, number>()
  for (const s of sessions) if (s.user_id === userId && s.place) counts.set(s.place, (counts.get(s.place) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([place]) => place)
}

/** The partner's slips in a book that I can read but haven't opened yet. */
export function unopened(slips: Slip[], me: string): Slip[] {
  return slips.filter((s) => s.user_id !== me && !s.deleted_at && !s.locked && s.body != null && !s.seen_at)
}

/** How the finished shelf is ordered: by the year they were read (the default), or all together by something. */
export type ShelfOrder = 'fecha' | 'titulo' | 'autor' | 'puntuacion'

/** The stars one of you gave a book. Read more than once, those of the last time it was finished. */
export const starsOf = (view: BookView, who: 'mine' | 'theirs'): number | null => (lastFinished(view, who) ?? view[who])?.rating ?? null

/** The stars a book shows for that filter: theirs when looking at their books, otherwise mine, or theirs if I gave none. */
export function ratingOf(view: BookView, whose: Whose = 'todos'): number | null {
  const mine = starsOf(view, 'mine')
  const theirs = starsOf(view, 'theirs')
  if (whose === 'tu') return theirs
  if (whose === 'yo') return mine
  return mine ?? theirs
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()

/** Whether a book's title or author contains what was typed, ignoring accents and capitals. */
export function matchesText(view: Pick<BookView, 'book'>, text: string): boolean {
  const wanted = plain(text)
  return !wanted || plain(`${view.book.title} ${view.book.author}`).includes(wanted)
}

/**
 * Finished books all together, in the order asked for. Unrated books go last when ordering by stars. A book
 * standing in more than one year goes only once.
 */
export function sortViews(views: BookView[], order: ShelfOrder, whose: Whose = 'todos'): BookView[] {
  const title = (a: BookView, b: BookView) => a.book.title.localeCompare(b.book.title, 'es', { sensitivity: 'base' })
  const sorted = [...new Map(views.map((view) => [view.book.id, view])).values()]
  if (order === 'titulo') return sorted.sort(title)
  if (order === 'autor') {
    return sorted.sort((a, b) => (a.book.author || '\uffff').localeCompare(b.book.author || '\uffff', 'es', { sensitivity: 'base' }) || title(a, b))
  }
  if (order === 'puntuacion') return sorted.sort((a, b) => (ratingOf(b, whose) ?? 0) - (ratingOf(a, whose) ?? 0) || title(a, b))
  const latest = (view: BookView) => shelvedDays(view).slice(-1)[0] ?? ''
  return sorted.sort((a, b) => latest(b).localeCompare(latest(a)))
}
