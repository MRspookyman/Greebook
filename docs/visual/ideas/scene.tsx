import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Candle } from '../../../src/ui/Candle'
import { Plank } from '../../../src/ui/Shelf'
import { chance, moonPhase, type Star } from './data'

export type Weather = 'despejado' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla' | 'viento'
export type Season = 'primavera' | 'verano' | 'otono' | 'invierno'

/** The moon as it really is on a day. Waxing is lit on the right, as seen from the northern hemisphere. */
export function Moon({ day, x, y, r, color = 'var(--room-gold)', dark = 'var(--room-arch-high)' }: { day: Date; x: number; y: number; r: number; color?: string; dark?: string }) {
  const phase = moonPhase(day)
  const waxing = phase < 0.5
  const k = Math.cos(phase * 2 * Math.PI)
  // The terminator is half an ellipse; its side depends on whether more or less than half is lit.
  const outer = `M0 ${-r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}`
  const inner = `A${Math.abs(k) * r} ${r} 0 0 ${(k > 0) === waxing ? 0 : 1} 0 ${-r}Z`
  return (
    <g transform={`translate(${x} ${y}) rotate(-14)`}>
      <circle r={r} fill={dark} stroke={color} strokeWidth=".7" strokeOpacity=".55" />
      <path d={outer + inner} fill={color} fillOpacity=".85" />
    </g>
  )
}

/** A four-pointed star, engraved like the ones the room already has. */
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

const W = 360
const H = 280
const ARCH = 'M54 274V150a126 126 0 0 1 252 0v124Z'

interface Flake { x: number; y: number; z: number; spin: number }

/**
 * What falls behind the glass. One canvas, clipped to the arch, at 30 frames a second, and a still drawing
 * when less movement is asked for. `theirs` gives the left half its own weather.
 */
