import {
  AUTHOR_MAX, NAME_MAX, PAGES_MAX, SLIP_MAX, THING_WORDS_MAX, TITLE_MAX, isbnOrNull, minutesOrNull, pagesOrNull, placeOrNull, ratingOrNull, totalWithin, yearOrNull,
} from './limits'
import { canLeaveEmber, emberWaiting } from './ember'
import { marksOf, serverHasGlass, toMark, withMark, type Point } from './glass'
import { fractionOf } from './lock'
import { burnedMs, candleForgotten, currentReading, isLit, live, pausedOvernight, serverKnows } from './model'
import { isCover } from './photo'
import { enqueue, forgetRow, getDb, getMe, keep, patch, save } from './sync/store'
import { minutesBetween, nightOf, parseDay } from './time'
import type { Book, City, Color, Profile, Reading, Session, Slip, SlipKind, Status, Thing, Unit } from './types'
import { litSpans, pausedSpans, resumedSpans, spansSoFar, trimSpans } from './together'
import { beganAt, neighbours, reachesBookmark, stillInPages } from './thread'
import { recentSky } from './weather'

/** Everything the two of you can *do*. Each is a local write; the store takes care of the server. */

const uid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

// ── You ──

export function updateMe({ name, ...changes }: { name?: string; color?: Color; welcomed_at?: string }) {
  const trimmed = name?.trim().slice(0, NAME_MAX)
  patch('profiles', getMe(), trimmed ? { ...changes, name: trimmed } : changes)
}

/** The city whose weather my window shows. Null leaves the window without weather. */
export function chooseCity(city: City | null) {
  if (serverKnows(getDb().profiles[getMe()])) patch('profiles', getMe(), { city })
}

export function setAnniversary(day: string | null) {
  if (serverKnows(getDb().profiles[getMe()])) patch('profiles', getMe(), { anniversary: day })
}

/** Writes a stroke on the misted glass, over what I had already written tonight. */
export function writeOnGlass(points: Point[]) {
  const me = getDb().profiles[getMe()]
  const now = new Date()
  const mark = toMark(points, now)
  if (serverHasGlass(me) && mark) patch('profiles', me.id, { glass: { marks: withMark(marksOf(me, now.getTime()), mark) } })
}

/** The glass mists over what I wrote. What the other wrote stays. */
export function wipeGlass() {
  const me = getDb().profiles[getMe()]
  if (serverHasGlass(me)) patch('profiles', me.id, { glass: null })
}

// ── The candle ──

export function lightCandle(reading: Reading) {
  const me = getDb().profiles[getMe()]
  // An evening still to be saved from another night keeps its book and its time until it is.
  if (!me || pausedOvernight(me, Date.now())) return
  const already = isLit(me, Date.now())
  // A finished book is read again: the candle is for the new reading.
  const open = reading.status === 'leyendo' ? reading : openBook(reading)
  const partner = me.partner_id ? getDb().profiles[me.partner_id] : null
  const ember = !already && emberWaiting(me, partner, Date.now()) ? partner!.ember_left_at : null
  patch('profiles', me.id, {
    // Relighting for another book keeps the same flame burning.
    candle_lit_at: already ? me.candle_lit_at : nowIso(),
    candle_reading_id: open.id,
    // A new flame starts burning; moving a lit one to another book leaves it as it was, paused or not.
    ...(already ? {} : { candle_paused_at: null }),
    ...(!already && serverHasGlass(me) ? { candle_spans: litSpans(new Date()) } : {}),
    ...(ember ? { ember_caught_at: ember } : {}),
  })
  if (!already) enqueue({ id: uid(), kind: 'notify', what: 'vela', ref: me.id })
}

/** Decides which open book the candle is for, without lighting it. */
export function chooseCandle(reading: Reading) {
  if (pausedOvernight(getDb().profiles[getMe()], Date.now())) return
  patch('profiles', getMe(), { candle_reading_id: reading.id })
}

