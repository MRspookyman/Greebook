import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Cover } from '../../../src/ui/Book'
import { Candle } from '../../../src/ui/Candle'
import { Back, BookOpen, Close, Flame, Paper, Spines } from '../../../src/ui/icons'
import { Keepsake } from '../../../src/ui/Keepsake'
import { ReadingStillLife } from '../../../src/ui/RoomArt'
import { Plank } from '../../../src/ui/Shelf'
import { WindowScene } from '../../../src/ui/WindowScene'
import type { Star } from '../../../src/lib/sky'
import type { Book, Thing } from '../../../src/lib/types'
import type { Season, Weather } from '../../../src/lib/weather'
import { Cat, chance, Fog, FULL, HEART, Meteors, SAMPLE_PHOTO, SharedCandle, type Coat, type Pose, type Stroke } from './drawings'

// Invented people, books and memories: nothing here comes from the real library.
export const ADA = 'Ada'
const TONIGHT = '2026-11-30'

const book = (id: string, title: string, author: string): Book => ({
  id, title, author, pages: 300, cover_url: null, year: null, isbn: null, added_by: 'maqueta', created_at: '', updated_at: '', deleted_at: null,
})
const RAYUELA = book('maqueta-rayuela-7', 'Rayuela', 'Julio Cortázar')
const CANTO = book('maqueta-canto-2', 'Canto yo y la montaña baila', 'Irene Solà')
const PARAMO = book('maqueta-paramo-5', 'Pedro Páramo', 'Juan Rulfo')
const JUNCO = book('maqueta-junco-1', 'El infinito en un junco', 'Irene Vallejo')

const STARS: Star[] = Array.from({ length: 34 }, (_, i) => ({
  day: `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-${String(3 + (i % 4) * 6).padStart(2, '0')}`,
  x: 12 + ((0.5 + i * 0.7548776662) % 1) * 326, y: 12 + ((0.5 + i * 0.5698402909) % 1) * 476,
  size: (i * 37 % 100) / 100, book: i % 5 ? null : 'a', minutes: 60, mine: [], theirs: [], sky: null,
}))

export type Phone = 'yo' | 'ada'
export interface Demo {
  phone: Phone
  outside: 'lluvia' | 'frio' | 'templado'
  hours: number
  strokes: Stroke[]
  near: boolean
  readers: 'nadie' | 'yo' | 'ada' | 'dos'
  /** Who the cat was with last: it stays there when nobody reads. */
  lastWith: Phone
  pose: 'auto' | Pose
  candle: 'juntos' | 'ano' | 'balda' | 'aniversario'
  times: number
  shower: 'geminidas' | 'perseidas' | 'normal'
  cloudy: boolean
  opened: number
  drawer: number
  picked: number | null
}

export const START: Demo = {
  phone: 'yo', outside: 'lluvia', hours: 0, strokes: [HEART], near: false,
  readers: 'yo', lastWith: 'yo', pose: 'auto',
  candle: 'ano', times: 34,
  shower: 'geminidas', cloudy: false,
  opened: 0,
  drawer: 0, picked: null,
}
export interface ScreenProps {
  night: boolean
  demo: Demo
  set: (changes: Partial<Demo>) => void
  pick: Record<string, string>
}

/* ── Shared ── */

function Nav({ at, phone = 'yo' }: { at: 'velas' | 'mesita' | 'estanteria'; phone?: Phone }) {
  const item = (id: string, label: string, icon: ReactNode) => (
    <span className="app-nav-item" aria-current={id === at ? 'page' : undefined}><span className="app-nav-icon">{icon}</span><span>{label}</span></span>
  )
  return (
    <div className="app-nav" aria-hidden>
      <div className="app-nav-inner">
        {item('velas', 'Velas', <Flame size={22} />)}
        {item('mesita', 'Mesita', <BookOpen size={22} />)}
        {item('estanteria', 'Estantería', <Spines size={22} />)}
        {item('notas', 'Notas', <Paper size={22} />)}
        {item('tu', 'Tú', <span className="app-nav-avatar" style={{ background: 'var(--me)' }}>{phone === 'yo' ? 'L' : 'A'}</span>)}
      </div>
    </div>
  )
}

