import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { burnedMinutes, finishReading, leaveEmber, openSlip, pauseCandle, resumeCandle, saveEvening, snuffCandle } from '@/lib/actions'
import { canLeaveEmber, emberCaught } from '@/lib/ember'
import { fractionOf } from '@/lib/lock'
import { guessPosition, paceOf } from '@/lib/pace'
import { comesBack, ORDINALS, readingAgain } from '@/lib/reread'
import { fmtAgo, putRecallAway, recallFor, recallPutAway, type Recall } from '@/lib/recall'
import { slipPlace } from '@/lib/slips'
import { sync } from '@/lib/sync/store'
import { burnedMs, candleForgotten, currentReading, fmtProgress, isBurning, isPaused, isReading, live, minutesTonight, pausedOvernight, waxAfter } from '@/lib/model'
import { capital, fmtDay, fmtMinutes, fmtSince, greeting, nightOf, whichNight } from '@/lib/time'
import type { Reading } from '@/lib/types'
import { usePeople, useNow, useWink } from '@/session'
import { useLivingWall } from '@/lib/ambience'
import { glowOf } from '@/lib/candle'
import { Candle } from '@/ui/Candle'
import { CandleWall } from '@/ui/CandleWall'
import { EmberDish } from '@/ui/EmberDish'
import { Back, Close, Pause, Paper } from '@/ui/icons'
import { MinutesField } from '@/ui/Minutes'
import { PageFinder } from '@/ui/PageFinder'
import { PullOut } from '@/ui/PullOut'
import { Sheet } from '@/ui/Sheet'
import { SlipPaper } from '@/ui/SlipPaper'
import { WriteSlip } from '@/ui/WriteSlip'
import { PlaceField } from '@/ui/PlaceField'
import { toast } from '@/ui/toast'
import { useBack } from '@/ui/useBack'
import { Wax } from '@/ui/Who'
import { BackThen } from './BackThen'

interface Farewell {
  /** «Buenas noches» or «Hasta luego», decided when the candle goes out. */
  goodbye?: string
  /** The night it was read, when it was not this one. */
  night?: string
  bookId: string
  pages: number
  minutes: number | null
  unit: Reading['unit']
  finished: boolean
  /** Hidden notes of theirs that this evening's pages have just uncovered. */
  found?: string[]
  /** What was left in those pages another time I read the book, and its bookmark of this time. */
  then?: { ids: string[]; reading: Reading }
  saved: boolean
  /** What was left of the candle when it was blown out: it stays that way while it smokes. */
  wax: number
}