export function snuffCandle() {
  const me = getDb().profiles[getMe()]
  patch('profiles', getMe(), { candle_lit_at: null, candle_paused_at: null, ...(serverHasGlass(me) ? { candle_spans: null } : {}) })
}

/** Leaves the other an ember: if they read before the night is over, their candle catches from it. */
export function leaveEmber(): boolean {
  const db = getDb()
  const me = db.profiles[getMe()]
  const partner = me?.partner_id ? db.profiles[me.partner_id] : null
  if (!canLeaveEmber(me, partner, live(db.sessions), Date.now())) return false
  patch('profiles', me.id, { ember_left_at: nowIso() })
  enqueue({ id: uid(), kind: 'notify', what: 'lumbre', ref: me.id })
  return true
}

/** Pauses the evening: the flame goes out for a while and the time stops, but the evening stays open. */
export function pauseCandle() {
  const me = getDb().profiles[getMe()]
  if (!me?.candle_lit_at || me.candle_paused_at) return
  patch('profiles', me.id, {
    candle_paused_at: nowIso(),
    ...(serverHasGlass(me) ? { candle_spans: pausedSpans(me.candle_spans, new Date()) } : {}),
  })
}

/**
 * Takes the evening up again. The candle is moved forward by as long as the pause lasted, so the time read
 * is still just «now minus when it was lit», and nothing else has to know there was a pause.
 */
export function resumeCandle() {
  const me = getDb().profiles[getMe()]
  if (!me?.candle_lit_at || !me.candle_paused_at || pausedOvernight(me, Date.now())) return
  const paused = Date.now() - new Date(me.candle_paused_at).getTime()
  patch('profiles', me.id, {
    candle_lit_at: new Date(new Date(me.candle_lit_at).getTime() + Math.max(0, paused)).toISOString(),
    candle_paused_at: null,
    ...(serverHasGlass(me) ? { candle_spans: resumedSpans(me.candle_spans, new Date()) } : {}),
  })
}

/** A bookmark taken away must not leave its candle burning. */
function snuffForReading(reading: Reading) {
  const me = getDb().profiles[getMe()]
  if (me?.candle_reading_id === reading.id && me.candle_lit_at) snuffCandle()
}

/** The candle a bookmark had when it left the nightstand, so «Deshacer» can put it back. */
export interface LeftCandle {
  candle: Pick<Profile, 'candle_lit_at' | 'candle_reading_id' | 'candle_paused_at' | 'candle_spans'>
  /** The evening it burned, unless nobody knows how long was read. */
  saved: Session | null
}

/**
 * A bookmark leaving the nightstand with its candle lit: it goes out, and what it burned is saved as an evening.
 * Not for a forgotten one (nobody knows how long was read) or one just lit. `finished`: the night the book was
 * finished on; the evening of that night reaches the end, and any other ends where it was.
 */
function closeEvening(reading: Reading, finished?: string): LeftCandle | null {
  const db = getDb()
  const me = db.profiles[getMe()]
  const litAt = me?.candle_lit_at
  if (!litAt || me.candle_reading_id !== reading.id) return null
  const now = Date.now()
  const burned = burnedMs(me, now)
  const candle: LeftCandle['candle'] = {
    candle_lit_at: litAt,
    candle_reading_id: reading.id,
    candle_paused_at: me.candle_paused_at ?? null,
    ...(serverHasGlass(me) ? { candle_spans: me.candle_spans ?? null } : {}),
  }
  if (burned < 60_000 || candleForgotten(me, now)) {
    snuffCandle()
    return { candle, saved: null }
  }
  const here = db.readings[reading.id] ?? reading
  const night = nightOf(new Date(litAt))
  // Paused since another night, what was written down after it keeps its pages.
  const after = pausedOvernight(me, now)
    ? neighbours(live(db.sessions).filter((s) => s.reading_id === reading.id), { started_at: litAt, created_at: nowIso() }).after
    : undefined
  const position = after ? after.from_pos : finished === night ? here.total : here.position
  return { candle, saved: saveEvening({ reading: here, position, minutes: burned / 60_000, place: null, startedAt: litAt }) }
}

