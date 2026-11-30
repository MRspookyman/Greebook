import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Cover, Spine } from '../../../src/ui/Book'
import { Candle } from '../../../src/ui/Candle'
import { Back, BookOpen, Close, Flame, Heart, Lock, Paper, Spines } from '../../../src/ui/icons'
import { Plank } from '../../../src/ui/Shelf'
import { spineOf } from '../../../src/lib/shelf'
import { ADA, fmt, moonName, moonPhase, RAYUELA, SHELF, SKIES_BY_YEAR, type Aged, type Star } from './data'
import { Keepsake, Pressed, type Flower, type Thing } from './objects'
import { Moon, Scene, Spark, type Season, type Weather } from './scene'

export const TODAY = new Date(2026, 10, 30, 22)

export interface Demo {
  tonight: boolean
  skyOpen: boolean
  pages: 'encontrar' | 'dejar' | 'libro'
  thing: Thing
  out: boolean
  aged: boolean
  evenings: number
  rereads: number
  ember: 'leyendo' | 'apagada' | 'dejada' | 'suya' | 'prendida'
  season: Season
  weather: Weather
  theirs: Weather
  anniversary: boolean
  last: 'escribir' | 'sellada' | 'cumple' | 'abierta'
  phrase: string
  wait: '6' | '12' | '60'
}

export const START: Demo = {
  tonight: false, skyOpen: false,
  pages: 'encontrar', thing: { kind: 'foto', text: 'aquí empezaste a leerlo' }, out: false,
  aged: true, evenings: 14, rereads: 2,
  ember: 'leyendo',
  season: 'otono', weather: 'lluvia', theirs: 'despejado', anniversary: false,
  last: 'escribir', phrase: 'Lo acabé en el tren y me dio pena llegar.', wait: '12',
}

export interface ScreenProps {
  night: boolean
  demo: Demo
  set: (changes: Partial<Demo>) => void
  pick: Record<string, string>
}

export const WEATHER: Record<Weather, { name: string; now: string; degrees: number }> = {
  despejado: { name: 'Despejado', now: 'Cielo despejado', degrees: 14 },
  nubes: { name: 'Nubes', now: 'Nublado', degrees: 12 },
  lluvia: { name: 'Lluvia', now: 'Ahora llueve', degrees: 11 },
  tormenta: { name: 'Tormenta', now: 'Hay tormenta', degrees: 16 },
  nieve: { name: 'Nieve', now: 'Está nevando', degrees: 0 },
  niebla: { name: 'Niebla', now: 'Hay niebla', degrees: 6 },
  viento: { name: 'Viento', now: 'Sopla el viento', degrees: 13 },
}

/* ── Shared ── */

function Nav({ at, name = 'L' }: { at: 'velas' | 'mesita' | 'estanteria' | 'notas'; name?: string }) {
  const item = (id: string, label: string, icon: ReactNode) => (
    <span className="app-nav-item" aria-current={id === at ? 'page' : undefined}>
      <span className="app-nav-icon">{icon}</span>
      <span>{label}</span>
    </span>
  )
  return (
    <div className="app-nav" aria-hidden>
      <div className="app-nav-inner">
        {item('velas', 'Velas', <Flame size={22} />)}
        {item('mesita', 'Mesita', <BookOpen size={22} />)}
        {item('estanteria', 'Estantería', <Spines size={22} />)}
        {item('notas', 'Notas', <Paper size={22} />)}
        {item('tu', 'Tú', <span className="app-nav-avatar" style={{ background: 'var(--me)' }}>{name}</span>)}
      </div>
    </div>
  )
}

function HomeTop() {
  return (
    <>
      <header className="room-header gb-top"><p className="eyebrow room-date">Lunes, 30 de noviembre</p></header>
      <div className="room-intro"><h2 className="display">Un ratito para<br /><em>nosotros.</em></h2></div>
      <div aria-hidden className="h-3" />
    </>
  )
}

function Names({ left, right, leftSays, rightSays }: { left: string; right: string; leftSays: string; rightSays: string }) {
  return (
    <div className="room-candle-names relative flex justify-center text-center">
      <div className="gb-candle"><p>{left}</p><p className="quiet">{leftSays}</p></div>
      <div className="gb-candle"><p className="font-medium">{right}</p><p className="quiet">{rightSays}</p></div>
    </div>
  )
}

function CurrentBook() {
  return (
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
  )
}

const TONIGHT: Star = { day: TODAY, x: 62, y: 9, size: 2, mine: 'Rayuela', theirs: 'Rayuela', minutes: 65, sky: 'llovía', figure: null }
const homeStars = (tonight: boolean) => [...SKIES_BY_YEAR[2026].stars.slice(-34), ...(tonight ? [TONIGHT] : [])]

/* ── 2 · El cielo ── */

export function SkyScreen({ night, demo, set, pick }: ScreenProps) {
  const total = SKIES_BY_YEAR[2026].stars.length + Number(demo.tonight)
  if (demo.skyOpen) return <WholeSky demo={demo} set={set} pick={pick} weather={null} />
  return (
    <div className="room room--velas gb-screen">
      <HomeTop />
      <Scene
        night={night} day={TODAY} weather="despejado" season="otono"
        stars={night || pick.dia !== 'noche' ? homeStars(demo.tonight) : []} born={demo.tonight}
        mineLit theirsLit={demo.tonight}
        onWindow={() => set({ skyOpen: true })} windowLabel="Abrir el cielo de vuestras noches"
      />
      <Names left={ADA} right="Tú" leftSays={demo.tonight ? 'acaba de encenderla' : 'aún no ha leído hoy'} rightSays="leyendo · 50 min hoy" />
      <p className="room-candle-message mx-auto max-w-[19em] text-center leading-snug" aria-live="polite">
        {demo.tonight ? 'Esta noche ya tiene su estrella.' : `Tu vela está encendida. ${ADA} la ve.`}
      </p>
      <p className="eyebrow gb-nights">{total} noches leyendo los dos ▾</p>
      <CurrentBook />
      <Nav at="velas" />
    </div>
  )
}

