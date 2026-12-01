import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { useKept, useKeptScroll } from '@/lib/kept'
import { letterFor, letterYears, monthName, type Letter } from '@/lib/letter'
import { finishedReadings, live, type BookView } from '@/lib/model'
import { eveningOf, MOON, SKY_H, SKY_W, skyFor, skyLabel, type Sky } from '@/lib/sky'
import { slipPlace, thingName } from '@/lib/slips'
import { fmtMinutes, nightOf } from '@/lib/time'
import { togetherTimes, yearCandles, type YearCandle } from '@/lib/together'
import type { Db, Profile, Slip } from '@/lib/types'
import { useNow, usePeople } from '@/session'
import { Cover } from '@/ui/Book'
import { Candle } from '@/ui/Candle'
import { Back, Heart } from '@/ui/icons'
import { Keepsake } from '@/ui/Keepsake'
import { heightOf, SharedCandle, waxesOf } from '@/ui/SharedCandle'
import { useBack } from '@/ui/useBack'
import { useLeaf } from '@/ui/useLeaf'
import { Moon, Spark } from '@/ui/WindowScene'
import { Wax } from '@/ui/Who'

const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

/**
 * «La carta del año»: a year of reading, written back to the two of you as a letter, one sheet for each thing.
 * It is nobody else's: nothing here is meant to be shared, and nothing says who read more.
 */
export function YearLetter() {
  const { year } = useParams()
  // Another year is another letter: from its first sheet.
  return <YearSheets key={year} year={Number(year)} />
}

interface Sheet {
  id: string
  /** What it is about, for whoever can't see it. */
  name: string
  body: ReactNode
}

function YearSheets({ year }: { year: number }) {
  const { db, me, partner } = usePeople()
  const back = useBack()
  const tonight = nightOf(new Date(useNow(60_000)))
  const [at, setAt] = useKept('carta', 'portada')
  const partnerId = partner?.id ?? null
  const thisYear = Number(tonight.slice(0, 4))
  const letter = useMemo(() => (Number.isInteger(year) ? letterFor(db, me.id, year) : null), [db, me.id, year])
  const others = useMemo(() => letterYears(db, me.id).filter((y) => y !== year), [db, me.id, year])
  const sky = useMemo(() => skyFor(db, me.id, partnerId, year), [db, me.id, partnerId, year])
  const candle = useMemo(
    () => yearCandles(togetherTimes(live(db.sessions), me.id, partnerId), thisYear).find((one) => one.year === year),
    [db.sessions, me.id, partnerId, thisYear, year],
  )
  const sheets = letter ? sheetsOf({ letter, sky, candle, others, db, me, partner, open: year === thisYear, tonight }) : []
  const last = Math.max(0, sheets.length - 1)
  const leaf = useLeaf({
    at: Math.max(0, sheets.findIndex(({ id }) => id === at)),
    max: last,
    stride: 260,
    fast: false,
    onSettle: (to) => sheets[to] && setAt(sheets[to].id),
  })
  if (!letter) return <Navigate to="/estanteria" replace />

  const under = Math.min(last, Math.floor(leaf.t))
  const turned = leaf.t - under
  const near = Math.min(last, Math.round(leaf.t))
  return (
    <main className="letter fade">
      <header>
        <button className="icon-btn" aria-label="Volver" onClick={back}>
          <Back />
        </button>
        <p className="quiet">La carta de {year}</p>
        <span className="w-11" aria-hidden />
      </header>
      {/* Pictures and links would otherwise be dragged away by a mouse. */}
      <div className="letter-sheets" {...leaf.handlers} onDragStart={(event) => event.preventDefault()}>
        {near < last - 1 && <span className="letter-sheet letter-sheet--under-two" aria-hidden />}
        {near < last && <span className="letter-sheet letter-sheet--under" aria-hidden />}
        {/* The one underneath first. Each keeps its own element while it is moved: the finger is on it. */}
        {(turned > 0 ? [under + 1, under] : [under]).map((index) => (
          <SheetPaper
            key={sheets[index].id}
            sheet={sheets[index]}
            away={index === under ? turned : 0}
          />
        ))}
      </div>
      <footer>
        <button type="button" className="icon-btn" aria-label="Hoja anterior" disabled={near === 0} onClick={() => leaf.go(near - 1)}>
          <Back size={20} />
        </button>
        <p aria-live="polite">
          {near + 1} de {sheets.length}
          <span className="sr-only">: {sheets[near].name}</span>
        </p>
        <button type="button" className="icon-btn" aria-label="Hoja siguiente" disabled={near === last} onClick={() => leaf.go(near + 1)}>
          <Back size={20} className="rotate-180" />
        </button>
      </footer>
    </main>
  )
}

