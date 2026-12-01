import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { monthName } from '../../../src/lib/letter'
import { fmtPosition, heldBy, isNext, matchesText, pile as ordered, type BookView, type Whose } from '../../../src/lib/model'
import { eveningOf, MOON, SKY_H, SKY_W } from '../../../src/lib/sky'
import { fmtDay, fmtMinutes, parseDay } from '../../../src/lib/time'
import type { Book, Slip } from '../../../src/lib/types'
import { Cover, Lying } from '../../../src/ui/Book'
import { Candle } from '../../../src/ui/Candle'
import { Back, BookOpen, Close, Covers, Flame, Heart, Lock, Paper, Pause, Search, Spines } from '../../../src/ui/icons'
import { Keepsake } from '../../../src/ui/Keepsake'
import { PrintedPage } from '../../../src/ui/PrintedPage'
import { heightOf, SharedCandle, waxesOf } from '../../../src/ui/SharedCandle'
import { Plank, Shelf, type ShelfItem } from '../../../src/ui/Shelf'
import { SlipPaper } from '../../../src/ui/SlipPaper'
import { useLeaf } from '../../../src/ui/useLeaf'
import { Moon, Spark } from '../../../src/ui/WindowScene'
import { Wax } from '../../../src/ui/Who'
import { SAMPLE_PHOTO } from '../ideas-2/drawings'
import { PendingBooks } from './before'
import { ADA, ADA_PROFILE, asViews, CANTO, FROM, PILE, THEN, TODAY, YO, yearOf, type Year } from './data'

export interface Demo {
  // La carta
  full: boolean
  stars: number
  part: string
  /** Goes up each time a part is asked for, even the same one. */
  jump: number
  /** The note or thing whose page is open. */
  page: string | null
  // Releer
  step: 'leyendo' | 'adios' | 'hojas' | 'libro'
  to: number
  stop: number
  writing: boolean
  /** What has been written next to the old ones. */
  again: Record<string, string>
  peeked: string[]
  // Por leer
  now: boolean
  count: number
  view: 'lomos' | 'portadas' | null
  whose: Whose
  text: string
  out: string | null
  next: Record<'yo' | 'ada', string | null>
  started: string[]
  joined: string[]
  /** How tall the waiting books are, in px. */
  height: number
  /** Said at the bottom for a moment. */
  said: string
}
export const NEXT = { yo: PILE[6].book.id, ada: PILE[12].book.id }
export const START: Demo = {
  full: true, stars: 4, part: 'portada', jump: 0, page: null,
  step: 'leyendo', to: 96, stop: 0, writing: false, again: {}, peeked: [],
  now: false, count: 30, view: null, whose: 'todos', text: '', out: null, next: NEXT, started: [], joined: [], height: 0,
  said: '',
}
export interface ScreenProps {
  demo: Demo
  set: (changes: Partial<Demo>) => void
  pick: Record<string, string>
}

const color = (slip: Slip) => (slip.user_id === 'yo' ? 'var(--me)' : 'var(--you)')
const dayOf = (slip: Slip) => fmtDay(slip.created_at.slice(0, 10), TODAY)
const some = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

function Said({ demo, set }: Pick<ScreenProps, 'demo' | 'set'>) {
  useEffect(() => {
    if (!demo.said) return
    const timer = setTimeout(() => set({ said: '' }), 2600)
    return () => clearTimeout(timer)
  }, [demo.said, set])
  return <p className="g4-said" role="status" data-on={!!demo.said}>{demo.said}</p>
}

function Nav({ at }: { at: 'estanteria' | null }) {
  const item = (label: string, icon: ReactNode, on = false) => (
    <span className="app-nav-item" aria-current={on ? 'page' : undefined}><span className="app-nav-icon">{icon}</span><span>{label}</span></span>
  )
  return (
    <div className="app-nav" aria-hidden>
      <div className="app-nav-inner">
        {item('Velas', <Flame size={22} />)}
        {item('Mesita', <BookOpen size={22} />)}
        {item('Estantería', <Spines size={22} />, at === 'estanteria')}
        {item('Notas', <Paper size={22} />)}
        {item('Tú', <span className="app-nav-avatar" style={{ background: 'var(--me)' }}>L</span>)}
      </div>
    </div>
  )
}