const SW = 350
const SH = 500
const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

function WholeSky({ demo, set, pick, weather }: Pick<ScreenProps, 'demo' | 'set' | 'pick'> & { weather: Weather | null }) {
  const [year, setYear] = useState(2026)
  const [chosen, setChosen] = useState<number | null>(8)
  const { stars: base, figures } = SKIES_BY_YEAR[year]
  const stars = year === 2026 && demo.tonight ? [...base, TONIGHT] : base
  const wheel = pick.orden === 'rueda'
  const place = (star: Star): [number, number] => {
    if (!wheel) return [star.x * (SW / 100), star.y * (SH / 100)]
    const start = new Date(star.day.getFullYear(), 0, 1).getTime()
    let angle = ((star.day.getTime() - start) / 86_400_000 / 365) * 2 * Math.PI - Math.PI / 2
    let r = 62 + ((star.x * 7 + star.y * 3) % 84)
    if (star.figure != null) {
      // A constellation keeps its zigzag: opened around its own weeks, so it can be read as one.
      const own = base.filter((s) => s.figure === star.figure)
      const i = own.indexOf(star)
      const ys = own.map((s) => s.y)
      const middle = own[Math.floor(own.length / 2)].day.getTime()
      angle = ((middle - start) / 86_400_000 / 365) * 2 * Math.PI - Math.PI / 2 + (i - (own.length - 1) / 2) * 0.17
      r = 64 + ((star.y - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * 74
    }
    return [SW / 2 + Math.cos(angle) * r, SH / 2 - 8 + Math.sin(angle) * r]
  }
  const star = chosen != null ? stars[Math.min(chosen, stars.length - 1)] : null
  const step = (by: number) => setChosen((now) => ((now ?? 0) + by + stars.length) % stars.length)
  const hours = star && (star.minutes >= 60 ? `${Math.floor(star.minutes / 60)} h${star.minutes % 60 ? ` ${star.minutes % 60} min` : ''}` : `${star.minutes} min`)
  return (
    <div className="night gb-screen gb-sky room">
      <header className="flex items-center justify-between">
        <button type="button" className="icon-btn -ml-2" aria-label="Volver a las velas" onClick={() => set({ skyOpen: false })}><Back /></button>
        <div className="flex gap-1" role="group" aria-label="Año">
          {[2025, 2026].map((y) => (
            <button key={y} type="button" className="chip" aria-pressed={y === year} onClick={() => { setYear(y); setChosen(null) }}>{y}</button>
          ))}
        </div>
      </header>
      <h2 className="display gb-sky-title">El cielo de <em>{year}</em></h2>
      <p className="quiet text-center text-[14.5px]">
        {weather ? `${WEATHER[weather].now}, ${WEATHER[weather].degrees} °C · ${moonName(moonPhase(TODAY))}` : `${stars.length} noches leyendo los dos · hoy, ${moonName(moonPhase(TODAY))}`}
      </p>
      <svg
        className="gb-sky-map" viewBox={`0 0 ${SW} ${SH}`} role="img" aria-label={`${stars.length} estrellas, una por cada noche. Usa los botones de abajo para recorrerlas.`}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const scale = Math.min(box.width / SW, box.height / SH)
          const x = (event.clientX - box.left - (box.width - SW * scale) / 2) / scale
          const y = (event.clientY - box.top - (box.height - SH * scale) / 2) / scale
          const near = stars.map((s, i) => ({ i, d: Math.hypot(place(s)[0] - x, place(s)[1] - y) })).sort((a, b) => a.d - b.d)[0]
          setChosen(near.d < 30 ? near.i : null)
        }}
      >
        {wheel && (
          <g>
            <circle cx={SW / 2} cy={SH / 2 - 8} r="154" fill="none" stroke="var(--room-gold)" strokeOpacity=".22" strokeWidth=".7" />
            {MONTHS.map((month, i) => {
              const a = ((i + 0.5) / 12) * 2 * Math.PI - Math.PI / 2
              return <text key={i} x={SW / 2 + Math.cos(a) * 165} y={SH / 2 - 4 + Math.sin(a) * 165} textAnchor="middle" fontSize="12" fill="var(--muted)">{month}</text>
            })}
          </g>
        )}
        <Moon day={TODAY} x={wheel ? SW / 2 : 302} y={wheel ? SH / 2 - 8 : 48} r={wheel ? 25 : 17} color="#e3d29a" dark="#1b3227" />
        {figures.map((figure, f) => {
          const points = stars.filter((s) => s.figure === f).map(place)
          const active = star?.figure === f
          const shown = pick.lineas !== 'tocar' || active
          const middle = points.reduce(([ax, ay], [x, y]) => [ax + x / points.length, ay + y / points.length], [0, 0])
          const at = wheel
            ? [SW / 2, middle[1] > SH / 2 ? SH / 2 + 194 : SH / 2 - 194]
            : [figure.at[0] * (SW / 100), figure.at[1] * (SH / 100)]
          return (
            <g key={figure.title} style={{ opacity: shown ? 1 : 0, transition: 'opacity 500ms' }}>
              <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke="#e3d29a" strokeOpacity={active ? 0.95 : 0.42} strokeWidth={active ? 1.2 : 0.8} />
              <text x={at[0]} y={at[1]} textAnchor="middle" className="gb-figure" fill={active ? '#f6e7b4' : '#c9c69f'}>{figure.title}</text>
            </g>
          )
        })}
        {stars.map((s, i) => {
          // The loose stars stay clear of the moon.
          const [x, y] = place(s)
          if (s.figure == null && s !== TONIGHT && Math.hypot(x - (wheel ? SW / 2 : 302), y - (wheel ? SH / 2 - 8 : 48)) < 25) return null
          return s.figure != null || s === TONIGHT
            ? <Spark key={i} x={x} y={y} r={s === TONIGHT ? 8 : s.size * 3} color="#f4e3a9" className={s === TONIGHT ? 'gb-born' : undefined} />
            : <circle key={i} cx={x} cy={y} r={s.size * 1.15} fill="#d9d4ae" fillOpacity=".85" className="gb-twinkle" style={{ animationDelay: `${-(i % 9)}s` }} />
        })}
        {star && <circle cx={place(star)[0]} cy={place(star)[1]} r="12" fill="none" stroke="var(--flame)" strokeWidth="1.3" />}
      </svg>
      <div className="gb-sky-card">
        <button type="button" className="icon-btn" aria-label="Noche anterior" onClick={() => step(-1)}><Back size={20} /></button>
        <div className="min-w-0 flex-1 text-center" aria-live="polite">
          {star ? (
            <>
              <p className="text-[19px] leading-tight">{fmt(star.day)}</p>
              <p className="mt-1 text-[15.5px] leading-snug">{star.mine === star.theirs ? <>Los dos con <em>{star.mine}</em></> : <>Tú, <em>{star.mine}</em>. {ADA}, <em>{star.theirs}</em>.</>}</p>
              <p className="quiet mt-0.5 text-[14px]">{hours} entre los dos · {star.sky} · {moonName(moonPhase(star.day))}</p>
            </>
          ) : <p className="quiet text-[16px]">Toca una estrella para volver a esa noche.</p>}
        </div>
        <button type="button" className="icon-btn" aria-label="Noche siguiente" onClick={() => step(1)}><Back size={20} className="rotate-180" /></button>
      </div>
    </div>
  )
}

