import { useState, type CSSProperties, type ReactNode } from 'react'
import { fmtDay, fmtMinutes } from '../../../src/lib/time'
import type { Book, Slip, Thing } from '../../../src/lib/types'
import { Cover } from '../../../src/ui/Book'
import { Candle } from '../../../src/ui/Candle'
import { Back, BookOpen, Close, Flame, Heart, Lock, Minus, Paper, Pause, Plus, Spines } from '../../../src/ui/icons'
import { Keepsake } from '../../../src/ui/Keepsake'
import { MinutesField } from '../../../src/ui/Minutes'
import { SlipPaper } from '../../../src/ui/SlipPaper'
import { Wax } from '../../../src/ui/Who'
import { chance, SAMPLE_PHOTO } from '../ideas-2/drawings'
import { Home } from '../ideas-2/screens'
import { useLeaf } from './leaf'

// Invented people, notes and nights: nothing here comes from the real library.
export const ADA = 'Ada'
const TODAY = '2026-12-01'

const book = (id: string, title: string, author: string, pages: number): Book => ({
  id, title, author, pages, cover_url: null, year: null, isbn: null, added_by: 'maqueta', created_at: '', updated_at: '', deleted_at: null,
})
const RAYUELA = book('maqueta-rayuela-7', 'Rayuela', 'Julio Cortázar', 600)
const CANTO = book('maqueta-canto-2', 'Canto yo y la montaña baila', 'Irene Solà', 192)
const PARAMO = book('maqueta-paramo-5', 'Pedro Páramo', 'Juan Rulfo', 132)
const BOOKS = [RAYUELA, CANTO, PARAMO]

/** Where the bookmark was before tonight. */
export const LEFT_AT = 142

export type Whose = 'todas' | 'suyas' | 'mias' | 'queridas'
export interface Demo {
  // El libro se abre casi por donde vas
  minutes: number
  /** Where it was moved to; null while it is still where it opened by itself. */
  position: number | null
  unit: 'paginas' | 'kindle'
  known: boolean
  saved: boolean
  // Hojear lo que dejasteis
  whose: Whose
  /** Null: whatever the choice says. */
  view: 'libros' | 'lista' | null
  open: string | null
  stop: number
  seen: string[]
  loved: Record<string, boolean>
  // ¿Por dónde iba?
  days: number
  lit: boolean
  hasNote: boolean
  hasPlace: boolean
  putAway: boolean
}
export const START: Demo = {
  minutes: 40, position: null, unit: 'paginas', known: true, saved: false,
  whose: 'todas', view: null, open: null, stop: 0, seen: [], loved: {},
  days: 12, lit: true, hasNote: true, hasPlace: true, putAway: false,
}
export interface ScreenProps {
  demo: Demo
  set: (changes: Partial<Demo>) => void
  pick: Record<string, string>
}

/* ── 1 · El libro se abre casi por donde vas ── */

const PLACES = ['en la cama', 'en el sofá', 'en el tren', 'otro sitio']
/** How fast you read this book, going by its other evenings: pages (or %) a minute. */
const PACE = { paginas: 0.6, kindle: 0.1 }

function printed(seed: number, lines: number): string {
  const next = chance(seed * 7919 + 13)
  let indent = next() < 0.4
  let path = ''
  for (let i = 0; i < lines; i++) {
    const last = next() < 0.16
    path += `M${indent ? 8 : 0} ${4 + i * 8}H${last ? Math.round(25 + next() * 50) : 100}`
    indent = last
  }
  return path
}

/** The shape of a printed page, with no words: the same every time it is seen. */
function Print({ seed, lines }: { seed: number; lines: number }) {
  return (
    <svg className="g3-print" viewBox={`0 0 100 ${lines * 8}`} preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d={printed(seed, lines)} />
    </svg>
  )
}

interface FaceProps {
  page: number
  total: number
  chosen: boolean
  ribbon: boolean
}
function Face({ page, total, chosen, ribbon }: FaceProps) {
  if (page < 1 || page > total) return null
  return (
    <>
      <Print seed={page} lines={17} />
      <span className="g3-folio" data-chosen={chosen}>{page}</span>
      {ribbon && <i className="g3-ribbon" />}
    </>
  )
}

interface SpreadProps {
  t: number
  speed: number
  position: number
  total: number
  /** It is at rest, so one of its two pages is the one chosen. */
  settled: boolean
  ribbon: boolean
}

