import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ARCH, GLASS_H as H, GLASS_W as W, type Point, type ShownMark } from '@/lib/glass'
import { eveningOf, moonPhase, SKY_H, SKY_W, type Star } from '@/lib/sky'
import type { Season, Weather } from '@/lib/weather'
import { Fog, Meteors } from './Glass'

const MOON_X = 229
const MOON_Y = 67

/** A repeatable source of chance: the window is drawn the same every time. */
function chance(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = matchMedia(query)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    () => matchMedia(query).matches,
  )
}

interface MoonProps {
  at: Date
  x: number
  y: number
  r: number
  color?: string
  dark?: string
  /** Seen from south of the equator it is the other way up. */
  south?: boolean
}

/** The moon as it really is at a moment. */
export function Moon({ at, x, y, r, color = 'var(--room-gold)', dark = 'var(--room-arch-high)', south = false }: MoonProps) {
  const phase = moonPhase(at)
  const waxing = phase < 0.5
  const k = Math.cos(phase * 2 * Math.PI)
  // The edge of the shadow is half an ellipse; its side depends on whether more or less than half is lit.
  const outer = `M0 ${-r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}`
  const inner = `A${Math.abs(k) * r} ${r} 0 0 ${k > 0 === waxing ? 0 : 1} 0 ${-r}Z`
  return (
    <g transform={`translate(${x} ${y}) rotate(${south ? 166 : -14})`}>
      <circle r={r} fill={dark} stroke={color} strokeWidth=".7" strokeOpacity=".55" />
      <path d={outer + inner} fill={color} fillOpacity=".85" />
    </g>
  )
}

/** A four-pointed star, engraved like everything else in the room. */
export function Spark({ x, y, r, className, color = 'var(--room-gold)' }: { x: number; y: number; r: number; className?: string; color?: string }) {
  const w = r * 0.22
  return (
    <path
      className={className}
      d={`M${x} ${y - r}L${x + w} ${y - w}L${x + r} ${y}L${x + w} ${y + w}L${x} ${y + r}L${x - w} ${y + w}L${x - r} ${y}L${x - w} ${y - w}Z`}
      fill={color}
    />
  )
}

interface OutsideProps {
  weather: Weather
  season: Season
  night: boolean
  anniversary: boolean
  /** Drawn still: the living wall and window are off on this phone, or less movement was asked for. */
  still: boolean
}

/** Whether anything behind the glass moves at all: when nothing does, it is drawn once and left alone. */
const moves = ({ weather, season, night, anniversary, still }: OutsideProps) =>
  !still && (weather !== 'despejado' || season === 'otono' || season === 'primavera' || (season === 'verano' && night) || anniversary)

const FRAME_MS = 40