interface HomeProps {
  phone?: Phone
  date?: string
  tonight?: string
  weather: Weather
  season: Season
  anniversary?: boolean
  /** Who is reading, by person and not by side. */
  yo: boolean
  ada: boolean
  line: ReactNode
  glass?: ReactNode
  between?: ReactNode
  below?: ReactNode
  windowLabel?: string
  onWindow?: () => void
}

/** The app's own candles screen, seen from either phone: whoever holds it stands on the right. */
export function Home({ phone = 'yo', date = 'Lunes, 30 de noviembre', tonight = TONIGHT, weather, season, anniversary = false, yo, ada, line, glass, between, below, windowLabel = 'Abrir el cielo', onWindow }: HomeProps) {
  const mine = phone === 'yo' ? yo : ada
  const theirs = phone === 'yo' ? ada : yo
  const [myWax, theirWax] = phone === 'yo' ? ['miel', 'salvia'] as const : ['salvia', 'miel'] as const
  const says = (lit: boolean) => (lit ? 'leyendo · 35 min hoy' : 'aún no ha leído hoy')
  return (
    <>
    <div className="room room--velas gb-screen" style={{ '--me': `var(--${myWax})`, '--you': `var(--${theirWax})` } as CSSProperties}>
      <header className="room-header gb-top"><p className="eyebrow room-date">{date}</p></header>
      <div className="room-intro"><h2 className="display">Un ratito para<br /><em>nosotros.</em></h2></div>
      <div aria-hidden className="h-3" />
      <section className="sill relative" data-lit={mine || theirs ? 'true' : 'false'}>
        <div className="room-candle-stage">
          <WindowScene tonight={tonight} weather={weather} season={season} south={false} anniversary={anniversary} stars={STARS} living label={windowLabel} onOpen={() => onWindow?.()} />
          {glass && <div className="window-scene g2-glass">{glass}</div>}
          <div className="room-candles relative flex items-end justify-center">
            <div className="gb-candle"><span className={`theirs block ${theirs ? '' : 'unlit'}`}><Candle color={theirWax} lit={theirs} wax={0.82} lean={mine ? 1 : 0} /></span></div>
            {between}
            <div className="gb-candle"><Candle color={myWax} lit={mine} wax={0.7} lean={theirs ? -1 : 0} /></div>
          </div>
          <Plank />
        </div>
      </section>
      <div className="room-candle-names relative flex justify-center text-center">
        <div className="gb-candle"><p>{phone === 'yo' ? ADA : 'Leo'}</p><p className="quiet">{says(theirs)}</p></div>
        <div className="gb-candle"><p className="font-medium">Tú</p><p className="quiet">{mine ? says(true) : 'aún no has leído hoy'}</p></div>
      </div>
      <p className="room-candle-message mx-auto max-w-[19em] text-center leading-snug" aria-live="polite">{line}</p>
      {below}
      <div className="room-current-book">
        <div className="room-current-link">
          <Cover book={RAYUELA} width={44} />
          <span className="min-w-0 flex-1">
            <span className="room-current-label"><Flame size={12} />Donde lo dejaste</span>
            <span className="room-current-title">Rayuela</span>
            <span className="room-current-author">Julio Cortázar</span>
          </span>
          <span className="room-current-position">p. 142</span>
        </div>
      </div>
    </div>
    <Nav at="velas" phone={phone} />
    </>
  )
}

/** Where the sky would open: it is already in the app, so here it is only said. */
function useSkyHint() {
  const [hint, setHint] = useState(false)
  return { hint, show: () => setHint(true), hide: () => setHint(false) }
}

/* ── 1 · Vaho en el cristal ── */

export const clock = (hours: number) => `${String((20 + hours) % 24).padStart(2, '0')}:00`