/** A book open in two, with the leaf that is being turned; going fast, several are in the air at once. */
function Spread({ t, speed, position, total, settled, ribbon }: SpreadProps) {
  const at = Math.floor(t)
  const turned = t - at
  const read = Math.min(1, (t * 2) / total)
  const face = (page: number) => <Face page={page} total={total} chosen={settled && page === position} ribbon={ribbon && page === LEFT_AT} />
  const flying = speed > 0.02 ? [0.25, 0.5, 0.75].map((k) => (turned + k) % 1) : speed > 0.01 ? [(turned + 0.5) % 1] : []
  const behind = Math.floor(LEFT_AT / 2) < at ? 'left' : Math.floor(LEFT_AT / 2) > at ? 'right' : null
  return (
    <div className="g3-spread" style={{ '--read': read } as CSSProperties}>
      <span className="g3-edge g3-edge--left" />
      <span className="g3-edge g3-edge--right" />
      {ribbon && behind && <i className="g3-tail" data-side={behind} />}
      <div className="g3-half g3-half--left">{face(at * 2)}</div>
      <div className="g3-half g3-half--right">{face(at * 2 + (turned > 0 ? 3 : 1))}</div>
      {flying.map((k) => (
        <div key={k} className="g3-leaf" style={{ transform: `rotateY(${-180 * k}deg)` }}><div className="g3-half" /><div className="g3-half g3-half--back" /></div>
      ))}
      {turned > 0 && (
        <div className="g3-leaf" style={{ transform: `rotateY(${-180 * turned}deg)` }}>
          <div className="g3-half">{face(at * 2 + 1)}</div>
          <div className="g3-half g3-half--back">{face(at * 2 + 2)}</div>
        </div>
      )}
    </div>
  )
}

interface FinderProps {
  position: number
  total: number
  kindle: boolean
  /** Dragging the leaves, or sliding along the edge of the book. */
  by: string
  ribbon: boolean
  /** What is said under the book, for the page it is at; `moved` once it is no longer where it opened by itself. */
  hint: (position: number, moved: boolean) => string
  moved: boolean
  onPick: (position: number) => void
}

/** Finding your page in the book itself. The number can still be typed or nudged. */
function Finder({ position, total, kindle, by, ribbon, hint, moved, onPick }: FinderProps) {
  const side = position % 2
  const value = (leaf: number) => Math.min(total, kindle ? leaf : leaf * 2 + side)
  const leaf = useLeaf({
    at: kindle ? position : Math.floor(position / 2),
    max: kindle ? total : Math.floor(total / 2),
    stride: kindle ? 34 : 120,
    fast: true,
    onSettle: (to) => onPick(value(to)),
    // Once there, one of its two pages is touched.
    onTap: (event) => {
      if (kindle) return
      const box = event.currentTarget.getBoundingClientRect()
      const left = Math.floor(position / 2) * 2
      const touched = event.clientX - box.left < box.width / 2 ? left : left + 1
      if (touched >= 1 && touched <= total) onPick(touched)
    },
  })
  const shown = leaf.moving ? value(Math.round(leaf.t)) : position
  const move = (to: number) => {
    leaf.stop()
    onPick(Math.max(0, Math.min(total, to)))
  }
  const { onPointerDown, ...rest } = leaf.handlers
  return (
    <div className="g3-finder">
      <div
        className="g3-book"
        role="img"
        aria-label={kindle ? `El lector, por el ${shown} %` : `El libro, abierto por la página ${shown}`}
        {...rest}
        onPointerDown={onPointerDown}
        // Sliding along the edge, the pages can only be touched.
        onPointerMove={by === 'canto' ? undefined : leaf.handlers.onPointerMove}
      >
        {kindle ? (
          <div className="g3-reader">
            <div className="g3-reader-screen">
              <div key={shown} className="g3-reader-page"><Print seed={shown + 1} lines={15} /></div>
              <span>{shown} %</span>
              <i style={{ width: `${shown}%` }} />
            </div>
          </div>
        ) : (
          <Spread t={leaf.t} speed={leaf.speed} position={position} total={total} settled={!leaf.moving} ribbon={ribbon} />
        )}
      </div>
      {by === 'canto' && (
        <input id="canto" className="g3-fore" type="range" min="0" max={total} value={shown} aria-label="Deslizar por el canto del libro" onChange={(event) => move(Number(event.currentTarget.value))} />
      )}
      <p className="g3-hint" aria-live={leaf.moving ? 'off' : 'polite'}>{hint(shown, moved || shown !== position)}</p>
      <div className="g3-number">
        <button type="button" className="icon-btn bg-ink/10" aria-label="Una menos" onClick={() => move(position - 1)}><Minus size={18} /></button>
        <label>
          <input
            id="pagina"
            inputMode="numeric"
            aria-label={kindle ? 'Porcentaje del libro' : 'Página'}
            value={shown}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => move(Number(event.currentTarget.value.replace(/\D/g, '').slice(0, 4)))}
          />
          <span className="quiet">{kindle ? '% del libro' : `de ${total}`}</span>
        </label>
        <button type="button" className="icon-btn bg-ink/10" aria-label="Una más" onClick={() => move(position + 1)}><Plus size={18} /></button>
      </div>
    </div>
  )
}