/** What was left on a page, and whose it is. */
function Left({ slip, above, below }: { slip: Slip; /** Its date, when it is not said with whose it is. */ above?: ReactNode; below?: ReactNode }) {
  return (
    <div className="leafing-left">
      {above}
      {slip.thing ? (
        <Keepsake thing={slip.thing} words={slip.body ?? ''} picture={SAMPLE_PHOTO} scale={0.84} />
      ) : (
        <div className="leafing-note" style={{ '--wax': color(slip) } as CSSProperties}>{slip.body}</div>
      )}
      <div className="leafing-sign">
        <i style={{ background: color(slip) }} />
        <span>
          {slip.user_id === 'yo' ? 'Tú' : ADA}{!above && `, el ${dayOf(slip)}`}
          {slip.loved && <Heart size={14} filled className="ml-1.5 inline -translate-y-px text-[#b8354f]" />}
        </span>
      </div>
      {below}
    </div>
  )
}

/* ── 1 · La carta del año ── */

interface Part {
  id: string
  /** What its sheet is called, for whoever can't see it. */
  name: string
  body: ReactNode
}

function YearSky({ year, rises }: { year: Year; rises: boolean }) {
  const { stars, figures } = year.sky
  // The whole year in a few seconds, each night at its time; a figure is joined once its last night is lit.
  const when = (i: number) => (rises ? { animationDelay: `${0.5 + (i / Math.max(1, stars.length)) * 5}s` } : undefined)
  const rising = rises ? 'g4-rise' : undefined
  return (
    <svg className="g4-sky" viewBox={`0 0 ${SKY_W} ${SKY_H}`} role="img" aria-label={`${stars.length} estrellas, una por cada noche leyendo los dos`}>
      <Moon at={eveningOf(TODAY)} x={MOON.x} y={MOON.y} r={MOON.r} color="#e3d29a" dark="#1b3227" />
      {figures.map((figure) => {
        const last = Math.max(...figure.lines.flat())
        return (
          <g key={figure.book} className={rising} style={when(last + 1)}>
            <path d={figure.lines.map(([a, b]) => `M${stars[a].x} ${stars[a].y}L${stars[b].x} ${stars[b].y}`).join('')} fill="none" stroke="#e3d29a" strokeOpacity=".5" strokeWidth=".9" />
            <text x={Math.max(92, Math.min(SKY_W - 92, figure.x))} y={figure.y} textAnchor="middle" className="sky-figure" fill="#c9c69f">{figure.title}</text>
          </g>
        )
      })}
      {stars.map((star, i) => (
        <g key={star.day} className={rising} style={when(i)}>
          {star.book ? <Spark x={star.x} y={star.y} r={4.2 + star.size * 2.4} color="#f4e3a9" /> : <circle cx={star.x} cy={star.y} r={1 + star.size} fill="#d9d4ae" />}
        </g>
      ))}
    </svg>
  )
}