export function FogScreen({ night, demo, set, pick }: ScreenProps) {
  const sky = useSkyHint()
  const misted = demo.outside !== 'templado' || pick.cuando === 'siempre'
  const gone = demo.hours >= 8
  const fade = gone ? 1 : pick.borrar === 'golpe' ? 0 : (demo.hours / 8) * 0.88
  const strokes = gone ? [] : demo.strokes
  const other: Phone = demo.phone === 'yo' ? 'ada' : 'yo'
  const otherName = other === 'ada' ? ADA : 'Leo'
  const weather: Weather = demo.outside === 'lluvia' ? 'lluvia' : 'despejado'
  const season: Season = demo.outside === 'frio' ? 'invierno' : 'otono'
  const direct = pick.modo === 'directo'
  const write = (points: Stroke['points']) => { sky.hide(); set({ strokes: [...strokes, { by: demo.phone, points }], ...(gone ? { hours: 0 } : {}) }) }
  const theirs = strokes.some((stroke) => stroke.by === other)
  const mine = strokes.some((stroke) => stroke.by === demo.phone)
  const fog = <Fog strokes={strokes} fade={fade} night={night} onStroke={write} onTap={direct ? sky.show : undefined} />
  const colors = demo.phone === 'yo' ? undefined : ({ '--me': 'var(--salvia)', '--you': 'var(--miel)' } as CSSProperties)

  if (demo.near && misted && !direct)
    return (
      <div className="room gb-screen g2-near" style={colors}>
        <header className="flex items-center gap-1">
          <button type="button" className="icon-btn -ml-2" aria-label="Volver a las velas" onClick={() => { sky.hide(); set({ near: false }) }}><Back /></button>
          <p className="eyebrow">{demo.outside === 'lluvia' ? 'Llueve, 11 °C' : demo.outside === 'frio' ? 'Despejado, 2 °C' : 'Despejado, 17 °C'}</p>
        </header>
        <h2 className="display text-center">{theirs ? `${otherName} ha estado aquí` : 'El cristal está empañado'}</h2>
        <p className="quiet text-center">Escribe o dibuja con el dedo.</p>
        <div className="g2-pane">
          <div className="g2-pane-inside">
            <WindowScene tonight={TONIGHT} weather={weather} season={season} south={false} anniversary={false} stars={STARS} living label="La ventana" onOpen={() => {}} />
            <div className="window-scene g2-glass">{fog}</div>
          </div>
        </div>
        <p className="quiet g2-fate" aria-live="polite">
          {sky.hint ? 'Aquí se abriría vuestro cielo, como ahora.' : `${otherName} lo verá en su ventana. ${pick.borrar === 'golpe' ? 'Se queda' : 'Se irá borrando'} hasta las cuatro.`}
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-soft flex-1 !px-3" disabled={!mine} onClick={() => set({ strokes: strokes.filter((stroke) => stroke.by === other) })}>Borrar lo mío</button>
          <button type="button" className="btn btn-soft flex-1 !px-3" onClick={sky.show}>Ver el cielo</button>
        </div>
      </div>
    )
  return (
    <Home
      phone={demo.phone} weather={weather} season={season} yo ada={false}
      glass={misted ? (direct ? fog : <Fog strokes={strokes} fade={fade} night={night} />) : undefined}
      windowLabel={misted && !direct ? 'Acercarte al cristal empañado' : 'Abrir el cielo'}
      onWindow={() => (misted && !direct ? set({ near: true }) : sky.show())}
      line={sky.hint ? 'Aquí se abriría vuestro cielo.' : !misted ? (demo.phone === 'yo' ? `Tu vela está encendida. ${ADA} la ve.` : 'Leo está leyendo.') : theirs ? `${otherName} ha escrito en el cristal.` : 'El cristal está empañado.'}
      below={misted ? <p className="quiet mt-1 text-center text-[14.5px]">{direct ? 'Dibuja con el dedo. Con un toque se abre el cielo.' : 'Toca la ventana para acercarte.'}</p> : undefined}
    />
  )
}