function Outside({ weather, theirs, season, night, anniversary }: { weather: Weather; theirs: Weather | null; season: Season; night: boolean; anniversary: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1) * 1.15
    canvas.width = W * ratio
    canvas.height = H * ratio
    const arch = new Path2D(ARCH)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const next = chance(11)
    const make = (n: number): Flake[] => Array.from({ length: n }, () => ({ x: next() * W, y: next() * H, z: 0.4 + next() * 0.6, spin: next() * 7 }))
    const drops = make(95), snow = make(80), bits = make(11), gusts = make(9), moths = make(3)
    const css = getComputedStyle(canvas)
    const me = css.getPropertyValue('--me').trim() || '#e0ad55'
    const you = css.getPropertyValue('--you').trim() || '#8fae93'
    const cloudInk = night ? '104, 128, 116' : '139, 154, 133'
    const rainInk = night ? '190, 214, 208' : '74, 102, 92'
    const flakeInk = night ? '238, 243, 236' : '255, 255, 255'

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

    const draw = (kind: Weather, t: number) => {
      const wet = kind === 'lluvia' || kind === 'tormenta'
      const covered = wet || kind === 'nubes' || kind === 'nieve'
      const breeze = kind === 'viento' ? 3.2 : kind === 'tormenta' ? 2 : 1
      if (wet || kind === 'nieve') {
        ctx.fillStyle = night ? 'rgba(8, 20, 18, .3)' : kind === 'nieve' ? 'rgba(196, 208, 201, .5)' : 'rgba(145, 161, 147, .36)'
        ctx.fillRect(0, 0, W, H)
      }
      if (covered || kind === 'viento') {
        const strength = kind === 'viento' ? 0.28 : kind === 'nubes' ? 0.5 : 0.62
        for (let i = 0; i < (covered ? 6 : 3); i++) {
          const speed = (3 + (i % 3) * 1.6) * breeze
          cloud(((i * 91 + t * speed) % (W + 160)) - 80, 58 + (i % 3) * 25 + (i > 2 ? 9 : 0), 0.85 + (i % 2) * 0.35, strength)
        }
      }
      if (wet) {
        const slant = kind === 'tormenta' ? 0.42 : 0.16
        ctx.lineCap = 'round'
        for (const drop of drops) {
          const y = (drop.y + t * 250 * drop.z) % (H + 30) - 15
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
      if (kind === 'tormenta') {
        const beat = t % 9
        const swell = Math.max(0, 1 - Math.abs(beat - 2) / 0.5) * 0.2 + Math.max(0, 1 - Math.abs(beat - 3.2) / 0.65) * 0.12
        if (swell > 0) {
          ctx.fillStyle = `rgba(228, 232, 206, ${swell})`
          ctx.fillRect(0, 0, W, H)
        }
      }
      if (kind === 'nieve') {
        for (const flake of snow) {
          const y = (flake.y + t * 17 * flake.z) % (H + 10) - 5
          const x = (((flake.x + Math.sin(t * 0.8 + flake.spin) * 9) % W) + W) % W
          ctx.fillStyle = `rgba(${flakeInk}, ${0.5 + flake.z * 0.5})`
          ctx.beginPath()
          ctx.arc(x, y, 0.8 + flake.z * 1.5, 0, 7)
          ctx.fill()
        }
      }
      if (kind === 'niebla') {
        for (let i = 0; i < 5; i++) {
          const y = 75 + i * 42
          const x = Math.sin(t * 0.12 + i * 1.7) * 46
          const band = ctx.createLinearGradient(0, y - 34, 0, y + 34)
          const ink = night ? '150, 172, 160' : '247, 245, 234'
          band.addColorStop(0, `rgba(${ink}, 0)`)
          band.addColorStop(0.5, `rgba(${ink}, ${night ? 0.26 : 0.66})`)
          band.addColorStop(1, `rgba(${ink}, 0)`)
          ctx.fillStyle = band
          ctx.beginPath()
          ctx.ellipse(W / 2 + x, y, 210, 34, 0, 0, 7)
          ctx.fill()
        }
      }
      if (kind === 'viento') {
        ctx.lineCap = 'round'
        for (const gust of gusts) {
          const x = ((gust.x + t * 85 * gust.z) % (W + 140)) - 90
          const y = 45 + gust.y * 0.75
          ctx.strokeStyle = `rgba(${rainInk}, ${0.16 + gust.z * 0.22})`
          ctx.lineWidth = 0.9
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.bezierCurveTo(x + 22, y - 5, x + 42, y + 6, x + 64, y)
          if (gust.z > 0.65) ctx.bezierCurveTo(x + 76, y - 4, x + 77, y - 14, x + 68, y - 12)
          ctx.stroke()
        }
      }
      // The season adds one thing of its own, and only in weather where it would be seen.
      if ((season === 'otono' || season === 'primavera') && kind !== 'nieve' && kind !== 'niebla') {
        for (const [i, bit] of bits.entries()) {
          const fall = season === 'otono' ? 15 : 9
          const y = (bit.y + t * fall * bit.z) % (H + 20) - 10
          const x = (((bit.x + t * 5 * breeze + Math.sin(t * 0.9 + bit.spin) * 15) % W) + W) % W
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(Math.sin(t * 0.7 + bit.spin) * 1.4 + bit.spin)
          ctx.fillStyle = season === 'otono' ? ['#b9702f', '#c9953f', '#94542f'][i % 3] : ['#e7b9bd', '#f0d4d2', '#dba3ad'][i % 3]
          ctx.globalAlpha *= 0.85
          const s = season === 'otono' ? 4.6 : 2.8
          ctx.beginPath()
          ctx.moveTo(-s, 0)
          ctx.quadraticCurveTo(0, -s * 0.8, s, 0)
          ctx.quadraticCurveTo(0, s * 0.8, -s, 0)
          ctx.fill()
          ctx.restore()
        }
      }
      if (season === 'verano' && night && !wet && !anniversary) {
        for (const moth of moths) {
          const x = 180 + Math.sin(t * 0.5 * moth.z + moth.spin) * 92
          const y = 125 + Math.cos(t * 0.7 * moth.z + moth.spin * 2) * 52
          const flap = still ? 0.8 : 0.35 + Math.abs(Math.sin(t * 9 + moth.spin)) * 0.65
          ctx.fillStyle = 'rgba(226, 211, 166, .68)'
          ctx.beginPath()
          ctx.ellipse(x - 2.2 * flap, y, 2.5 * flap, 1.8, 0.5, 0, 7)
          ctx.ellipse(x + 2.2 * flap, y, 2.5 * flap, 1.8, -0.5, 0, 7)
          ctx.fill()
        }
      }
    }

    const paint = (t: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.save()
      ctx.clip(arch)
      if (theirs && theirs !== weather) {
        // The two weathers meet behind the candles, each on its own side.
        for (const [kind, x, width] of [[theirs, 0, W / 2], [weather, W / 2, W / 2]] as const) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, 0, width, H)
          ctx.clip()
          draw(kind, t)
          ctx.restore()
        }
        const seam = ctx.createLinearGradient(0, 30, 0, H)
        seam.addColorStop(0, 'rgba(190, 166, 108, .75)')
        seam.addColorStop(1, 'rgba(190, 166, 108, .12)')
        ctx.strokeStyle = seam
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.moveTo(W / 2, 24)
        ctx.lineTo(W / 2, H)
        ctx.stroke()
      } else draw(weather, t)
      if (anniversary) {
        for (const [i, color] of [you, me].entries()) {
          const a = t * 0.55 + i * Math.PI
          const x = 180 + Math.cos(a) * (62 + Math.sin(t * 0.3) * 16)
          const y = 92 + Math.sin(a * 1.4) * 26
          const pulse = 0.7 + Math.sin(t * 2 + i * 2) * 0.3
          const halo = ctx.createRadialGradient(x, y, 0, x, y, 26)
          halo.addColorStop(0, color)
          halo.addColorStop(0.25, color)
          halo.addColorStop(1, 'transparent')
          ctx.globalAlpha = 0.95 * pulse
          ctx.fillStyle = halo
          ctx.fillRect(x - 26, y - 26, 52, 52)
          ctx.globalAlpha = 1
          ctx.fillStyle = night ? '#fff6cf' : color
          ctx.beginPath()
          ctx.arc(x, y, 2.6, 0, 7)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    if (still) {
      paint(2.2)
      return
    }
    let frame = 0
    let last = -100
    const began = performance.now()
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < 33) return
      last = now
      paint((now - began) / 1000 + 4)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [weather, theirs, season, night, anniversary])
  return <canvas ref={ref} className="gb-outside" aria-hidden />
}

const PLANT: Record<Season, { leaf: string; fill: string; opacity: number }> = {
  primavera: { leaf: 'var(--room-leaf)', fill: '#a9b98c', opacity: 0.25 },
  verano: { leaf: 'var(--room-leaf)', fill: 'var(--room-leaf)', opacity: 0.5 },
  otono: { leaf: '#a8743d', fill: '#bf8344', opacity: 0.42 },
  invierno: { leaf: '#84938a', fill: 'none', opacity: 0 },
}

/** The branches beside the window follow the year: in flower, full, turned, and bare. */
function Branches({ season }: { season: Season }) {
  const { leaf, fill, opacity } = PLANT[season]
  if (season === 'invierno')
    return (
      <g stroke={leaf} strokeWidth="1" strokeLinecap="round">
        <path d="M31 271c-12-50-8-91 5-129M26 236c-7-4-11-9-13-17M24 211c8-4 13-10 16-18M27 184c-6-4-9-8-10-14M30 163c5-3 8-7 10-12" />
        <path d="M330 273c9-34 9-62 2-87M337 244c6-3 9-7 12-13M338 221c-6-3-9-7-11-12M335 201c4-3 6-6 8-11" opacity=".8" />
        <path d="M11 217l4 1M39 192l2-4M348 230l3-2" stroke="#eef2ea" strokeWidth="2.2" opacity=".75" />
      </g>
    )
  const left = 'M26 238c-16-5-20-20-18-31 13 4 19 16 18 31ZM24 211c14-5 20-17 20-27-14 4-20 14-20 27ZM27 184c-12-6-14-17-12-27 11 5 14 14 12 27ZM32 161c12-6 17-16 16-26-12 4-17 13-16 26Z'
  const right = 'M337 247c13-3 19-13 20-23-13 2-19 11-20 23ZM339 225c-12-3-17-11-18-20 11 2 17 9 18 20ZM337 203c9-5 12-13 11-21-10 4-12 11-11 21Z'
  return (
    <g>
      <g fill={fill} opacity={opacity}><path d={left} /><path d={right} /></g>
      <g stroke={leaf} strokeWidth="1" strokeLinecap="round">
        <path d={`M31 271c-12-50-8-91 5-129${left}`} />
        <path d={`M330 273c9-34 9-62 2-87${right}`} opacity=".75" />
      </g>
      {season === 'primavera' &&
        [[36, 141], [9, 206], [44, 183], [15, 157], [332, 185], [356, 224], [321, 204]].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-3" rx="1.8" ry="2.9" fill="#e9bcc2" stroke="#c98f9c" strokeWidth=".35" transform={`rotate(${a})`} />)}
            <circle r="1.1" fill="#c79a45" />
          </g>
        ))}
    </g>
  )
}

