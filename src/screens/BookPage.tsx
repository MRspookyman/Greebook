import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  editBook, markNext, editSession, finishReading, leaveSlip, lightCandle, openBook, placeBookmark, rateReading, removeBook,
  removeBookmark, removeSession, resizeReading, restoreBook, restoreBookmark, restoreReading, restoreSession, restoreSize, saveEvening, setDates,
} from '@/lib/actions'
import { bookViews, byNewest, fmtPosition, fmtProgress, isLit, live, isNext, progressOf, tally, withArticle } from '@/lib/model'
import { draftName, draftOf, keepDraft } from '@/lib/drafts'
import { PAGES_MAX } from '@/lib/limits'
import { ORDINALS } from '@/lib/reread'
import { stopsOf } from '@/lib/slips'
import { stillInPages } from '@/lib/thread'
import { askForCandleNotice } from '@/lib/ongoing'
import { fmtDay, fmtMinutes, nightOf } from '@/lib/time'
import type { Book, Reading, Session, Unit } from '@/lib/types'
import { usePeople, useNow } from '@/session'
import { Cover } from '@/ui/Book'
import { CoverPhoto } from '@/ui/CoverPhoto'
import { Back, Close, Flame, More, Paper } from '@/ui/icons'
import { NumberDial } from '@/ui/NumberDial'
import { PlacementForm } from '@/ui/Placement'
import { Sheet } from '@/ui/Sheet'
import { MinutesField } from '@/ui/Minutes'
import { Stars } from '@/ui/Stars'
import { StatusSheet } from '@/ui/StatusSheet'
import { toast } from '@/ui/toast'
import { PersonRow, Wax } from '@/ui/Who'
import { PlaceField } from '@/ui/PlaceField'
import { useBack } from '@/ui/useBack'
import { alreadyPosition, type AlreadyDraft } from '@/lib/already'
import { AlreadyStartedFields } from '@/ui/AlreadyStarted'
import { DayField } from '@/ui/DayField'
import { BookReviews, BookSlips } from './BookSlips'

/** «finish»: closing a book already finished; «finishing»: about to, nothing is saved until «Guardar». */
type Open = null | 'log' | 'finish' | 'finishing' | 'more' | 'place' | 'edit' | 'size' | 'remove' | 'status' | 'start' | 'dates'