/** «La velada»: your candle is burning. The only things to do are read, and blow it out when you stop. */
export function Evening() {
  const { db, me, partner } = usePeople()
  const now = useNow(10_000)
  const navigate = useNavigate()
  const back = useBack()
  const wink = useWink(partner?.name)
  // «Apagar la vela» on the phone's notice lands here with the question already open; so does a candle left
  // burning since who knows when, or paused since another night: the first thing is to ask about it.
  const [asking, setAsking] = useState(() => new URLSearchParams(window.location.search).has('apagar') || candleForgotten(me, Date.now()) || pausedOvernight(me, Date.now()))
  const [writing, setWriting] = useState(false)
  const [farewell, setFarewell] = useState<Farewell | null>(null)
  /** The goodbye has been said and there are notes to hand over before leaving. */
  const [handing, setHanding] = useState(false)
  /** What was new has been handed over: what is left is from another time. */
  const [looking, setLooking] = useState(false)
  /** The things already taken out of the book and put back in it. */
  const [kept, setKept] = useState<string[]>([])
  /** Whether to leave the other an ember, asked once the candle is out; then, that it is left. */
  const [ember, setEmber] = useState<null | 'asking' | 'left'>(null)
  // The wall behind the candles needs to know where they stand, and which words to keep clear.
  const livingWall = useLivingWall()
  const mineRef = useRef<HTMLDivElement>(null)
  const theirsRef = useRef<HTMLButtonElement>(null)
  const wordsRef = useRef<HTMLDivElement>(null)
  const [winksSent, setWinksSent] = useState(0)
  // Tonight's candle: what all of tonight's reading has left of it, not only this sitting.
  const sessions = useMemo(() => live(db.sessions), [db.sessions])
  const tonight = nightOf(new Date(now))
  const forgotten = candleForgotten(me, now)
  /** Paused since another night: which one. */
  const overnight = pausedOvernight(me, now) ? nightOf(new Date(me.candle_lit_at!)) : null
  // A forgotten candle has burned down to its stub, whatever tonight has read; one from another night, what it burned then.
  const burnedWax = forgotten ? 0 : waxAfter(overnight ? burnedMs(me, now) / 60_000 : minutesTonight(sessions, me, tonight, now))
  /** As it stood the last moment it burned: blown out, it stays exactly so while it smokes. */
  const lastWax = useRef(burnedWax)
  useEffect(() => {
    if (me.candle_lit_at) lastWax.current = burnedWax
  }, [burnedWax, me.candle_lit_at])

  const reading = me.candle_reading_id ? db.readings[me.candle_reading_id] : undefined
  const book = reading ? db.books[reading.book_id] : undefined
  // A book not read for a while: a slip of paper says where it was left, until it is put away.
  const [, setPutAway] = useState(0)
  const recall = useMemo(() => (reading && me.candle_lit_at ? recallFor(db, reading, me.candle_lit_at) : null), [db, reading, me.candle_lit_at])
  const burning = isBurning(me, now)
  const paused = isPaused(me, now)
  const theirsLit = isBurning(partner, now)
  // A candle left burning (for hours, or since another night) is not someone reading.
  const theirsForgotten = candleForgotten(partner, now)
  const theirsReading = isReading(db, partner, now)
  const theirsPaused = isPaused(partner, now) && !pausedOvernight(partner, now)

  const leaveNow = () => farewell && navigate(farewell.finished ? `/libro/${farewell.bookId}?cerrar=1` : `/libro/${farewell.bookId}#papeles`, { replace: true })
  if (farewell?.then && handing && (looking || !farewell.found?.length) && db.books[farewell.bookId]) {
    return <BackThen book={db.books[farewell.bookId]} reading={farewell.then.reading} ids={farewell.then.ids} onDone={leaveNow} />
  }
  if (farewell && handing && partner) {
    const next = () => (farewell.then ? setLooking(true) : leaveNow())
    const found = (farewell.found ?? []).map((id) => db.slips[id]).filter((slip) => slip && !slip.deleted_at)
    const notes = found.filter((slip) => slip.kind !== 'cosa')
    const things = found.filter((slip) => slip.kind === 'cosa' && !kept.includes(slip.id))
    const mine = currentReading(db, me.id, farewell.bookId)
    const foundIn = db.books[farewell.bookId]
    // Things first, one at a time; then the notes, all together.
    const thing = things[0]
    if (thing && foundIn) {
      const keepIt = () => {
        setKept([...kept, thing.id])
        if (things.length === 1 && !notes.length) next()
      }
      return (
        <main className="night fixed inset-0 overflow-y-auto overscroll-contain px-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 34px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
          {thing.thing && !thing.locked ? (
            <PullOut
              key={thing.id}
              book={foundIn}
              slip={thing}
              picture={db.photos[thing.id]?.data}
              author={partner.name}
              place={slipPlace(thing, mine)}
              onOut={() => openSlip(thing)}
              onLove={(loved) => openSlip(thing, loved)}
              onDone={keepIt}
            />
          ) : (
            // The server has not handed it over yet (no connection, most likely).
            <div className="mx-auto flex max-w-md flex-col gap-5 pt-16 text-center">
              <h1 className="display">{partner.name} había dejado algo</h1>
              <p className="quiet text-[18px]" role="status">Está llegando. Si no hay conexión, lo tendrás en el libro.</p>
              <button className="btn btn-primary" autoFocus onClick={keepIt}>
                Seguir
              </button>
            </div>
          )}
        </main>
      )
    }
    return (
      <main role="alertdialog" aria-labelledby="found-title" className="night fixed inset-0 overflow-y-auto overscroll-contain px-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 40px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
        <div className="mx-auto flex max-w-xl flex-col gap-5">
          <div className="text-center">
            <p className="eyebrow">Entre las páginas que has leído</p>
            <h1 id="found-title" className="display fade mt-2">
              {notes.length === 1 ? `Había una nota de ${partner.name}` : `Había ${notes.length} notas de ${partner.name}`}
            </h1>
          </div>
          {notes.map((slip) => (
            <div key={slip.id} className="drop">
              <SlipPaper
                slip={slip}
                mine={false}
                author={partner.name}
                other={partner.name}
                color="var(--you)"
                place={slipPlace(slip, mine)}
                opening
                onOpen={() => openSlip(slip)}
                onLove={(loved) => openSlip(slip, loved)}
              />
            </div>
          ))}
          <p className="quiet text-center text-[15.5px]">Se quedan en el libro, cada una en su página.</p>
          <button className="btn btn-primary" autoFocus onClick={next}>
            Seguir
          </button>
        </div>
      </main>
    )
  }
  // Blown out, the room stays as it was for a moment: same candles, same wall, the light going and the smoke rising.
  const out = farewell
  // A candle with no book cannot be blown out here; the gate puts it out (see Gate in App).
  if (!out && (!me.candle_lit_at || !reading || reading.deleted_at || !book || book.deleted_at)) return <Navigate to="/" replace />
  const open = !out && reading && book && me.candle_lit_at ? { reading, book, litAt: me.candle_lit_at, burned: burnedMs(me, now) } : null

  const leave = (result: Omit<Farewell, 'wax'>) => {
    setAsking(false)
    setFarewell({ ...result, wax: lastWax.current, goodbye: greeting(new Date()) === 'Buenas noches' ? 'Buenas noches' : 'Hasta luego' })
    // Only after really reading tonight, and only if they haven't: a forgotten candle was another night's.
    if (result.saved && !forgotten && !result.night && canLeaveEmber(me, partner, sessions, Date.now())) setEmber('asking')
    else setTimeout(() => goOn(result), 3000)
  }
  const goOn = (result: Pick<Farewell, 'found' | 'then' | 'finished' | 'bookId'>) => {
    if (result.found?.length || result.then) setHanding(true)
    else navigate(result.finished ? `/libro/${result.bookId}?cerrar=1` : '/', { replace: true })
  }
  const giveEmber = (result: Farewell) => {
    if (leaveEmber()) {
      navigator.vibrate?.(14)
      setEmber('left')
      setTimeout(() => goOn(result), 3000)
      return
    }
    // They lit theirs while the question was open.
    toast(`${partner?.name ?? 'Tu pareja'} ya está leyendo`)
    setEmber(null)
    goOn(result)
  }

  const again = open ? readingAgain(db, me.id, open.reading.book_id) : null
  const reminder = open && !asking && !forgotten && !overnight && recall && !recallPutAway(open.reading, open.litAt) ? recall : null
  const putAway = () => {
    if (!open || !reminder) return
    putRecallAway(open.reading, open.litAt)
    setPutAway((n) => n + 1)
  }
  /** Behind the question, so that nothing moves as the candle goes out. */
  const ask = () => {
    putAway()
    setAsking(true)
  }

  const myWax = out ? out.wax : burnedWax
  const alight = !out && burning
  const theirWax = theirsForgotten ? 0 : waxAfter(minutesTonight(sessions, partner, tonight, now))
  const sendWink = () => {
    setWinksSent((n) => n + 1)
    wink.send()
  }

  return (
    <main className="night fixed inset-0 flex flex-col overflow-x-clip overflow-y-auto overscroll-contain">
      {/* The room darkens as the candle burns down: a stub lights much less than a new one. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(70% 46% at 50% 36%, color-mix(in oklab, var(--flame) 26%, transparent), transparent 78%)',
          opacity: alight ? 0.2 + 0.8 * glowOf(myWax).strength : 0.08,
          transition: 'opacity 2s var(--ease)',
        }}
      />
      {livingWall && (
        <CandleWall mine={mineRef} theirs={theirsRef} mineLit={alight} snuffed={!!out} theirsLit={theirsLit} mineWax={myWax} theirWax={theirWax} quiet={wordsRef} winkIn={wink.received} winkOut={winksSent} />
      )}
      <header className="relative flex items-center px-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
        <button className={`icon-btn ${out ? 'invisible' : ''}`} aria-label="Volver; la vela sigue encendida" onClick={back}>
          <Back />
        </button>
      </header>

      <div className="relative flex flex-1 flex-col items-center justify-center px-8 text-center">
        <div className="flex items-end justify-center">
          {partner && (
            <button
              ref={theirsRef}
              type="button"
              className="relative -mr-2 mb-1 rounded-[14px] opacity-90"
              disabled={!(alight && theirsReading)}
              aria-label={`La vela de ${partner.name}${theirsReading ? '. Mandarle un guiño' : theirsLit ? ', encendida hace rato' : ', apagada'}`}
              onClick={sendWink}
            >
              <Candle color={partner.color} lit={theirsLit} paused={theirsPaused} wax={theirWax} size={62} lean={1} tremble={wink.received} />
              {ember === 'left' && <span className="ember-left fade"><EmberDish size={44} /></span>}
            </button>
          )}
          <div ref={mineRef}>
            <Candle color={me.color} lit={alight} paused={!out && paused} wax={myWax} size={reminder ? 112 : 150} lean={theirsLit ? -1 : 0} smoke={!!out} />
          </div>
          {partner && <div className="w-[54px]" aria-hidden />}
        </div>
        <div ref={wordsRef}>
          {out ? (
            <div role="status">
              <h1 key={ember === 'left' ? 'left' : 'bye'} className="display fade mt-5">{ember === 'left' ? 'Le has dejado lumbre' : out.night && out.saved ? 'Velada guardada' : out.goodbye}</h1>
              <p className="quiet fade mt-3 text-[19px]">
                {[
                  out.night && out.saved && capital(fmtDay(out.night, tonight)),
                  out.pages > 0 && (out.unit === 'porcentaje' ? `${out.pages} %` : out.pages === 1 ? 'una página' : `${out.pages} páginas`),
                  out.minutes && fmtMinutes(out.minutes),
                ]
                  .filter(Boolean)
                  .join(' · ') || (out.saved ? 'Velada guardada' : 'Vela apagada')}
              </p>
              {ember && partner && (
                <p key={`said-${ember}`} className="fade mt-4 text-[18px] text-flame-ink">
                  {ember === 'left'
                    ? `Si ${partner.name} lee hoy, su vela prenderá con la tuya.`
                    : `${partner.name} aún no ha leído hoy. ¿Le dejas tu lumbre?`}
                </p>
              )}
            </div>
          ) : (
            open && (
              <>
                <h1 className="mt-5 text-[27px] leading-tight italic">{open.book.title}</h1>
                <p className="quiet mt-2 text-[17px]" aria-live="polite">
                  {forgotten
                    ? `${capital(fmtProgress(open.reading))} · encendida ${fmtSince(open.litAt, now)}`
                    : overnight
                    ? `${capital(fmtProgress(open.reading))} · leíste ${fmtMinutes(open.burned / 60_000)}`
                    : `${capital(fmtProgress(open.reading))} · ${paused ? `en pausa · llevas ${fmtMinutes(open.burned / 60_000)}` : `leyendo ${fmtMinutes(open.burned / 60_000)}`}`}
                </p>
                {forgotten && <p className="mt-4 text-[17px] text-flame-ink">¿Te dejaste la vela encendida? Apágala y apunta lo que leíste de verdad.</p>}
                {!forgotten && overnight && <p className="mt-4 text-[17px] text-flame-ink">La velada {whichNight(overnight, tonight)} se quedó en pausa. Guárdala en su noche y enciende otra vela para seguir leyendo.</p>}
                {!forgotten && paused && !overnight && <p className="mt-4 text-[17px] text-flame-ink">El tiempo está parado. Retómala cuando vuelvas al libro.</p>}
                {!forgotten && !paused && partner && !theirsReading && emberCaught(me, partner, now) && (
                  <p className="mt-4 text-[17px] text-flame-ink">Tu vela ha prendido con la lumbre de {partner.name}.</p>
                )}
                {!forgotten && !paused && partner && theirsReading && (
                  <p className="mt-4 text-[17px] text-flame-ink">{partner.name} también está leyendo. Toca su vela para un guiño.</p>
                )}
                {again && !reminder && !forgotten && !paused && !(partner && (theirsReading || emberCaught(me, partner, now))) && (
                  <p className="quiet mt-4 text-[17px]">Es tu {ORDINALS[again.before] ?? 'enésima'} vez con este libro.</p>
                )}
                {reminder && (
                  <RecallNote recall={reminder} reading={open.reading} onDone={putAway} />
                )}
              </>
            )
          )}
        </div>
      </div>

      {/* Kept in place, unseen, once the candle is out: the candles must not jump as the buttons go. */}
      <footer className={`relative mx-auto flex w-full max-w-md flex-col gap-1 px-6 ${out ? 'invisible' : ''}`} style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 22px)' }}>
        {overnight ? (
          <button className="btn btn-primary" onClick={ask}>
            Guardar aquella velada
          </button>
        ) : paused ? (
          <div className="flex gap-2">
            <button className="btn btn-primary flex-1" onClick={() => { navigator.vibrate?.(18); resumeCandle() }}>
              Retomar
            </button>
            <button className="btn btn-soft" onClick={ask}>
              Apagar
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button className="btn btn-soft" aria-label="Pausar la velada" onClick={() => pauseCandle()}>
              <Pause size={20} /> Pausar
            </button>
            <button className="btn btn-primary flex-1" onClick={ask}>
              Apagar la vela
            </button>
          </div>
        )}
        <button className="btn btn-text self-center" onClick={() => setWriting(true)}>
          <Paper size={18} /> Dejar una nota entre estas páginas
        </button>
      </footer>

      {out && ember === 'asking' && (
        <div className="fade absolute inset-x-0 bottom-0 mx-auto flex max-w-md flex-col gap-1 px-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 22px)' }}>
          <button className="btn btn-primary" onClick={() => giveEmber(out)}>
            Dejarle la lumbre
          </button>
          <button
            className="btn btn-text self-center"
            onClick={() => {
              setEmber(null)
              goOn(out)
            }}
          >
            Esta noche no
          </button>
        </div>
      )}

      <Sheet open={writing && !out} onClose={() => setWriting(false)} title="Una nota entre páginas" night>
        {writing && open && <WriteSlip book={open.book} mine={open.reading} partner={partner} onDone={() => setWriting(false)} />}
      </Sheet>

      <Sheet open={asking && !out} onClose={() => setAsking(false)} title={forgotten ? '¿Te dejaste la vela encendida?' : overnight ? `La velada ${whichNight(overnight, tonight)}` : '¿Por dónde vas?'} night>
        {asking && open && <Snuff reading={open.reading} litAt={open.litAt} burned={open.burned} forgotten={forgotten} night={overnight} onDone={leave} />}
      </Sheet>
    </main>
  )
}