/** Ice growing from the edge of the glass, drawn once from chance. */
function Frost({ night }: { night: boolean }) {
  const next = chance(5)
  const paths: string[] = []
  for (let i = 0; i < 58; i++) {
    // Along the arch: up the left side, over the top, and down the right.
    const t = i / 57
    let x: number, y: number, nx: number, ny: number
    if (t < 0.24) { x = 54; y = 272 - (t / 0.24) * 122; nx = 1; ny = -0.25 }
    else if (t > 0.76) { x = 306; y = 150 + ((t - 0.76) / 0.24) * 122; nx = -1; ny = -0.25 }
    else {
      const a = Math.PI + ((t - 0.24) / 0.52) * Math.PI
      x = 180 + Math.cos(a) * 126; y = 150 + Math.sin(a) * 126; nx = -Math.cos(a); ny = -Math.sin(a)
    }
    const reach = 5 + next() ** 2 * 27
    const turn = (next() - 0.5) * 0.9
    const dx = nx * Math.cos(turn) - ny * Math.sin(turn)
    const dy = nx * Math.sin(turn) + ny * Math.cos(turn)
    paths.push(`M${x} ${y}L${x + dx * reach} ${y + dy * reach}`)
    for (const at of [0.35, 0.6, 0.8]) {
      const bx = x + dx * reach * at, by = y + dy * reach * at
      const s = reach * 0.3 * (1.1 - at)
      paths.push(`M${bx} ${by}l${(dx * 0.6 - dy * 0.8) * s} ${(dy * 0.6 + dx * 0.8) * s}M${bx} ${by}l${(dx * 0.6 + dy * 0.8) * s} ${(dy * 0.6 - dx * 0.8) * s}`)
    }
  }
  return <path d={paths.join('')} stroke={night ? '#dbe8e0' : '#ffffff'} strokeWidth=".7" strokeLinecap="round" opacity={night ? 0.42 : 0.95} />
}