/** A book pulled off the shelf: where each of you is in it, and everything it has gathered. */
export function BookPage() {
  const { bookId } = useParams()
  const [params, setParams] = useSearchParams()
  const { db, me, partner } = usePeople()
  const now = useNow()
  const navigate = useNavigate()
  const back = useBack()
  const [open, setOpen] = useState<Open>(params.has('cerrar') ? 'finish' : params.has('unirme') ? 'place' : null)
  const [fixing, setFixing] = useState<Session | null>(null)
  const [showAll, setShowAll] = useState(false)
  const { hash } = useLocation()

  // Arriving from «te espera» in the room: go straight to the slips or the envelope.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])

  const view = useMemo(() => bookViews(db, me.id).find((v) => v.book.id === bookId), [db, me.id, bookId])
  // The evenings of every reading of the book, also those before a reread.
  const sessions = useMemo(() => {
    const readings = new Set([view?.mine, view?.theirs, ...(view?.myPast ?? []), ...(view?.theirPast ?? [])].map((r) => r?.id))
    return live(db.sessions).filter((s) => readings.has(s.reading_id))
  }, [db.sessions, view])
  /** The evenings in pages of a book now counted by %. */
  const inPages = useMemo(() => {
    const ids = new Set(sessions.map((s) => s.reading_id))
    return new Set([...ids].flatMap((id) => [...stillInPages(sessions.filter((s) => s.reading_id === id), db.readings[id])]))
  }, [sessions, db.readings])
  if (!view) return <Navigate to="/" replace />
  const { book, mine, theirs } = view
  /** The times one of you finished it before reading it again, oldest first. */
  const earlier = [...(view.myPast ?? []), ...(view.theirPast ?? [])]
    .filter((r) => r.status === 'terminado' && r.finished_on)
    .sort((a, b) => a.finished_on!.localeCompare(b.finished_on!))
  /** The times I finished it, the last one too: their dates can be corrected. */
  const myTimes = [...(view.myPast ?? []), mine].filter((r) => r?.status === 'terminado') as Reading[]
  const times = (who?: Reading) => earlier.filter((r) => r.user_id === who?.user_id).length
  const close = () => {
    setOpen(null)
    if (params.has('cerrar') || params.has('unirme')) setParams({}, { replace: true })
  }
  const candleHere = isLit(me, now) && me.candle_reading_id === mine?.id
  const evenings = byNewest(sessions)
  const total = tally(sessions)
  /** The pages with something left on them. */
  const inside = stopsOf(db, book.id, mine ?? theirs).length
  const shared = sessions.some((s) => s.user_id === me.id) && sessions.some((s) => s.user_id !== me.id)

  const light = () => {
    if (!mine) return
    navigator.vibrate?.(18)
    askForCandleNotice()
    lightCandle(mine)
    navigate('/velada')
  }

  return (
    <main className="fade mx-auto min-h-dvh max-w-xl px-5 pb-32" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
      <div className="flex items-center justify-between">
        <button className="icon-btn -ml-2" aria-label="Volver" onClick={back}>
          <Back />
        </button>
        <button className="icon-btn -mr-2" aria-label="Más opciones" onClick={() => setOpen('more')}>
          <More />
        </button>
      </div>

      <header className="mt-3 flex gap-5">
        {book.cover_url ? (
          <Cover book={book} width={104} />
        ) : (
          <button type="button" className="pressable relative flex-none self-start" aria-label="Poner una foto de portada" onClick={() => setOpen('edit')}>
            <Cover book={book} width={104} />
            <span className="absolute inset-x-1.5 bottom-1.5 rounded-full bg-black/55 px-2 py-1 text-center text-[12.5px] leading-tight text-white">Poner portada</span>
          </button>
        )}
        <div className="min-w-0 flex-1 self-end">
          <h1 className="text-[28px] leading-[1.08]">{book.title}</h1>
          {book.author && <p className="quiet mt-1.5 text-[18px] italic">{book.author}</p>}
        </div>
      </header>

      {inside > 0 && (
        <Link to={`/hojear/${book.id}`} className="btn btn-soft mt-5 w-full">
          <Paper size={20} /> Hojear lo que {partner ? 'dejasteis' : 'dejaste'}
        </Link>
      )}

      {/* Where each of you is */}
      <section className="mt-7" aria-label="Marcapáginas">
        <div className="flex flex-col gap-3">
          {mine && <PersonRow who="me" name="Tú" text={whereText(mine, true, times(mine))} at={present(mine) && progressOf(mine)} />}
          {theirs && partner && (
            <PersonRow who="you" name={partner.name} text={whereText(theirs, false, times(theirs))} at={present(theirs) && progressOf(theirs)} />
          )}
        </div>
        {earlier.length > 0 && (
          <ul className="mt-4 flex flex-col gap-1" aria-label="Las veces que ya lo leísteis">
            {earlier.map((r) => (
              <li key={r.id} className="quiet text-[15px]">
                {r.user_id === me.id ? 'Lo terminaste' : `${partner?.name ?? 'Tu pareja'} lo terminó`} el {fmtDay(r.finished_on!)}
                {r.rating ? (
                  <>
                    {' · '}
                    <span role="img" aria-label={r.rating === 1 ? 'una estrella' : `${r.rating} estrellas`}>{'★'.repeat(r.rating)}</span>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* What you can do with it now */}
      <section className="mt-7 flex flex-col gap-2">
        {mine?.status === 'leyendo' && (
          <>
            <button className="btn btn-primary" onClick={candleHere ? () => navigate('/velada') : light}>
              <Flame size={20} /> {candleHere ? 'Volver a la velada' : 'Encender la vela con este'}
            </button>
            <button className="btn btn-soft" onClick={() => setOpen('log')}>
              Apuntar por dónde voy
            </button>
            <button className="btn btn-text self-center" onClick={() => setOpen('finishing')}>
              Lo he terminado
            </button>
          </>
        )}
        {mine?.status === 'pendiente' && (
          <button className="btn btn-primary" onClick={() => setOpen('start')}>
            Empezar a leerlo
          </button>
        )}
        {mine?.status === 'dejado' && (
          <button className="btn btn-primary" onClick={() => openBook(mine)}>
            Retomarlo
          </button>
        )}
        {mine?.status === 'terminado' && (
          <button
            className="btn btn-soft"
            onClick={() => {
              openBook(mine)
              toast('Está en la mesita, desde el principio', { label: 'Deshacer', run: () => restoreReading(mine) })
            }}
          >
            Volver a leerlo
          </button>
        )}
        {!mine && (
          <button className="btn btn-primary" onClick={() => setOpen('place')}>
            {theirs ? 'Yo también quiero leerlo' : 'Ponerle mi marcapáginas'}
          </button>
        )}
      </section>

      <BookReviews view={view} />
      <BookSlips view={view} />

      {/* Evenings */}
      {evenings.length > 0 && (
        <section className="mt-12" aria-labelledby="veladas">
          <h2 id="veladas" className="eyebrow mb-3">
            Veladas
          </h2>
          <p className="quiet text-[16.5px]">
            {[
              `${total.nights === 1 ? 'Una noche' : `${total.nights} noches`}${shared ? ' entre los dos' : ''}`,
              total.minutes > 0 && fmtMinutes(total.minutes),
              total.place && `sobre todo ${total.place}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <ul className="mt-4 border-t border-rule">
            {(showAll ? evenings : evenings.slice(0, 5)).map((session) => {
              const own = session.user_id === me.id
              return (
                <Evening
                  key={session.id}
                  session={session}
                  own={own}
                  name={own ? 'Tú' : (partner?.name ?? '')}
                  unit={inPages.has(session.id) ? 'paginas' : (db.readings[session.reading_id]?.unit ?? 'paginas')}
                  onFix={() => setFixing(session)}
                />
              )
            })}
          </ul>
          {evenings.length > 5 && !showAll && (
            <button className="btn btn-text -ml-2" onClick={() => setShowAll(true)}>
              Ver las {evenings.length}
            </button>
          )}
        </section>
      )}

      <Sheet open={!!fixing} onClose={() => setFixing(null)} title="Corregir la velada">
        {fixing && mine && <FixEvening session={fixing} reading={db.readings[fixing.reading_id] ?? mine} inPages={inPages.has(fixing.id)} onDone={() => setFixing(null)} />}
      </Sheet>

      <Sheet open={open === 'start'} onClose={close} title={book.title}>
        {open === 'start' && mine && (
          <Start
            reading={mine}
            onDone={(already) => {
              openBook(mine, already)
              close()
              toast('Está en la mesita')
            }}
          />
        )}
      </Sheet>

      <Sheet open={open === 'log'} onClose={close} title="¿Por dónde vas?">
        {open === 'log' && mine && (
          <Log
            reading={mine}
            onDone={(finished) => (finished ? setOpen('finish') : close())}
          />
        )}
      </Sheet>

      <Sheet open={open === 'finish' || open === 'finishing'} onClose={close} title="Cerrar el libro">
        {(open === 'finish' || open === 'finishing') && mine && (
          <Finish
            reading={mine}
            book={book}
            partner={partner?.name ?? null}
            pending={open === 'finishing'}
            onDone={(evening) => {
              close()
              toast(evening ? 'Velada guardada. Ya está en la estantería' : 'Ya está en la estantería')
            }}
          />
        )}
      </Sheet>

      <Sheet open={open === 'place'} onClose={close} title={book.title}>
        {open === 'place' && (
          <PlacementForm
            pages={book.pages}
            action="Poner mi marcapáginas"
            onDone={(placement) => {
              placeBookmark(book, placement)
              close()
            }}
          />
        )}
      </Sheet>

      <Sheet open={open === 'more'} onClose={close} label="Más opciones">
        <div className="flex flex-col">
          <Option onClick={() => setOpen('edit')}>Corregir título, autor, páginas o portada</Option>
          {mine && mine.status !== 'terminado' && <Option onClick={() => setOpen('size')}>Cambiar cómo lo cuento (páginas o %)</Option>}
          {mine && <Option onClick={() => setOpen('status')}>Cambiar su estado (leyendo, para luego, terminado, dejado)</Option>}
          {myTimes.length > 0 && <Option onClick={() => setOpen('dates')}>Corregir cuándo lo leí</Option>}
          {mine?.status === 'pendiente' &&
            (isNext(mine) ? (
              <Option onClick={() => { markNext(mine, false); close() }}>Ya no es el siguiente</Option>
            ) : (
              <Option onClick={() => { markNext(mine, true); close(); toast('Será el siguiente. Va el primero de la pila.') }}>
                Que sea el siguiente que lea
              </Option>
            ))}
          <Option danger onClick={() => setOpen('remove')}>Quitarlo…</Option>
        </div>
      </Sheet>

      <StatusSheet reading={open === 'status' ? (mine ?? null) : null} book={book} onClose={close} />

      <Sheet open={open === 'remove'} onClose={close} title="¿Qué quitamos?">
        <div className="flex flex-col gap-3">
          {mine && (
            <button
              className="btn btn-line"
              onClick={() => {
                const removed = removeBookmark(mine)
                toast('Marcapáginas quitado', { label: 'Deshacer', run: () => restoreBookmark(removed) })
                close()
                if (!theirs) navigate('/', { replace: true })
              }}
            >
              Solo mi marcapáginas
            </button>
          )}
          {theirs && partner ? (
            <p className="quiet text-[15px]">
              {`${partner.name} también tiene su marcapáginas en este libro, así que se queda en la estantería con todo lo suyo.${mine ? ' Puedes quitar solo el tuyo.' : ''}`}
            </p>
          ) : (
            <>
              <button
                className="btn btn-line btn-danger"
                onClick={() => {
                  const removed = removeBook(book)
                  toast('Libro quitado', { label: 'Deshacer', run: () => restoreBook(removed) })
                  navigate('/', { replace: true })
                }}
              >
                El libro entero de la estantería
              </button>
              <p className="quiet text-[15px]">Tus veladas con este libro dejarán de verse.</p>
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={open === 'edit'} onClose={close} title="Corregir el libro">
        {open === 'edit' && <Edit book={book} reading={mine} onDone={close} />}
      </Sheet>

      <Sheet open={open === 'dates'} onClose={close} title="¿Cuándo lo leíste?">
        {open === 'dates' && <Dates readings={myTimes} onDone={close} />}
      </Sheet>

      <Sheet open={open === 'size'} onClose={close} title="¿Cómo lo cuentas?">
        {open === 'size' && mine && <Size reading={mine} onDone={close} />}
      </Sheet>
    </main>
  )
}

/** A bookmark only shows on the line once the book has been opened. */
const present = (reading?: Reading) => (reading && reading.status !== 'pendiente' ? reading : undefined)

/** «vas por la página 142 de 600», «lo terminó el 3 de mayo»; read before, «… · tu segunda vez». */
function whereText(reading: Reading, second: boolean, before = 0): string {
  if (reading.status === 'terminado') {
    return `${second ? 'lo terminaste' : 'lo terminó'}${before ? ' otra vez' : ''}${reading.finished_on ? ` el ${fmtDay(reading.finished_on)}` : ''}`
  }
  if (reading.status === 'pendiente') return `${second ? 'lo tienes' : 'lo tiene'} por leer`
  if (reading.status === 'dejado') return `${second ? 'lo dejaste' : 'lo dejó'} en ${withArticle(fmtPosition(reading))}`
  const again = before ? ` · ${second ? 'tu' : 'su'} ${ORDINALS[before] ?? 'enésima'} vez` : ''
  return `${second ? 'vas' : 'va'} por ${withArticle(fmtProgress(reading))}${again}`
}

interface EveningProps {
  session: Session
  /** It is mine: I can correct it or take it away. */
  own: boolean
  name: string
  unit: Unit
  onFix: () => void
}

function Evening({ session, own, name, unit, onFix }: EveningProps) {
  const read = session.to_pos - session.from_pos
  const range = unit === 'porcentaje' ? `hasta el ${session.to_pos} %` : read > 0 ? `p. ${session.from_pos}–${session.to_pos}` : `p. ${session.to_pos}`
  const detail = [range, session.minutes && fmtMinutes(session.minutes), session.place].filter(Boolean).join(' · ')
  const text = (
    <>
      <span className="flex items-center gap-2 text-[16.5px]">
        <Wax who={own ? 'me' : 'you'} />
        <span>
          <span className="font-medium">{name}</span> <span className="quiet">· {fmtDay(session.day)}</span>
        </span>
      </span>
      <span className="quiet block truncate pl-[19px] text-[15px]">{detail}</span>
    </>
  )
  return (
    <li className="flex items-center gap-1 border-b border-rule">
      {own ? (
        <button type="button" className="pressable min-w-0 flex-1 py-2 text-left" aria-label={`Corregir tu velada del ${fmtDay(session.day)}: ${detail}`} onClick={onFix}>
          {text}
        </button>
      ) : (
        <div className="min-w-0 flex-1 py-2">{text}</div>
      )}
      {own && (
        <>
          <button className="quiet min-h-11 px-2 text-[15px] underline decoration-rule underline-offset-4" aria-hidden tabIndex={-1} onClick={onFix}>
            Corregir
          </button>
          <button
            className="icon-btn quiet"
            aria-label={`Quitar la velada del ${fmtDay(session.day)}`}
            onClick={() => {
              const removed = removeSession(session)
              const back = removed.bookmark && (unit === 'porcentaje' ? `al ${removed.bookmark.now} %` : `a la ${removed.bookmark.now}`)
              toast(back ? `Velada quitada. Vuelves ${back}` : 'Velada quitada', { label: 'Deshacer', run: () => restoreSession(removed) })
            }}
          >
            <Close size={18} />
          </button>
        </>
      )}
    </li>
  )
}

/** A saved evening, corrected: the page, the minutes and the place. `inPages`: in a book counted by % since. */
function FixEvening({ session, reading, inPages, onDone }: { session: Session; reading: Reading; inPages: boolean; onDone: () => void }) {
  const [position, setPosition] = useState(session.to_pos)
  const [minutes, setMinutes] = useState(session.minutes ?? 0)
  const [place, setPlace] = useState<string | null>(session.place)
  const [today] = useState(() => nightOf(new Date()))
  const [day, setDay] = useState(session.day)
  const percent = reading.unit === 'porcentaje' && !inPages
  return (
    <div className="flex flex-col gap-6 pt-2">
      <DayField value={day} onChange={setDay} today={today} />
      <NumberDial
        value={position}
        onChange={setPosition}
        // It may have been read in an edition with more pages.
        max={inPages ? PAGES_MAX : Math.max(reading.total, session.to_pos)}
        label={percent ? 'Porcentaje al que llegaste' : 'Página a la que llegaste'}
        suffix={percent ? '% del libro' : inPages ? 'en páginas, como lo contabas' : `de ${reading.total} páginas`}
      />
      <div className="flex items-start justify-between gap-3">
        <span className="quiet pt-2.5">Leíste</span>
        <MinutesField value={minutes} onChange={setMinutes} min={0} />
      </div>
      <PlaceField value={place} onChange={setPlace} />
      <button
        className="btn btn-primary"
        onClick={() => {
          editSession(session, { position, minutes: minutes || null, place: place || null, day })
          onDone()
          toast('Velada corregida')
        }}
      >
        Guardar
      </button>
    </div>
  )
}

function Option({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`flex min-h-[54px] items-center border-b border-rule text-left text-[18px] last:border-0 ${danger ? 'text-danger' : ''}`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** Moving the bookmark without the candle: for when you read away from the phone. */
function Log({ reading, onDone }: { reading: Reading; onDone: (finished: boolean) => void }) {
  const [position, setPosition] = useState(reading.position)
  const [minutes, setMinutes] = useState(0)
  const [today] = useState(() => nightOf(new Date()))
  const [day, setDay] = useState(today)
  const percent = reading.unit === 'porcentaje'
  return (
    <div className="flex flex-col gap-6 pt-2">
      <DayField value={day} onChange={setDay} today={today} label="¿Cuándo leíste?" />
      <NumberDial
        value={position}
        onChange={setPosition}
        max={reading.total}
        label={percent ? 'Porcentaje del libro' : 'Página'}
        suffix={percent ? '% del libro' : `de ${reading.total} páginas`}
      />
      <div className="flex flex-col gap-2">
        <p className="quiet">¿Cuánto rato? <span className="text-[15px]">(si quieres; 0 para no apuntarlo)</span></p>
        <MinutesField value={minutes} onChange={setMinutes} min={0} />
      </div>
      <button
        className="btn btn-primary"
        disabled={position === reading.position && !minutes}
        onClick={() => {
          saveEvening({ reading, position, minutes: minutes || null, place: null, startedAt: null, day })
          if (position >= reading.total) finishReading(reading, reading.rating, day)
          onDone(position >= reading.total)
        }}
      >
        {position >= reading.total ? 'Lo he terminado' : 'Guardar'}
      </button>
    </div>
  )
}

/**
 * The last page: a rating and a closing note, both optional. Coming from «Lo he terminado» (`pending`) nothing
 * is saved yet: the book goes to the shelf, and the other hears of it, only on «Guardar».
 */
function Finish({ reading, book, partner, pending, onDone }: { reading: Reading; book: Book; partner: string | null; pending: boolean; onDone: (evening: boolean) => void }) {
  const [rating, setRating] = useState<number | null>(reading.rating)
  const kept = draftName.review(reading.user_id, book.id)
  const [note, setNote] = useState(() => draftOf(kept)?.body ?? '')
  useEffect(() => {
    keepDraft(kept, note.trim() ? { body: note } : null)
  }, [kept, note])
  const [today] = useState(() => nightOf(new Date()))
  const [day, setDay] = useState(today)
  return (
    <div className="flex flex-col gap-6">
      <p className="quiet">
        {pending ? 'La última página. Al guardar, el libro irá a la estantería con tu cinta.' : 'La última página. El libro ya está en la estantería con tu cinta.'}
      </p>
      {pending && <DayField value={day} onChange={setDay} today={today} label="¿Cuándo lo terminaste?" />}
      <div>
        <p className="label">¿Cuánto te ha gustado? <span className="text-[15px]">(si quieres)</span></p>
        <Stars value={rating} onChange={setRating} />
      </div>
      <div>
        <p className="label">¿Qué te ha parecido? <span className="text-[15px]">(si quieres)</span></p>
        <div className="slip">
          <textarea
            className="hand block min-h-[112px] w-full resize-none bg-transparent leading-[28px] outline-none placeholder:opacity-70"
            maxLength={4000}
            placeholder="Un resumen, lo que ha sido para ti, cómo te ha dejado…"
            aria-label="Tu valoración"
            value={note}
            onChange={(event) => setNote(event.currentTarget.value)}
          />
        </div>
        <p className="quiet mt-2 text-[15px]">
          Es tu valoración del libro: va aparte de las notas{partner ? `, y ${partner} también la verá` : ''}.
        </p>
      </div>
      <button
        className="btn btn-primary"
        onClick={() => {
          const left = pending ? finishReading(reading, rating, day) : null
          if (!pending) rateReading(reading, rating)
          if (note.trim()) leaveSlip({ book, kind: 'nota', page: null, body: note })
          keepDraft(kept, null)
          onDone(!!left?.saved)
        }}
      >
        Guardar
      </button>
    </div>
  )
}

/** When each of my finished readings began and ended. The end decides the year it stands in on the shelf. */
function Dates({ readings, onDone }: { readings: Reading[]; onDone: () => void }) {
  const [today] = useState(() => nightOf(new Date()))
  const [rows, setRows] = useState(() => readings.map((r) => ({ reading: r, started: r.started_on ?? '', finished: r.finished_on ?? '' })))
  const put = (at: number, changes: { started?: string; finished?: string }) =>
    setRows((all) => all.map((one, i) => (i === at ? { ...one, ...changes } : one)))
  const wrong = ({ started, finished }: { started: string; finished: string }) =>
    !finished ? 'Falta el día en que lo terminaste.' : finished > today ? 'Ese día aún no ha llegado.' : started > finished ? 'No puedes terminarlo antes de empezarlo.' : null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (rows.some(wrong)) return
    for (const { reading, started, finished } of rows) {
      if ((reading.started_on ?? '') !== started || reading.finished_on !== finished) setDates(reading, started || null, finished)
    }
    onDone()
    toast('Fechas corregidas')
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      {rows.map((one, i) => {
        const id = `fechas-${i}`
        const error = wrong(one)
        return (
          <fieldset key={one.reading.id} className="flex flex-col gap-4">
            {rows.length > 1 && <legend className="mb-2 text-[18px] font-medium">La {ORDINALS[i] ?? 'última'} vez</legend>}
            <div>
              <label className="label" htmlFor={`${id}-fin`}>Lo terminaste</label>
              <input id={`${id}-fin`} className="field" type="date" required max={today} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} value={one.finished} onChange={(e) => put(i, { finished: e.currentTarget.value })} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-inicio`}>Lo empezaste <span className="text-[15px]">(si te acuerdas)</span></label>
              <input id={`${id}-inicio`} className="field" type="date" max={one.finished || today} value={one.started} onChange={(e) => put(i, { started: e.currentTarget.value })} />
            </div>
            {error && <p id={`${id}-error`} role="status" className="text-[15px] text-danger">{error}</p>}
          </fieldset>
        )
      })}
      <p className="quiet text-[15px]">En la estantería, el libro va en el año en que lo terminaste.</p>
      <button className="btn btn-primary" disabled={rows.some(wrong)}>Guardar</button>
    </form>
  )
}

function Edit({ book, reading, onDone }: { book: Book; reading?: Reading; onDone: () => void }) {
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author)
  const [pages, setPages] = useState(book.pages ? String(book.pages) : '')
  const [cover, setCover] = useState(book.cover_url)
  const count = Number(pages)
  const tooMany = count > PAGES_MAX
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || tooMany) return
    editBook(book, { title: title.trim(), author: author.trim(), pages: count > 0 ? count : null, cover_url: cover })
    if (reading?.unit === 'paginas' && count > 0 && count !== reading.total) {
      resizeReading(reading, 'paginas', count)
    }
    onDone()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <CoverPhoto book={{ ...book, title: title || book.title, author }} value={cover} onChange={setCover} />
      <div>
        <label className="label" htmlFor="edit-title">Título</label>
        <input id="edit-title" className="field" required maxLength={300} value={title} onChange={(e) => setTitle(e.currentTarget.value)} />
      </div>
      <div>
        <label className="label" htmlFor="edit-author">Quién lo escribió</label>
        <input id="edit-author" className="field" maxLength={300} value={author} onChange={(e) => setAuthor(e.currentTarget.value)} />
      </div>
      <div>
        <label className="label" htmlFor="edit-pages">Páginas</label>
        <input
          id="edit-pages"
          className="field"
          inputMode="numeric"
          aria-invalid={tooMany}
          aria-describedby={tooMany ? 'edit-pages-limit' : undefined}
          value={pages}
          onChange={(e) => setPages(e.currentTarget.value.replace(/\D/g, '').slice(0, 5))}
        />
        {tooMany && <p id="edit-pages-limit" className="mt-2 text-[15px] text-danger">Como mucho {PAGES_MAX.toLocaleString('es')} páginas.</p>}
        {reading?.unit === 'paginas' && <p className="quiet mt-2 text-[15px]">También ajusta tu edición. Tu marcapáginas conserva el mismo punto del libro.</p>}
      </div>
      <button className="btn btn-primary mt-2" disabled={!title.trim() || tooMany}>Guardar</button>
    </form>
  )
}

function Size({ reading, onDone }: { reading: Reading; onDone: () => void }) {
  const [unit, setUnit] = useState<Unit>(reading.unit)
  const [total, setTotal] = useState(reading.unit === 'paginas' ? String(reading.total) : '')
  const count = Number(total)
  const valid = unit === 'porcentaje' || (Number.isInteger(count) && count > 0 && count <= PAGES_MAX)
  const tooMany = unit === 'paginas' && count > PAGES_MAX
  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-2">
        <button type="button" className="chip" aria-pressed={unit === 'paginas'} onClick={() => setUnit('paginas')}>En papel, por páginas</button>
        <button type="button" className="chip" aria-pressed={unit === 'porcentaje'} onClick={() => setUnit('porcentaje')}>En Kindle, por %</button>
      </div>
      {unit === 'paginas' && (
        <div>
          <label className="label" htmlFor="size-total">Páginas de tu edición</label>
          <input
            id="size-total"
            className="field"
            inputMode="numeric"
            aria-invalid={tooMany}
            aria-describedby={tooMany ? 'size-total-limit' : undefined}
            value={total}
            onChange={(e) => setTotal(e.currentTarget.value.replace(/\D/g, '').slice(0, 5))}
          />
          {tooMany && <p id="size-total-limit" className="mt-2 text-[15px] text-danger">Como mucho {PAGES_MAX.toLocaleString('es')} páginas.</p>}
        </div>
      )}
      <p className="quiet text-[15px]">
        Tu marcapáginas se queda en el mismo punto del libro.
        {unit !== reading.unit && ` Tus veladas también se pasan a ${unit === 'porcentaje' ? '%' : 'páginas'}, redondeadas.`}
      </p>
      <button
        className="btn btn-primary"
        disabled={!valid}
        onClick={() => {
          const resized = resizeReading(reading, unit, unit === 'porcentaje' ? 100 : count)
          onDone()
          if (unit !== reading.unit) {
            toast(`Ahora lo cuentas por ${unit === 'porcentaje' ? '%' : 'páginas'}`, { label: 'Deshacer', run: () => restoreSize(resized) })
          }
        }}
      >
        Guardar
      </button>
    </div>
  )
}

/** Starting a book from the pile: now, or it was already under way (where, and since when). */
function Start({ reading, onDone }: { reading: Reading; onDone: (already?: { position: number; startedOn: string | null }) => void }) {
  const [today] = useState(() => nightOf(new Date()))
  const [started, setStarted] = useState(false)
  const [draft, setDraft] = useState<AlreadyDraft>({ position: '', startedOn: '' })
  const at = alreadyPosition(draft, reading.total)
  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label="¿Lo empiezas ahora?" className="flex flex-wrap gap-2">
        <button type="button" role="radio" className="chip" aria-checked={!started} aria-pressed={!started} onClick={() => setStarted(false)}>
          Lo empiezo ahora
        </button>
        <button type="button" role="radio" className="chip" aria-checked={started} aria-pressed={started} onClick={() => setStarted(true)}>
          Ya lo tenía empezado
        </button>
      </div>
      {started && <AlreadyStartedFields unit={reading.unit} total={reading.total} today={today} value={draft} onChange={setDraft} />}
      <button
        className="btn btn-primary"
        disabled={started && at == null}
        onClick={() => onDone(started && at != null ? { position: at, startedOn: draft.startedOn || null } : undefined)}
      >
        A la mesita
      </button>
    </div>
  )
}