/** «¿Por dónde iba?»: when and where the book was left, and what you last wrote in it. A touch puts it away. */
function RecallNote({ recall: { nights, place, note }, reading, onDone }: { recall: Recall; reading: Reading; onDone: () => void }) {
  return (
    <button type="button" className="recall" onClick={onDone}>
      <span className="recall-close" aria-hidden><Close size={17} /></span>
      <span className="recall-where">
        {fmtAgo(nights)}{place && <>, <em>{place}</em></>}, llegaste {reading.unit === 'porcentaje' ? 'al' : 'a la página'}{' '}
        <strong>{reading.position}{reading.unit === 'porcentaje' && ' %'}</strong>.
      </span>
      {note && (
        <span className="recall-note">
          <small><Wax who="me" size={9} /> Tu última nota · {slipPlace(note, reading)}</small>
          <span className="hand">{note.body}</span>
        </span>
      )}
      <span className="sr-only">Toca para quitarlo.</span>
    </button>
  )
}

/**
 * Blowing the candle out asks one thing: where the bookmark goes. The book opens where it probably is, going by
 * your pace and the minutes read, and the button says it until you have moved it yourself. The rest is already
 * filled in, except for a forgotten candle: how long it burned says nothing of how long was read, so there is no
 * guess and the minutes are left to you. One paused since another `night` is saved in that night.
 */