export interface Evening {
  reading: Reading
  /** Where the bookmark ends up. */
  position: number
  minutes: number | null
  place: string | null
  /** When the candle was lit, if it was. */
  startedAt: string | null
  /** The night it was read, when it was not tonight: written down afterwards. */
  day?: string
}

/** An evening written down afterwards for a past night: placed at nine that evening, so it sorts in its night. */
const eveningOf = (day: string) => {
  const at = parseDay(day)
  at.setHours(21)
  return at.toISOString()
}

/** Saves a «velada» and moves the bookmark. Blows the candle out if it was burning for this book. */
export function saveEvening({ reading, position: wanted, minutes, place, startedAt, day }: Evening): Session {
  const position = Math.max(0, Math.min(reading.total, Math.round(wanted)))
  const now = new Date()
  const past = !!day && day < nightOf(now)
  const began = past ? eveningOf(day) : (startedAt ?? (minutes ? new Date(now.getTime() - minutes * 60_000).toISOString() : now.toISOString()))
  const stamp = now.toISOString()
  // An evening from before one already written down tells where the book was then, not where it is now.
  const evenings = live(getDb().sessions).filter((s) => s.reading_id === reading.id)
  const late = past || (!!startedAt && nightOf(new Date(startedAt)) < nightOf(now))
  const after = late ? neighbours(evenings, { started_at: began, created_at: stamp }).after : undefined
  // The one after it had counted its pages as its own: each keeps what was read in it.
  const shares = !!after && after.from_pos <= position && position <= after.to_pos && reachesBookmark(evenings, after, reading)
  const me = getDb().profiles[getMe()]
  // Only for tonight: the weather now says nothing of another night's.
  const sky = !past && nightOf(new Date(began)) === nightOf(now) && serverKnows(me) ? recentSky(me.city, now.getTime()) : null
  // When its candle burned, for what you read at once. Without a candle, never; a candle nothing was kept about
  // says nothing, and it is worked out from its hours.
  const burned = startedAt && !past ? (me?.candle_lit_at ? spansSoFar(me, now.getTime()) : null) : []
  const lit = serverHasGlass(me) && burned ? trimSpans(burned, minutesOrNull(minutes)) : null
  const session: Session = {
    id: uid(),
    reading_id: reading.id,
    user_id: reading.user_id,
    day: nightOf(new Date(began)),
    started_at: began,
    minutes: minutesOrNull(minutes),
    from_pos: shares ? after.from_pos : Math.min(reading.position, position),
    to_pos: position,
    place: placeOrNull(place),
    ...(sky ? { sky } : {}),
    ...(lit ? { lit } : {}),
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  }
  save('sessions', session)
  if (shares && position !== after.from_pos) patch('sessions', after.id, { from_pos: position })
  patch('readings', reading.id, {
    // One with a candle says where the book is now, if that is further on.
    position: !after ? position : past ? reading.position : Math.max(reading.position, position),
    status: reading.status === 'pendiente' ? 'leyendo' : reading.status,
    // Started no later than the earliest evening with it.
    started_on: reading.started_on && reading.started_on <= session.day ? reading.started_on : session.day,
  })
  // Writing down a past night leaves tonight's candle as it is; tonight's, one for another book or one still to
  // be saved from another night.
  const candle = getDb().profiles[getMe()]
  const its = candle?.candle_reading_id === reading.id && !pausedOvernight(candle, now.getTime())
  if (!past && candle?.candle_lit_at && (startedAt || its)) snuffCandle()
  return session
}

/**
 * Minutes the candle has been burning, as the first guess of how long you read. Only for a candle blown out
 * on its own evening: a forgotten one (see `candleForgotten`) asks instead of guessing.
 */
export function burnedMinutes(litAt: string, now: number): number {
  return minutesBetween(litAt, now)
}

export interface EveningFix {
  /** Where the bookmark ended up that evening. */
  position: number
  minutes: number | null
  place: string | null
  /** The night it belongs to, if it was put on the wrong one. */
  day?: string
}