const pagesOf = (n: number) => (n === 1 ? 'una página' : `${n} páginas`)

export function EndScreen({ demo, set, pick }: ScreenProps) {
  const [place, setPlace] = useState('')
  const kindle = demo.unit === 'kindle'
  const total = kindle ? 100 : 600
  const left = kindle ? 24 : LEFT_AT
  const guessing = demo.known && pick.abre === 'calculo'
  const opens = guessing ? Math.min(total, Math.round(left + demo.minutes * PACE[demo.unit])) : left
  const position = demo.position ?? opens
  const amount = (n: number) => (kindle ? `${n} %` : pagesOf(n))
  const from = kindle ? `desde el ${left} %` : `desde la ${left}`
  const turn = pick.gesto === 'canto' ? 'Desliza el dedo por el canto.' : kindle ? 'Desliza hasta donde vayas.' : 'Pasa las hojas y toca tu página.'
  const read = position - left
  const hint = (at: number, moved: boolean) => moved
    ? at > left ? `${amount(at - left)} ${from}`.replace(/^una/, 'Una') : at < left ? `${amount(left - at)} menos que la última vez`.replace(/^una/, 'Una') : 'Donde lo dejaste'
    : guessing ? `Por aquí, más o menos. ${turn}`
    : `${demo.known ? 'Donde lo dejaste.' : 'Aún no conoce tu ritmo: está donde lo dejaste.'} ${turn}`

  if (demo.saved) {
    return (
      <div className="night gb-screen g3-said">
        <div className="flex items-end justify-center"><Candle color="salvia" lit={false} wax={0.8} size={62} /><Candle color="miel" lit={false} wax={0.55} size={150} smoke /></div>
        <h2 className="display">Buenas noches</h2>
        <p className="quiet text-[19px]">{[read > 0 && amount(read), fmtMinutes(demo.minutes)].filter(Boolean).join(' · ')}</p>
        <button type="button" className="btn btn-soft mt-6" onClick={() => set({ saved: false, position: null })}>Probar otra vez</button>
      </div>
    )
  }
  return (
    <div className="night gb-screen g3-end">
      <div className="g3-end-room" aria-hidden><Candle color="miel" lit wax={0.55} size={96} /></div>
      <section className="g3-sheet" aria-label="Apagar la vela">
        <h2 className="title">¿Por dónde vas?</h2>
        <Finder
          key={`${demo.unit}-${pick.gesto}`}
          position={position} total={total} kindle={kindle} by={pick.gesto} ribbon={pick.cinta === 'si'} hint={hint} moved={demo.position != null}
          onPick={(to) => { if (to !== position || demo.position != null) set({ position: to }) }}
        />
        <div className="flex items-start justify-between gap-2"><span className="quiet pt-2.5">Has leído</span><MinutesField value={demo.minutes} onChange={(minutes) => set({ minutes })} /></div>
        <div>
          <p className="quiet mb-2">¿Dónde? <span className="text-[15px]">(si quieres)</span></p>
          <div className="flex flex-wrap gap-2">{PLACES.map((name) => <button key={name} type="button" className="chip" aria-pressed={place === name} onClick={() => setPlace(place === name ? '' : name)}>{name}</button>)}</div>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => set({ saved: true })}>{position >= total ? 'Lo he terminado' : 'Apagar y guardar'}</button>
      </section>
    </div>
  )
}

/* ── 2 · Hojear lo que dejasteis ── */