function Snuff({ reading, litAt, burned, forgotten, night, onDone }: { reading: Reading; litAt: string; burned: number; forgotten: boolean; night: string | null; onDone: (farewell: Omit<Farewell, 'wax'>) => void }) {
  const { db, me } = usePeople()
  /** Where the book was moved to; null while it is still where it opened by itself. */
  const [moved, setMoved] = useState<number | null>(null)
  // Decided when the sheet opens, so it does not change under your fingers.
  const [guessless] = useState(forgotten)
  const [openedAt] = useState(Date.now)
  // The time read, without the pauses: what the candle actually burned.
  const [minutes, setMinutes] = useState<number | null>(() => (guessless ? null : burnedMinutes(litAt, new Date(litAt).getTime() + burned)))
  const [place, setPlace] = useState<string | null>(null)
  const percent = reading.unit === 'porcentaje'
  const [pace] = useState(() => (guessless ? null : paceOf(db, reading)))
  const opensAt = pace != null && minutes ? guessPosition(reading, pace, minutes) : reading.position
  const position = moved ?? opensAt
  /** Nobody has said it yet. */
  const guessed = moved == null && opensAt !== reading.position
  const turn = percent ? 'Desliza hasta donde vayas.' : 'Pasa las hojas y toca tu página.'
  const amount = (n: number) => (percent ? `${n} %` : n === 1 ? 'Una página' : `${n} páginas`)
  const hint = (at: number, touched: boolean) => {
    if (!touched) {
      if (!reading.position && !guessed) return turn
      if (guessed) return `Por aquí, más o menos. ${turn}`
      return guessless || pace != null ? `Donde lo dejaste. ${turn}` : `Aún no conozco tu ritmo: está donde lo dejaste. ${turn}`
    }
    const read = at - reading.position
    if (!read) return 'Donde lo dejaste'
    if (read > 0 && !reading.position) return amount(read)
    return read > 0 ? `${amount(read)} desde ${percent ? `el ${reading.position} %` : `la ${reading.position}`}` : `${amount(-read)} menos que la última vez`
  }

  const save = () => {
    // Hidden notes of theirs between where I was and where I am now: they are handed over on the way out.
    const from = fractionOf(reading.position, reading.total)
    const to = position >= reading.total ? 1 : fractionOf(position, reading.total)
    const found = live(db.slips)
      .filter((s) => s.book_id === reading.book_id && s.user_id !== me.id && s.hidden && s.at != null && !s.seen_at && s.at > from && s.at <= to)
      .sort((a, b) => a.at! - b.at!)
      .map((s) => s.id)
    // Before the bookmark moves: it is then that they are still ahead.
    const then = comesBack(db, reading, reading.position, position).map((slip) => slip.id)
    const saved = saveEvening({ reading, position, minutes, place, startedAt: litAt })
    // Finished the night it was read, even if the candle was put out on another.
    if (position >= reading.total) finishReading(reading, reading.rating, saved.day)
    onDone({
      ...(night ? { night } : {}),
      bookId: reading.book_id,
      pages: saved.to_pos - saved.from_pos,
      minutes,
      unit: reading.unit,
      finished: position >= reading.total,
      saved: true,
      found,
      ...(then.length ? { then: { ids: then, reading } } : {}),
    })
    // The server is the one that hands their text over: ask now, not at the next tick.
    if (found.length) void sync()
  }

  return (
    <div className="flex flex-col gap-5">
      <PageFinder reading={reading} position={position} hint={hint} moved={moved != null} onPick={setMoved} />

      {guessless ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="quiet">¿Cuánto leíste?</span>
            <label className="flex items-baseline gap-1.5 rounded-[14px] border-[1.5px] border-rule bg-surface px-3 py-1.5 focus-within:border-flame">
              <span className="sr-only">Minutos leídos</span>
              <input
                className="w-[2.4em] bg-transparent text-center text-[21px] text-ink outline-none"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                placeholder="–"
                value={minutes ?? ''}
                onChange={(event) => {
                  const digits = event.currentTarget.value.replace(/\D/g, '').slice(0, 3)
                  setMinutes(digits && Number(digits) > 0 ? Number(digits) : null)
                }}
              />
              <span className="quiet text-[16px]">min</span>
            </label>
          </div>
          <p className="quiet text-[15px]">
            {`La vela lleva encendida ${fmtSince(litAt, openedAt)}. Escribe los minutos que leíste; si no lo sabes, déjalo en blanco.`}
          </p>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <span className="quiet pt-2.5">{night ? 'Leíste' : 'Has leído'}</span>
          <MinutesField value={minutes ?? 1} onChange={setMinutes} />
        </div>
      )}

      <PlaceField value={place} onChange={setPlace} />

      {/* Straight in the column: it can only stick within it. */}
      <button className="btn btn-primary finder-save" onClick={save}>
        {position >= reading.total ? 'Lo he terminado' : !guessed ? (night ? 'Guardar la velada' : 'Apagar y guardar') : `${night ? 'Guardar' : 'Apagar'} ${percent ? `en el ${position} %` : `en la ${position}`}`}
      </button>
      <button
        className="btn btn-text -mt-4 self-center"
        onClick={() => {
          snuffCandle()
          onDone({ bookId: reading.book_id, pages: 0, minutes: null, unit: reading.unit, finished: false, saved: false })
        }}
      >
        {night ? 'Al final no leí' : 'Al final no he leído'}
      </button>
    </div>
  )
}