/* ── 6 · La ventana ── */

export function WindowScreen({ night, demo, set, pick }: ScreenProps) {
  const shown = pick.quien === 'suya' ? demo.theirs : demo.weather
  if (demo.skyOpen) return <WholeSky demo={demo} set={set} pick={pick} weather={shown} />
  const split = pick.quien === 'mitad'
  return (
    <div className="room room--velas gb-screen">
      <HomeTop />
      <Scene
        night={night} day={TODAY} weather={shown} theirs={split ? demo.theirs : null} season={demo.season} anniversary={demo.anniversary}
        stars={homeStars(false)} mineLit theirsLit
        onWindow={() => set({ skyOpen: true })} windowLabel="Abrir el cielo"
      />
      <Names left={ADA} right="Tú" leftSays="leyendo · 35 min hoy" rightSays="leyendo · 50 min hoy" />
      <p className="room-candle-message mx-auto max-w-[19em] text-center leading-snug">Estáis leyendo los dos.</p>
      {pick.texto === 'linea' && (
        <p className="quiet mt-2 text-center text-[14.5px]" aria-live="polite">
          {split
            ? `${ADA}: ${WEATHER[demo.theirs].name.toLowerCase()}, ${WEATHER[demo.theirs].degrees} °C · Tú: ${WEATHER[demo.weather].name.toLowerCase()}, ${WEATHER[demo.weather].degrees} °C`
            : `${WEATHER[shown].now} ${pick.quien === 'suya' ? `donde está ${ADA}` : 'ahí fuera'} · ${WEATHER[shown].degrees} °C`}
        </p>
      )}
      <div className="h-2" />
      <CurrentBook />
      <Nav at="velas" />
    </div>
  )
}

/* ── 1 · Cosas entre páginas ── */

export function PagesScreen(props: ScreenProps) {
  if (props.demo.pages === 'dejar') return <LeaveThing {...props} />
  if (props.demo.pages === 'libro') return <BookThings {...props} />
  return <FindThing {...props} />
}

