import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { chooseCandle, lightCandle, markNext, openBook, placeBookmark, removeBookmark, restoreReading } from '@/lib/actions'
import {
  bookViews, candleForgotten, candleReading, dropped, fmtPosition, heldBy, isBurning, isLit, isNext, isPaused, isReading, matchesText, pausedOvernight, sortViews, live, nightstand, pile, burnedMs, progressOf, shelves, standGroups, starsOf, withArticle,
  minutesTonight, waxAfter, type BookView, type ShelfOrder, type Whose,
} from '@/lib/model'
import { lastNights, nightsLine, nightsOf, sharedNights } from '@/lib/nights'
import { useLivingWall } from '@/lib/ambience'
import { emberCaught, emberWaiting } from '@/lib/ember'
import { marksOf, mists, serverHasGlass, shownMarks } from '@/lib/glass'
import { useKept } from '@/lib/kept'
import { knowsTheGesture, litOnce } from '@/lib/learned'
import { markNoticed, useNoticed } from '@/lib/noticed'
import { askForCandleNotice } from '@/lib/ongoing'
import { isNew, reviewsOf, stopsOf, waitingFor } from '@/lib/slips'
import { showerNow } from '@/lib/showers'
import { skyFor } from '@/lib/sky'
import { useSyncStatus } from '@/lib/sync/store'
import { isAnniversary, nowLine, seasonOf, useWeather, weatherOf } from '@/lib/weather'
import { anniversaryCandle, togetherNow, togetherTimes, yearCandles } from '@/lib/together'
import { wearOfAll } from '@/lib/wear'
import { capital, fmtDay, fmtMinutes, fmtToday, nightOf, parseDay, whichNight } from '@/lib/time'
import type { Book, Profile, Reading } from '@/lib/types'
import { letterYears } from '@/lib/letter'
import { memoryFor, memoryLine } from '@/lib/memory'
import { usePeople, useNow, useSession, useWink } from '@/session'
import { Cover, Lying } from '@/ui/Book'
import { Candle } from '@/ui/Candle'
import { EmberDish } from '@/ui/EmberDish'
import { ReadingStillLife } from '@/ui/RoomArt'
import { heightOf, SharedCandle, waxesOf } from '@/ui/SharedCandle'
import { WindowScene } from '@/ui/WindowScene'
import { Chevron, Flame, Paper, Plus, Spines, Search, More } from '@/ui/icons'
import { PendingShelf, ShelfCabinet, ShelfViewSwitch } from '@/ui/Library'
import { useShelfView } from '@/lib/shelfView'
import { Plank, Shelf, type ShelfItem } from '@/ui/Shelf'
import { Fold } from '@/ui/Fold'
import { Sheet } from '@/ui/Sheet'
import { StatusSheet } from '@/ui/StatusSheet'
import { toast } from '@/ui/toast'
import { useHold } from '@/ui/useHold'
import { Wax, type Person } from '@/ui/Who'

/** How the shelf is looked through. */
interface ShelfFilters {
  whose: Whose
  /** Title or author. */
  text: string
  order: ShelfOrder
}
const ALL_SHELF: ShelfFilters = { whose: 'todos', text: '', order: 'fecha' }