/* ── 2 · El gato ── */

export function CatScreen({ demo, pick }: ScreenProps) {
  const [purring, setPurring] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const { readers, phone } = demo
  const both = readers === 'dos'
  const where: Phone | 'dos' = both ? 'dos' : readers === 'nadie' ? demo.lastWith : readers
  const here = where === 'dos' || where === phone
  const natural: Pose = both ? 'dormido' : readers === 'nadie' ? 'mirando' : 'sentado'
  const pose = demo.pose === 'auto' ? natural : demo.pose
  const otherName = phone === 'yo' ? ADA : 'Leo'
  const pet = () => {
    navigator.vibrate?.([20, 60, 20, 60, 20])
    setPurring(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setPurring(false), 2600)
  }
  return (
    <Home
      phone={phone} weather="despejado" season="otono" yo={readers === 'yo' || both} ada={readers === 'ada' || both}
      line={!here ? `El gato está con ${otherName}.` : both ? 'Duerme entre los dos.' : readers === 'nadie' ? 'Mira por la ventana.' : 'El gato te hace compañía.'}
      between={
        here ? (
          <button type="button" key={pose} className={`g2-cat-spot fade g2-cat-spot--${pose}`} aria-label="Acariciar al gato" onClick={pet}>
            {purring && <span className="hand g2-purr" aria-hidden>rrrr…</span>}
            <Cat pose={pose} coat={(pick.pelo ?? 'negro') as Coat} purring={purring} />
          </button>
        ) : pick.hueco !== 'nada' ? (
          <span className="g2-cushion fade" aria-hidden>
            <svg viewBox="0 0 96 30" width="92" height="29" fill="none">
              <path d="M8 18C4 8 18 5 48 5S92 8 88 18C90 28 76 28 48 28S6 28 8 18Z" fill="color-mix(in oklab, var(--room-leaf) 72%, var(--surface))" />
              <path d="M8 18C4 8 18 5 48 5S92 8 88 18C90 28 76 28 48 28S6 28 8 18Z" stroke="var(--ink)" strokeOpacity=".3" />
              <ellipse cx="48" cy="13.500" rx="30" ry="5.500" fill="var(--ink)" fillOpacity=".2" />
              <path d="M9 20Q48 28.500 87 20" stroke="var(--surface)" strokeOpacity=".6" strokeDasharray="2.500 2.500" strokeLinecap="round" />
            </svg>
          </span>
        ) : undefined
      }
      below={here ? <p className="quiet mt-1 text-center text-[14.5px]" aria-live="polite">{purring ? 'Ronronea.' : 'Tócalo para acariciarlo.'}</p> : undefined}
    />
  )
}

/* ── 3 · La vela de los dos ── */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre']
const veinNight = (vein: number) => {
  const next = chance(vein + 40)
  const at = Math.floor((vein / FULL) * 330)
  return { day: `${1 + (at % 28)} de ${MONTHS[Math.min(10, Math.floor(at / 30))]}`, minutes: 12 + Math.floor(next() * 50) }
}