const LONG = `Me ha pasado algo raro con este capítulo. Lo empecé en la cocina, de pie, mientras se hacía la cena, y cuando me di cuenta llevaba media hora y el arroz se había pegado.

Creo que es la primera vez que entiendo por qué te gusta tanto. No es lo que cuenta, es que parece que te lo está contando a ti, de noche, sin prisa, en una cocina como esta.

Cuando llegues aquí, dime si te ha pasado lo mismo. Y no, no queda arroz.`

interface Left {
  id: string
  book: Book
  who: 'yo' | 'ada'
  page: number
  day: string
  body?: string
  thing?: Thing
  /** Found (or read) by the other one of you. */
  found?: string
  loved?: boolean
  locked?: boolean
}
const make = ({ id, book: { id: book_id, pages }, who, page, day, body = '', thing, found, loved = false, locked = false }: Left): Slip => ({
  id, user_id: who, book_id, page, loved, locked, hidden: locked, at: page / pages!,
  kind: thing ? 'cosa' : 'nota', body: locked ? null : body, thing: thing ?? null, seen_at: found ? `${found}T21:00:00` : null,
  created_at: `${day}T20:00:00`, updated_at: '', deleted_at: null,
})
const SLIPS: Slip[] = [
  make({ id: 'r12', book: RAYUELA, who: 'yo', page: 12, day: '2026-11-02', body: 'Lo he empezado en el autobús y casi me paso de parada. Buena señal.', found: '2026-11-05', loved: true }),
  make({ id: 'r38', book: RAYUELA, who: 'ada', page: 38, day: '2026-11-06', thing: { type: 'entrada', title: 'Cine de verano', detail: 'Fila 7, butacas 3 y 4' }, body: 'la noche que llovió', found: '2026-11-08', loved: true }),
  make({ id: 'r38b', book: RAYUELA, who: 'yo', page: 38, day: '2026-11-08', body: 'Esta la guardo para cuando volvamos.', found: '2026-11-09' }),
  make({ id: 'r75', book: RAYUELA, who: 'ada', page: 75, day: '2026-11-12', thing: { type: 'foto' }, body: 'aquí me acordé de ti' }),
  make({ id: 'r96', book: RAYUELA, who: 'ada', page: 96, day: '2026-11-15', body: LONG }),
  make({ id: 'r110', book: RAYUELA, who: 'ada', page: 110, day: '2026-11-16', body: 'En esta página me he reído sola en el metro. Me han mirado.', found: '2026-11-18' }),
  make({ id: 'r121', book: RAYUELA, who: 'yo', page: 121, day: '2026-11-18', thing: { type: 'flor', flower: 'amapola' }, body: 'del camino de la fuente', found: '2026-11-21', loved: true }),
  make({ id: 'r138', book: RAYUELA, who: 'yo', page: 138, day: '2026-11-19', body: 'No sé si me fío de quien lo cuenta. Volver a esto más adelante.' }),
  make({ id: 'r310', book: RAYUELA, who: 'ada', page: 310, day: '2026-11-24', locked: true }),
  make({ id: 'c20', book: CANTO, who: 'ada', page: 20, day: '2026-03-04', thing: { type: 'flor', flower: 'violeta' }, body: 'la primera del año', found: '2026-03-06', loved: true }),
  make({ id: 'c64', book: CANTO, who: 'yo', page: 64, day: '2026-03-09', body: 'Léelo despacio. Esta parte es para leerla en voz baja.', found: '2026-03-11', loved: true }),
  make({ id: 'c150', book: CANTO, who: 'ada', page: 150, day: '2026-03-15', body: 'Ya sé adónde quiero que vayamos este verano.', found: '2026-03-16', loved: true }),
  make({ id: 'p40', book: PARAMO, who: 'ada', page: 40, day: '2025-10-11', body: 'He tenido que volver atrás dos veces. Creo que de eso se trata.', found: '2025-10-14' }),
  make({ id: 'p88', book: PARAMO, who: 'yo', page: 88, day: '2025-10-18', thing: { type: 'flor', flower: 'helecho' }, body: '', found: '2025-10-20' }),
]

const unread = (slip: Slip) => slip.user_id === 'ada' && !slip.locked && !slip.seen_at
const colour = (slip: Slip) => (slip.user_id === 'yo' ? 'var(--me)' : 'var(--you)')
const dayOf = (iso: string) => fmtDay(iso.slice(0, 10), TODAY)
const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