/** A sheet of the letter, as far away as the finger has taken it. What doesn't fit is read up and down. */
function SheetPaper({ sheet, away }: { sheet: Sheet; away: number }) {
  const scroll = useKeptScroll(`carta ${sheet.id}`)
  return (
    <article className="letter-sheet" aria-label={sheet.name} style={away > 0 ? { transform: `translateX(${-112 * away}%) rotate(${-7 * away}deg)`, zIndex: 2 } : undefined}>
      <div className="letter-sheet-in" {...scroll}>{sheet.body}</div>
    </article>
  )
}

interface Told {
  letter: Letter
  sky: Sky
  candle?: YearCandle
  /** The years of the other letters. */
  others: number[]
  db: Db
  me: Profile
  partner: Profile | null
  /** Its year is not over. */
  open: boolean
  tonight: string
}

/** One sheet for each thing there is to tell: what there isn't takes up no sheet. */
function sheetsOf({ letter, sky, candle, others, db, me, partner, open, tonight }: Told): Sheet[] {
  const { year } = letter
  /** Said to both when you are two, to you when you read alone. */
  const say = (both: string, alone: string) => (partner ? both : alone)
  const strong = (text: string) => <strong className="font-semibold">{text}</strong>
  const who = (slip: Slip) => (slip.user_id === me.id ? 'Tú' : (partner?.name ?? 'Tu pareja'))
  const page = (slip: Slip) => `/hojear/${slip.book_id}?en=${slip.id}`
  const sheets: Sheet[] = []

  sheets.push({
    id: 'portada',
    name: 'Portada',
    body: (
      <div className="letter-front">
        <div className="flex items-end justify-center" aria-hidden>
          {partner && <Candle color={partner.color} lit size={58} lean={1} />}
          <Candle color={me.color} lit size={58} lean={partner ? -1 : 0} />
        </div>
        <p className="eyebrow">{open ? say('Vuestro año, hasta hoy', 'Tu año, hasta hoy') : say('Vuestro año entre páginas', 'Tu año entre páginas')}</p>
        <h1>{year}</h1>
        {letter.nights > 0 && (
          <p className="letter-say">
            {partner && letter.shared > 0 ? (
              <>
                {open ? 'Lleváis' : 'Fueron'} {strong(count(letter.shared, 'una noche', 'noches'))} leyendo los dos
                {letter.nights > letter.shared && <>, y {letter.nights} con alguna vela encendida</>}.
              </>
            ) : (
              <>
                {open ? say('Lleváis', 'Llevas') : 'Fueron'} {strong(count(letter.nights, 'una noche', 'noches'))} con {say('alguna vela encendida', 'tu vela encendida')}.
              </>
            )}
          </p>
        )}
        {letter.minutes > 0 && (
          <p className="quiet">
            {[fmtMinutes(letter.minutes) + ' de lectura', letter.place && `casi siempre ${letter.place}`, letter.month != null && `sobre todo en ${monthName(letter.month)}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
    ),
  })

  if (sky.stars.length > 0) {
    sheets.push({
      id: 'cielo',
      name: 'El cielo',
      body: (
        <>
          <p className="letter-say">
            Cada noche{partner && ' leyendo los dos'}, una estrella.
            {sky.figures.length > 0 && <> {sky.figures.length === 1 ? 'Un libro ya tiene' : `${sky.figures.length} libros ya tienen`} su dibujo.</>}
          </p>
          <Link to={`/cielo?anyo=${year}`} className="letter-window pressable" aria-label={`Abrir el cielo de ${year}: ${count(sky.stars.length, 'una estrella', 'estrellas')}`}>
            <YearSky sky={sky} night={open ? tonight : `${year}-12-31`} south={(me.city?.lat ?? 1) < 0} />
          </Link>
        </>
      ),
    })
  }

  if (partner && candle && candle.veins.length > 0) {
    const veins = candle.veins.length
    sheets.push({
      id: 'vela',
      name: 'La vela de los dos',
      body: (
        <div className="letter-wax">
          <p className="letter-say">
            {veins === 1 ? <>{strong('Un rato')} con las dos velas encendidas a la vez ha hecho esta.</> : <>{strong(`${veins} ratos`)} con las dos velas encendidas a la vez han hecho esta.</>}
          </p>
          <Link to={`/vela/${year}`} className="pressable" aria-label={`Ver de cerca la vela de ${year}`}>
            <SharedCandle veins={candle.veins} waxes={waxesOf(me, partner)} done={candle.done} room={heightOf(veins, { done: candle.done })} size={230} />
          </Link>
          {open && <p className="quiet">Sigue creciendo hasta fin de año.</p>}
        </div>
      ),
    })
  }

  if (letter.books.length > 0) {
    const five = (view: BookView, whose: 'mine' | 'theirs') => finishedReadings(view, whose).some((r) => r.rating === 5 && r.finished_on!.startsWith(`${year}-`))
    const rest = letter.books.filter((view) => !letter.favourites.includes(view))
    sheets.push({
      id: 'libros',
      name: 'Los libros',
      body: (
        <>
          <p className="letter-say">
            {say('Cerrasteis', 'Cerraste')} {strong(count(letter.books.length, 'un libro', 'libros'))}
            {letter.together.length > 0 && letter.together.length < letter.books.length && <>; {count(letter.together.length, 'uno lo leísteis', 'los leísteis')} los dos</>}
            {letter.together.length > 0 && letter.together.length === letter.books.length && letter.books.length > 1 && <>, todos leídos por los dos</>}.
          </p>
          {letter.favourites.length > 0 && (
            <>
              <h2 className="eyebrow">Con cinco estrellas</h2>
              <ul className="letter-covers">
                {letter.favourites.map((view) => (
                  <li key={view.book.id}>
                    <Link to={`/libro/${view.book.id}`} className="pressable" aria-label={`${view.book.title}, cinco estrellas`}>
                      <Cover book={view.book} width={84} />
                      <span className="flex items-center gap-1" aria-hidden>
                        {partner && five(view, 'theirs') && <Wax who="you" size={10} />}
                        {partner && five(view, 'mine') && <Wax who="me" size={10} />}
                        <span className="text-[13px] tracking-wider text-flame-ink">★★★★★</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {rest.length > 0 && (
            <>
              {letter.favourites.length > 0 && <h2 className="eyebrow">Y también</h2>}
              <ul className="letter-covers letter-covers--small">
                {rest.map((view) => (
                  <li key={view.book.id}>
                    <Link to={`/libro/${view.book.id}`} className="pressable" aria-label={view.book.title}>
                      <Cover book={view.book} width={60} />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ),
    })
  }

  if (letter.things.length > 0) {
    sheets.push({
      id: 'cosas',
      name: say('Lo que os dejasteis', 'Lo que dejaste'),
      body: (
        <>
          <p className="letter-say">
            {partner ? (
              <>Entre las páginas {letter.things.length === 1 ? <>encontrasteis {strong('una cosa')}</> : <>encontrasteis {strong(`${letter.things.length} cosas`)}</>}.</>
            ) : (
              <>Dejaste {strong(count(letter.things.length, 'una cosa', 'cosas'))} entre páginas.</>
            )}
          </p>
          <ul className="collage letter-collage">
            {letter.things.map((slip) => (
              <li key={slip.id}>
                <Link
                  to={page(slip)}
                  className="pressable"
                  aria-label={`${thingName(slip.thing)}${slip.body ? `, «${slip.body}»` : ''}. ${who(slip)}, en ${db.books[slip.book_id]?.title}. Ver su página`}
                >
                  <Keepsake thing={slip.thing!} words={slip.body ?? ''} picture={db.photos[slip.id]?.data} scale={slip.thing!.type === 'entrada' ? 0.66 : 0.72} />
                  <span className="collage-place">
                    {slip.loved && <Heart size={12} filled className="mr-1 inline text-[#b8354f]" />}
                    {db.books[slip.book_id]?.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ),
    })
  }

  if (letter.notes > 0) {
    sheets.push({
      id: 'notas',
      name: 'Las notas',
      body: (
        <>
          <p className="letter-say">
            {say('Os dejasteis', 'Dejaste')} {strong(count(letter.notes, 'una nota', 'notas'))} entre páginas
            {letter.loved.length > 0 ? `. ${letter.loved.length === 1 ? 'Esta llegó' : 'Estas llegaron'}:` : '.'}
          </p>
          {letter.loved.length > 0 && (
            <ul className="flex flex-col gap-3.5">
              {letter.loved.map((slip) => (
                <li key={slip.id}>
                  <Link to={page(slip)} className="letter-note pressable" style={{ '--wax': slip.user_id === me.id ? 'var(--me)' : 'var(--you)' } as CSSProperties}>
                    <span className={slip.kind === 'cita' ? 'italic' : ''}>{slip.body}</span>
                    <small>
                      <Heart size={13} filled className="flex-none text-[#b8354f]" />
                      <span className="min-w-0 flex-1 truncate">
                        {who(slip)}, en <em>{db.books[slip.book_id]?.title}</em>
                      </span>
                      <u>{slipPlace(slip, undefined) || 'Ver'}</u>
                    </small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    })
  }

  sheets.push({
    id: 'final',
    name: 'Final',
    body: (
      <div className="letter-front">
        <p className="letter-say italic">{open ? 'La carta sigue escribiéndose.' : say('Esto fue lo vuestro. No es de nadie más.', 'Esto fue lo tuyo. No es de nadie más.')}</p>
        {open && <p className="quiet">Se cerrará con el año.</p>}
        {others.length > 0 && (
          <nav aria-label="Otros años" className="flex flex-wrap justify-center gap-2">
            {others.map((y) => (
              <Link key={y} to={`/carta/${y}`} replace className="chip">
                {y}
              </Link>
            ))}
          </nav>
        )}
      </div>
    ),
  })
  return sheets
}

/** Where its stars have already come out: coming back to the same letter, they are all there. */
const risen = new Set<string>()
const RISE_S = 5

/** The sky of the year, lit night by night. A book's figure is drawn after its last night. */
function YearSky({ sky: { stars, figures }, night, south }: { sky: Sky; night: string; south: boolean }) {
  const { key } = useLocation()
  const [rises] = useState(() => !risen.has(key))
  useEffect(() => {
    const timer = setTimeout(() => risen.add(key), (RISE_S + 1) * 1000)
    return () => clearTimeout(timer)
  }, [key])
  const born = (i: number) => (rises ? { className: 'letter-star', style: { animationDelay: `${(0.4 + (i / Math.max(1, stars.length)) * RISE_S).toFixed(2)}s` } } : {})
  return (
    <svg viewBox={`0 0 ${SKY_W} ${SKY_H}`} aria-hidden>
      <Moon at={eveningOf(night)} x={MOON.x} y={MOON.y} r={MOON.r} color="#e3d29a" dark="#1b3227" south={south} />
      {figures.map((figure) => (
        <path
          key={figure.book}
          d={figure.lines.map(([a, b]) => `M${stars[a].x} ${stars[a].y}L${stars[b].x} ${stars[b].y}`).join('')}
          fill="none"
          stroke="#e3d29a"
          strokeOpacity=".5"
          strokeWidth=".9"
          {...born(Math.max(...figure.lines.flat()) + 1)}
        />
      ))}
      {stars.map((star, i) => (
        <g key={star.day} {...born(i)}>
          {star.book ? <Spark x={star.x} y={star.y} r={4.2 + star.size * 2.4} color="#f4e3a9" /> : <circle cx={star.x} cy={star.y} r={1 + star.size} fill="#d9d4ae" />}
        </g>
      ))}
      {figures.map((figure) => {
        const name = skyLabel(figure.title, figure.x)
        const { className = '', style } = born(Math.max(...figure.lines.flat()) + 1)
        return (
          <text key={figure.book} x={name.x} y={figure.y} textAnchor="middle" className={`sky-figure ${className}`} style={style} fill="#c9c69f">
            {name.text}
          </text>
        )
      })}
    </svg>
  )
}