function parts(year: Year, { set, pick }: Pick<ScreenProps, 'set' | 'pick'>): Part[] {
  const { letter, sky, candle, things, books } = year
  const go = (name: string) => set({ said: `En la app se abriría ${name}.` })
  const five = letter.favourites
  const rest = letter.books.filter((view) => !five.includes(view))
  const shown = pick.cosas === 'todas' ? things : things.filter((slip) => slip.loved)
  const out: Part[] = [
    {
      id: 'portada', name: 'Portada', body: (
        <div className="g4-front">
          <div className="flex items-end justify-center" aria-hidden><Candle color="salvia" lit size={58} lean={1} /><Candle color="miel" lit size={58} lean={-1} /></div>
          <p className="eyebrow">Vuestro año, hasta hoy</p>
          <h3>2026</h3>
          <p className="g4-say">Lleváis <strong>{some(letter.shared, 'una noche', 'noches')}</strong> leyendo los dos{letter.nights > letter.shared && <>, y {letter.nights} con alguna vela encendida</>}.</p>
          <p className="quiet">
            {[`${fmtMinutes(letter.minutes)} de lectura`, letter.place && `casi siempre ${letter.place}`, letter.month != null && `sobre todo en ${monthName(letter.month)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    {
      id: 'cielo', name: 'El cielo', body: (
        <>
          <p className="g4-say">Cada noche, una estrella{sky.figures.length > 0 && <>. Y {some(sky.figures.length, 'un libro ya tiene su dibujo', 'libros ya tienen su dibujo')}</>}.</p>
          <button type="button" className="g4-window" aria-label="Abrir el cielo de 2026" onClick={() => go('«El cielo»')}><YearSky year={year} rises={pick.cielo === 'enciende'} /></button>
        </>
      ),
    },
  ]
  if (candle.veins.length > 0) {
    out.push({
      id: 'vela', name: 'La vela', body: (
        <div className="g4-wax">
          <p className="g4-say"><strong>{some(candle.veins.length, 'Un rato', 'ratos')}</strong> con las dos velas encendidas a la vez han hecho esta.</p>
          <button type="button" aria-label="Ver la vela de 2026" onClick={() => go('la vela de 2026')}>
            <SharedCandle veins={candle.veins} waxes={waxesOf(YO, ADA_PROFILE)} room={heightOf(candle.veins.length)} size={230} />
          </button>
          <p className="quiet">Sigue creciendo hasta fin de año.</p>
        </div>
      ),
    })
  }
  if (letter.books.length > 0) {
    out.push({
      id: 'libros', name: 'Los libros', body: (
        <>
          <p className="g4-say">
            Cerrasteis <strong>{some(letter.books.length, 'un libro', 'libros')}</strong>
            {letter.together.length > 0 && letter.together.length < letter.books.length && <>; {some(letter.together.length, 'uno lo leísteis', 'los leísteis')} los dos</>}.
          </p>
          {five.length > 0 && (
            <>
              <h4 className="eyebrow">Con cinco estrellas</h4>
              <ul className="g4-covers">
                {five.map((view) => (
                  <li key={view.book.id}>
                    <Cover book={view.book} width={84} />
                    <span className="flex items-center gap-1">
                      {view.theirs?.rating === 5 && <Wax who="you" size={10} />}{view.mine?.rating === 5 && <Wax who="me" size={10} />}
                      <span className="text-[13px] tracking-wider text-flame-ink" aria-hidden>★★★★★</span>
                    </span>
                    <span className="sr-only">{view.book.title}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {rest.length > 0 && (
            <>
              {five.length > 0 && <h4 className="eyebrow">Y también</h4>}
              <ul className="g4-covers g4-covers--small">{rest.map((view) => <li key={view.book.id}><Cover book={view.book} width={60} /><span className="sr-only">{view.book.title}</span></li>)}</ul>
            </>
          )}
        </>
      ),
    })
  }
  if (shown.length > 0) {
    out.push({
      id: 'cosas', name: 'Lo que os dejasteis', body: (
        <>
          <p className="g4-say">
            Os dejasteis <strong>{some(things.length, 'una cosa', 'cosas')}</strong> entre páginas{shown.length < things.length ? `. ${shown.length === 1 ? 'Esta llegó' : 'Estas llegaron'}:` : '.'}
          </p>
          <ul className="collage g4-collage">
            {shown.map((slip) => (
              <li key={slip.id}>
                <button type="button" className="pressable" onClick={() => set({ page: slip.id })}>
                  <Keepsake thing={slip.thing!} words={slip.body ?? ''} picture={SAMPLE_PHOTO} scale={slip.thing!.type === 'entrada' ? 0.66 : 0.72} />
                  <span className="collage-place">{slip.loved && <Heart size={12} filled className="mr-1 inline text-[#b8354f]" />}{books[slip.book_id].title}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ),
    })
  }
  if (letter.notes > 0) {
    out.push({
      id: 'notas', name: 'Las notas', body: (
        <>
          <p className="g4-say">Y <strong>{some(letter.notes, 'una nota', 'notas')}</strong>{letter.loved.length > 0 ? `. ${letter.loved.length === 1 ? 'Esta llegó' : 'Estas llegaron'}:` : '.'}</p>
          <ul className="flex flex-col gap-3.5">
            {letter.loved.map((slip) => (
              <li key={slip.id}>
                <button type="button" className="g4-letter-note pressable" style={{ '--wax': color(slip) } as CSSProperties} onClick={() => set({ page: slip.id })}>
                  {slip.body}
                  <span><Heart size={13} filled className="flex-none text-[#b8354f]" /><span className="min-w-0 flex-1 truncate">{slip.user_id === 'yo' ? 'Tú' : ADA}, en <em>{books[slip.book_id].title}</em></span><u>p. {slip.page}</u></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ),
    })
  }
  out.push({
    id: 'final', name: 'Final', body: (
      <div className="g4-front">
        <p className="g4-say"><em>La carta sigue escribiéndose.</em></p>
        <p className="quiet">El 1 de enero quedará cerrada, en la balda de 2026.</p>
        <div className="flex justify-center gap-2">{[2025, 2024].map((other) => <button key={other} type="button" className="chip" onClick={() => go(`la carta de ${other}`)}>{other}</button>)}</div>
      </div>
    ),
  })
  return out
}

/** «2026», «El cielo»…: the sheets there are, for the buttons beside the phone. */
export function partsOf(demo: Demo, pick: Record<string, string>): Array<[string, string]> {
  return parts(yearOf(demo.full, demo.stars), { set: () => {}, pick }).map(({ id, name }) => [id, name])
}

export function LetterScreen({ demo, set, pick }: ScreenProps) {
  const year = useMemo(() => yearOf(demo.full, demo.stars), [demo.full, demo.stars])
  const sheets = parts(year, { set, pick })
  const at = Math.max(0, sheets.findIndex(({ id }) => id === demo.part))
  const last = sheets.length - 1
  const leaf = useLeaf({ at, max: last, stride: 270, fast: false, onSettle: (to) => set({ part: sheets[to].id }) })
  const scroll = useRef<HTMLDivElement>(null)
  const whole = pick.lectura === 'tiron'
  useEffect(() => {
    const box = scroll.current
    const section = box?.querySelector<HTMLElement>(`[data-part="${demo.part}"]`)
    if (whole && box && section && demo.jump) box.scrollTop = section.offsetTop - 16
  }, [whole, demo.part, demo.jump])

  const open = demo.page ? [...year.things, ...year.letter.loved].find(({ id }) => id === demo.page) : undefined
  if (open) {
    const of = year.books[open.book_id]
    return (
      <>
        <div className="gb-screen g4-page leafing">
          <header>
            <button type="button" className="icon-btn" aria-label="Volver a la carta" onClick={() => set({ page: null })}><Back /></button>
            <h3>{of.title}</h3>
            <span className="w-11" aria-hidden />
          </header>
          <div className="leafing-book g4-still" style={{ '--rest': 0.6 } as CSSProperties}>
            <span className="leafing-block" aria-hidden />
            <div className="leafing-leaf fade">
              <article className="leafing-page">
                <PrintedPage seed={`${of.id}${open.page}`} count={26} />
                <div className="leafing-page-in"><Left slip={open} /></div>
                <span className="leafing-number">{open.page}</span>
              </article>
            </div>
          </div>
          <footer><p>Página {open.page}<small>En la app podrías seguir hojeando desde aquí</small></p></footer>
        </div>
      </>
    )
  }
  if (whole) {
    return (
      <>
        <div ref={scroll} className="gb-screen g4-whole">
          <span className="icon-btn -ml-2" aria-hidden><Back /></span>
          {sheets.map(({ id, body }) => <section key={id} data-part={id}>{body}</section>)}
        </div>
        <Said demo={demo} set={set} />
      </>
    )
  }
  const under = Math.floor(leaf.t)
  const turned = leaf.t - under
  const near = Math.round(leaf.t)
  return (
    <>
      <div className="gb-screen g4-letter">
        <header><span className="icon-btn" aria-hidden><Back /></span><p className="quiet">La carta de 2026</p><span className="w-11" /></header>
        <div className="g4-stack" {...leaf.handlers}>
          {near < last - 1 && <span className="g4-sheet g4-sheet--last" aria-hidden />}
          {near < last && <span className="g4-sheet g4-sheet--next" aria-hidden />}
          {(turned > 0 ? [under + 1, under] : [under]).map((index) => (
            <article
              key={sheets[index].id}
              className="g4-sheet"
              aria-label={sheets[index].name}
              style={index === under && turned > 0 ? { transform: `translateX(${-112 * turned}%) rotate(${-7 * turned}deg)`, zIndex: 2 } : undefined}
            >
              <div className="g4-sheet-in">{sheets[index].body}</div>
            </article>
          ))}
        </div>
        <footer>
          <button type="button" className="icon-btn" aria-label="Hoja anterior" disabled={near === 0} onClick={() => leaf.go(near - 1)}><Back size={20} /></button>
          <p aria-live="polite">{near + 1} de {last + 1}</p>
          <button type="button" className="icon-btn" aria-label="Hoja siguiente" disabled={near === last} onClick={() => leaf.go(near + 1)}><Back size={20} className="rotate-180" /></button>
        </footer>
      </div>
      <Said demo={demo} set={set} />
    </>
  )
}

/* ── 2 · Releer y encontrarte con lo de entonces ── */

/** What comes back tonight: what was left the first time in the pages just read. */
export function backTonight(demo: Demo, pick: Record<string, string>): Slip[] {
  return THEN.filter((slip) => slip.page! > FROM && slip.page! <= demo.to && (pick.quien !== 'mio' || slip.user_id === 'yo'))
}

const stamp = (slip: Slip) => {
  const day = parseDay(slip.created_at.slice(0, 10))
  return `${day.getDate()} ${monthName(day.getMonth()).slice(0, 3)} ${day.getFullYear()}`
}

export function RereadScreen({ demo, set, pick }: ScreenProps) {
  const found = backTonight(demo, pick)
  const last = found.length - 1
  const at = Math.max(0, Math.min(demo.stop, last))
  const [text, setText] = useState('')
  const leaf = useLeaf({ at, max: Math.max(0, last), stride: 220, fast: false, onSettle: (stop) => set({ stop }) })
  const none = found.length === 0
  useEffect(() => {
    if (demo.step !== 'adios') return
    const timer = setTimeout(() => set({ step: none ? 'libro' : 'hojas', stop: 0 }), 2600)
    return () => clearTimeout(timer)
  }, [demo.step, none, set])

  if (demo.step === 'leyendo' || demo.step === 'adios') {
    const out = demo.step === 'adios'
    return (
      <div className="night gb-screen g3-evening">
        <span className="icon-btn self-start" aria-hidden style={{ opacity: out ? 0 : 1 }}><Back /></span>
        <div className="g3-evening-in">
          <Candle color="miel" lit={!out} wax={0.62} size={150} smoke={out} />
          {out ? (
            <div role="status" className="fade">
              <h3 className="display mt-4">Buenas noches</h3>
              <p className="quiet mt-2 text-[19px]">{some(demo.to - FROM, 'una página', 'páginas')} · 42 min</p>
            </div>
          ) : (
            <>
              <h3 className="mt-4 text-[26px] leading-tight italic">{CANTO.title}</h3>
              <p className="quiet text-[17px]">Página {FROM} de {CANTO.pages} · leyendo 42 min</p>
              <p className="text-[17px] text-flame-ink">Es tu segunda vez con este libro.</p>
            </>
          )}
        </div>
        <footer style={{ visibility: out ? 'hidden' : undefined }}>
          <div className="flex gap-2">
            <span className="btn btn-soft" aria-hidden><Pause size={20} /> Pausar</span>
            <button type="button" className="btn btn-primary flex-1" onClick={() => set({ step: 'adios' })}>Apagar en la {demo.to}</button>
          </div>
        </footer>
      </div>
    )
  }

  if (demo.step === 'libro') {
    const here = THEN.findIndex((slip) => slip.page! > demo.to)
    const marker = (
      <li key="aqui" className="flex items-center gap-3 py-1 text-[13.5px] font-semibold tracking-[0.14em] uppercase">
        <span className="h-px flex-1 bg-rule" /><Wax who="me" /><span className="quiet">Tú, p. {demo.to}</span><span className="h-px flex-1 bg-rule" />
      </li>
    )
    return (
      <>
        <div className="gb-screen">
          <header className="flex items-center gap-4">
            <Cover book={CANTO} width={72} />
            <div className="min-w-0">
              <h3 className="text-[22px] leading-tight">{CANTO.title}</h3>
              <p className="quiet mt-1 text-[16px]">Vas por la página {demo.to} · tu segunda vez</p>
              <p className="quiet text-[15px]">Lo terminaste el 22 de febrero de 2024</p>
            </div>
          </header>
          <h4 className="eyebrow mt-8 mb-3">Entre páginas</h4>
          <ul className="flex flex-col gap-2.5">
            {THEN.flatMap((slip, i) => {
              const own = slip.user_id === 'yo'
              const ahead = here !== -1 && i >= here
              const closed = ahead && pick.antes !== 'vista' && (own || pick.quien !== 'mio') && !demo.peeked.includes(slip.id)
              const place = fmtPosition({ unit: 'paginas', position: slip.page! })
              return [
                i === here && marker,
                <li key={slip.id}>
                  {closed ? (
                    <div className="note note-closed flex items-center gap-3">
                      <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: color(slip) }} />
                      <Lock size={18} className="flex-none opacity-50" />
                      <p className="min-w-0 flex-1 text-[16px] leading-snug">
                        {own ? 'Tú' : ADA}, en 2024 · {place}
                        <span className="block opacity-70">Volverá cuando llegues.</span>
                      </p>
                      <button type="button" className="-my-2 min-h-11 px-1 text-[15px] underline underline-offset-4" onClick={() => set({ peeked: [...demo.peeked, slip.id] })}>Verla ya</button>
                    </div>
                  ) : slip.thing ? (
                    <div className="note flex items-center gap-4">
                      <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: color(slip) }} />
                      <Keepsake thing={slip.thing} words={slip.body ?? ''} scale={0.5} />
                      <p className="text-[16px]">{own ? 'Tú' : ADA} · {place}<span className="quiet block text-[15px]">el {dayOf(slip)}</span></p>
                    </div>
                  ) : (
                    <SlipPaper slip={slip} mine={own} author={own ? 'Tú' : ADA} other={ADA} color={color(slip)} place={place} />
                  )}
                  {demo.again[slip.id] && (
                    <div className="mt-2.5"><SlipPaper slip={{ ...slip, id: `${slip.id}-hoy`, user_id: 'yo', kind: 'nota', thing: null, body: demo.again[slip.id], seen_at: null, loved: false }} mine author="Tú, hoy" other={ADA} color="var(--me)" place={place} /></div>
                  )}
                </li>,
              ]
            })}
            {here === -1 && marker}
          </ul>
        </div>
        <Nav at={null} />
      </>
    )
  }

  if (none) {
    return (
      <div className="night gb-screen g3-said">
        <p className="text-[22px]">Esta noche no vuelve nada.</p>
        <p className="quiet">En la app no se vería esta pantalla: irías directamente a «Velas». Prueba a leer más páginas.</p>
      </div>
    )
  }
  const under = Math.floor(leaf.t)
  const turned = leaf.t - under
  const near = Math.min(last, Math.round(leaf.t))
  const one = found[near]
  return (
    <>
      <div className="night gb-screen leafing g4-back">
        <div className="text-center">
          <p className="eyebrow">Entre las páginas de esta noche</p>
          <h3 className="display">{found.length === 1 ? 'Algo de entonces' : 'Lo de entonces'}</h3>
        </div>
        <div className="leafing-book g4-still" {...(last > 0 ? leaf.handlers : {})} style={{ '--rest': last ? 1 - leaf.t / last : 0.5 } as CSSProperties}>
          <span className="leafing-block" aria-hidden />
          {(turned > 0 ? [under + 1, under] : [under]).map((index) => {
            const slip = found[index]
            return (
              <div key={slip.id} className="leafing-leaf" style={index === under && turned > 0 ? { transform: `rotateY(${-172 * turned}deg)`, zIndex: 2 } : undefined}>
                <article className="leafing-page" aria-label={`Página ${slip.page}`}>
                  <PrintedPage seed={`${CANTO.id}${slip.page}`} count={26} />
                  <div className="leafing-page-in">
                    <Left
                      slip={slip}
                      above={<span className="g4-stamp" aria-hidden>{stamp(slip)}</span>}
                      below={demo.again[slip.id] && (
                        <div className="g4-today fade">
                          <div className="leafing-note" style={{ '--wax': 'var(--me)' } as CSSProperties}>{demo.again[slip.id]}</div>
                          <div className="leafing-sign"><i style={{ background: 'var(--me)' }} /><span>Tú, hoy</span></div>
                        </div>
                      )}
                    />
                  </div>
                  <span className="leafing-number">{slip.page}</span>
                </article>
              </div>
            )
          })}
        </div>
        <footer>
          <div className="flex items-center justify-between">
            <button type="button" className="icon-btn" aria-label="Lo anterior" disabled={near === 0} onClick={() => leaf.go(near - 1)}><Back size={20} /></button>
            <p aria-live="polite">{one.user_id === 'yo' ? (one.thing ? 'Lo dejaste tú' : 'Lo escribiste tú') : one.thing ? `Te lo dejó ${ADA}` : `Te lo escribió ${ADA}`}<small>Página {one.page} · {near + 1} de {found.length}</small></p>
            <button type="button" className="icon-btn" aria-label="Lo siguiente" disabled={near === last} onClick={() => leaf.go(near + 1)}><Back size={20} className="rotate-180" /></button>
          </div>
          <div className="mt-2 flex gap-2">
            {pick.otra !== 'no' && !demo.again[one.id] && (
              <button type="button" className="btn btn-soft flex-1" onClick={() => { setText(''); set({ writing: true }) }}>Escribir al lado</button>
            )}
            <button type="button" className="btn btn-primary flex-1" onClick={() => set({ step: 'libro' })}>Seguir</button>
          </div>
        </footer>
      </div>
      {demo.writing && (
        <div className="night g4-panel fade" role="dialog" aria-label="Escribir al lado">
          <div className="flex items-center justify-between"><h4 className="title">Al lado, en la {one.page}</h4><button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => set({ writing: false })}><Close /></button></div>
          <div className="slip"><textarea id="al-lado" className="hand block min-h-[96px] w-full resize-none bg-transparent leading-[28px] outline-none placeholder:opacity-70" placeholder="Lo que piensas esta vez…" aria-label="Tu nota de hoy" maxLength={400} value={text} onChange={(event) => setText(event.currentTarget.value)} /></div>
          <p className="quiet text-[15px]">Es una nota más. En la app podrías dejarla a la vista u oculta, como siempre.</p>
          <button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={() => set({ writing: false, again: { ...demo.again, [one.id]: text.trim() } })}>Dejarla al lado</button>
        </div>
      )}
    </>
  )
}

/* ── 3 · «Por leer», en una balda ── */

const WHOSE: Array<[Whose, string, Array<'you' | 'me'>]> = [
  ['todos', 'Todos', []], ['dos', 'Los dos', ['you', 'me']], ['yo', 'Tú', ['me']], ['tu', ADA, ['you']],
]

export function PileScreen({ demo, set, pick }: ScreenProps) {
  const waiting = useMemo(
    () => PILE.slice(0, demo.count).filter(({ book }) => !demo.started.includes(book.id)).map((one) => (demo.joined.includes(one.book.id) ? { ...one, owner: 'dos' as const } : one)),
    [demo.count, demo.started, demo.joined],
  )
  const views = useMemo(() => ordered(asViews(waiting, demo.next)), [waiting, demo.next])
  const searching = demo.text.trim() !== ''
  const shown = views.filter((one) => heldBy(one, demo.whose, 'pendiente') && matchesText(one, demo.text))
  const look = demo.view ?? (pick.vista === 'portadas' ? 'portadas' : 'lomos')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = list.current
    if (!element) return
    const observer = new ResizeObserver(() => set({ height: Math.round(element.getBoundingClientRect().height) }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [set, demo.now])

  const nexts = shown.filter((one) => isNext(one.mine) || isNext(one.theirs))
  const others = shown.filter((one) => !nexts.includes(one))
  const both = others.filter((one) => one.mine && one.theirs)
  const mine = others.filter((one) => one.mine && !one.theirs)
  const theirs = others.filter((one) => !one.mine && one.theirs)
  const item = (one: BookView): ShelfItem => ({ book: one.book, ribbons: [...(one.theirs ? ['var(--you)'] : []), ...(one.mine ? ['var(--me)'] : [])] })
  const take = (book: Book) => set({ out: book.id, said: '' })
  const shelf = (books: BookView[]) => <Shelf items={books.map(item)} onOpen={take} view={look} />
  const group = (label: string, wax: Array<'you' | 'me'>, books: BookView[]) =>
    books.length > 0 && (
      <div>
        <h4 className="g4-group"><span className="shelf-dots">{wax.map((who) => <Wax key={who} who={who} size={10} />)}</span>{label}<small>{books.length}</small></h4>
        {shelf(books)}
      </div>
    )
  const whoseNext = (one: BookView) => (isNext(one.mine) && isNext(one.theirs) ? 'Vuestro siguiente' : isNext(one.mine) ? 'Tu siguiente' : `El siguiente de ${ADA}`)
  const out = views.find((one) => one.book.id === demo.out)

  return (
    <>
      <div className="room room--estanteria gb-screen">
        <div className="shelf-library">
          <div className="shelf-heading"><div><h3 className="g4-title">La <em>estantería</em></h3><p>Historias que se quedan.</p></div></div>
          <div className="shelf-owners no-scrollbar" role="group" aria-label="De quién">
            {WHOSE.map(([value, label, wax]) => (
              <button key={value} type="button" aria-pressed={demo.whose === value} onClick={() => set({ whose: value })}>
                {wax.length > 0 && <span className="shelf-dots">{wax.map((who) => <Wax key={who} who={who} size={9} />)}</span>}{label}
              </button>
            ))}
          </div>
          <label className="shelf-search mt-3 mb-5">
            <Search size={18} /><span className="sr-only">Buscar por título o autor</span>
            <input id="buscar-libro" type="search" placeholder="Título o autor" value={demo.text} onChange={(event) => set({ text: event.currentTarget.value })} />
          </label>
          <div ref={list}>
            {demo.now ? (
              <MemoryRouter><PendingBooks books={shown} partner={ADA_PROFILE} searching /></MemoryRouter>
            ) : (
              shown.length > 0 && (
                <section className="shelf-cabinet">
                  <div className="shelf-cabinet-heading">
                    <h4 className="shelf-year-heading"><span className="shelf-year"><span className="shelf-year-name">Por leer<span className="shelf-year-star" aria-hidden>✧</span></span><span className="shelf-year-count">{some(shown.length, 'un libro', 'libros')}</span></span></h4>
                    <div className="shelf-cabinet-controls">
                      <div className="shelf-views" role="group" aria-label="Cómo ver los libros">
                        <button type="button" aria-label="Ver los lomos" aria-pressed={look === 'lomos'} onClick={() => set({ view: 'lomos' })}><Spines size={20} /></button>
                        <button type="button" aria-label="Ver las portadas" aria-pressed={look === 'portadas'} onClick={() => set({ view: 'portadas' })}><Covers size={20} /></button>
                      </div>
                    </div>
                  </div>
                  <div className="shelf-collection g4-pile">
                    {nexts.length > 0 && (
                      <div className="shelf-bay">
                        {pick.siguiente === 'tumbados' ? (
                          <div className="g4-lying">
                            {nexts.map((one) => (
                              <div key={one.book.id}>
                                <small><Wax who={isNext(one.mine) ? 'me' : 'you'} size={9} />{whoseNext(one)}</small>
                                <Lying book={one.book} onClick={() => take(one.book)} />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="g4-nexts">
                            {nexts.map((one) => (
                              <button key={one.book.id} type="button" aria-label={`${whoseNext(one)}: ${one.book.title}`} onClick={() => take(one.book)}>
                                <small><Wax who={isNext(one.mine) ? 'me' : 'you'} size={9} />{whoseNext(one)}</small>
                                <Cover book={one.book} width={104} />
                              </button>
                            ))}
                          </div>
                        )}
                        <Plank />
                      </div>
                    )}
                    {pick.orden === 'seguido' ? (
                      others.length > 0 && shelf([...both, ...mine, ...theirs])
                    ) : (
                      <>
                        {group('Los dos', ['you', 'me'], both)}
                        {group('Tú', ['me'], mine)}
                        {group(ADA, ['you'], theirs)}
                      </>
                    )}
                  </div>
                </section>
              )
            )}
          </div>
          {shown.length === 0 && (
            <div className="shelf-empty">
              <Spines size={34} /><h4>{searching || demo.whose !== 'todos' ? 'No hay libros con estos filtros.' : 'No queda ninguno por leer.'}</h4>
              {(searching || demo.whose !== 'todos') && <button type="button" onClick={() => set({ text: '', whose: 'todos' })}>Ver todos los libros</button>}
            </div>
          )}
        </div>
      </div>
      <Nav at="estanteria" />
      {out && !demo.now && (
        <>
          <button type="button" className="g4-veil" aria-label="Devolverlo a la balda" onClick={() => set({ out: null })} />
          <div className="g4-panel g4-out fade" role="dialog" aria-label={out.book.title}>
            <button type="button" className="icon-btn g4-out-close" aria-label="Cerrar" onClick={() => set({ out: null })}><Close /></button>
            <Cover book={out.book} width={132} />
            <div>
              <h4 className="text-[23px] leading-tight">{out.book.title}</h4>
              <p className="quiet mt-1 text-[16px] italic">{out.book.author} · {out.book.pages} páginas</p>
            </div>
            <p className="flex items-center gap-2 text-[16px]">
              {out.theirs && <Wax who="you" />}{out.mine && <Wax who="me" />}
              {out.mine && out.theirs ? 'Queréis leerlo los dos' : out.mine ? 'En tu pila' : `En la pila de ${ADA}`}
              {(isNext(out.mine) || isNext(out.theirs)) && ` · ${whoseNext(out).toLowerCase().replace(ADA.toLowerCase(), ADA)}`}
            </p>
            <div className="flex w-full flex-col gap-2">
              {out.mine ? (
                <>
                  <button type="button" className="btn btn-primary" onClick={() => set({ started: [...demo.started, out.book.id], out: null, said: 'Está en la mesita' })}>Empezar a leerlo</button>
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => set({ next: { ...demo.next, yo: isNext(out.mine) ? null : out.book.id }, out: null, said: isNext(out.mine) ? 'Vuelve con los demás' : 'Será tu siguiente' })}
                  >
                    {isNext(out.mine) ? 'Ya no es mi siguiente' : 'Que sea mi siguiente'}
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => set({ joined: [...demo.joined, out.book.id], out: null, said: 'Ahora queréis leerlo los dos' })}>Yo también quiero leerlo</button>
              )}
              <button type="button" className="btn btn-text self-center" onClick={() => set({ said: 'En la app se abriría su ficha.' })}>Abrir el libro</button>
            </div>
          </div>
        </>
      )}
      <Said demo={demo} set={set} />
    </>
  )
}