function Nav({ badge }: { badge: boolean }) {
  const item = (label: string, icon: ReactNode, on = false) => (
    <span className="app-nav-item" aria-current={on ? 'page' : undefined}><span className="app-nav-icon">{icon}{on && badge && <span className="app-nav-badge" />}</span><span>{label}</span></span>
  )
  return (
    <div className="app-nav" aria-hidden>
      <div className="app-nav-inner">
        {item('Velas', <Flame size={22} />)}
        {item('Mesita', <BookOpen size={22} />)}
        {item('Estantería', <Spines size={22} />)}
        {item('Notas', <Paper size={22} />, true)}
        {item('Tú', <span className="app-nav-avatar" style={{ background: 'var(--me)' }}>L</span>)}
      </div>
    </div>
  )
}

interface LeftProps {
  slip: Slip
  onOpen: () => void
  onLove: () => void
}

/** Something left on a page, as it is found there. */
function LeftThere({ slip, onOpen, onLove }: LeftProps) {
  const theirs = slip.user_id === 'ada'
  if (slip.locked) {
    return (
      <div className="g3-folded">
        <Lock size={20} />
        <p>Algo de {ADA}<span>Lo encontrarás al llegar. Vas por la {LEFT_AT}.</span></p>
      </div>
    )
  }
  if (unread(slip) && !slip.thing) {
    return (
      <button type="button" className="g3-folded g3-folded--new" onClick={onOpen}>
        <i style={{ background: colour(slip) }} />
        <p>Una nota de {ADA}<span>Toca para abrirla</span></p>
      </button>
    )
  }
  if (unread(slip)) {
    return (
      <button type="button" className="g3-peek" aria-label={`Sacar lo que ha dejado ${ADA}`} onClick={onOpen}>
        <span aria-hidden><Keepsake thing={slip.thing!} words="" picture={SAMPLE_PHOTO} /></span>
        <p>Algo asoma<small>Toca para sacarlo</small></p>
      </button>
    )
  }
  return (
    <div className="g3-left">
      {slip.thing ? (
        <div className="g3-thing unfold"><Keepsake thing={slip.thing} words={slip.body ?? ''} picture={SAMPLE_PHOTO} scale={0.92} /></div>
      ) : (
        <div className="g3-note unfold" style={{ '--wax': colour(slip) } as CSSProperties}>{slip.body}</div>
      )}
      <p className="g3-sign">
        <i style={{ background: colour(slip) }} />
        <span>
          {theirs ? `${ADA}, el ${dayOf(slip.created_at)}` : slip.seen_at ? `Tú · ${ADA} ${slip.thing ? 'lo encontró' : 'la leyó'} el ${dayOf(slip.seen_at)}` : `Tú · ${ADA} aún no la ha leído`}
          {!theirs && slip.loved && <Heart size={14} filled className="ml-1.5 inline -translate-y-px text-[#b8354f]" />}
        </span>
        {theirs && (
          <button type="button" aria-pressed={slip.loved} aria-label={slip.loved ? 'Te ha llegado. Quitar' : 'Decirle que te ha llegado'} style={{ color: slip.loved ? '#b8354f' : undefined }} onClick={onLove}>
            <Heart size={21} filled={slip.loved} />
          </button>
        )}
      </p>
    </div>
  )
}

interface ThroughProps {
  book: Book
  slips: Slip[]
  /** Which page it is open at; 0 is its cover. */
  stop: number
  /** The page it sits on looks printed, or is blank. */
  printed: boolean
  onStop: (stop: number) => void
  onClose: () => void
  onList: () => void
  onOpen: (slip: Slip) => void
  onLove: (slip: Slip) => void
}