/** What happens behind the glass: one canvas, clipped to the arch, stopped while nobody is looking. */
function Outside(props: OutsideProps) {
  const { weather, season, night, anniversary, still } = props
  const ref = useRef<HTMLCanvasElement>(null)
  const moving = moves(props)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1) * 1.1
    canvas.width = W * ratio
    canvas.height = H * ratio
    const arch = new Path2D(ARCH)
    const next = chance(11)
    const make = (n: number) => Array.from({ length: n }, () => ({ x: next() * W, y: next() * H, z: 0.4 + next() * 0.6, spin: next() * 7 }))
    const drops = make(95), snow = make(80), bits = make(11), gusts = make(9), moths = make(3)
    const cloudInk = night ? '104, 128, 116' : '139, 154, 133'
    const rainInk = night ? '190, 214, 208' : '74, 102, 92'
    const flakeInk = night ? '238, 243, 236' : '255, 255, 255'
    const wet = weather === 'lluvia' || weather === 'tormenta'
    const covered = wet || weather === 'nubes' || weather === 'nieve'
    const breeze = weather === 'viento' ? 3.2 : weather === 'tormenta' ? 2 : 1

    const cloud = (x: number, y: number, s: number, alpha: number) => {
      for (const [dx, dy, r] of [[-28, 5, 18], [-8, -5, 25], [17, -1, 21], [38, 7, 14], [4, 9, 25]] as const) {
        const gx = x + dx * s, gy = y + dy * s, gr = r * s * 1.35
        const shade = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr)
        shade.addColorStop(0, `rgba(${cloudInk}, ${alpha})`)
        shade.addColorStop(0.55, `rgba(${cloudInk}, ${alpha * 0.6})`)
        shade.addColorStop(1, `rgba(${cloudInk}, 0)`)
        ctx.fillStyle = shade
        ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2)
      }
    }

    const paint = (t: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.save()
      ctx.clip(arch)
      if (wet || weather === 'nieve') {
        ctx.fillStyle = night ? 'rgba(8, 20, 18, .3)' : weather === 'nieve' ? 'rgba(196, 208, 201, .5)' : 'rgba(145, 161, 147, .36)'
        ctx.fillRect(0, 0, W, H)
      }
      if (covered || weather === 'viento') {
        const strength = weather === 'viento' ? 0.28 : weather === 'nubes' ? 0.5 : 0.62
        for (let i = 0; i < (covered ? 6 : 3); i++) {
          cloud(((i * 91 + t * (3 + (i % 3) * 1.6) * breeze) % (W + 160)) - 80, 58 + (i % 3) * 25 + (i > 2 ? 9 : 0), 0.85 + (i % 2) * 0.35, strength)
        }
      }
      if (wet) {
        const slant = weather === 'tormenta' ? 0.42 : 0.16
        ctx.lineCap = 'round'
        for (const drop of drops) {
          const y = ((drop.y + t * 250 * drop.z) % (H + 30)) - 15
          const x = (((drop.x - y * slant) % W) + W) % W
          ctx.strokeStyle = `rgba(${rainInk}, ${0.2 + drop.z * 0.35})`
          ctx.lineWidth = 0.5 + drop.z * 0.55
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x - 13 * drop.z * slant, y + 13 * drop.z)
          ctx.stroke()
        }
      }
      // Far-off lightning: two slow swells of light, never a hard flash.
      if (weather === 'tormenta' && !still) {
        const beat = t % 9
        const swell = Math.max(0, 1 - Math.abs(beat - 2) / 0.5) * 0.2 + Math.max(0, 1 - Math.abs(beat - 3.2) / 0.65) * 0.12
        if (swell > 0) {
          ctx.fillStyle = `rgba(228, 232, 206, ${swell})`
          ctx.fillRect(0, 0, W, H)
        }
      }
      if (weather === 'nieve') {
        for (const flake of snow) {
          const y = ((flake.y + t * 17 * flake.z) % (H + 10)) - 5
          const x = (((flake.x + Math.sin(t * 0.8 + flake.spin) * 9) % W) + W) % W
          ctx.fillStyle = `rgba(${flakeInk}, ${0.5 + flake.z * 0.5})`
          ctx.beginPath()
          ctx.arc(x, y, 0.8 + flake.z * 1.5, 0, 7)
          ctx.fill()
        }
      }
      if (weather === 'niebla') {
        const ink = night ? '150, 172, 160' : '247, 245, 234'
        for (let i = 0; i < 5; i++) {
          const y = 75 + i * 42
          const band = ctx.createLinearGradient(0, y - 34, 0, y + 34)
          band.addColorStop(0, `rgba(${ink}, 0)`)
          band.addColorStop(0.5, `rgba(${ink}, ${night ? 0.26 : 0.66})`)
          band.addColorStop(1, `rgba(${ink}, 0)`)
          ctx.fillStyle = band
          ctx.beginPath()
          ctx.ellipse(W / 2 + Math.sin(t * 0.12 + i * 1.7) * 46, y, 210, 34, 0, 0, 7)
          ctx.fill()
        }
      }
      if (weather === 'viento') {
        ctx.lineCap = 'round'
        ctx.lineWidth = 0.9
        for (const gust of gusts) {
          const x = ((gust.x + t * 85 * gust.z) % (W + 140)) - 90
          const y = 45 + gust.y * 0.75
          ctx.strokeStyle = `rgba(${rainInk}, ${0.16 + gust.z * 0.22})`
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.bezierCurveTo(x + 22, y - 5, x + 42, y + 6, x + 64, y)
          if (gust.z > 0.65) ctx.bezierCurveTo(x + 76, y - 4, x + 77, y - 14, x + 68, y - 12)
          ctx.stroke()
        }
      }
      // The season adds one thing of its own, and only in weather where it would be seen.
      if ((season === 'otono' || season === 'primavera') && weather !== 'nieve' && weather !== 'niebla') {
        const leaf = season === 'otono'
        const inks = leaf ? ['#b9702f', '#c9953f', '#94542f'] : ['#e7b9bd', '#f0d4d2', '#dba3ad']
        const s = leaf ? 4.6 : 2.8
        for (const [i, bit] of bits.entries()) {
          const y = ((bit.y + t * (leaf ? 15 : 9) * bit.z) % (H + 20)) - 10
          const x = (((bit.x + t * 5 * breeze + Math.sin(t * 0.9 + bit.spin) * 15) % W) + W) % W
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(Math.sin(t * 0.7 + bit.spin) * 1.4 + bit.spin)
          ctx.globalAlpha = 0.85
          ctx.fillStyle = inks[i % 3]
          ctx.beginPath()
          ctx.moveTo(-s, 0)
          ctx.quadraticCurveTo(0, -s * 0.8, s, 0)
          ctx.quadraticCurveTo(0, s * 0.8, -s, 0)
          ctx.fill()
          ctx.restore()
        }
      }
      if (season === 'verano' && night && !wet && !anniversary) {
        ctx.fillStyle = 'rgba(226, 211, 166, .68)'
        for (const moth of moths) {
          const x = 180 + Math.sin(t * 0.5 * moth.z + moth.spin) * 92
          const y = 125 + Math.cos(t * 0.7 * moth.z + moth.spin * 2) * 52
          const flap = still ? 0.8 : 0.35 + Math.abs(Math.sin(t * 9 + moth.spin)) * 0.65
          ctx.beginPath()
          ctx.ellipse(x - 2.2 * flap, y, 2.5 * flap, 1.8, 0.5, 0, 7)
          ctx.ellipse(x + 2.2 * flap, y, 2.5 * flap, 1.8, -0.5, 0, 7)
          ctx.fill()
        }
      }
      // Your anniversary: two fireflies, one of each wax, going round each other.
      if (anniversary) {
        const css = getComputedStyle(canvas)
        const colors = [css.getPropertyValue('--wax-you').trim() || '#8fae93', css.getPropertyValue('--wax-me').trim() || '#e0ad55']
        for (const [i, color] of colors.entries()) {
          const a = t * 0.55 + i * Math.PI
          const x = 180 + Math.cos(a) * (62 + Math.sin(t * 0.3) * 16)
          const y = 92 + Math.sin(a * 1.4) * 26
          ctx.save()
          ctx.globalAlpha = 0.95 * (still ? 1 : 0.7 + Math.sin(t * 2 + i * 2) * 0.3)
          const halo = ctx.createRadialGradient(x, y, 0, x, y, 26)
          halo.addColorStop(0, color)
          halo.addColorStop(0.25, color)
          halo.addColorStop(1, 'transparent')
          ctx.fillStyle = halo
          ctx.fillRect(x - 26, y - 26, 52, 52)
          ctx.globalAlpha = 1
          ctx.fillStyle = night ? '#fff6cf' : color
          ctx.beginPath()
          ctx.arc(x, y, 2.6, 0, 7)
          ctx.fill()
          ctx.restore()
        }
      }
      ctx.restore()
    }

    if (!moving) {
      paint(2.2)
      return
    }
    let frame = 0
    let last = 0
    let t = 4
    const loop = (at: number) => {
      frame = requestAnimationFrame(loop)
      if (at - last < FRAME_MS) return
      // After a pause it goes on from where it was.
      t += Math.min(0.1, (at - last) / 1000)
      last = at
      paint(t)
    }
    const look = () => {
      cancelAnimationFrame(frame)
      if (document.visibilityState === 'visible') frame = requestAnimationFrame(loop)
    }
    paint(t)
    look()
    document.addEventListener('visibilitychange', look)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', look)
    }
  }, [weather, season, night, anniversary, still, moving])
  return <canvas ref={ref} className="window-outside" data-moving={moving} aria-hidden />
}