export function CandleScreen({ demo, set, pick }: ScreenProps) {
  const [vein, setVein] = useState<number | null>(null)
  const mix = pick.mezcla === 'trenza' ? 'trenza' : 'vetas'
  const shown = vein != null && vein < demo.times ? vein : null
  const little = <span className="g2-between"><SharedCandle times={demo.times} mix={mix} size={64} /></span>

  if (demo.candle === 'juntos')
    return (
      <Home
        weather="despejado" season="otono" yo ada line="Vuestra cera se está juntando."
        between={
          <>
            {pick.sitio === 'entre' ? little : <span className="g2-between"><SharedCandle times={0} mix={mix} size={64} /></span>}
            <i className="g2-drop g2-drop--you" aria-hidden /><i className="g2-drop g2-drop--me" aria-hidden />
          </>
        }
        below={<p className="quiet mt-1 text-center text-[14.5px]">Lleváis 12 minutos a la vez.</p>}
      />
    )
  if (demo.candle === 'aniversario')
    return (
      <div className="night gb-screen g2-year">
        <p className="eyebrow">13 de junio de 2027</p>
        <h2 className="display">Hoy arde la vuestra</h2>
        <div className="g2-big"><SharedCandle times={FULL} mix={mix} size={215} lit /></div>
        <p className="text-[18px]">La cera de {FULL} ratos leyendo a la vez.</p>
        <p className="quiet">No se gasta. Esta noche se apaga y vuelve a su sitio hasta el año que viene.</p>
      </div>
    )
  if (demo.candle === 'balda')
    return (
      <div className="room room--estanteria gb-screen gb-shelf">
        <header className="shelf-heading"><div><h2 className="display">La <em>estantería</em></h2><p>Historias que se quedan.</p></div></header>
        <section className="shelf-cabinet">
          <div className="shelf-year !cursor-default"><span className="shelf-year-name">Vuestras velas<span className="shelf-year-star" aria-hidden>✧</span></span><span className="shelf-year-count">una por año</span></div>
          <div className="shelf-bay g2-bay">
            <div className="flex items-end justify-around px-3">
              {([[2024, 41, 7], [2025, FULL, 3], [2026, demo.times, 1]] as const).map(([year, times, seed]) => (
                <button key={year} type="button" className="pressable" aria-label={`La vela de ${year}: ${times} ratos`} onClick={() => set({ candle: 'ano', times })}>
                  <SharedCandle times={times} mix={mix} seed={seed} size={84} />
                </button>
              ))}
            </div>
            <Plank />
          </div>
        </section>
        <div className="g2-labels">
          <p>2024<small>41 ratos</small></p><p>2025<small>{FULL} ratos</small></p><p>2026<small>{demo.times} hasta hoy</small></p>
        </div>
        <Nav at="estanteria" />
      </div>
    )
  const info = shown != null ? veinNight(shown) : null
  return (
    <div className="night gb-screen g2-year">
      <p className="eyebrow">2026</p>
      <h2 className="display">La vela de los dos</h2>
      <div className="g2-big g2-big--growing">
        <SharedCandle times={demo.times} mix={mix} size={250} chosen={shown} onVein={pick.tocar === 'no' ? undefined : setVein} />
      </div>
      <div className="min-h-[70px]" aria-live="polite">
        {info ? (
          <><p className="text-[21px]">{info.day}</p><p className="quiet">{info.minutes} minutos con las dos velas encendidas</p></>
        ) : (
          <><p className="text-[18px]">{demo.times === 0 ? 'Aún no hay cera.' : demo.times === 1 ? 'Un rato leyendo a la vez.' : `${demo.times} ratos leyendo a la vez.`}</p>{pick.tocar !== 'no' && demo.times > 0 && <p className="quiet">Toca una veta para volver a esa noche.</p>}</>
        )}
      </div>
      {pick.tocar !== 'no' && demo.times > 0 && (
        <div className="flex items-center justify-center gap-3">
          <button type="button" className="icon-btn" aria-label="Rato anterior" onClick={() => setVein(((shown ?? 0) - 1 + demo.times) % demo.times)}><Back size={20} /></button>
          <button type="button" className="icon-btn" aria-label="Rato siguiente" onClick={() => setVein(((shown ?? -1) + 1) % demo.times)}><Back size={20} className="rotate-180" /></button>
        </div>
      )}
    </div>
  )
}

/* ── 4 · Estrellas fugaces ── */

export const SHOWERS = {
  geminidas: { name: 'Gemínidas', date: 'Domingo, 13 de diciembre', tonight: '2026-12-13', season: 'otono' },
  perseidas: { name: 'Perseidas', date: 'Jueves, 12 de agosto', tonight: '2027-08-12', season: 'verano' },
  normal: { name: 'Una noche cualquiera', date: 'Lunes, 30 de noviembre', tonight: TONIGHT, season: 'otono' },
} as const