/** A book that only has the pages where something was left. */
function Through({ book, slips, stop, printed, onStop, onClose, onList, onOpen, onLove }: ThroughProps) {
  const pages = [...new Set(slips.map((slip) => slip.page!))].sort((a, b) => a - b)
  const last = pages.length
  const leaf = useLeaf({ at: Math.min(stop, last), max: last, stride: 250, fast: false, onSettle: onStop, onTap: () => { if (stop === 0) leaf.go(1) } })
  const at = Math.floor(leaf.t)
  const turned = leaf.t - at
  const near = Math.round(leaf.t)
  const reading = book === RAYUELA
  // Evenly apart, so each can be touched however close their pages are.
  const left = (index: number) => `${((index + 0.5) / last) * 100}%`

  const sheet = (index: number) => {
    const page = pages[index - 1]
    const here = slips.filter((slip) => slip.page === page)
    return index === 0 ? (
      <span className="g3-cover"><Cover book={book} width={316} /></span>
    ) : (
      <article className="g3-page" aria-label={`Página ${page}`}>
        {printed && <Print seed={page} lines={26} />}
        <div className="g3-page-in">
          {here.map((slip) => <LeftThere key={slip.id} slip={slip} onOpen={() => onOpen(slip)} onLove={() => onLove(slip)} />)}
        </div>
        <span className="g3-page-number">{page}</span>
      </article>
    )
  }
  return (
    <div className="room gb-screen g3-through">
      <header>
        <button type="button" className="icon-btn -ml-2" aria-label="Volver a las notas" onClick={onClose}><Back /></button>
        <h2>{book.title}</h2>
        <button type="button" className="btn btn-text" onClick={onList}>Lista</button>
      </header>
      <div className="g3-volume" {...leaf.handlers} style={{ '--rest': 1 - leaf.t / Math.max(1, last) } as CSSProperties}>
        <span className="g3-block" aria-hidden />
        {/* The one underneath first: each keeps its place in the page while it turns. */}
        {(turned > 0 ? [at + 1, at] : [at]).map((index) => (
          <div
            key={index}
            className="g3-sheet-leaf"
            style={index === at && turned > 0 ? { transform: `rotateY(${-172 * turned}deg)`, zIndex: 2 } : undefined}
          >
            {sheet(index)}
          </div>
        ))}
      </div>
      <footer>
        <div
          className="g3-line"
          aria-hidden
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            leaf.go(1 + Math.max(0, Math.min(last - 1, Math.floor(((event.clientX - box.left) / box.width) * last))))
          }}
        >
          <i />
          {slips.map((slip) => (
            <span
              key={slip.id}
              data-thing={slip.kind === 'cosa' && !slip.locked}
              data-here={near > 0 && slip.page === pages[near - 1]}
              style={{ left: left(pages.indexOf(slip.page!)), marginLeft: (slips.filter((s) => s.page === slip.page).indexOf(slip) - (slips.filter((s) => s.page === slip.page).length - 1) / 2) * 12, background: slip.locked ? 'var(--bg)' : colour(slip), borderColor: colour(slip) }}
            />
          ))}
          {reading && <b style={{ left: left(pages.filter((page) => page <= LEFT_AT).length - 0.5) }} />}
        </div>
        <div className="flex items-center justify-between">
          <button type="button" className="icon-btn" aria-label="Página anterior con algo" disabled={near === 0} onClick={() => leaf.go(near - 1)}><Back size={20} /></button>
          <p aria-live="polite">{near === 0 ? 'Abre el libro con el dedo' : `Página ${pages[near - 1]}`}<small>{near === 0 ? `${plural(last, 'una página', 'páginas')} con algo dentro` : `${near} de ${last}`}</small></p>
          <button type="button" className="icon-btn" aria-label="Página siguiente con algo" disabled={near === last} onClick={() => leaf.go(near + 1)}><Back size={20} className="rotate-180" /></button>
        </div>
      </footer>
    </div>
  )
}

const FILTERS: Array<[Whose, string]> = [['todas', 'Todas'], ['suyas', `De ${ADA}`], ['mias', 'Tuyas'], ['queridas', 'Con corazón']]