function FindThing({ demo, set, pick }: ScreenProps) {
  const pull = pick.tirar !== 'tocar'
  const [lift, setLift] = useState(0)
  const start = useRef<number | null>(null)
  const [loved, setLoved] = useState(false)
  const release = () => {
    if (lift > 70) set({ out: true })
    start.current = null
    setLift(0)
  }
  const { out } = demo
  return (
    <div className="night gb-screen gb-find">
      <p className="eyebrow">Entre las páginas que has leído</p>
      <h2 className="display">{out ? `De ${ADA}, en la p. 138` : 'Algo asoma'}</h2>
      <div className={`gb-find-book ${out ? 'is-out' : ''}`}>
        <div className="gb-find-pages" aria-hidden />
        <button
          type="button"
          className="gb-find-thing"
          aria-label={out ? `Lo que dejó ${ADA}: ${demo.thing.text}` : 'Sacar lo que asoma del libro'}
          style={{ '--lift': `${-lift}px`, transition: lift ? 'none' : undefined } as CSSProperties}
          onPointerDown={(event) => {
            if (!pull || out) return
            start.current = event.clientY
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => { if (start.current != null) setLift(Math.max(0, Math.min(190, start.current - event.clientY))) }}
          onPointerUp={release}
          onPointerCancel={() => { start.current = null; setLift(0) }}
          // A keyboard «click» carries no detail: it always takes the thing out.
          onClick={(event) => { if (!pull || event.detail === 0) set({ out: true }) }}
        >
          <Keepsake thing={demo.thing} />
        </button>
        <div className="gb-find-cover"><Cover book={RAYUELA} width={206} /></div>
      </div>
      {out ? (
        <div className="gb-find-foot fade">
          <p className="quiet">Lo dejó el 12 de noviembre. Se queda en esta página.</p>
          <div className="flex items-center justify-center gap-3">
            <button type="button" className="icon-btn" aria-pressed={loved} aria-label={loved ? 'Te ha llegado. Quitar' : 'Decirle que te ha llegado'} style={{ color: loved ? '#e0667c' : undefined }} onClick={() => setLoved(!loved)}><Heart size={24} filled={loved} /></button>
            <button type="button" className="btn btn-primary" onClick={() => set({ pages: 'libro' })}>Guardarlo en el libro</button>
          </div>
        </div>
      ) : (
        <p className="gb-find-foot text-[17px] text-flame-ink">{pull ? 'Tira de ello hacia arriba.' : 'Tócalo para sacarlo.'}</p>
      )}
    </div>
  )
}

const KINDS: Array<[Thing['kind'], string]> = [['foto', 'Foto'], ['entrada', 'Entrada'], ['flor', 'Flor'], ['dibujo', 'Dibujo']]
const FLOWERS: Array<[Flower, string]> = [['amapola', 'Amapola'], ['violeta', 'Violeta'], ['helecho', 'Helecho']]

function LeaveThing({ demo, set }: ScreenProps) {
  const { thing } = demo
  const [hidden, setHidden] = useState(true)
  const choose = (kind: Thing['kind']) => {
    const text = thing.text
    set({ thing: kind === 'flor' ? { kind, flower: 'amapola', text } : { kind, text } as Thing })
  }
  return (
    <div className="gb-screen gb-leave">
      <header className="flex items-center justify-between">
        <h2 className="title">Dejar algo en <em>Rayuela</em></h2>
        <button type="button" className="icon-btn -mr-2" aria-label="Cerrar" onClick={() => set({ pages: 'libro' })}><Close size={20} /></button>
      </header>
      <div className="gb-kinds" role="group" aria-label="Qué quieres dejar">
        {KINDS.map(([kind, label]) => <button key={kind} type="button" className="chip" aria-pressed={thing.kind === kind} onClick={() => choose(kind)}>{label}</button>)}
      </div>
      <div className="gb-leave-page">
        {thing.kind === 'dibujo' ? <Pad onDraw={(src) => set({ thing: { ...thing, src } })} /> : <Keepsake thing={thing} scale={thing.kind === 'flor' ? 0.92 : 0.95} />}
      </div>
      {thing.kind === 'flor' && (
        <div className="gb-flowers" role="group" aria-label="Qué flor">
          {FLOWERS.map(([flower, label]) => (
            <button key={flower} type="button" aria-pressed={thing.flower === flower} onClick={() => set({ thing: { ...thing, flower } })}>
              <Pressed flower={flower} size={52} /><span>{label}</span>
            </button>
          ))}
        </div>
      )}
      {thing.kind === 'foto' && (
        <label className="btn btn-soft w-full cursor-pointer">
          Elegir una foto
          <input
            id="foto" type="file" accept="image/*" className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => set({ thing: { ...thing, src: String(reader.result) } })
              reader.readAsDataURL(file)
            }}
          />
        </label>
      )}
      <label className="block">
        <span className="label">Unas palabras</span>
        <input id="palabras" className="field" maxLength={32} value={thing.text} onChange={(event) => set({ thing: { ...thing, text: event.currentTarget.value } })} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="quiet text-[15px]">Página 138</span>
        <button type="button" className="chip" aria-pressed={hidden} onClick={() => setHidden(true)}>Escondido</button>
        <button type="button" className="chip" aria-pressed={!hidden} onClick={() => setHidden(false)}>A la vista</button>
      </div>
      <button type="button" className="btn btn-primary w-full" onClick={() => set({ pages: 'encontrar', out: false })}>Dejarlo en el libro</button>
    </div>
  )
}

/** A scrap of paper to draw on with a finger. */
function Pad({ onDraw }: { onDraw: (src: string | undefined) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<[number, number] | null>(null)
  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect()
    return [((event.clientX - box.left) / box.width) * 480, ((event.clientY - box.top) / box.height) * 360]
  }
  return (
    <div className="gb-pad">
      <canvas
        ref={ref} width={480} height={360} aria-label="Papel para dibujar con el dedo"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); last.current = at(event) }}
        onPointerMove={(event) => {
          const ctx = ref.current?.getContext('2d')
          if (!last.current || !ctx) return
          const to = at(event)
          ctx.strokeStyle = '#3c4a3e'
          ctx.lineWidth = 6
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(...last.current)
          ctx.lineTo(...to)
          ctx.stroke()
          last.current = to
        }}
        onPointerUp={() => { last.current = null; onDraw(ref.current?.toDataURL('image/png')) }}
        onPointerCancel={() => { last.current = null }}
      />
      <button type="button" className="btn btn-text" onClick={() => { ref.current?.getContext('2d')?.clearRect(0, 0, 480, 360); onDraw(undefined) }}>Dibuja aquí · Borrar</button>
    </div>
  )
}

const LEFT: Array<{ thing: Thing; page: number; by: string }> = [
  { thing: { kind: 'flor', flower: 'violeta', text: 'del parque' }, page: 31, by: 'Tú' },
  { thing: { kind: 'entrada', text: 'qué calor hacía' }, page: 96, by: ADA },
]