/** The whole app is this room: the sill with your two candles, the nightstand, and the shelf below. */
export function Room({ section }: { section: 'velas' | 'mesilla' | 'estanteria' }) {
  const { db, me, partner } = usePeople()
  const { remote } = useSession()
  const status = useSyncStatus()
  const now = useNow()
  const navigate = useNavigate()

  const views = useMemo(() => bookViews(db, me.id), [db, me.id])
  const sessions = useMemo(() => live(db.sessions), [db.sessions])
  const stand = useMemo(() => nightstand(views, sessions), [views, sessions])
  const chosen = candleReading(db, me.id, views, sessions)
  // «Lit» is an open evening, burning or paused; «burning» is a flame you can see.
  const mineOpen = isLit(me, now)
  const minePaused = isPaused(me, now)
  const theirsPaused = isPaused(partner, now) && !pausedOvernight(partner, now)
  const mineLit = isBurning(me, now)
  const theirsLit = isBurning(partner, now)
  // A candle left burning (for hours, or since another night) is not someone reading; nor is one whose book is gone.
  const mineForgotten = candleForgotten(me, now)
  const theirsForgotten = candleForgotten(partner, now)
  const tonight = nightOf(new Date(now))
  /** Paused since another night, and still to be saved in it: which one. */
  const overnight = pausedOvernight(me, now) ? nightOf(new Date(me.candle_lit_at!)) : null
  const theirNights = useMemo(() => (partner ? nightsOf(sessions, partner.id) : new Set<string>()), [sessions, partner])
  const shared = useMemo(() => sharedNights(nightsOf(sessions, me.id), theirNights), [sessions, me.id, theirNights])
  const nights = partner ? nightsLine(shared, tonight) : null
  /** The week under the candles appears once there is a night to show in it. */
  const week = partner && shared.length ? lastNights(shared, tonight) : null

  const bookOf = (person: Profile | null): Book | undefined => {
    const reading = person?.candle_reading_id ? db.readings[person.candle_reading_id] : undefined
    return reading ? db.books[reading.book_id] : undefined
  }
  const theirBook = bookOf(partner)
  const theirsReading = isReading(db, partner, now)

  // What is behind the candles: this year's stars, the weather in my city, and the season.
  const partnerId = partner?.id ?? null
  const stars = useMemo(
    () => (section === 'velas' ? skyFor(db, me.id, partnerId, Number(tonight.slice(0, 4))).stars : []),
    [section, db, me.id, partnerId, tonight],
  )
  const outside = useWeather(section === 'velas' ? me.city : null)
  const living = useLivingWall()
  const weather = outside && weatherOf(outside.code, outside.wind)
  const shower = showerNow(tonight, me.city, weather, now)
  // Rain and cold mist the glass over; so does anything either of you has written, whatever the weather here.
  const written = useMemo(() => shownMarks([partner, me], now), [partner, me, now])
  const misted = !!partner && serverHasGlass(me) && (mists(outside) || written.length > 0)
  const theyWrote = misted && marksOf(partner, now).length > 0

  // The candles made of both waxes, one a year. They are on the shelf, and one burns on your anniversary.
  const anniversary = !!partner && (isAnniversary(me.anniversary, tonight) || isAnniversary(partner.anniversary, tonight))
  const candles = useMemo(
    () => (partnerId && (section === 'estanteria' || anniversary) ? yearCandles(togetherTimes(sessions, me.id, partnerId), Number(tonight.slice(0, 4))) : []),
    [partnerId, section, anniversary, sessions, me.id, tonight],
  )
  const burning = anniversary ? anniversaryCandle(candles) : null
  /** They all stand at the same scale, with only the height the tallest needs. */
  const candleRoom = Math.max(64, ...candles.map(({ year, veins, done }) => heightOf(veins.length, { done, lit: year === burning?.year })))

  // An ember left for tonight stands between the candles until it is caught.
  const emberForMe = emberWaiting(me, partner, now)
  const emberForThem = emberWaiting(partner, me, now)
  /** My candle is catching from it: first the spark flies, then the wick takes. Seen here, before going in to the evening. */
  const [catching, setCatching] = useState<null | 'spark' | 'flame'>(null)
  const going = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => {
    clearTimeout(going.current)
    setCatching(null)
  }, [section])

  const light = () => {
    if (!chosen?.mine) {
      toast('Primero pon un libro en la mesita', { label: 'Añadir', run: () => navigate('/anadir') })
      return
    }
    navigator.vibrate?.(18)
    askForCandleNotice()
    litOnce()
    lightCandle(chosen.mine)
    if (emberForMe) {
      setCatching('spark')
      going.current = setTimeout(() => {
        setCatching('flame')
        navigator.vibrate?.(18)
        going.current = setTimeout(() => navigate('/velada'), 1500)
      }, 780)
    } else navigate('/velada')
  }
  /** The line under «Tú» that fills while the finger is held: the finger itself hides the wick. */
  const meter = useRef<HTMLSpanElement>(null)
  const showHold = useCallback((progress: number) => {
    const bar = meter.current
    if (!bar) return
    bar.style.transform = `scaleX(${progress})`
    bar.parentElement?.style.setProperty('--holding', progress > 0 ? '1' : '0')
  }, [])
  const myNights = useMemo(() => nightsOf(sessions, me.id), [sessions, me.id])
  // Tonight's candle of each: as much of it as tonight's reading has left, and how long that reading has been.
  const myMinutes = minutesTonight(sessions, me, tonight, now)
  const theirMinutes = minutesTonight(sessions, partner, tonight, now)

  let line: ReactNode
  if (catching && partner) line = `Ha prendido con la lumbre de ${partner.name}.`
  else if (theirsReading && partner && emberCaught(partner, me, now)) line = `La vela de ${partner.name} ha prendido con tu lumbre.`
  else if (mineLit && theirsReading) line = 'Estáis leyendo los dos.'
  else if (theirsReading && partner) {
    line = (
      <>
        {partner.name} está leyendo{theirBook ? <> <em>{theirBook.title}</em></> : ''}. ¿Enciendes la tuya?
      </>
    )
  } else if (mineForgotten) line = 'Tu vela lleva mucho rato encendida. Tócala para apagarla.'
  else if (overnight) line = `Tu velada ${whichNight(overnight, tonight)} se quedó en pausa. Toca tu vela para guardarla.`
  else if (minePaused) line = 'Tu velada está en pausa. Toca tu vela para volver.'
  else if (mineLit) line = partner ? `Tu vela está encendida. ${partner.name} la ve.` : 'Tu vela está encendida.'
  else if (theirsLit && partner) line = `${partner.name} tiene la vela encendida desde hace rato.`
  else if (!chosen) line = 'Pon un libro en la mesita y enciende tu vela.'
  else if (emberForMe && partner) line = `${partner.name} te ha dejado lumbre.`
  else if (partner && shared.at(-1) === tonight) line = 'Esta noche ya tiene su estrella.'
  else line = nights ?? 'Las dos velas esperan.'
  /** Both reading: their candle takes a wink. */
  const canWink = mineLit && !mineForgotten && theirsReading
  /** Both burning: how long without a break, as their wax runs together. */
  const joining = canWink && !catching ? togetherNow(me, partner, now) : null

  const wink = useWink(partner?.name)
  const memory = useMemo(
    () => memoryFor(views, nightOf(new Date(now)), new Set(sessions.map((s) => s.reading_id))),
    [views, sessions, now],
  )
  // December and January: the year's letter takes the place of a memory, as the year closes and just after.
  const month = new Date(now).getMonth()
  const letterYear = month === 11 ? new Date(now).getFullYear() : month === 0 ? new Date(now).getFullYear() - 1 : null
  const seasonLetter = useMemo(
    () => (letterYear !== null && letterYears(db, me.id).includes(letterYear) ? letterYear : null),
    [db, me.id, letterYear],
  )
  const noticed = useNoticed(me.id)
  // Notes of theirs I can read and whose notice I haven't tapped yet. Tapped once, it is not said again.
  const waiting = useMemo(() => waitingFor(db, me.id).filter((thing) => !noticed.has(thing.slip.id)), [db, me.id, noticed])
  const [filters, setFilters] = useKept('estanteria', ALL_SHELF)
  const { whose, text, order } = filters
  const filter = (changes: Partial<ShelfFilters>) => setFilters((now) => ({ ...now, ...changes }))
  /** The last seven nights, shown on asking. */
  const [showWeek, setShowWeek] = useState(false)
  /** Choosing which open book the candle is for. */
  const [choosing, setChoosing] = useState(false)
  const groups = standGroups(stand)
  const myBooks = [...groups.both, ...groups.mine]
  // One line per book with notes of theirs I can read now. What they say is read inside the book.
  const notices = [...new Set(waiting.map((thing) => thing.book))].map((book) => ({
    book,
    slips: waiting.filter((thing) => thing.book === book).map((thing) => thing.slip.id),
    things: waiting.filter((thing) => thing.book === book && thing.slip.kind === 'cosa').length,
  }))
  const allPending = pile(views)
  const allYears = shelves(views)
  const searching = text.trim() !== ''
  const pending = allPending.filter((view) => heldBy(view, whose, 'pendiente') && matchesText(view, text))
  const finished = (view: BookView) => heldBy(view, whose, 'terminado') && matchesText(view, text)
  const years = allYears.map(({ year, books }) => ({ year, books: books.filter(finished) })).filter(({ books }) => books.length > 0)
  /** Ordered by anything but the year, the finished books stand all together. */
  const together = order === 'fecha' ? null : sortViews(years.flatMap(({ books }) => books), order, whose)
  const allLeft = dropped(views)
  const left = allLeft.filter((view) => heldBy(view, whose, 'dejado') && matchesText(view, text))
  const hasLibrary = allPending.length > 0 || allYears.length > 0 || allLeft.length > 0
  /** Moves the candle to another open book: at once if it is burning, for next time if it isn't. */
  const moveCandle = (view: BookView) => {
    if (!view.mine) return
    if (overnight) {
      toast(`Antes, guarda tu velada ${whichNight(overnight, tonight)}`, { label: 'Abrirla', run: () => navigate('/velada') })
      return
    }
    if (mineOpen) lightCandle(view.mine)
    else chooseCandle(view.mine)
    toast('Tu vela es ahora para este libro')
  }
  /** Finished once, it keeps its ribbon on the shelf even while it is read again. */
  const ribbons = (view: BookView, status: 'terminado' | 'pendiente'): string[] => [
    ...(heldBy(view, 'tu', status) ? ['var(--you)'] : []),
    ...(heldBy(view, 'yo', status) ? ['var(--me)'] : []),
  ]
  /** The stars each of you gave it. */
  const given = (view: BookView) => ({ mine: starsOf(view, 'mine'), theirs: starsOf(view, 'theirs') })
  const wear = useMemo(() => (section === 'estanteria' ? wearOfAll(db, views, me.id) : null), [section, db, views, me.id])
  /** A finished book on the shelf. */
  const item = (view: BookView): ShelfItem => {
    const { mine, theirs } = given(view)
    return {
      book: view.book,
      wear: wear?.get(view.book.id),
      ribbons: ribbons(view, 'terminado'),
      // The stars each one gave it, mine first; looking at one person's books, only theirs.
      ratings: [
        ...(mine && whose !== 'tu' ? [{ color: 'var(--me)', stars: mine }] : []),
        ...(theirs && whose !== 'yo' ? [{ color: 'var(--you)', stars: theirs }] : []),
      ],
    }
  }
  const open = (book: Book) => navigate(`/libro/${book.id}`)
  const shelfView = useShelfView()
  /** The book pulled halfway out of the shelf to look at its cover. */
  const [peeked, setPeek] = useState<BookView | null>(null)
  const peek = (peeked && views.find((view) => view.book.id === peeked.book.id)) ?? null
  const peekGiven = peek && given(peek)
  const peekReview = peek ? reviewsOf(db, peek.book.id).findLast((slip) => slip.user_id === me.id)?.body : null
  /** What there is to leaf through in it. */
  const peekStops = peek ? stopsOf(db, peek.book.id, peek.mine ?? peek.theirs) : []
  const peekNew = peekStops.reduce((sum, stop) => sum + stop.slips.filter((slip) => isNew(slip, me.id)).length, 0)
  /** Nobody is reading it yet: it can be begun, be my next one, or be joined, without going into it. */
  const heldAs = peek && !peek.mine ? peek.theirs : peek?.mine
  const toRead = heldAs?.status === 'pendiente'
  const begin = (reading: Reading) => {
    setPeek(null)
    openBook(reading)
    toast('Está en la mesita', { label: 'Deshacer', run: () => restoreReading(reading) })
  }
  const beNext = (reading: Reading) => {
    const next = !isNext(reading)
    setPeek(null)
    markNext(reading, next)
    toast(next ? 'Será tu siguiente' : 'Vuelve con los demás')
  }
  const join = ({ book, theirs }: BookView) => {
    const pages = book.pages ?? (theirs?.unit === 'paginas' ? theirs.total : null)
    // Without its pages there is nothing to count by: they are asked for in the book.
    if (!pages) {
      navigate(`/libro/${book.id}?unirme=1`)
      return
    }
    setPeek(null)
    const reading = placeBookmark(book, { status: 'pendiente', unit: 'paginas', total: pages })
    toast('Ahora queréis leerlo los dos', { label: 'Deshacer', run: () => removeBookmark(reading) })
  }
  /** The book whose state is being changed. */
  const [statusFor, setStatusFor] = useState<BookView | null>(null)
  // By their spines you first pull a book out to see its cover; facing out, you already see it.
  const take = (book: Book) => {
    const view = views.find((v) => v.book.id === book.id)
    if (shelfView === 'lomos' && view) setPeek(view)
    else open(book)
  }
  const said = (reading: BookView['mine'], second: boolean) =>
    !reading
      ? null
      : reading.status === 'terminado'
        ? second ? 'lo has leído' : 'lo ha leído'
        : reading.status === 'leyendo'
          ? `${second ? 'vas' : 'va'} por ${withArticle(fmtPosition(reading))}`
          : reading.status === 'pendiente'
            ? isNext(reading) ? `lo ${second ? 'leerás' : 'leerá'} a continuación` : `${second ? 'lo tienes' : 'lo tiene'} por leer`
            : `${second ? 'lo dejaste' : 'lo dejó'} a medias`
  const nightsIn = (year: number) => new Set(sessions.filter((s) => s.day.startsWith(String(year))).map((s) => s.day)).size
  const empty = !stand.length && !allPending.length && !allYears.length

  const yearShelf = ({ year, books }: (typeof years)[number], first: boolean) => (
    <ShelfCabinet
      key={year}
      id={`estanteria:${year}`}
      title={year}
      summary={<>{books.length === 1 ? 'un libro' : `${books.length} libros`}{whose === 'todos' && nightsIn(year) > 0 && ` · ${nightsIn(year) === 1 ? 'una noche' : `${nightsIn(year)} noches`}`}</>}
      open={searching}
      archive={!first}
      controls={first ? <ShelfViewSwitch view={shelfView} /> : undefined}
    >
      <Shelf items={books.map(item)} onOpen={take} view={shelfView} />
      {!searching && whose === 'todos' && (
        <Link to={`/carta/${year}`} className="shelf-letter">
          <Paper size={17} />
          La carta de {year}
        </Link>
      )}
    </ShelfCabinet>
  )
  return (
    <main className={`room room--${section} relative mx-auto min-h-dvh max-w-xl overflow-x-clip px-5 pb-28 ${section === 'velas' ? 'flex flex-col' : ''}`}>
      {/* Candlelight on the wall; on the sill it hangs over the candles themselves. */}
      {section !== 'velas' && (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px]"
        style={{
          background: 'radial-gradient(60% 55% at 50% 38%, color-mix(in oklab, var(--flame) 30%, transparent), transparent 75%)',
          opacity: (Number(mineLit) + Number(theirsLit)) / 2,
          transition: 'opacity 1.6s var(--ease)',
        }}
      />
      )}

      <header
        className="room-header relative flex min-h-11 items-center justify-between"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}
      >
        <p className="eyebrow room-date">{capital(fmtToday(new Date(now)))}</p>
      </header>

      {section === 'velas' && (
      <div className="flex flex-1 flex-col">
      <div className="room-intro">
        <h1 className="display">{partner ? <>Un ratito para<br /><em>nosotros.</em></> : <>Un ratito<br /><em>para ti.</em></>}</h1>

      </div>
      {/* The sill sits low, where the thumb is: the room above it is wall. */}
      <div aria-hidden className="room-wall" />
      {/* ── La repisa ── */}
      <section className="sill relative" aria-label="La repisa" data-lit={mineLit || theirsLit ? 'true' : 'false'}>
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-5 -top-28 h-[520px]"
          style={{
            background: 'radial-gradient(62% 50% at 50% 40%, color-mix(in oklab, var(--flame) 30%, transparent), transparent 75%)',
            opacity: (Number(mineLit) + Number(theirsLit)) / 2,
            transition: 'opacity 1.6s var(--ease)',
          }}
        />
        <div className="room-candle-stage">
        <WindowScene
          tonight={tonight}
          weather={weather}
          season={seasonOf(parseDay(tonight), me.city?.lat)}
          south={(me.city?.lat ?? 1) < 0}
          anniversary={anniversary}
          stars={stars}
          living={living}
          falling={!!shower}
          marks={misted ? written : null}
          label={`${outside ? `${nowLine(outside)}. ` : ''}${misted ? 'Acercarte al cristal empañado' : `Abrir el cielo de ${partner ? 'vuestras' : 'tus'} noches`}`}
          onOpen={() => navigate(misted ? '/cristal' : '/cielo')}
        />
        <div className="room-candles relative flex items-end justify-center">
          {partner && (
            <div className="flex w-[calc(var(--candle)+36px)] justify-center">
              <button
                type="button"
                className="rise rounded-[20px]"
                disabled={!canWink}
                aria-label={canWink ? `La vela de ${partner.name}. Mandarle un guiño` : `La vela de ${partner.name}`}
                onClick={wink.send}
              >
                <span className={`theirs block ${theirsLit ? '' : 'unlit'}`}>
                  <Candle color={partner.color} lit={theirsLit} paused={theirsPaused} wax={theirsForgotten ? 0 : waxAfter(theirMinutes)} lean={mineLit ? 1 : 0} tremble={wink.received} />
                </span>
              </button>
            </div>
          )}
          {(emberForMe || emberForThem || catching) && (
            <span className="ember-between" data-spent={catching === 'flame'}>
              <EmberDish />
              <span className="sr-only">{emberForThem ? 'La lumbre que has dejado' : 'La lumbre que te ha dejado'}</span>
            </span>
          )}
          {joining !== null && partner && (
            <>
              <span className="wax-between">
                <SharedCandle veins={[]} waxes={waxesOf(me, partner)} size={64} />
              </span>
              <i className="wax-drop wax-drop--you" aria-hidden />
              <i className="wax-drop wax-drop--me" aria-hidden />
            </>
          )}
          <div className="flex w-[calc(var(--candle)+36px)] justify-center">
            <MyCandle me={me} catching={catching} lit={mineOpen} flame={mineLit && catching !== 'spark'} paused={minePaused} wax={mineForgotten ? 0 : waxAfter(overnight ? burnedMs(me, now) / 60_000 : myMinutes)} lean={theirsLit && partner ? -1 : 0} ready={!!chosen} onHold={showHold} onLight={light} onOpen={() => navigate('/velada')} />
          </div>
        </div>
        <Plank />
        </div>
        <div className="room-candle-names relative mt-3 flex justify-center text-center">
          {partner && (
            <div className="w-[calc(var(--candle)+36px)]">
              <p className="text-[18px]">{partner.name}</p>
              <p className="quiet text-[15px] whitespace-nowrap">
                {theirsPaused
                  ? `en pausa · ${fmtMinutes(theirMinutes)} hoy`
                  : theirsLit && !theirsReading
                  ? 'encendida hace rato'
                  : theirsLit
                  ? theirMinutes > 0 ? `leyendo · ${fmtMinutes(theirMinutes)} hoy` : 'acaba de encenderla'
                  : theirMinutes > 0 ? `${fmtMinutes(theirMinutes)} hoy` : theirNights.has(tonight) ? 'ya ha leído hoy' : 'aún no ha leído hoy'}
              </p>
            </div>
          )}
          <div className="w-[calc(var(--candle)+36px)]">
            <p className="text-[18px] font-medium">Tú</p>
            {overnight ? (
              <p className="quiet text-[15px] whitespace-nowrap">velada sin guardar</p>
            ) : minePaused ? (
              <p className="quiet text-[15px] whitespace-nowrap">en pausa · {fmtMinutes(myMinutes)} hoy</p>
            ) : mineForgotten ? (
              <p className="quiet text-[15px] whitespace-nowrap">encendida hace rato</p>
            ) : mineLit ? (
              <p className="quiet text-[15px] whitespace-nowrap">{myMinutes > 0 ? `leyendo · ${fmtMinutes(myMinutes)} hoy` : 'recién encendida'}</p>
            ) : !knowsTheGesture() ? (
              // Until it has been lit a few times here, the room keeps saying how.
              <p className="text-[15.5px] whitespace-nowrap text-flame-ink">mantén para encender</p>
            ) : myMinutes > 0 ? (
              <p className="quiet text-[15px] whitespace-nowrap">{fmtMinutes(myMinutes)} hoy</p>
            ) : (
              <p className="quiet text-[15px] whitespace-nowrap">{myNights.has(tonight) ? 'ya has leído hoy' : 'aún no has leído hoy'}</p>
            )}
            {!mineOpen && (
              <span aria-hidden className="mx-auto mt-1.5 block h-[3px] w-[92px] overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--flame) 20%, transparent)', opacity: 'var(--holding, 0)', transition: 'opacity 160ms' } as CSSProperties}>
                <span ref={meter} className="block h-full origin-left rounded-full bg-flame" style={{ transform: 'scaleX(0)' }} />
              </span>
            )}
          </div>
        </div>
        <p className="room-candle-message relative mx-auto mt-6 max-w-[19em] text-center text-[21px] leading-snug" aria-live="polite">
          {line}
        </p>
        {joining !== null && (
          <p className="quiet relative mt-1.5 text-center text-[15.5px]">
            Vuestra cera se está juntando.{joining > 0 && ` Lleváis ${fmtMinutes(joining)} a la vez.`}
          </p>
        )}
        {shower && <p className="relative mt-1.5 text-center text-[16.5px] text-flame-ink">Esta noche caen las {shower}.</p>}
        {misted && (
          <p className={`relative mt-1.5 text-center text-[16px] ${theyWrote ? 'text-flame-ink' : 'quiet'}`}>
            {theyWrote ? `${partner.name} ha escrito en el cristal.` : 'El cristal está empañado.'} Acércate.
          </p>
        )}
        {nights && week && (
          <button type="button" className="eyebrow relative mx-auto mt-3 flex min-h-11 items-center gap-1.5 px-3" aria-expanded={showWeek} onClick={() => setShowWeek(!showWeek)}>
            {line === nights ? 'Esta semana' : nights}
            <span aria-hidden className="text-[11px]" style={{ transform: showWeek ? 'rotate(180deg)' : undefined, transition: 'transform 200ms' }}>▾</span>
          </button>
        )}
        {week && showWeek && (
          <ol aria-label="Las últimas siete noches" className="fade relative mt-1 flex justify-center gap-1.5">
            {week.map((night) => (
              <li key={night.day} className="flex w-9 flex-col items-center gap-1">
                <span
                  aria-hidden
                  className={`grid h-9 w-9 place-items-center rounded-full ${night.tonight ? 'border-[1.5px] border-rule' : ''} ${night.shared ? 'text-flame-ink' : 'text-muted'}`}
                  style={night.shared ? { background: 'color-mix(in oklab, var(--flame) 17%, transparent)' } : undefined}
                >
                  {night.shared ? <Flame size={17} /> : <span className="h-[5px] w-[5px] rounded-full bg-current opacity-45" />}
                </span>
                <span aria-hidden className={`text-[12.5px] leading-none ${night.tonight ? 'font-semibold text-ink' : 'quiet'}`}>
                  {night.letter}
                </span>
                <span className="sr-only">
                  {night.tonight ? 'Hoy' : capital(fmtDay(night.day, tonight))}
                  {night.shared ? ': leísteis los dos' : ''}
                </span>
              </li>
            ))}
          </ol>
        )}
        {partner && canWink && <p className="quiet relative mt-3 text-center text-[15px]">Toca su vela para mandarle un guiño.</p>}
        {partner && !canWink && (mineLit || theirsReading) && (
          <p className="quiet relative mt-3 text-center text-[15px]">Cuando leáis los dos, toca su vela y le llegará un guiño.</p>
        )}
      </section>


      {chosen?.mine && (
        <div className="room-current-book">
          <Link to={'/libro/' + chosen.book.id} className="room-current-link">
            <Cover book={chosen.book} width={44} />
            <span className="min-w-0 flex-1">
              <span className="room-current-label"><Flame size={12} />Donde lo dejaste</span>
              <span className="room-current-title">{chosen.book.title}</span>
              {chosen.book.author && <span className="room-current-author">{chosen.book.author}</span>}
            </span>
            <span className="room-current-position">{fmtPosition(chosen.mine)}</span>
          </Link>
          {myBooks.length > 1 && (
            <button type="button" className="room-current-change" onClick={() => setChoosing(true)}>Cambiar</button>
          )}
        </div>
      )}

      {!partner && (
        <Link to="/ajustes#pareja" className="card pressable rise mt-8 flex items-center gap-3 px-4 py-3" style={{ '--i': 2 } as CSSProperties}>
          <span className="min-w-0 flex-1 text-[16.5px] leading-snug">
            Lees a solas. <span className="quiet">Invita a quien lee contigo y veréis la vela del otro.</span>
          </span>
          <span className="quiet flex-none text-[15px] underline decoration-rule underline-offset-4">Invitar</span>
        </Link>
      )}

      {/* ── Notas por leer: solo el aviso; se leen dentro del libro ── */}
      {notices.length > 0 && partner && (
        <section className="room-note-notices mt-8 flex flex-col gap-2" aria-label="Notas por leer">
          {notices.map(({ book, slips: { length: count }, slips, things }, i) => (
            <Link key={book.id} to={`/libro/${book.id}#papeles`} onClick={() => markNoticed(me.id, slips)} className="room-note-notice card pressable rise flex items-center gap-3 px-4 py-3" style={{ '--i': i + 2 } as CSSProperties}>
              <Wax who="you" size={13} />
              <span className="min-w-0 flex-1 text-[16.5px] leading-snug">
                {partner.name} te ha dejado {things === 0 ? (count === 1 ? 'una nota' : `${count} notas`) : count === 1 ? 'algo' : `${count} cosas`} en <em>{book.title}</em>
              </span>
              <span className="quiet flex-none text-[15px] underline decoration-rule underline-offset-4">{things ? 'Ver' : 'Leer'}</span>
            </Link>
          ))}
        </section>
      )}

      {/* ── Lo que vuelve ── */}
      {burning ? (
        <Link to={`/vela/${burning.year}`} className="rise mt-9 block text-center" style={{ '--i': 3 } as CSSProperties}>
          <span className="eyebrow block">Vuestro aniversario</span>
          <span className="mt-1 block text-[22px] italic underline decoration-rule underline-offset-[6px]">Hoy arde la vela de los dos</span>
        </Link>
      ) : memory && partner ? (
        <Link to={`/libro/${memory.book.id}`} className="rise mt-9 block text-center" style={{ '--i': 3 } as CSSProperties}>
          <span className="eyebrow block">{memoryLine(memory, partner.name)}</span>
          <span className="mt-1 block text-[22px] italic underline decoration-rule underline-offset-[6px]">{memory.book.title}</span>
        </Link>
      ) : seasonLetter !== null && (
        <Link to={`/carta/${seasonLetter}`} className="rise mt-9 block text-center" style={{ '--i': 3 } as CSSProperties}>
          <span className="eyebrow block">
            {month === 11 ? (partner ? 'Antes de que acabe el año, leed' : 'Antes de que acabe el año, lee') : partner ? 'Lo que os dejó el año pasado' : 'Lo que te dejó el año pasado'}
          </span>
          <span className="mt-1 block text-[22px] italic underline decoration-rule underline-offset-[6px]">La carta de {seasonLetter}</span>
        </Link>
      )}

      <div aria-hidden className="room-floor" />
      </div>
      )}

      {/* ── La mesilla ── */}
      {section === 'mesilla' && (
      <section className="mt-4" aria-labelledby="mesilla">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 id="mesilla" className="title room-section-title">
            La <em>mesita</em>
          </h1>
          {stand.length > 0 && (
            <Link to="/anadir" className="btn btn-soft room-add !min-h-11 !gap-1.5 !px-4 !text-[16px]">
              <Plus size={18} /> Añadir
            </Link>
          )}
        </div>
        <p className="room-section-caption">{partner ? 'Historias abiertas, compañía cerca.' : 'Tu próxima página te espera.'}</p>
        {stand.length ? (
          <div className="flex flex-col gap-4">
            {(
              [
                ['both', 'Los dos', groups.both],
                ['mine', 'Tú', groups.mine],
                ['theirs', partner?.name ?? '', groups.theirs],
              ] as const
            ).map(
              ([kind, label, list]) =>
                list.length > 0 && (
                  <div key={kind} role="group" aria-label={kind === 'both' ? 'Lo leéis los dos' : kind === 'mine' ? 'Lo lees tú' : `Lo lee ${label}`}>
                    {(() => {
                      const cards = (
                        <div className="flex flex-col gap-3">
                          {list.map((view, i) => (
                            <OpenBook
                              key={view.book.id}
                              view={view}
                              partner={partner}
                              kind={kind}
                              candle={view === chosen}
                              onMoveCandle={() => (view === chosen ? toast('Tu vela ya es para este libro') : moveCandle(view))}
                              onStatus={() => setStatusFor(view)}
                              i={i}
                            />
                          ))}
                        </div>
                      )
                      // Alone there is one group and nothing to tell apart: no heading, nothing to fold.
                      if (!partner) return cards
                      return (
                        <Fold
                          id={`mesilla:${kind}`}
                          header={
                            <span className="flex items-center gap-2 text-[17px]">
                              <span className="flex items-center -space-x-1">
                                {kind !== 'mine' && <Wax who="you" size={13} />}
                                {kind !== 'theirs' && <Wax who="me" size={13} />}
                              </span>
                              <span className="font-medium">{label}</span>
                              <span className="quiet text-[15px]">· {list.length === 1 ? 'un libro' : `${list.length} libros`}</span>
                            </span>
                          }
                        >
                          <div className="pt-1.5">{cards}</div>
                        </Fold>
                      )
                    })()}
                  </div>
                ),
            )}
          </div>
        ) : (
          <div className="rounded-[22px] border-[1.5px] border-dashed border-rule px-5 py-7 text-center">
            <p className="text-[19px]">{empty ? 'La habitación está recién estrenada.' : 'No hay ningún libro abierto.'}</p>
            <p className="quiet mt-1">Trae el libro que estás leyendo.</p>
            <Link to="/anadir" className="btn btn-primary mt-5">
              <Plus size={20} /> Añadir un libro
            </Link>
          </div>
        )}
      {stand.length > 0 && <ReadingStillLife />}
      </section>
      )}

      {/* ── La estantería ── */}
      {section === 'estanteria' && (
      <section className="shelf-library relative" aria-labelledby="estanteria">
        <div className="shelf-heading">
          <div>
            <h1 id="estanteria">La <em>estantería</em></h1>
            <p>Historias que se quedan.</p>
          </div>
          <Link to="/anadir" className="btn btn-soft room-add shelf-add !min-h-11 !gap-1.5 !px-4 !text-[16px]">
            <Plus size={18} /> Añadir
          </Link>
        </div>

        {partner && hasLibrary && (
          <div role="group" aria-label="De quién son las cintas. Toca para ver solo esos libros" className="shelf-owners no-scrollbar">
            {([
              ['todos', 'Todos', []], ['dos', 'Los dos', ['you', 'me']],
              ['yo', 'Tú', ['me']], ['tu', partner.name, ['you']],
            ] as Array<[Whose, string, Person[]]>).map(([value, label, wax]) => (
              <button key={value} type="button" aria-pressed={whose === value} onClick={() => filter({ whose: value })}>
                {wax.length > 0 && <span className="shelf-dots">{wax.map(who => <Wax key={who} who={who} size={9} />)}</span>}
                {label}
              </button>
            ))}
          </div>
        )}

        {hasLibrary && (
          <div className="shelf-tools">
            <label className="shelf-search">
              <Search size={18} />
              <span className="sr-only">Buscar por título o autor</span>
              <input type="search" enterKeyHint="search" placeholder="Título o autor" value={text} onChange={event => filter({ text: event.currentTarget.value })} />
            </label>
            <label className="shelf-order">
              <span className="sr-only">Ordenar los leídos</span>
              <select value={order} onChange={event => filter({ order: event.currentTarget.value as ShelfOrder })}>
                <option value="fecha">Por año</option>
                <option value="titulo">Por título</option>
                <option value="autor">Por autor</option>
                <option value="puntuacion">Valoración</option>
              </select>
              <Chevron size={13} />
            </label>
          </div>
        )}

        {together && together.length > 0 && (
          <ShelfCabinet id="estanteria:leidos" title="Leídos" open={searching}
            summary={<>{together.length === 1 ? 'un libro' : `${together.length} libros`} · {order === 'titulo' ? 'por título' : order === 'autor' ? 'por autor' : 'de más a menos estrellas'}</>}
            controls={<ShelfViewSwitch view={shelfView} />}>
            <Shelf items={together.map(item)} onOpen={take} view={shelfView} />
          </ShelfCabinet>
        )}
        {!together && years[0] && yearShelf(years[0], true)}

        <PendingShelf
          books={pending}
          partner={partner}
          searching={searching}
          view={shelfView}
          item={(view) => ({ book: view.book, ribbons: ribbons(view, 'pendiente'), wear: wear?.get(view.book.id) })}
          onTake={setPeek}
        />

        {!together && years.slice(1).map(year => yearShelf(year, false))}

        {!years.length && !pending.length && !left.length && (
          <div className="shelf-empty">
            <Spines size={34} />
            <h2>{hasLibrary ? 'No hay libros con estos filtros.' : 'Aquí empieza tu estantería.'}</h2>
            <p>{hasLibrary ? 'Prueba con otro título, autor o lector.' : `Aquí irán quedando los lomos de lo que ${partner ? 'leáis' : 'leas'}. Cada uno con su cinta.`}</p>
            {hasLibrary
              ? <button type="button" onClick={() => filter({ text: '', whose: 'todos' })}>Ver todos los libros</button>
              : <Link className="btn btn-primary mt-5" to="/anadir"><Plus size={20} /> Añadir un libro</Link>}
          </div>
        )}

        {left.length > 0 && (
          <div className="shelf-abandoned">
            {!years.length && <div className="shelf-standalone-views"><ShelfViewSwitch view={shelfView} /></div>}
            <Fold id="estanteria:dejados" open={searching} header={
              <span className="flex items-baseline gap-3">
                <span className="eyebrow">{left.length === 1 ? 'Dejado a medias' : 'Dejados a medias'}</span>
                <span className="quiet text-[15px]">{left.length === 1 ? 'un libro' : `${left.length} libros`}</span>
              </span>
            }>
              {shelfView === 'portadas' ? <Shelf items={left.map(view => ({ book: view.book, ribbons: [], wear: wear?.get(view.book.id) }))} onOpen={take} view="portadas" /> : <>
                <div className="mt-3 flex flex-col-reverse items-center gap-[2px] px-3">
                  {left.map((view, i) => <Lying key={view.book.id} book={view.book} onClick={() => take(view.book)} style={{ marginLeft: ((i % 3) - 1) * 16 }} />)}
                </div>
                <Plank />
              </>}
            </Fold>
          </div>
        )}
        {partner && hasLibrary && !searching && whose === 'todos' && (
          <div className="mt-7">
            <ShelfCabinet id="estanteria:velas" title="Vuestras velas" summary="Una por año, con la cera de los ratos leyendo a la vez" open={false} archive>
              <div className="shelf-bay year-bay">
                <ul className="year-candles no-scrollbar">
                  {candles.map((candle) => (
                    <li key={candle.year}>
                      <Link
                        to={`/vela/${candle.year}`}
                        className="pressable block"
                        aria-label={`La vela de ${candle.year}: ${candle.veins.length === 1 ? 'un rato' : `${candle.veins.length} ratos`} leyendo a la vez`}
                      >
                        <SharedCandle veins={candle.veins} waxes={waxesOf(me, partner)} done={candle.done} lit={candle.year === burning?.year} room={candleRoom} size={96} />
                        <span aria-hidden>{candle.year}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Plank />
              </div>
            </ShelfCabinet>
          </div>
        )}
        {hasLibrary && <p className="shelf-footnote"><span aria-hidden>✧</span> Cada lomo, un lugar al que volver.</p>}
      </section>
      )}

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Tu vela es para">
        <div role="radiogroup" aria-label="Para qué libro es tu vela" className="flex flex-col gap-2.5">
          {myBooks.map((view) => {
            const on = view === chosen
            return (
              <button
                key={view.book.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`pressable flex items-center gap-3 rounded-[16px] border-[1.5px] px-3 py-2.5 text-left transition-colors ${on ? 'border-flame bg-surface' : 'border-rule'}`}
                onClick={() => {
                  if (!on) moveCandle(view)
                  setChoosing(false)
                }}
              >
                <Cover book={view.book} width={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-tight">{view.book.title}</span>
                  <span className={`mt-1 flex items-center gap-1 text-[15px] leading-none ${on ? 'text-flame-ink' : 'quiet'}`}>
                    {on && <Flame size={13} className="flex-none" />}
                    <span className="truncate">
                      {fmtPosition(view.mine!)}
                      {view.mine!.unit !== 'porcentaje' && ` · ${Math.round(progressOf(view.mine!) * 100)} %`}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </Sheet>

      <Sheet open={!!peek} onClose={() => setPeek(null)} label={peek?.book.title}>
        {peek && (
          <div className="flex flex-col items-center gap-5 pb-1 text-center">
            <div className="rise">
              <Cover book={peek.book} width={168} />
            </div>
            <div>
              <h2 className="text-[25px] leading-tight">{peek.book.title}</h2>
              {peek.book.author && <p className="quiet mt-1 text-[17px] italic">{peek.book.author}</p>}
            </div>
            <div className="flex flex-col items-center gap-1 text-[16px]">
              {peek.mine && (
                <p className="flex items-center gap-2">
                  <Wax who="me" /> <span><span className="font-medium">Tú</span> <span className="quiet">{said(peek.mine, true)}</span></span>
                </p>
              )}
              {peek.theirs && partner && (
                <p className="flex items-center gap-2">
                  <Wax who="you" /> <span><span className="font-medium">{partner.name}</span> <span className="quiet">{said(peek.theirs, false)}</span></span>
                </p>
              )}
            </div>
            {(peekGiven?.mine || peekGiven?.theirs) && (
              <p className="flex items-center gap-4 text-[16px]">
                {peekGiven.mine ? <span className="flex items-center gap-1.5"><Wax who="me" /> {peekGiven.mine}★</span> : null}
                {peekGiven.theirs ? <span className="flex items-center gap-1.5"><Wax who="you" /> {peekGiven.theirs}★</span> : null}
              </p>
            )}
            {peekReview && <p className="line-clamp-4 text-left text-[16.5px] leading-snug italic">«{peekReview}»</p>}
            <div className="flex w-full flex-col gap-2">
              {toRead && peek.mine && (
                <>
                  <button className="btn btn-primary w-full" onClick={() => begin(peek.mine!)}>Empezar a leerlo</button>
                  <button className="btn btn-soft w-full" onClick={() => beNext(peek.mine!)}>
                    {isNext(peek.mine) ? 'Ya no es mi siguiente' : 'Que sea mi siguiente'}
                  </button>
                </>
              )}
              {toRead && !peek.mine && <button className="btn btn-primary w-full" onClick={() => join(peek)}>Yo también quiero leerlo</button>}
              {peekStops.length > 0 && (
                <Link to={`/hojear/${peek.book.id}`} className={`btn w-full ${toRead ? 'btn-soft' : 'btn-primary'}`}>
                  <Paper size={20} /> Hojear lo que {partner ? 'dejasteis' : 'dejaste'}
                </Link>
              )}
              {peekNew > 0 && <p className="text-[15.5px] text-flame-ink">{peekNew === 1 ? 'Hay algo por descubrir' : `Hay ${peekNew} cosas por descubrir`}</p>}
              <button className={`btn ${toRead ? 'btn-text self-center' : `w-full ${peekStops.length ? 'btn-soft' : 'btn-primary'}`}`} onClick={() => open(peek.book)}>
                Abrir el libro
              </button>
              {peek.mine && !toRead && (
                <button
                  className="btn btn-text self-center"
                  onClick={() => {
                    setStatusFor(peek)
                    setPeek(null)
                  }}
                >
                  Cambiar su estado
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <StatusSheet reading={statusFor?.mine ?? null} book={statusFor?.book} onClose={() => setStatusFor(null)} />

      {(remote.ensayo || status.pending > 0 || status.offline || status.failing || status.refused.length > 0) && (
        <p className="room-sync quiet mt-12 text-center text-[15px]">
          {remote.ensayo
            ? 'Modo ensayo: todo vive en este navegador.'
            : status.offline
              ? status.pending
                ? `Sin conexión: ${status.pending === 1 ? 'un cambio espera' : `${status.pending} cambios esperan`} en este móvil.`
                : 'Sin conexión. Todo sigue funcionando.'
              : status.failing
                ? 'El servidor no responde; lo reintentamos solos.'
                : status.refused.length
                  ? 'Hay un cambio que no se ha podido guardar. Lo tienes en «Tú».'
                  : 'Guardando…'}
        </p>
      )}
    </main>
  )
}

interface MyCandleProps {
  me: Profile
  /** It has just caught from the ember the other left. */
  catching: null | 'spark' | 'flame'
  /** The evening is open: touching it goes back to it instead of lighting. */
  lit: boolean
  /** Its flame is burning (an open evening can be paused). */
  flame: boolean
  paused: boolean
  /** What tonight's reading has left of it. */
  wax: number
  lean: -1 | 0 | 1
  /** There is a book to light it for. */
  ready: boolean
  /** Filled 0 → 1 while the finger is held, where the finger does not cover it. */
  onHold: (progress: number) => void
  onLight: () => void
  onOpen: () => void
}

/** Your candle: hold a finger on it to light it; once lit, a tap takes you back to your evening. */
function MyCandle({ me, catching, lit, flame, paused, wax, lean, ready, onHold, onLight, onOpen }: MyCandleProps) {
  const hold = useHold(onLight)
  useEffect(() => onHold(hold.progress), [hold.progress, onHold])
  const [hint, setHint] = useState(false)
  const release = () => {
    if (!hold.cancel()) return
    // Without a book there is nothing to light for: `onLight` says so.
    if (ready) setHint(true)
    else onLight()
  }
  // A light tick as the wick takes the finger, before the longer one when it catches.
  const began = () => navigator.vibrate?.(6)
  return (
    <button
      type="button"
      className="rise relative rounded-[20px] outline-offset-0"
      style={{ '--i': 1, touchAction: 'manipulation', WebkitTouchCallout: 'none' } as CSSProperties}
      aria-label={paused ? 'Tu velada está en pausa. Volver a ella' : lit ? 'Tu vela está encendida. Volver a tu velada' : 'Tu vela. Mantén pulsado para encenderla'}
      onPointerDown={(event) => {
        if (lit || event.button !== 0) return
        setHint(false)
        event.currentTarget.setPointerCapture(event.pointerId)
        hold.start()
        if (ready) began()
      }}
      onPointerUp={release}
      onPointerCancel={() => hold.cancel()}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (lit) onOpen()
        // A click with no pointer behind it comes from a keyboard or a screen reader: light it outright.
        else if (event.detail === 0) onLight()
      }}
    >
      {/* The spark lands on the wick, wherever tonight's reading has left it. */}
      {catching && <span aria-hidden className="ember-leap" style={{ '--wick': `${((140 - 86 * wax) / 240) * 100}%` } as CSSProperties} />}
      <Candle color={me.color} lit={flame} paused={paused} wax={wax} lean={lean} igniting={hold.progress} inviting={ready && !lit} tremble={catching === 'flame' ? 1 : 0} />
      {hint && !lit && <span role="status" className="pointer-events-none absolute inset-x-[-34px] bottom-2 rounded-xl bg-surface px-3 py-2 text-center text-[15px] leading-snug text-ink shadow-sm">Mantén el dedo sobre la mecha hasta que prenda.</span>}
    </button>
  )
}

interface OpenBookProps {
  view: BookView
  partner: Profile | null
  /** Who has it open. */
  kind: 'both' | 'mine' | 'theirs'
  /** My candle is for this one. */
  candle: boolean
  onMoveCandle: () => void
  onStatus: () => void
  i: number
}

/**
 * A book open on the nightstand, in a line: its edge is the wax of whoever is in it, and one track carries both
 * bookmarks. The flame says (and chooses) which book the candle is for; «⋯» changes how you have it.
 */
function OpenBook({ view, partner, kind, candle, onMoveCandle, onStatus, i }: OpenBookProps) {
  const { book, mine, theirs } = view
  const present = (r?: typeof mine) => (r && r.status !== 'pendiente' && r.status !== 'dejado' ? r : undefined)
  const place = (r: NonNullable<typeof mine>) => (r.status === 'terminado' ? 'terminado' : fmtPosition(r))
  const edge =
    kind === 'both' ? 'linear-gradient(to bottom, var(--me) 50%, var(--you) 50%)' : kind === 'mine' ? 'var(--me)' : 'var(--you)'
  const me = present(mine)
  const them = partner ? present(theirs) : undefined
  const join = kind === 'theirs' && !mine
  const marks = [them && { who: 'you' as const, at: progressOf(them) }, me && { who: 'me' as const, at: progressOf(me) }].filter(
    (m): m is { who: Person; at: number } => !!m,
  )
  const furthest = Math.max(0, ...marks.map((m) => m.at))
  return (
    <div
      className={`open-book rise relative overflow-hidden rounded-[20px] ${kind === 'theirs' ? 'border-[1.5px] border-rule' : 'card'}`}
      style={{ '--i': i + 2 } as CSSProperties}
    >
      <span aria-hidden className="open-book-edge absolute inset-y-0 left-0 w-[7px]" style={{ background: edge }} />
      <Link to={`/libro/${book.id}`} className={`open-book-link pressable flex items-center gap-3.5 py-3 pl-[20px] ${mine ? 'pr-[52px]' : 'pr-4'}`}>
        <Cover book={book} width={90} />
        <div className="min-w-0 flex-1">
          <h2 className="open-book-title text-[22px] leading-tight">{book.title}</h2>
          <p className="quiet truncate text-[16px] italic">{book.author}</p>
          <div className="relative mt-2 h-[13px]" aria-hidden>
            <div className="absolute inset-x-0 top-[5px] h-[3px] rounded-full bg-rule" />
            <div className="absolute top-[5px] left-0 h-[3px] rounded-full bg-ink/30" style={{ width: `${furthest * 100}%`, transition: 'width 900ms var(--ease)' }} />
            {marks.map((mark) => (
              <span
                key={mark.who}
                className="absolute top-0 h-[13px] w-[13px] -translate-x-1/2 rounded-full"
                style={{
                  left: `clamp(6px, ${mark.at * 100}%, calc(100% - 6px))`,
                  background: mark.who === 'me' ? 'var(--me)' : 'var(--you)',
                  boxShadow: '0 0 0 2px var(--surface), 0 1px 3px rgb(0 0 0 / 0.4)',
                  transition: 'left 900ms var(--ease)',
                }}
              />
            ))}
          </div>
          <p className="quiet mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[15px] leading-snug">
            {me && (
              <span className="flex items-center gap-1.5">
                <Wax who="me" size={9} /> <span><span className="text-ink">Tú</span> {place(me)}</span>
              </span>
            )}
            {them && (
              <span className="flex items-center gap-1.5">
                <Wax who="you" size={9} /> <span><span className="text-ink">{partner!.name}</span> {place(them)}</span>
              </span>
            )}
          </p>
        </div>
      </Link>
      {mine && (
        <div className="open-book-actions absolute inset-y-0 right-1 flex flex-col items-center justify-center">
          {mine.status === 'leyendo' && (
            <button
              type="button"
              className={`grid h-11 w-11 place-items-center rounded-full transition-colors ${candle ? 'text-flame-ink' : 'text-muted opacity-70'}`}
              style={candle ? { background: 'color-mix(in oklab, var(--flame) 18%, transparent)' } : undefined}
              aria-pressed={candle}
              aria-label={candle ? `Tu vela es para ${book.title}` : `Poner mi vela en ${book.title}`}
              onClick={onMoveCandle}
            >
              <Flame size={19} />
            </button>
          )}
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full text-muted" aria-label={`Cambiar el estado de ${book.title}`} onClick={onStatus}>
            <More size={20} />
          </button>
        </div>
      )}
      {!join && <Link to={'/libro/' + book.id} className="open-book-footer"><span>{me ? 'Volver a estas páginas' : 'Descubrir este libro'}</span><span aria-hidden>↗</span></Link>}
      {join && (
        <Link to={`/libro/${book.id}?unirme=1`} className="quiet flex min-h-11 items-center border-t border-rule pl-[20px] text-[15px] underline decoration-rule underline-offset-4">
          Yo también quiero leerlo
        </Link>
      )}
    </div>
  )
}