export function MeteorScreen({ night, demo, pick }: ScreenProps) {
  const { name, date, tonight, season } = SHOWERS[demo.shower]
  const sky = useSkyHint()
  const falling = demo.shower !== 'normal' && !demo.cloudy
  return (
    <Home
      date={date} tonight={tonight} weather={demo.cloudy ? 'nubes' : 'despejado'} season={season} yo ada
      glass={falling ? <Meteors key={demo.shower} every={pick.cuantas === 'muchas' ? 900 : 3600} night={night} /> : undefined}
      onWindow={sky.show}
      line={sky.hint ? 'Aquí se abriría vuestro cielo.' : falling && pick.decir !== 'no' ? `Esta noche caen las ${name}.` : 'Estáis leyendo los dos.'}
    />
  )
}

/* ── 5 · Abrir por cualquier página ── */

interface Memory { book: Book; place: string; body: ReactNode; sign: string }
const MEMORIES: Memory[] = [
  { book: CANTO, place: 'p. 61', body: <p className="hand">Esta frase eres tú por las mañanas.</p>, sign: `${ADA}, el 14 de febrero` },
  { book: RAYUELA, place: 'p. 31', body: <Keepsake thing={{ type: 'flor', flower: 'violeta' }} words="del parque" scale={1.05} />, sign: 'Tú, el 21 de noviembre' },
  { book: PARAMO, place: 'Una noche', body: <p className="text-[21px] leading-snug italic">Los dos con este libro, una hora y doce minutos. Llovía, y la luna estaba casi llena.</p>, sign: '9 de abril de 2025' },
  { book: JUNCO, place: 'p. 204', body: <Keepsake thing={{ type: 'foto' }} words="aquí lo terminé" picture={SAMPLE_PHOTO} />, sign: 'Tú, el 3 de junio' },
  { book: CANTO, place: 'p. 118', body: <p className="hand">Aquí tuve que parar un rato. Ya me dirás.</p>, sign: 'Tú, el 20 de febrero' },
]

export function RandomScreen({ demo, set, pick }: ScreenProps) {
  const once = pick.veces === 'una'
  if (demo.opened > 0) {
    const memory = MEMORIES[(demo.opened - 1) % MEMORIES.length]
    return (
      <div className="night gb-screen g2-random">
        <header className="flex w-full justify-end"><button type="button" className="icon-btn -mr-2" aria-label="Cerrar el libro" onClick={() => set({ opened: 0 })}><Close size={20} /></button></header>
        <p className="eyebrow">{memory.place}</p>
        <h2 className="text-[25px] leading-tight italic">{memory.book.title}</h2>
        <div className="g2-volume" key={demo.opened}>
          <div className="g2-page" aria-live="polite">{memory.body}<p className="g2-sign">{memory.sign}</p></div>
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className="g2-leaf" style={{ '--i': i } as CSSProperties} aria-hidden />)}
          <span className="g2-cover" aria-hidden><Cover book={memory.book} width={236} /></span>
        </div>
        <div className="flex w-full flex-col gap-1">
          <button type="button" className="btn btn-primary w-full">Ir a ese libro</button>
          {once
            ? <p className="quiet grid min-h-11 place-items-center">Mañana se abrirá por otra página.</p>
            : <button type="button" className="btn btn-text self-center" onClick={() => set({ opened: demo.opened + 1 })}>Abrir por otra página</button>}
        </div>
      </div>
    )
  }
  if (pick.desde === 'estanteria')
    return (
      <div className="room room--estanteria gb-screen gb-shelf">
        <header className="shelf-heading"><div><h2 className="display">La <em>estantería</em></h2><p>Historias que se quedan.</p></div></header>
        <section className="shelf-cabinet">
          <div className="shelf-year !cursor-default"><span className="shelf-year-name">2026</span><span className="shelf-year-count">3 libros · 51 noches</span></div>
          <div className="shelf-bay g2-bay">
            <div className="flex items-end justify-center gap-3">{[CANTO, PARAMO, JUNCO].map((b) => <Cover key={b.id} book={b} width={88} />)}</div>
            <Plank />
          </div>
        </section>
        <button type="button" className="btn btn-soft mt-6 w-full" onClick={() => set({ opened: 1 })}><BookOpen size={20} /> Abrir por cualquier página</button>
        <Nav at="estanteria" />
      </div>
    )
  return (
    <div className="room gb-screen g2-table">
      <h2 className="room-section-title">La <em>mesita</em></h2>
      <p className="quiet">Historias abiertas, compañía cerca.</p>
      <OpenCard />
      <button type="button" className="pressable g2-still" aria-label="Abrir un libro por cualquier página" onClick={() => set({ opened: 1 })}><ReadingStillLife /></button>
      <p className="quiet text-center text-[14.5px]">Toca el libro de la mesita.</p>
      <Nav at="mesita" />
    </div>
  )
}