function BookThings({ demo, set, pick }: ScreenProps) {
  const things = [...LEFT, { thing: demo.thing, page: 138, by: ADA }]
  const mixed = pick.lugar === 'mezclado'
  const line = [...things.map((t) => ({ page: t.page, me: t.by === 'Tú', thing: true })), { page: 57, me: false, thing: false }, { page: 120, me: true, thing: false }]
  const note = (page: number, by: string, text: string) => (
    <div className="note">
      <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: by === 'Tú' ? 'var(--me)' : 'var(--you)' }} />
      <p className="mb-1 text-[12.5px] font-semibold tracking-[0.14em] uppercase opacity-70">{by} · p. {page}</p>
      <p className="text-[17px] leading-snug">{text}</p>
    </div>
  )
  const loose = ({ thing, page, by }: (typeof things)[number]) => (
    <figure key={page} className="gb-loose"><Keepsake thing={thing} scale={thing.kind === 'entrada' ? 0.72 : 0.8} /><figcaption>{by} · p. {page}</figcaption></figure>
  )
  return (
    <div className="gb-screen gb-book">
      <header className="flex items-center gap-4">
        <Cover book={RAYUELA} width={66} />
        <div><h2 className="title">Rayuela</h2><p className="quiet italic">Julio Cortázar</p><p className="mt-1 text-[15px]">Vas por la p. 142</p></div>
      </header>
      <h3 className="eyebrow">Entre páginas</h3>
      <div className="relative h-9" aria-hidden>
        <div className="absolute inset-x-0 top-[22px] h-[3px] rounded-full bg-rule" />
        {[...line, { page: 210, me: false, thing: true }].map((mark) => (
          <span
            key={mark.page} className={`absolute h-[13px] w-[13px] -translate-x-1/2 ${mark.thing ? 'top-[16px] rotate-45 rounded-[2px]' : 'top-[17px] rounded-full'}`}
            style={{ left: `${(mark.page / 230) * 100}%`, background: mark.page === 210 ? 'var(--bg)' : mark.me ? 'var(--me)' : 'var(--you)', border: `2.5px solid ${mark.me ? 'var(--me)' : 'var(--you)'}` }}
          />
        ))}
      </div>
      <p className="quiet -mt-2 text-[14.5px]">Los rombos son cosas; los círculos, notas. Una te espera más adelante.</p>
      {mixed ? (
        <div className="flex flex-col gap-3">
          {loose(things[0])}{note(57, ADA, 'Esta frase eres tú por las mañanas.')}{loose(things[1])}{note(120, 'Tú', 'Aquí tuve que parar un rato.')}{loose(things[2])}
        </div>
      ) : (
        <>
          <div className="gb-collage">{things.map(loose)}</div>
          <div className="flex flex-col gap-3">{note(57, ADA, 'Esta frase eres tú por las mañanas.')}{note(120, 'Tú', 'Aquí tuve que parar un rato.')}</div>
        </>
      )}
      <div className="note note-closed flex items-center gap-3"><Lock size={18} className="flex-none opacity-50" /><p className="text-[16px]">Algo de {ADA}, p. 210. Lo encontrarás al llegar.</p></div>
      <button type="button" className="btn btn-soft w-full flex-none" onClick={() => set({ pages: 'dejar' })}>Dejar algo entre páginas</button>
    </div>
  )
}

/* ── 3 · Libros que envejecen ── */

const FORCE: Record<string, number> = { sutil: 0.55, visible: 1, mucho: 1.5 }