/** The branches beside the window follow the year: in flower, full, turned, and bare. */
function Branches({ season }: { season: Season }) {
  if (season === 'invierno')
    return (
      <g stroke="var(--window-bare)" strokeWidth="1" strokeLinecap="round">
        <path d="M31 271c-12-50-8-91 5-129M26 236c-7-4-11-9-13-17M24 211c8-4 13-10 16-18M27 184c-6-4-9-8-10-14M30 163c5-3 8-7 10-12" />
        <path d="M330 273c9-34 9-62 2-87M337 244c6-3 9-7 12-13M338 221c-6-3-9-7-11-12M335 201c4-3 6-6 8-11" opacity=".8" />
        <path d="M11 217l4 1M39 192l2-4M348 230l3-2" stroke="#eef2ea" strokeWidth="2.2" opacity=".75" />
      </g>
    )
  const left = 'M26 238c-16-5-20-20-18-31 13 4 19 16 18 31ZM24 211c14-5 20-17 20-27-14 4-20 14-20 27ZM27 184c-12-6-14-17-12-27 11 5 14 14 12 27ZM32 161c12-6 17-16 16-26-12 4-17 13-16 26Z'
  const right = 'M337 247c13-3 19-13 20-23-13 2-19 11-20 23ZM339 225c-12-3-17-11-18-20 11 2 17 9 18 20ZM337 203c9-5 12-13 11-21-10 4-12 11-11 21Z'
  const leaf = season === 'otono' ? '#a8743d' : 'var(--room-leaf)'
  return (
    <g>
      <g fill={season === 'otono' ? '#bf8344' : 'var(--room-leaf)'} opacity={season === 'verano' ? 0.5 : season === 'otono' ? 0.42 : 0.22}>
        <path d={left} />
        <path d={right} />
      </g>
      <g stroke={leaf} strokeWidth="1" strokeLinecap="round">
        <path d={`M31 271c-12-50-8-91 5-129${left}`} />
        <path d={`M330 273c9-34 9-62 2-87${right}`} opacity=".75" />
      </g>
      {season === 'primavera' &&
        [[36, 141], [9, 206], [44, 183], [15, 157], [332, 185], [356, 224], [321, 204]].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            {[0, 72, 144, 216, 288].map((turn) => (
              <ellipse key={turn} cy="-3" rx="1.8" ry="2.9" fill="#e9bcc2" stroke="#c98f9c" strokeWidth=".35" transform={`rotate(${turn})`} />
            ))}
            <circle r="1.1" fill="#c79a45" />
          </g>
        ))}
    </g>
  )
}