function OpenCard() {
  return (
    <div className="card g2-card">
      <Cover book={RAYUELA} width={72} />
      <div className="min-w-0">
        <p className="text-[23px] leading-tight">Rayuela</p>
        <p className="quiet italic">Julio Cortázar</p>
        <p className="quiet mt-2 text-[14.5px]">Tú p. 142 · {ADA} p. 210</p>
      </div>
    </div>
  )
}

/* ── 6 · El cajón de la mesita ── */

interface Piece { thing: Thing; words: string; picture?: string; book: Book; page: number; by: string; x: number; y: number; turn: number; scale: number }
const PIECES: Piece[] = [
  { thing: { type: 'flor', flower: 'helecho' }, words: 'de la sierra', book: CANTO, page: 88, by: ADA, x: 4, y: 12, turn: -9, scale: 0.74 },
  { thing: { type: 'entrada', title: 'Cine de verano', detail: '14 de agosto, fila 7' }, words: 'qué calor hacía', book: RAYUELA, page: 96, by: ADA, x: 41, y: 22, turn: 7, scale: 0.7 },
  { thing: { type: 'foto' }, words: 'aquí lo terminé', picture: SAMPLE_PHOTO, book: JUNCO, page: 204, by: 'Tú', x: 48, y: 92, turn: -5, scale: 0.84 },
  { thing: { type: 'flor', flower: 'violeta' }, words: 'del parque', book: RAYUELA, page: 31, by: 'Tú', x: 10, y: 146, turn: 6, scale: 0.74 },
  { thing: { type: 'entrada', title: 'Tren a Cádiz', detail: 'Coche 4, ventanilla' }, words: 'leímos todo el viaje', book: PARAMO, page: 52, by: 'Tú', x: 38, y: 240, turn: -4, scale: 0.7 },
]
export const OPEN = 330

function Loose({ piece, onPick }: { piece: Piece; onPick: () => void }) {
  const [at, setAt] = useState<[number, number]>([0, 0])
  const from = useRef<{ x: number; y: number; at: [number, number]; moved: boolean } | null>(null)
  return (
    <button
      type="button" className="g2-loose"
      aria-label={`${piece.words}. ${piece.book.title}, página ${piece.page}`}
      style={{ left: `${piece.x}%`, top: piece.y, transform: `translate(${at[0]}px, ${at[1]}px) rotate(${piece.turn}deg)` }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        from.current = { x: event.clientX, y: event.clientY, at, moved: false }
      }}
      onPointerMove={(event) => {
        const start = from.current
        if (!start) return
        const dx = event.clientX - start.x
        const dy = event.clientY - start.y
        if (Math.hypot(dx, dy) > 5) start.moved = true
        // It stays within reach, inside the drawer.
        if (start.moved) setAt([Math.max(-190, Math.min(190, start.at[0] + dx)), Math.max(-piece.y, Math.min(OPEN - 90 - piece.y, start.at[1] + dy))])
      }}
      onPointerUp={() => { if (from.current && !from.current.moved) onPick(); from.current = null }}
      onPointerCancel={() => { from.current = null }}
      onClick={(event) => { if (event.detail === 0) onPick() }}
    >
      <Keepsake thing={piece.thing} words={piece.words} picture={piece.picture} scale={piece.scale} />
    </button>
  )
}