export function NotesScreen({ demo, set, pick }: ScreenProps) {
  const all = SLIPS
    .filter((slip) => !slip.locked || pick.escondido === 'cerrado')
    .map((slip) => ({ ...slip, seen_at: demo.seen.includes(slip.id) ? `${TODAY}T21:00:00` : slip.seen_at, loved: demo.loved[slip.id] ?? slip.loved }))
  const slips = all.filter((slip) =>
    demo.whose === 'todas' ? true : demo.whose === 'suyas' ? slip.user_id === 'ada' : demo.whose === 'mias' ? slip.user_id === 'yo' : slip.loved && !slip.locked)
  const see = (slip: Slip) => set({ seen: [...demo.seen, slip.id] })
  const love = (slip: Slip) => set({ loved: { ...demo.loved, [slip.id]: !slip.loved } })
  const view = demo.view ?? pick.entrada
  const pending = all.filter(unread).length
  const groups = BOOKS.map((b) => ({ book: b, inside: slips.filter((slip) => slip.book_id === b.id) })).filter(({ inside }) => inside.length > 0)
  const open = groups.find((group) => group.book.id === demo.open)
  if (open) {
    return (
      <Through
        key={`${open.book.id}-${demo.whose}-${pick.escondido}`}
        book={open.book} slips={open.inside} stop={demo.stop} printed={pick.pagina === 'impresa'}
        onStop={(stop) => set({ stop })} onClose={() => set({ open: null })} onList={() => set({ open: null, view: 'lista' })} onOpen={see} onLove={love}
      />
    )
  }
  const notes = all.filter((slip) => slip.kind === 'nota' && !slip.locked).length
  const things = all.filter((slip) => slip.kind === 'cosa').length
  const ahead = all.filter((slip) => slip.locked).length
  const leafThrough = (b: Book) => set({ open: b.id, stop: 0 })
  return (
    <>
    <div className="notes-screen gb-screen">
      <p className="eyebrow notes-eyebrow mt-2">Entre páginas</p>
      <div className="mt-5 flex items-center justify-between gap-3">
        <h2 className="title room-section-title">Las <em>notas</em></h2>
        <button type="button" className="btn btn-text" onClick={() => set({ view: view === 'libros' ? 'lista' : 'libros' })}>{view === 'libros' ? 'Ver en lista' : 'Ver los libros'}</button>
      </div>
      <p className="quiet text-[16px]">
        {[`${notes} notas y ${things} cosas`, pending > 0 && (pending === 1 ? 'una por descubrir' : `${pending} por descubrir`), ahead > 0 && 'algo te espera más adelante'].filter(Boolean).join(' · ')}
      </p>
      <div role="group" aria-label="Qué ver" className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 py-1">
        {FILTERS.map(([value, label]) => <button key={value} type="button" className="chip shrink-0 whitespace-nowrap" aria-pressed={demo.whose === value} onClick={() => set({ whose: value })}>{label}</button>)}
      </div>
      {view === 'libros' ? (
        <ul className="g3-books">
          {groups.map(({ book: b, inside }) => {
            const fresh = inside.filter(unread).length
            return (
              <li key={b.id}>
                <button type="button" className="pressable" aria-label={`Hojear ${b.title}`} onClick={() => leafThrough(b)}>
                  <span className="g3-books-book">
                    {inside.slice(0, 7).map((slip, i, all) => (
                      <i key={slip.id} data-new={unread(slip)} style={{ left: `${8 + (i + 0.5) * (74 / all.length)}%`, '--wax': colour(slip) } as CSSProperties} />
                    ))}
                    <Cover book={b} width={132} />
                  </span>
                  <strong>{b.title}</strong>
                  <small className={fresh ? 'text-flame-ink' : 'quiet'}>{fresh ? plural(fresh, 'Una por descubrir', 'por descubrir') : plural(new Set(inside.map((slip) => slip.page)).size, 'Algo en una página', 'páginas con algo')}</small>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        groups.map(({ book: b, inside }) => (
          <section key={b.id} className="mt-7">
            <div className="mb-3 flex items-center gap-3">
              <Cover book={b} width={34} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[19px] leading-tight">{b.title}</span><em className="quiet text-[15px]">{b.author}</em></span>
              <button type="button" className="chip" onClick={() => leafThrough(b)}>Hojear</button>
            </div>
            <ul className="flex flex-col gap-2.5">
              {inside.map((slip) => (
                <li key={slip.id}>
                  {slip.thing && !slip.locked ? (
                    <button type="button" className="note g3-row" onClick={() => set({ open: b.id, stop: 1 + [...new Set(inside.map((s) => s.page))].indexOf(slip.page) })}>
                      <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: colour(slip) }} />
                      {unread(slip) ? <Paper size={26} className="flex-none text-flame-ink" /> : <span className="g3-row-thing"><Keepsake thing={slip.thing} words="" picture={SAMPLE_PHOTO} scale={slip.thing.type === 'entrada' ? 0.36 : 0.42} /></span>}
                      <span className="min-w-0 text-left">
                        <span className="block text-[12.5px] font-semibold tracking-[0.14em] uppercase opacity-70">{slip.user_id === 'yo' ? 'Tú' : ADA} · p. {slip.page}</span>
                        <span className="block text-[17px] leading-snug">{unread(slip) ? 'Algo asoma' : slip.body ? <span className="hand">{slip.body}</span> : 'Un helecho'}</span>
                      </span>
                    </button>
                  ) : (
                    <SlipPaper slip={slip} mine={slip.user_id === 'yo'} author={slip.user_id === 'yo' ? 'Tú' : ADA} other={ADA} color={colour(slip)} place={`p. ${slip.page}`} onOpen={() => see(slip)} onLove={() => love(slip)} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
    <Nav badge={pending > 0} />
    </>
  )
}

/* ── 3 · ¿Por dónde iba? ── */

/** From how many days without reading it. */
export const SINCE: Record<string, number> = { semana: 7, tres: 3, siempre: 1 }

export function recallShown(demo: Demo, pick: Record<string, string>) {
  return demo.days >= SINCE[pick.cuando]
}

function Recall({ demo, pick, onDone }: { demo: Demo; pick: Record<string, string>; onDone: () => void }) {
  const ago = demo.days === 1 ? 'Ayer' : `Hace ${demo.days} días`
  const hers = SLIPS.find((slip) => slip.id === 'r110')!
  const yours = SLIPS.find((slip) => slip.id === 'r138')!
  const said = [
    demo.hasNote && pick.ensena !== 'pagina' && { slip: yours, label: 'Tu última nota' },
    pick.ensena === 'ambas' && { slip: hers, label: `La última de ${ADA} que has leído` },
  ].filter((x) => !!x)
  return (
    <button type="button" className="g3-recall" onClick={onDone}>
      <span className="g3-recall-close" aria-hidden><Close size={17} /></span>
      <span className="g3-recall-where">
        {ago}{demo.hasPlace && <>, <em>en el tren</em></>}, llegaste a la página <strong>{LEFT_AT}</strong>.
      </span>
      {said.map(({ slip, label }) => (
        <span key={slip.id} className="g3-recall-note">
          <small><Wax who={slip.user_id === 'yo' ? 'me' : 'you'} size={9} /> {label} · p. {slip.page}</small>
          <span className="hand">{slip.body}</span>
        </span>
      ))}
      <span className="sr-only">. Toca para guardarlo</span>
    </button>
  )
}

export function RecallScreen({ demo, set, pick }: ScreenProps) {
  const shown = recallShown(demo, pick) && !demo.putAway
  const paper = shown && <Recall key={`${pick.donde}-${pick.ensena}`} demo={demo} pick={pick} onDone={() => set({ putAway: true })} />
  const light = () => set({ lit: true, ...(pick.donde === 'encender' ? { putAway: false } : {}) })
  if (!demo.lit) {
    return (
      <Home
        date="Martes, 1 de diciembre" weather="despejado" season="otono" yo={false} ada={false}
        line="Las dos velas esperan."
        below={
          <div className="g3-before">
            {pick.donde === 'antes' && paper}
            <button type="button" className="btn btn-primary" onClick={light}>Encender tu vela</button>
          </div>
        }
      />
    )
  }
  return (
    <div className="night gb-screen g3-evening">
      <header><button type="button" className="icon-btn -ml-2" aria-label="Volver a antes de encender" onClick={() => set({ lit: false, putAway: false })}><Back /></button></header>
      <div className="g3-evening-in">
        <div className="flex items-end justify-center">
          <span className="-mr-2 mb-1 opacity-90"><Candle color="salvia" lit={false} wax={0.8} size={shown ? 50 : 62} /></span>
          <Candle color="miel" lit wax={0.9} size={shown && pick.donde === 'encender' ? 112 : 150} />
          <span className="w-[54px]" aria-hidden />
        </div>
        <h2 className="text-[27px] italic">{RAYUELA.title}</h2>
        <p className="quiet text-[17px]">Página {LEFT_AT} de 600 · recién encendida</p>
        {pick.donde === 'encender' && paper}
      </div>
      <footer>
        <div className="flex gap-2">
          <span className="btn btn-soft" aria-hidden><Pause size={20} /> Pausar</span>
          <span className="btn btn-primary flex-1" aria-hidden>Apagar la vela</span>
        </div>
        <span className="btn btn-text self-center" aria-hidden><Paper size={18} /> Dejar una nota entre estas páginas</span>
      </footer>
    </div>
  )
}