/** Ice growing inwards from the edge of the glass. */
const FROST = (() => {
  const next = chance(5)
  const paths: string[] = []
  const many = 58
  for (let i = 0; i < many; i++) {
    // Along the arch: up the left side, over the top, and down the right.
    const t = i / (many - 1)
    let x: number, y: number, nx: number, ny: number
    if (t < 0.24) [x, y, nx, ny] = [54, 272 - (t / 0.24) * 122, 1, -0.25]
    else if (t > 0.76) [x, y, nx, ny] = [306, 150 + ((t - 0.76) / 0.24) * 122, -1, -0.25]
    else {
      const a = Math.PI + ((t - 0.24) / 0.52) * Math.PI
      ;[x, y, nx, ny] = [180 + Math.cos(a) * 126, 150 + Math.sin(a) * 126, -Math.cos(a), -Math.sin(a)]
    }
    const reach = 5 + next() ** 2 * 27
    const turn = (next() - 0.5) * 0.9
    const dx = nx * Math.cos(turn) - ny * Math.sin(turn)
    const dy = nx * Math.sin(turn) + ny * Math.cos(turn)
    const to = (n: number) => n.toFixed(1)
    paths.push(`M${to(x)} ${to(y)}l${to(dx * reach)} ${to(dy * reach)}`)
    for (const at of [0.35, 0.6, 0.8]) {
      const root = `M${to(x + dx * reach * at)} ${to(y + dy * reach * at)}`
      const s = reach * 0.3 * (1.1 - at)
      paths.push(`${root}l${to((dx * 0.6 - dy * 0.8) * s)} ${to((dy * 0.6 + dx * 0.8) * s)}${root}l${to((dx * 0.6 + dy * 0.8) * s)} ${to((dy * 0.6 - dx * 0.8) * s)}`)
    }
  }
  return paths.join('')
})()

/** The whole sky is taller than the window: its stars are folded into the arch, clear of the moon. */
function inWindow(star: Star): [number, number] {
  const y = 40 + (star.y / SKY_H) * 102
  const half = y < 150 ? Math.sqrt(Math.max(0, 118 ** 2 - (150 - y) ** 2)) - 4 : 114
  const x = 180 + ((star.x / SKY_W - 0.5) / 0.5) * half
  const d = Math.hypot(x - MOON_X, y - MOON_Y)
  return d >= 19 ? [x, y] : d < 0.5 ? [MOON_X - 19, MOON_Y] : [MOON_X + ((x - MOON_X) / d) * 19, MOON_Y + ((y - MOON_Y) / d) * 19]
}