/** Corrects a saved evening. The next one begins at the corrected page; if it was the last one, the bookmark follows. */
export function editSession(session: Session, { position, minutes, place, day }: EveningFix) {
  const db = getDb()
  const reading = db.readings[session.reading_id]
  const moved = day && day !== session.day ? { day, started_at: eveningOf(day) } : null
  const evenings = live(db.sessions).filter((s) => s.reading_id === session.reading_id)
  // Where it ended may be past the end of how the book is counted now: correcting something else must not cut it.
  const apart = !reading || stillInPages(evenings, reading).has(session.id)
  const to = Math.max(0, Math.min(apart ? PAGES_MAX : Math.max(reading.total, session.to_pos), Math.round(position)))
  const { before, after } = neighbours(evenings, session)
  // Put on another side of its neighbours, what each of them read is left as it was.
  const there = moved ? neighbours(evenings, { ...session, ...moved }) : { before, after }
  const inPlace = there.before?.id === before?.id && there.after?.id === after?.id
  patch('sessions', session.id, {
    to_pos: to,
    from_pos: Math.min(inPlace && reading ? beganAt(session, before, reading.total) : session.from_pos, to),
    minutes: minutesOrNull(minutes),
    place: placeOrNull(place),
    ...moved,
    // Put on another night, nobody knows when its candle burned; made shorter, neither did it burn for longer.
    ...(session.lit ? { lit: moved ? [] : trimSpans(session.lit, minutesOrNull(minutes)) } : {}),
  })
  if (reading && day && reading.started_on && day < reading.started_on) patch('readings', reading.id, { started_on: day })
  if (inPlace && after && after.from_pos === session.to_pos && to !== session.to_pos) {
    patch('sessions', after.id, { from_pos: Math.min(to, after.to_pos) })
  }
  if (reading && !after && reading.status === 'leyendo' && reading.position === session.to_pos && to !== session.to_pos) {
    patch('readings', reading.id, { position: to })
  }
}

/** A position that changed with an evening, and what it was. */
interface Shift {
  id: string
  was: number
  now: number
}

/** What removeSession changed, so «Deshacer» can put exactly that back. */
export interface RemovedSession {
  session: Session
  /** Where the next evening begins. */
  next: Shift | null
  /** The bookmark, if it was the last evening and it is back where it was before. */
  bookmark: Shift | null
}

/**
 * Takes an evening away as if it had never been written down: the next one begins where this one did; if there
 * is none, the bookmark goes back there, unless it has been moved since or the book is no longer being read.
 */
export function removeSession(session: Session): RemovedSession {
  const db = getDb()
  const reading = db.readings[session.reading_id]
  const { before, after } = neighbours(live(db.sessions).filter((s) => s.reading_id === session.reading_id), session)
  const start = beganAt(session, before, reading?.total ?? 0)
  patch('sessions', session.id, { deleted_at: nowIso() })
  const removed: RemovedSession = { session, next: null, bookmark: null }
  if (after) {
    const now = Math.min(start, after.to_pos)
    if (after.from_pos === session.to_pos && now !== after.from_pos) {
      removed.next = { id: after.id, was: after.from_pos, now }
      patch('sessions', after.id, { from_pos: now })
    }
  } else if (reading?.status === 'leyendo' && reading.position === session.to_pos && start !== reading.position) {
    removed.bookmark = { id: reading.id, was: reading.position, now: start }
    patch('readings', reading.id, { position: start })
  }
  return removed
}

export function restoreSession({ session, next, bookmark }: RemovedSession) {
  const db = getDb()
  save('sessions', { ...(db.sessions[session.id] ?? session), deleted_at: null })
  if (next && db.sessions[next.id]?.from_pos === next.now) patch('sessions', next.id, { from_pos: next.was })
  if (bookmark && db.readings[bookmark.id]?.position === bookmark.now) patch('readings', bookmark.id, { position: bookmark.was })
}

// ── Books ──