interface SceneProps {
  night: boolean
  day: Date
  weather: Weather
  theirs?: Weather | null
  season: Season
  anniversary?: boolean
  stars?: Star[]
  /** The last star has just been lit: it climbs from between the candles. */
  born?: boolean
  mineLit: boolean
  theirsLit: boolean
  mineWax?: number
  theirsWax?: number
  onWindow?: () => void
  windowLabel?: string
  /** Something standing between the candles. */
  between?: ReactNode
  mine?: ReactNode
  other?: ReactNode
}

/** The room's arch and its two real candles, with the window alive behind them. */
export function Scene(p: SceneProps) {
  const id = useId()
  // Each half of a shared window veils its own stars.
  const veil = (w: Weather) => (w === 'despejado' || w === 'viento' ? 1 : w === 'nubes' ? 0.55 : w === 'nieve' ? 0.4 : 0.22)
  const halves = p.theirs ? ([[p.theirs, 0], [p.weather, W / 2]] as const) : ([[p.weather, 0]] as const)
  const stars = p.stars ?? []
  // The arch is narrower than the whole sky: the stars are folded into its upper part.
  const place = (star: Star): [number, number] => {
    const y = 40 + star.y * 1.02
    const half = y < 150 ? Math.sqrt(Math.max(0, 118 ** 2 - (150 - y) ** 2)) - 4 : 114
    return [180 + ((star.x - 50) / 50) * half, y]
  }
  return (
    <section className="sill relative" data-lit={p.mineLit || p.theirsLit ? 'true' : 'false'}>
      <div className="room-candle-stage">
        <div className="gb-window">
          <svg className="gb-window-art" viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden>
            <defs>
              <linearGradient id={id + 'wall'} x1="180" y1="16" x2="180" y2="275" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--room-arch-high)" />
                <stop offset="1" stopColor="var(--room-arch-low)" />
              </linearGradient>
            </defs>
            <path d="M46 275V150a134 134 0 0 1 268 0v125Z" fill={`url(#${id}wall)`} />
            {halves.map(([weather, from], side) => (
            <g key={side} opacity={veil(weather)} className="gb-heavens" clipPath={p.theirs ? `url(#${id}half${side})` : undefined}>
              <clipPath id={`${id}half${side}`}><rect x={from} width={W / 2} height={H} /></clipPath>
              <Moon day={p.day} x={229} y={67} r={13} />
              {stars.map((star, i) => {
                const [x, y] = place(star)
                // Nothing is drawn over the moon.
                if (Math.hypot(x - 229, y - 67) < 21) return null
                const last = p.born && i === stars.length - 1
                return star.size > 1.4 || last
                  ? <Spark key={i} x={x} y={y} r={last ? 6 : star.size * 2} className={last ? 'gb-born' : 'gb-twinkle'} />
                  : <circle key={i} cx={x} cy={y} r={star.size * 0.85} fill="var(--room-gold)" className="gb-twinkle" />
              })}
            </g>
            ))}
          </svg>
          <Outside weather={p.weather} theirs={p.theirs ?? null} season={p.season} night={p.night} anniversary={!!p.anniversary} />
          <svg className="gb-window-art" viewBox={`0 0 ${W} ${H}`} fill="none" aria-hidden>
            <defs>
              <radialGradient id={id + 'light'}>
                <stop stopColor="#f6cf87" stopOpacity=".45" />
                <stop offset="1" stopColor="#f6cf87" stopOpacity="0" />
              </radialGradient>
            </defs>
            {p.season === 'invierno' && <Frost night={p.night} />}
            <ellipse className="room-wall-light" cx="185" cy="171" rx="145" ry="128" fill={`url(#${id}light)`} />
            <path d="M54 274V150a126 126 0 0 1 252 0v124" stroke="var(--room-arch-line)" strokeWidth=".8" />
            <path d="M42 275V150a138 138 0 0 1 276 0v125" stroke="var(--room-arch-line)" strokeWidth=".6" opacity=".65" />
            <Branches season={p.season} />
          </svg>
          {p.onWindow && <button type="button" className="gb-window-tap" aria-label={p.windowLabel} onClick={p.onWindow} />}
        </div>
        <div className="room-candles gb-candles relative flex items-end justify-center">
          <div className="gb-candle">
            {p.other ?? <span className={`theirs block ${p.theirsLit ? '' : 'unlit'}`}><Candle color="salvia" lit={p.theirsLit} wax={p.theirsWax ?? 0.82} lean={p.mineLit ? 1 : 0} /></span>}
          </div>
          {p.between}
          <div className="gb-candle">{p.mine ?? <Candle color="miel" lit={p.mineLit} wax={p.mineWax ?? 0.64} lean={p.theirsLit ? -1 : 0} />}</div>
        </div>
        <Plank />
      </div>
    </section>
  )
}