export function DrawerScreen({ demo, set, pick }: ScreenProps) {
  const tap = pick.abrir === 'tocar'
  const [pull, setPull] = useState<number | null>(null)
  const start = useRef<{ y: number; open: number } | null>(null)
  const open = pull ?? demo.drawer
  const isOpen = demo.drawer > 0
  const picked = demo.picked != null ? PIECES[demo.picked] : null
  const release = (cancelled: boolean) => {
    if (!start.current) return
    const was = start.current.open
    const moved = open - was
    start.current = null
    setPull(null)
    if (cancelled) return
    if (moved > 60) set({ drawer: OPEN })
    else if (moved < -60) set({ drawer: 0 })
  }
  return (
    <div className="room gb-screen g2-desk">
      <div className="g2-desk-top">
        <h2 className="room-section-title">La <em>mesita</em></h2>
        <p className="quiet">Historias abiertas, compañía cerca.</p>
        <OpenCard />
        <ReadingStillLife />
      </div>
      <div className="g2-furniture">
        <span className="g2-tabletop" aria-hidden />
        <div className="g2-inside" style={{ height: open, transition: pull == null ? undefined : 'none' }} inert={!isOpen}>
          <div className="g2-things" data-order={pick.orden}>
            {pick.orden === 'libro'
              ? [RAYUELA, CANTO, JUNCO, PARAMO].map((b) => (
                  <section key={b.id}>
                    <h3>{b.title}</h3>
                    <div>{PIECES.map((piece, i) => piece.book === b && (
                      <button key={i} type="button" aria-label={piece.words} onClick={() => set({ picked: i })}><Keepsake thing={piece.thing} words={piece.words} picture={piece.picture} scale={0.62} /></button>
                    ))}</div>
                  </section>
                ))
              : PIECES.map((piece, i) => <Loose key={i} piece={piece} onPick={() => set({ picked: i })} />)}
          </div>
        </div>
        <button
          type="button" className="g2-front" aria-expanded={isOpen} aria-label={isOpen ? 'Cerrar el cajón' : 'Abrir el cajón'}
          onPointerDown={(event) => {
            if (tap || !event.isPrimary || event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            start.current = { y: event.clientY, open: demo.drawer }
          }}
          onPointerMove={(event) => { if (start.current) setPull(Math.max(0, Math.min(OPEN, start.current.open + event.clientY - start.current.y))) }}
          onPointerUp={() => release(false)}
          onPointerCancel={() => release(true)}
          onClick={(event) => { if (tap || event.detail === 0) set({ drawer: isOpen ? 0 : OPEN }) }}
        >
          <i aria-hidden />
          <span>{isOpen ? (tap ? 'Toca para cerrar' : 'Empuja hacia arriba') : tap ? 'Toca para abrir' : 'Tira hacia abajo'}</span>
        </button>
      </div>
      <Nav at="mesita" />
      {picked && (
        <div className="g2-detail night fade" role="dialog" aria-label={picked.words}>
          <button type="button" className="icon-btn g2-detail-close" aria-label="Devolverlo al cajón" onClick={() => set({ picked: null })}><Close size={20} /></button>
          <Keepsake thing={picked.thing} words={picked.words} picture={picked.picture} scale={1.15} />
          <p className="text-[18px]"><em>{picked.book.title}</em>, p. {picked.page}<span className="quiet block text-[15.5px]">{picked.by === 'Tú' ? 'Lo dejaste tú' : `Lo dejó ${picked.by}`}</span></p>
          <button type="button" className="btn btn-primary">Ir a esa página</button>
          <button type="button" className="btn btn-text" onClick={() => set({ picked: null })}>Devolverlo al cajón</button>
        </div>
      )}
    </div>
  )
}