export interface NewBook {
  title: string
  author: string
  cover_url: string | null
  pages: number | null
  year: number | null
  isbn: string | null
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es')

/** The book already on your shared shelf that this one is, if any. */
export function findBook(candidate: NewBook): Book | undefined {
  return Object.values(getDb().books).find(
    (book) =>
      !book.deleted_at &&
      ((candidate.isbn && book.isbn === candidate.isbn) ||
        (same(book.title, candidate.title) && same(book.author, candidate.author))),
  )
}

export function addBook(candidate: NewBook): Book {
  const existing = findBook(candidate)
  if (existing) return existing
  const stamp = nowIso()
  const book: Book = {
    id: uid(),
    title: candidate.title.trim().slice(0, TITLE_MAX),
    author: candidate.author.trim().slice(0, AUTHOR_MAX),
    cover_url: isCover(candidate.cover_url) ? candidate.cover_url : null,
    pages: pagesOrNull(candidate.pages),
    year: yearOrNull(candidate.year),
    isbn: isbnOrNull(candidate.isbn),
    added_by: getMe(),
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  }
  save('books', book)
  return book
}

export function editBook(book: Book, { title, author, pages, cover_url }: Partial<Pick<Book, 'title' | 'author' | 'pages' | 'cover_url'>>) {
  const changes: Partial<Book> = {}
  if (title?.trim()) changes.title = title.trim().slice(0, TITLE_MAX)
  if (author !== undefined) changes.author = author.trim().slice(0, AUTHOR_MAX)
  if (pages !== undefined) changes.pages = pagesOrNull(pages)
  if (cover_url !== undefined) changes.cover_url = isCover(cover_url) ? cover_url : null
  patch('books', book.id, changes)
}

/** What removeBook took away, so «Deshacer» can put exactly that back. */
export interface RemovedBook {
  book: Book
  readings: Reading[]
  /** The book stayed on the shelf: the other has a bookmark in it, and only mine went. */
  kept: boolean
}

/** Whether the other has a bookmark of theirs in this book: then it is not mine alone to take off the shelf. */
export function partnerHolds(book: Book): boolean {
  const me = getMe()
  return Object.values(getDb().readings).some((reading) => reading.book_id === book.id && reading.user_id !== me && !reading.deleted_at)
}

/**
 * Takes a book off the shelf for both, with every bookmark of mine in it. If the other has a bookmark in it,
 * the book and everything of theirs stays: only mine goes.
 */
export function removeBook(book: Book): RemovedBook {
  const stamp = nowIso()
  const readings = Object.values(getDb().readings).filter(
    (reading) => reading.book_id === book.id && reading.user_id === getMe() && !reading.deleted_at,
  )
  for (const reading of readings) {
    snuffForReading(reading)
    patch('readings', reading.id, { deleted_at: stamp })
  }
  const kept = partnerHolds(book)
  if (!kept) patch('books', book.id, { deleted_at: stamp })
  return { book, readings, kept }
}

export function restoreBook({ book, readings, kept }: RemovedBook) {
  if (!kept) save('books', { ...(getDb().books[book.id] ?? book), deleted_at: null })
  for (const reading of readings) restoreBookmark(reading)
}

// ── Bookmarks ──

export interface Placement {
  status: Status
  unit: Unit
  total: number
  /** For a book read before Greenbook: the year it was finished. */
  finishedYear?: number
  /** Already under way when it came into the room: where the bookmark is, and since when (if remembered). */
  already?: AlreadyStarted
}

export interface AlreadyStarted {
  position: number
  startedOn: string | null
}

/** Puts my bookmark in a book (or moves the one I already have). */
export function placeBookmark(book: Book, { status, unit, total: wanted, finishedYear, already }: Placement): Reading {
  const total = unit === 'porcentaje' ? 100 : totalWithin(wanted)
  const me = getMe()
  const today = nightOf(new Date())
  const year = yearOrNull(finishedYear)
  const existing = currentReading(getDb(), me, book.id)
  const stamp = nowIso()
  const finished = status === 'terminado'
  const reading: Reading = {
    id: existing?.id ?? uid(),
    user_id: me,
    book_id: book.id,
    unit,
    total,
    position: finished ? total : Math.min(status === 'leyendo' && already ? already.position : (existing?.position ?? 0), total),
    status,
    started_on: status === 'leyendo' && already ? already.startedOn : (existing?.started_on ?? (status === 'leyendo' ? today : null)),
    finished_on: finished ? (year && year < Number(today.slice(0, 4)) ? `${year}-12-31` : today) : null,
    rating: existing?.rating ?? null,
    next_at: status === 'pendiente' ? (existing?.next_at ?? null) : null,
    created_at: existing?.created_at ?? stamp,
    updated_at: stamp,
    deleted_at: null,
  }
  save('readings', reading)
  return reading
}

/** Marks a pending book as the next one I'll read (or unmarks it). There is only one at a time. */
export function markNext(reading: Reading, next: boolean) {
  if (next) {
    for (const other of Object.values(getDb().readings)) {
      if (other.user_id === reading.user_id && other.id !== reading.id && other.next_at && !other.deleted_at) {
        patch('readings', other.id, { next_at: null })
      }
    }
  }
  patch('readings', reading.id, { next_at: next ? nowIso() : null })
}

/**
 * A new bookmark, at the start of a finished book: the finished reading stays as it was, on the shelf of the
 * year it was read, with its evenings and its stars.
 */
function bookmarkAgain(finished: Reading, changes: Pick<Reading, 'status' | 'started_on'> & Partial<Pick<Reading, 'position'>>): Reading {
  const stamp = nowIso()
  const again: Reading = {
    id: uid(),
    user_id: finished.user_id,
    book_id: finished.book_id,
    unit: finished.unit,
    total: finished.total,
    position: 0,
    finished_on: null,
    rating: null,
    next_at: null,
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
    ...changes,
  }
  save('readings', again)
  return again
}

/**
 * From the pile (or back from the shelf) onto the nightstand. A finished book is read again with a new bookmark
 * (see `bookmarkAgain`). Returns the reading that is now open.
 */
export function openBook(reading: Reading, already?: AlreadyStarted): Reading {
  const today = nightOf(new Date())
  if (reading.status === 'terminado') {
    return bookmarkAgain(reading, {
      status: 'leyendo',
      position: already ? Math.min(reading.total, already.position) : 0,
      started_on: already ? already.startedOn : today,
    })
  }
  const changes = {
    status: 'leyendo' as const,
    next_at: null,
    started_on: already ? already.startedOn : (reading.started_on ?? today),
    finished_on: null,
    // At the very end there is nothing left to read: it had been finished before, and it begins again.
    position: already ? Math.min(reading.total, already.position) : reading.position < reading.total ? reading.position : 0,
  }
  patch('readings', reading.id, changes)
  return { ...reading, ...changes }
}

/** Moves the bookmark without recording an evening: for corrections. */
export function moveBookmark(reading: Reading, position: number) {
  patch('readings', reading.id, { position: Math.max(0, Math.min(reading.total, position)) })
}

/** What resizeReading changed, as it was and as it left it: the pages don't come back exact from a %. */
export interface Resized {
  reading: Record<'was' | 'now', Pick<Reading, 'id' | 'unit' | 'total' | 'position'>>
  evenings: Array<Record<'was' | 'now', Pick<Session, 'id' | 'from_pos' | 'to_pos'>>>
}

/**
 * Changes how a book is counted. The bookmark stays at the same point of the book, and between pages and % so do
 * its evenings. With other pages, they keep the ones that were written down.
 */
export function resizeReading(reading: Reading, unit: Unit, wanted: number): Resized {
  const total = unit === 'porcentaje' ? 100 : totalWithin(wanted)
  const moved = (position: number) => Math.min(total, Math.round(fractionOf(position, reading.total) * total))
  const evenings = live(getDb().sessions).filter((s) => s.reading_id === reading.id)
  const apart = stillInPages(evenings, reading)
  const resized: Resized = {
    reading: {
      was: { id: reading.id, unit: reading.unit, total: reading.total, position: reading.position },
      now: { id: reading.id, unit, total, position: moved(reading.position) },
    },
    evenings: (unit === reading.unit ? [] : evenings)
      .filter(({ id }) => !apart.has(id))
      .map(({ id, from_pos, to_pos }) => ({ was: { id, from_pos, to_pos }, now: { id, from_pos: moved(from_pos), to_pos: moved(to_pos) } })),
  }
  patch('readings', reading.id, resized.reading.now)
  for (const { now } of resized.evenings) patch('sessions', now.id, now)
  return resized
}

/** Counts the book as before again, with its exact pages, unless it has been changed since. */
export function restoreSize({ reading, evenings }: Resized) {
  const db = getDb()
  const here = db.readings[reading.now.id]
  if (!here || here.unit !== reading.now.unit || here.total !== reading.now.total || here.position !== reading.now.position) return
  patch('readings', here.id, reading.was)
  for (const { was, now } of evenings) {
    const evening = db.sessions[now.id]
    if (evening?.from_pos === now.from_pos && evening.to_pos === now.to_pos) patch('sessions', now.id, was)
  }
}

/** Closes the book: it goes to the shelf, and its candle, if it was lit, leaves its evening. */
export function finishReading(reading: Reading, rating: number | null, day?: string): LeftCandle | null {
  const finished = day ?? nightOf(new Date())
  const left = closeEvening(reading, finished)
  const started = getDb().readings[reading.id]?.started_on
  patch('readings', reading.id, {
    status: 'terminado',
    position: reading.total,
    finished_on: finished,
    // Finished before it was said to begin: that was when it was written down, not when it was read.
    ...(started && started > finished ? { started_on: null } : {}),
    rating: ratingOrNull(rating),
  })
  enqueue({ id: uid(), kind: 'notify', what: 'final', ref: reading.id })
  return left
}

export function rateReading(reading: Reading, rating: number | null) {
  patch('readings', reading.id, { rating: ratingOrNull(rating) })
}

export function dropReading(reading: Reading): LeftCandle | null {
  const left = closeEvening(reading)
  // A book that is no longer finished has no day on the shelf.
  patch('readings', reading.id, { status: 'dejado', ...(reading.status === 'terminado' ? { finished_on: null } : {}) })
  return left
}

/** To the pile. A finished book waits there to be read again, with a new bookmark (see `bookmarkAgain`). */
export function shelveForLater(reading: Reading): LeftCandle | null {
  if (reading.status === 'terminado') {
    bookmarkAgain(reading, { status: 'pendiente', started_on: null })
    return null
  }
  const left = closeEvening(reading)
  patch('readings', reading.id, { status: 'pendiente' })
  return left
}

/** Corrects when a finished reading began (if that is known) and ended. Nobody is told again. */
export function setDates(reading: Reading, started: string | null, finished: string) {
  if (reading.status !== 'terminado' || finished > nightOf(new Date()) || (started && started > finished)) return
  patch('readings', reading.id, { started_on: started, finished_on: finished })
}

/**
 * Says how I have a book, from wherever: the four states lead to the same four moves. `day`: when it was
 * finished. Returns the candle it had lit, if it left the nightstand with it.
 */
export function setStatus(reading: Reading, status: Status, day?: string): LeftCandle | null {
  if (status === reading.status) return null
  if (status === 'terminado') return finishReading(reading, reading.rating, day)
  if (status === 'dejado') return dropReading(reading)
  if (status === 'pendiente') return shelveForLater(reading)
  openBook(reading)
  return null
}

/**
 * Puts a bookmark back exactly as it was, to undo a change of state, with the candle it `left`. A reread begun
 * since then goes away.
 */
export function restoreReading(before: Reading, left: LeftCandle | null = null) {
  const db = getDb()
  if (left?.saved && !db.sessions[left.saved.id]?.deleted_at) removeSession(left.saved)
  for (const later of Object.values(db.readings)) {
    if (later.user_id === before.user_id && later.book_id === before.book_id && later.id !== before.id && !later.deleted_at && later.created_at > before.created_at) {
      removeBookmark(later)
    }
  }
  const now = getDb().readings[before.id]
  if (!now) return
  save('readings', { ...now, status: before.status, position: before.position, started_on: before.started_on, finished_on: before.finished_on, next_at: before.next_at ?? null })
  if (left && !getDb().profiles[getMe()]?.candle_lit_at) patch('profiles', getMe(), left.candle)
}

export function removeBookmark(reading: Reading) {
  snuffForReading(reading)
  patch('readings', reading.id, { deleted_at: nowIso() })
  return reading
}

export function restoreBookmark(reading: Reading) {
  save('readings', { ...(getDb().readings[reading.id] ?? reading), deleted_at: null })
}

// ── Slips ──

export interface NewSlip {
  book: Book
  kind: SlipKind
  /** The page it belongs to in my edition; null is about the whole book. */
  page: number | null
  body: string
  /** Hidden from the other until they reach that page. */
  hidden?: boolean
}

export function leaveSlip({ book, kind, page, body, hidden = false }: NewSlip): Slip {
  const me = getMe()
  const mine = currentReading(getDb(), me, book.id)
  const total = mine?.total ?? book.pages ?? 0
  const stamp = nowIso()
  const slip: Slip = {
    id: uid(),
    user_id: me,
    book_id: book.id,
    kind,
    page,
    at: page != null && total > 0 ? fractionOf(page, total) : null,
    body: body.trim().slice(0, SLIP_MAX),
    seen_at: null,
    loved: false,
    hidden: hidden && page != null && total > 0,
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  }
  save('slips', slip)
  enqueue({ id: uid(), kind: 'notify', what: 'papel', ref: slip.id })
  return slip
}

export interface NewThing {
  book: Book
  /** The page it is left at, in my edition. */
  page: number
  thing: Thing
  words: string
  /** Its picture, for a photo or a drawing. */
  picture: string | null
  hidden: boolean
}

/** Leaves something between two pages. Null if it has no place in the book to be left at. */
export function leaveThing({ book, page, thing, words, picture, hidden }: NewThing): Slip | null {
  const db = getDb()
  const me = getMe()
  const total = currentReading(db, me, book.id)?.total ?? book.pages ?? 0
  const pictured = thing.type === 'foto' || thing.type === 'dibujo'
  if (!serverKnows(db.profiles[me]) || total <= 0 || page < 0 || page > total || (pictured && !picture)) return null
  const stamp = nowIso()
  const slip: Slip = {
    id: uid(),
    user_id: me,
    book_id: book.id,
    kind: 'cosa',
    page,
    at: fractionOf(page, total),
    body: words.trim().slice(0, THING_WORDS_MAX),
    seen_at: null,
    loved: false,
    hidden,
    thing,
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  }
  save('slips', slip)
  if (pictured && picture) save('photos', { id: slip.id, user_id: me, data: picture, created_at: stamp, updated_at: stamp, deleted_at: null })
  enqueue({ id: uid(), kind: 'notify', what: 'papel', ref: slip.id })
  return slip
}

export function editSlip(slip: Slip, body: string, hidden: boolean = !!slip.hidden) {
  patch('slips', slip.id, { body: body.trim().slice(0, SLIP_MAX), hidden: hidden && slip.at != null })
}

export function removeSlip(slip: Slip) {
  // Its picture goes with it; the server deletes its own copy.
  if (slip.kind === 'cosa') forgetRow('photos', slip.id)
  patch('slips', slip.id, { deleted_at: nowIso() })
}

/** Unfolds one of the partner's slips: they will see when you found it. */
export function openSlip(slip: Slip, loved: boolean | null = null) {
  if (slip.user_id === getMe() || slip.locked) return
  const first = !slip.seen_at
  // Shown as opened at once; the server keeps the real moment.
  keep('slips', { ...slip, seen_at: slip.seen_at ?? nowIso(), loved: loved ?? slip.loved })
  enqueue({ id: uid(), kind: 'open', slip: slip.id, loved })
  if (first) enqueue({ id: uid(), kind: 'notify', what: 'hallazgo', ref: slip.id })
}