/** The real spine, with what reading does to it laid on top. */
function Worn({ item, on, pick }: { item: Aged; on: boolean; pick: Record<string, string> }) {
  const spine = spineOf(item.book)
  const wear = on ? Math.min(1.25, (Math.min(30, item.evenings) / 30) * 0.5 + item.rereads * 0.26) * (FORCE[pick.desgaste] ?? 1) : 0
  const light = `color-mix(in srgb, ${spine.cloth.bg}, #f6ead0 72%)`
  const corner = 2.5 + wear * 3.6
  const { width: w, height: h } = spine
  const wax = on && item.stars === 5 && pick.cera !== 'sin'
  const colors = item.who === 'both' ? ['var(--me)', 'var(--you)'] : [item.who === 'me' ? 'var(--me)' : 'var(--you)']
  const crease = (x: number, bend: number) => `M${x} 3C${x + bend} ${h * 0.3} ${x - bend} ${h * 0.65} ${x + bend * 0.4} ${h - 3}`
  return (
    <div className="gb-worn" style={{ width: w, height: h }}>
      {on && pick.asoman !== 'no' && Array.from({ length: Math.min(4, item.notes) }, (_, i) => (
        <span key={i} aria-hidden className="gb-peek" style={{ left: `${30 + i * 15}%`, height: 13 + ((i * 5) % 7), rotate: `${(i % 2 ? 1 : -1) * (2 + i)}deg` }} />
      ))}
      <Spine book={item.book} ribbons={colors} stars={pick.cera === 'sola' && wax ? null : item.stars} style={{ translate: 'none' }} />
      {wear > 0 && (
        <svg className="gb-wear" viewBox={`0 0 ${w} ${h}`} width={w} height={h} fill="none" aria-hidden>
          <rect width={w} height={h} fill="#e9dcb9" opacity={Math.min(0.24, wear * 0.15)} />
          <path d={`M0 0H${corner}Q${corner * 0.3} ${corner * 0.35} 0 ${corner * 1.3}ZM${w} 0H${w - corner}Q${w - corner * 0.3} ${corner * 0.4} ${w} ${corner * 1.5}ZM0 ${h}H${corner * 1.1}Q${corner * 0.3} ${h - corner * 0.4} 0 ${h - corner * 1.4}ZM${w} ${h}H${w - corner}Q${w - corner * 0.25} ${h - corner * 0.35} ${w} ${h - corner * 1.1}Z`} fill={light} opacity={Math.min(0.75, 0.25 + wear * 0.35)} />
          <path d={`M0 .8H${w}M0 ${h - 0.8}H${w}`} stroke={light} strokeWidth={0.6 + wear * 1.3} strokeDasharray="5 1.5 9 2 3 1" opacity={Math.min(0.9, wear)} />
          <path d={crease(w * 0.13, 1.2)} stroke={light} strokeWidth={0.5 + wear * 0.7} opacity={Math.min(0.85, wear * 1.1)} />
          {wear > 0.35 && <path d={crease(w * 0.87, -1.1)} stroke={light} strokeWidth={0.4 + wear * 0.7} opacity={Math.min(0.8, wear)} />}
          {wear > 0.6 && <path d={crease(w * 0.21, -0.9)} stroke={light} strokeWidth=".7" strokeDasharray="24 5 40 8" opacity=".65" />}
          {wear > 0.8 && <path d={crease(w * 0.79, 1)} stroke={light} strokeWidth=".7" strokeDasharray="38 7 18 4" opacity=".65" />}
        </svg>
      )}
      {wax && (
        <svg className="gb-wax" viewBox="0 0 22 34" width={w < 40 ? 13 : 19} height={w < 40 ? 20 : 29} aria-hidden>
          {colors.map((color, i) => (
            <g key={color} transform={`translate(${i ? 1 : colors.length > 1 ? 9 : 5} 0)`}>
              <path d={`M0 3Q5 -1 11 2V${i ? 12 : 8}Q10 ${i ? 14 : 10} 9 ${i ? 14 : 10}V${i ? 20 : 25}Q6.5 ${i ? 25 : 31} 4.5 ${i ? 20 : 25}V${i ? 11 : 13}Q3 10 1 11Q0 9 0 3Z`} fill={color} stroke="#2b2a22" strokeOpacity=".28" strokeWidth=".5" />
              <path d={`M6 5V${i ? 17 : 22}`} stroke="#fff" strokeOpacity=".5" strokeWidth=".9" strokeLinecap="round" />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}

export function ShelfScreen({ demo, pick }: ScreenProps) {
  const close: Aged = { ...SHELF[5], evenings: demo.evenings, rereads: demo.rereads }
  return (
    <div className="room room--estanteria gb-screen gb-shelf">
      <header className="shelf-heading"><div><h2 className="display">La <em>estantería</em></h2><p>Historias que se quedan.</p></div></header>
      <section className="shelf-cabinet">
        <div className="shelf-year !cursor-default"><span className="shelf-year-name">2026<span className="shelf-year-star" aria-hidden>✧</span></span><span className="shelf-year-count">8 libros · 51 noches</span></div>
        <div className="shelf-bay gb-bay">
          <div className="flex items-end justify-center gap-[3px] px-2">{SHELF.map((item) => <Worn key={item.book.id} item={item} on={demo.aged} pick={pick} />)}</div>
          <Plank />
        </div>
      </section>
      <section className="gb-close">
        <div className="gb-close-book"><Worn item={close} on={demo.aged} pick={pick} /></div>
        <div className="min-w-0">
          <p className="eyebrow">De cerca</p>
          <p className="mt-1 text-[19px] leading-tight italic">{close.book.title}</p>
          <p className="quiet mt-2 text-[15px] leading-snug">
            {demo.evenings} {demo.evenings === 1 ? 'velada' : 'veladas'}<br />{demo.rereads ? `Leído ${demo.rereads + 1} veces` : 'Leído una vez'}<br />{close.notes} notas<br />Cinco estrellas de los dos
          </p>
        </div>
      </section>
      <Nav at="estanteria" />
    </div>
  )
}

/* ── 5 · Dejar la lumbre ── */

function EmberDish({ size = 58 }: { size?: number }) {
  return (
    <svg viewBox="0 0 60 44" width={size} height={size * 0.733} fill="none" aria-hidden className="gb-ember-dish">
      <defs><radialGradient id="gb-coal"><stop stopColor="#ffb04d" stopOpacity=".75" /><stop offset="1" stopColor="#f07a2c" stopOpacity="0" /></radialGradient></defs>
      <ellipse className="ember-rest" cx="30" cy="24" rx="30" ry="20" fill="url(#gb-coal)" />
      <path d="M10 32C12 42 48 42 50 32Z" fill="var(--brass)" /><ellipse cx="30" cy="32" rx="20" ry="4.6" fill="#80642f" />
      <path d="M19 31Q18 24 25 24T31 31ZM29 32Q29 23 36 24T42 31Z" fill="#4a2519" /><path d="M24 32Q24 20 31 20T37 31Z" fill="#b8431d" />
      <path className="ember-rest" d="M27 30Q27 23 31 23T34 30ZM21 30Q21 27 24 27M35 29Q36 26 39 27" fill="#ff9a3d" stroke="#ffc46b" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}

export function EmberScreen({ night, demo, set, pick }: ScreenProps) {
  const drag = pick.gesto === 'arrastrar'
  const [move, setMove] = useState<[number, number] | null>(null)
  const from = useRef<[number, number]>([0, 0])
  const theirs = useRef<HTMLDivElement>(null)
  if (demo.ember === 'suya' || demo.ember === 'prendida') return <TheirPhone night={night} demo={demo} set={set} pick={pick} />
  const lit = demo.ember === 'leyendo'
  const left = demo.ember === 'dejada'
  return (
    <div className="night gb-screen gb-evening">
      <div className="gb-evening-glow" style={{ opacity: lit ? 0.85 : 0.08 }} aria-hidden />
      <div className="flex items-end justify-center">
        <div ref={theirs} className={`relative -mr-2 mb-1 ${move ? 'gb-target' : ''}`}>
          <Candle color="salvia" lit={false} size={72} wax={0.85} />
          {left && <span className="gb-left-ember fade"><EmberDish size={44} /></span>}
        </div>
        <div className="relative">
          <Candle color="miel" lit={lit} wax={0.55} size={150} smoke={!lit} />
          {demo.ember === 'apagada' && drag && (
            <button
              type="button" className="gb-spark" aria-label={`Llevar la brasa a la vela de ${ADA}`}
              style={move ? { transform: `translate(${move[0]}px, ${move[1]}px)` } : undefined}
              onPointerDown={(event) => { from.current = [event.clientX, event.clientY]; event.currentTarget.setPointerCapture(event.pointerId); setMove([0, 0]) }}
              onPointerMove={(event) => { if (move) setMove([event.clientX - from.current[0], event.clientY - from.current[1]]) }}
              onPointerUp={(event) => {
                const box = theirs.current?.getBoundingClientRect()
                const hit = box && event.clientX > box.left - 24 && event.clientX < box.right + 14 && event.clientY > box.top - 24 && event.clientY < box.bottom + 24
                setMove(null)
                if (hit) set({ ember: 'dejada' })
              }}
              onPointerCancel={() => setMove(null)}
              onClick={(event) => { if (event.detail === 0) set({ ember: 'dejada' }) }}
            />
          )}
        </div>
        <div className="w-[54px]" aria-hidden />
      </div>
      <div className="gb-evening-words" aria-live="polite">
        {lit && <><h2 className="text-[27px] leading-tight italic">Rayuela</h2><p className="quiet mt-2">p. 142 de 600 · leyendo 48 min</p></>}
        {demo.ember === 'apagada' && <div className="fade"><h2 className="display">Buenas noches</h2><p className="quiet mt-3 text-[18px]">{drag ? `Arrastra la brasa hasta la vela de ${ADA} para dejarle tu lumbre.` : `${ADA} aún no ha leído hoy. ¿Le dejas tu lumbre?`}</p></div>}
        {left && <div className="fade"><h2 className="display">Le has dejado lumbre</h2><p className="quiet mt-3 text-[18px]">Si {ADA} lee esta noche, su vela prenderá con la tuya.</p></div>}
      </div>
      <div className="gb-evening-foot">
        {lit && <button type="button" className="btn btn-primary w-full" onClick={() => set({ ember: 'apagada' })}>Apagar la vela</button>}
        {demo.ember === 'apagada' && !drag && <button type="button" className="btn btn-primary w-full" onClick={() => set({ ember: 'dejada' })}>Dejarle la lumbre</button>}
        {demo.ember === 'apagada' && <button type="button" className="btn btn-text self-center" onClick={() => set({ ember: 'leyendo' })}>Esta noche no</button>}
        {left && <button type="button" className="btn btn-soft w-full" onClick={() => set({ ember: 'suya' })}>Ver el móvil de {ADA}</button>}
      </div>
    </div>
  )
}

function TheirPhone({ night, demo, set, pick }: ScreenProps) {
  const lit = demo.ember === 'prendida'
  const [hold, setHold] = useState(0)
  const timer = useRef(0)
  const stop = () => { cancelAnimationFrame(timer.current); setHold(0) }
  useEffect(() => () => cancelAnimationFrame(timer.current), [])
  const begin = () => {
    if (lit) return
    const began = performance.now()
    const tick = (now: number) => {
      const done = Math.max(0, Math.min(1, (now - began) / 900))
      setHold(done)
      if (done < 1) timer.current = requestAnimationFrame(tick)
      else { setHold(0); set({ ember: 'prendida' }) }
    }
    timer.current = requestAnimationFrame(tick)
  }
  return (
    <div className="room room--velas gb-screen" style={{ '--me': 'var(--salvia)', '--you': 'var(--miel)' } as CSSProperties}>
      {pick.aviso === 'si' && !lit && <div className="gb-push fade"><Flame size={20} /><p><strong>Leo te ha dejado lumbre</strong><br />Tu vela puede prender con la suya.</p></div>}
      <HomeTop />
      <Scene
        night={night} day={TODAY} weather="despejado" season="otono" stars={homeStars(lit)} born={lit}
        mineLit={lit} theirsLit={false}
        other={<span className="theirs unlit block"><Candle color="miel" lit={false} wax={0.55} /></span>}
        between={<span className={`gb-between ${lit ? 'is-spent' : ''}`}><EmberDish /></span>}
        mine={
          <button
            type="button" className="gb-hold" aria-label={lit ? 'Tu vela está encendida' : 'Encender tu vela'}
            onPointerDown={begin} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => { if (event.detail === 0) set({ ember: 'prendida' }) }}
          >
            {lit && <span className="gb-leap" aria-hidden />}
            <Candle color="salvia" lit={lit} wax={1} igniting={hold} inviting={!lit} tremble={lit ? 1 : 0} />
          </button>
        }
      />
      <Names left="Leo" right="Tú" leftSays="50 min hoy" rightSays={lit ? 'recién encendida' : 'mantén para encender'} />
      <p className="room-candle-message mx-auto max-w-[19em] text-center leading-snug" aria-live="polite">{lit ? 'Ha prendido con la lumbre de Leo.' : 'Leo te ha dejado lumbre para esta noche.'}</p>
      <div className="h-2" />
      <CurrentBook />
      <Nav at="velas" name="A" />
    </div>
  )
}

/* ── 8 · La última página ── */

function Seal({ colors, half = '', size = 92 }: { colors: string[]; half?: '' | 'left' | 'right'; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} fill="none" aria-hidden className={`gb-seal ${half && `is-${half}`}`}>
      <defs><linearGradient id={`gb-seal-${colors.length}`} x1="0" y1=".2" x2="1" y2=".8">{colors.map((color, i) => <stop key={color} offset={colors.length > 1 ? 0.38 + i * 0.24 : 0} stopColor={color} />)}</linearGradient></defs>
      <path d="M50 6C62 3 69 11 78 16S94 29 92 41 97 59 91 69 80 83 70 90 54 92 43 94 26 89 18 80 6 67 8 55 3 37 12 28 25 14 34 11 44 8 50 6Z" fill={`url(#gb-seal-${colors.length})`} stroke="#2b2a22" strokeOpacity=".25" />
      <circle cx="50" cy="50" r="31" fill="#2b2a22" fillOpacity=".08" stroke="#2b2a22" strokeOpacity=".25" strokeWidth="1.5" />
      <path d="M21 41A31 31 0 0 1 62 22" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M50 73V35M50 63C38 62 34 54 34 46 44 47 50 54 50 63ZM50 54C61 53 66 45 66 37 56 38 50 45 50 54ZM50 37C46 33 46 29 50 24 54 29 54 33 50 37Z" stroke="#2b2a22" strokeOpacity=".62" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const opensOn = (wait: Demo['wait']) => {
  const day = new Date(TODAY)
  // 30 November plus six months is 30 May: no month end to worry about here.
  day.setMonth(day.getMonth() + Number(wait))
  return `${fmt(day)} de ${day.getFullYear()}`
}

export function LastPageScreen({ demo, set, pick }: ScreenProps) {
  const wait = pick.plazo === 'elegir' ? demo.wait : '12'
  const both = pick.fecha !== 'cada'
  const [hold, setHold] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const end = () => { clearTimeout(timer.current); setHold(false) }
  const span = wait === '6' ? 'medio año' : wait === '12' ? 'un año' : 'cinco años'
  if (demo.last === 'escribir' && skipped)
    return (
      <div className="night gb-screen gb-last">
        <h2 className="display">Rayuela ya está en la estantería</h2>
        <p className="quiet">No has dejado ninguna frase.</p>
        <button type="button" className="btn btn-soft w-full" onClick={() => setSkipped(false)}>Escribir una</button>
      </div>
    )
  if (demo.last === 'escribir')
    return (
      <div className="night gb-screen gb-last">
        <p className="eyebrow">Has terminado Rayuela</p>
        <h2 className="display">La última página</h2>
        <p className="quiet">Una frase para {ADA} y para ti. Nadie la leerá hasta que pase {span}.</p>
        <div className="gb-endpaper">
          <textarea id="frase" className="hand" aria-label="Tu frase" maxLength={160} value={demo.phrase} onChange={(event) => set({ phrase: event.currentTarget.value })} />
          <span>30 de noviembre de 2026</span>
        </div>
        {pick.plazo === 'elegir' && (
          <div className="flex justify-center gap-2" role="group" aria-label="Cuándo se abre">
            {([['6', '6 meses'], ['12', '1 año'], ['60', '5 años']] as const).map(([value, label]) => <button key={value} type="button" className="chip" aria-pressed={wait === value} onClick={() => set({ wait: value })}>{label}</button>)}
          </div>
        )}
        <button
          type="button" className={`btn btn-primary gb-press ${hold ? 'is-held' : ''}`} disabled={!demo.phrase.trim()}
          onPointerDown={() => { setHold(true); timer.current = window.setTimeout(() => set({ last: 'sellada' }), 900) }}
          onPointerUp={end} onPointerLeave={end} onPointerCancel={end} onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => { if (event.detail === 0) set({ last: 'sellada' }) }}
        ><span>Mantén para sellarla</span></button>
        <button type="button" className="btn btn-text self-center" onClick={() => setSkipped(true)}>Ahora no</button>
      </div>
    )
  if (demo.last === 'sellada')
    return (
      <div className="night gb-screen gb-last">
        <p className="eyebrow">Rayuela</p>
        <h2 className="display">Sellada</h2>
        <div className="gb-folded"><Seal colors={['var(--me)']} /></div>
        <p className="text-[18px] leading-snug">{both ? `Se abrirá cuando haga ${span} que lo terminasteis los dos.` : `Se abrirá el ${opensOn(wait)}.`}</p>
        <p className="quiet text-[16px]">{both ? `Si ${ADA} no lo termina, se abrirá el ${opensOn(wait)}.` : `La de ${ADA} tendrá su propia fecha.`} Hasta entonces nadie puede leerla. Solo tú puedes borrarla.</p>
        <button type="button" className="btn btn-soft w-full" onClick={() => set({ last: 'cumple' })}>Ir a ese día</button>
      </div>
    )
  const open = demo.last === 'abierta'
  const mine = <div className="unfold"><p className="hand">«{demo.phrase}»</p><p className="gb-sign"><i style={{ background: 'var(--me)' }} />Tú</p></div>
  return (
    <div className="gb-screen gb-last gb-last--day">
      <p className="eyebrow">Hoy hace {span} {both ? 'terminabais' : 'terminabas'}</p>
      <h2 className="display"><em>Rayuela</em></h2>
      {open ? (
        <>
          <div className="gb-opened">
            {both && <div className="unfold"><p className="hand">«Te oí reírte en la página 300 y me esperé para llegar.»</p><p className="gb-sign"><i style={{ background: 'var(--you)' }} />{ADA}</p></div>}
            {(!both || pick.ver !== 'otro') && mine}
            <div className="gb-opened-seal">{(['left', 'right'] as const).map((half) => <Seal key={half} colors={both ? ['var(--me)', 'var(--you)'] : ['var(--me)']} half={half} size={64} />)}</div>
          </div>
          <p className="quiet fade">Se {both && pick.ver !== 'otro' ? 'quedan' : 'queda'} en la última página del libro.</p>
        </>
      ) : (
        <>
          <button type="button" className="gb-folded" aria-label="Romper el sello" onClick={() => set({ last: 'abierta' })}><Seal colors={both ? ['var(--me)', 'var(--you)'] : ['var(--me)']} /></button>
          <p className="text-[18px]">Rompe el sello.</p>
          <p className="quiet text-[16px]">{both ? 'Dentro está lo que os escribisteis al terminar.' : 'Dentro está lo que escribiste al terminar.'}</p>
        </>
      )}
      <Nav at="velas" />
    </div>
  )
}