/** The nights whose star has already been seen rising on this phone. */
const BORN = 'gb.estrella'
const seenRising = (day: string) => {
  try {
    return localStorage.getItem(BORN) === day
  } catch {
    return true
  }
}

interface Props {
  /** The night it is. */
  tonight: string
  /** What the weather is like outside, if it is known. */
  weather: Weather | null
  season: Season
  south: boolean
  anniversary: boolean
  /** This year's, oldest first: the newest are shown. */
  stars: Star[]
  /** The wall and the window move on this phone. */
  living: boolean
  /** Shooting stars cross it now and then. */
  falling?: boolean
  /** It is misted over, with this written on it. */
  marks?: ShownMark[] | null
  /** Writing on it. */
  onStroke?: (points: Point[]) => void
  label?: string
  /** Touched as a whole, when it isn't for writing. */
  onOpen?: () => void
}

const SHOWN = 40
const VEIL: Record<Weather, number> = { despejado: 1, viento: 1, nubes: 0.55, nieve: 0.4, niebla: 0.22, lluvia: 0.22, tormenta: 0.22 }

/** The window behind the candles: the real weather, the season, tonight's moon, and the stars of your nights. */
export function WindowScene({ tonight, weather, season, south, anniversary, stars, living, falling = false, marks, onStroke, label, onOpen }: Props) {
  const id = useId()
  const night = useMedia('(prefers-color-scheme: dark)')
  const still = useMedia('(prefers-reduced-motion: reduce)') || !living
  const shown = useMemo(() => stars.slice(-SHOWN).map((star) => ({ star, at: inWindow(star) })), [stars])
  const newest = shown.at(-1)?.star.day === tonight
  // Tonight's star rises once; after that it is simply there.
  const [risen] = useState(() => seenRising(tonight))
  useEffect(() => {
    if (!newest) return
    try {
      localStorage.setItem(BORN, tonight)
    } catch {
      // Without storage it is there from the start (see seenRising).
    }
  }, [newest, tonight])
  return (
    <div className="window-scene">
      <svg className="window-art" viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden>
        <defs>
          <linearGradient id={`${id}wall`} x1="180" y1="16" x2="180" y2="275" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--room-arch-high)" />
            <stop offset="1" stopColor="var(--room-arch-low)" />
          </linearGradient>
        </defs>
        <path d="M46 275V150a134 134 0 0 1 268 0v125Z" fill={`url(#${id}wall)`} />
        <g className="window-heavens" opacity={VEIL[weather ?? 'despejado']}>
          <Moon at={eveningOf(tonight)} x={MOON_X} y={MOON_Y} r={13} south={south} />
          {shown.map(({ star, at: [x, y] }) =>
            star.day === tonight ? (
              <Spark key={star.day} x={x} y={y} r={6} className={risen ? undefined : 'star-born'} />
            ) : star.book ? (
              <Spark key={star.day} x={x} y={y} r={2.8 + star.size * 1.4} />
            ) : (
              <circle key={star.day} cx={x} cy={y} r={0.7 + star.size * 0.6} fill="var(--room-gold)" />
            ),
          )}
        </g>
      </svg>
      <Outside weather={weather ?? 'despejado'} season={season} night={night} anniversary={anniversary} still={still} />
      {falling && <Meteors night={night} still={still} />}
      <svg className="window-art" viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden>
        <defs>
          <radialGradient id={`${id}light`}>
            <stop stopColor="#f6cf87" stopOpacity=".45" />
            <stop offset="1" stopColor="#f6cf87" stopOpacity="0" />
          </radialGradient>
        </defs>
        {season === 'invierno' && <path d={FROST} stroke="var(--window-frost)" strokeWidth=".7" strokeLinecap="round" />}
        <ellipse className="room-wall-light" cx="185" cy="171" rx="145" ry="128" fill={`url(#${id}light)`} />
        <path d="M54 274V150a126 126 0 0 1 252 0v124" stroke="var(--room-arch-line)" strokeWidth=".8" />
        <path d="M42 275V150a138 138 0 0 1 276 0v125" stroke="var(--room-arch-line)" strokeWidth=".6" opacity=".65" />
        <Branches season={season} />
      </svg>
      {marks && <Fog marks={marks} night={night} onStroke={onStroke} />}
      {onOpen && <button type="button" className="window-open" aria-label={label} onClick={onOpen} />}
    </div>
  )
}
