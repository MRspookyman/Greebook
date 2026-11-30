import { useEffect, useId, useRef, type PointerEvent } from 'react'

export function chance(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ── The glass ── the same box and arch as the app's WindowScene. */
export const W = 360
export const H = 280
const ARCH = 'M54 274V150a126 126 0 0 1 252 0v124Z'

export interface Stroke {
  by: 'yo' | 'ada'
  points: Array<[number, number]>
}

interface FogProps {
  strokes: Stroke[]
  /** 0 just written, 1 gone. */
  fade: number
  night: boolean
  /** Who is writing; nobody can if it is missing. */
  onStroke?: (points: Array<[number, number]>) => void
  /** Touched without drawing. */
  onTap?: () => void
}

/** Misted glass: a finger clears it, and what it clears runs down a little. */
export function Fog({ strokes, fade, night, onStroke, onTap }: FogProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const current = useRef<Array<[number, number]> | null>(null)
  const paint = useRef(() => {})
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = 2.4
    canvas.width = W * ratio
    canvas.height = H * ratio
    const arch = new Path2D(ARCH)
    const milk = night ? '176, 199, 188' : '247, 250, 245'
    const line = (points: Array<[number, number]>) => {
      ctx.beginPath()
      ctx.moveTo(...points[0])
      for (let i = 1; i < points.length - 1; i++) {
        const [x, y] = points[i]
        const [nx, ny] = points[i + 1]
        ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
      }
      ctx.lineTo(...points[points.length - 1])
      ctx.stroke()
    }
    paint.current = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.clearRect(0, 0, W, H)
      ctx.save()
      ctx.clip(arch)
      const mist = ctx.createRadialGradient(180, 140, 20, 180, 150, 180)
      mist.addColorStop(0, `rgba(${milk}, ${night ? 0.34 : 0.74})`)
      mist.addColorStop(1, `rgba(${milk}, ${night ? 0.52 : 0.94})`)
      ctx.fillStyle = mist
      ctx.fillRect(0, 0, W, H)
      const next = chance(3)
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = `rgba(${night ? '222, 236, 228' : '150, 170, 158'}, ${0.1 + next() * 0.24})`
        ctx.beginPath()
        ctx.arc(54 + next() * 252, 22 + next() * 254, 0.3 + next() * 0.75, 0, 7)
        ctx.fill()
      }
      const all = [...strokes.map((stroke) => stroke.points), ...(current.current ? [current.current] : [])]
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.globalCompositeOperation = 'destination-out'
      for (const [width, alpha] of [[12, 0.3], [9, 0.5], [6.5, 1]]) {
        ctx.lineWidth = width
        ctx.globalAlpha = alpha * (1 - fade)
        for (const points of all) if (points.length) line(points)
      }
      const beads: Array<[number, number]> = []
      ctx.lineWidth = 1.5
      ctx.globalAlpha = 0.8 * (1 - fade)
      for (const [k, points] of all.entries()) {
        const run = chance(k * 17 + points.length)
        for (let i = 9; i < points.length; i += 17) {
          const [x, y] = points[i]
          const length = 8 + run() * 25
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + (run() - 0.5) * 1.5, y + length)
          ctx.stroke()
          beads.push([x, y + length])
        }
      }
      ctx.globalCompositeOperation = 'source-over'
      for (const [x, y] of beads) {
        ctx.globalAlpha = 0.75 * (1 - fade)
        ctx.fillStyle = night ? '#dcece3' : '#8ea79a'
        ctx.beginPath()
        ctx.ellipse(x, y, 1.1, 1.7, 0, 0, 7)
        ctx.fill()
      }
      ctx.restore()
    }
    paint.current()
  }, [strokes, fade, night])

  const where = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect()
    const scale = Math.min(box.width / W, box.height / H)
    return [(event.clientX - box.left - (box.width - W * scale) / 2) / scale, (event.clientY - box.top - (box.height - H * scale) / 2) / scale]
  }
  const finish = (cancelled: boolean) => {
    const points = current.current
    current.current = null
    if (!points) return
    const [x, y] = points[0]
    const moved = points.some(([px, py]) => Math.hypot(px - x, py - y) > 5)
    if (!cancelled && moved) onStroke?.(points)
    else {
      paint.current()
      if (!cancelled) onTap?.()
    }
  }
  return (
    <canvas
      ref={ref}
      className="g2-fog"
      data-live={!!onStroke}
      aria-hidden
      onPointerDown={(event) => {
        if (!onStroke || !event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        current.current = [where(event)]
      }}
      onPointerMove={(event) => {
        if (!current.current) return
        current.current.push(where(event))
        paint.current()
      }}
      onPointerUp={() => finish(false)}
      onPointerCancel={() => finish(true)}
    />
  )
}

/** A heart, already on the glass. */
export const HEART: Stroke = {
  by: 'ada',
  points: Array.from({ length: 46 }, (_, i) => {
    const a = (i / 45) * 2 * Math.PI
    return [180 + 1.75 * 16 * Math.sin(a) ** 3, 88 - 1.75 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]
  }),
}

/* ── Shooting stars ── */

interface Meteor { x: number; y: number; born: number; size: number }

/** Now and then one crosses the glass. With less movement asked for, a single one is drawn and stays. */
export function Meteors({ every, night }: { every: number; night: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = 2
    canvas.width = W * ratio
    canvas.height = H * ratio
    const arch = new Path2D(ARCH)
    const ink = night ? '255, 244, 205' : '150, 116, 48'
    const LIFE = 1150
    const draw = (meteor: Meteor, t: number) => {
      const x = meteor.x - t * 125
      const y = meteor.y + t * 66
      const glow = Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7
      const tail = 56 * meteor.size
      const trail = ctx.createLinearGradient(x, y, x + tail, y - tail * 0.53)
      trail.addColorStop(0, `rgba(${ink}, ${0.95 * glow})`)
      trail.addColorStop(1, `rgba(${ink}, 0)`)
      ctx.strokeStyle = trail
      ctx.lineWidth = 1.7 * meteor.size
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + tail, y - tail * 0.53)
      ctx.stroke()
      const head = ctx.createRadialGradient(x, y, 0, x, y, 7)
      head.addColorStop(0, `rgba(${ink}, ${glow})`)
      head.addColorStop(0.3, `rgba(${ink}, ${0.4 * glow})`)
      head.addColorStop(1, `rgba(${ink}, 0)`)
      ctx.fillStyle = head
      ctx.fillRect(x - 7, y - 7, 14, 14)
    }
    const clear = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, W, H)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      clear()
      draw({ x: 240, y: 55, born: 0, size: 1 }, 0.5)
      return
    }
    let meteors: Meteor[] = []
    let due = 0
    let frame = 0
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (!due) due = now + 500
      if (now > due) {
        meteors.push({ x: 170 + Math.random() * 125, y: 32 + Math.random() * 50, born: now, size: 0.7 + Math.random() * 0.6 })
        due = now + every * (0.55 + Math.random() * 0.9)
      }
      if (!meteors.length) return
      clear()
      ctx.save()
      ctx.clip(arch)
      meteors = meteors.filter((meteor) => now - meteor.born < LIFE)
      for (const meteor of meteors) draw(meteor, (now - meteor.born) / LIFE)
      ctx.restore()
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [every, night])
  return <canvas ref={ref} className="g2-fog" aria-hidden />
}

/* ── The cat ── */

export type Pose = 'dormido' | 'sentado' | 'mirando'
export type Coat = 'negro' | 'naranja' | 'gris'

const COATS: Record<Coat, { fur: string; dark: string; pale: string; line: string; eye: string }> = {
  negro: { fur: '#414a46', dark: '#262d2a', pale: '#616c66', line: '#a9b5ab', eye: '#d5c268' },
  naranja: { fur: '#cf8a4b', dark: '#a9622c', pale: '#f0d9b2', line: '#6d3f20', eye: '#78924f' },
  gris: { fur: '#8e9a97', dark: '#65716f', pale: '#d9ddd5', line: '#414b49', eye: '#c3a24a' },
}

/** One cat, in three poses, in the same plain shapes and fine line as the room. Its feet are at the bottom edge. */
export function Cat({ pose, coat, purring }: { pose: Pose; coat: Coat; purring: boolean }) {
  const { fur, dark, pale, line, eye } = COATS[coat]
  const striped = coat !== 'negro'
  const whiskers = (x: number, y: number) => (
    <path d={`M${x - 5} ${y}l-11 -2M${x - 5} ${y + 2}l-11 1.5M${x + 5} ${y}l11 -2M${x + 5} ${y + 2}l11 1.5`} stroke={line} strokeWidth=".55" opacity=".8" />
  )
  if (pose === 'dormido')
    return (
      <svg viewBox="0 0 124 66" width="104" height="55" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="g2-cat g2-cat-asleep" data-purring={purring}>
        <g className="g2-breath">
          <path d="M16 58C7 43 18 23 43 16C73 7 108 17 116 41C120 54 112 63 99 63H26C20 63 18 62 16 58Z" fill={fur} />
          <path d="M82 62C69 52 73 34 90 31C104 29 115 41 113 53C112 60 106 63 99 63Z" fill={dark} opacity=".34" />
          <path d="M80 60C70 49 76 34 91 31" stroke={line} strokeWidth=".8" opacity=".6" />
          {striped && <path d="M58 13C57 19 58 24 61 28M70 12C69 18 71 23 74 27M82 14C82 19 84 22 87 25" stroke={dark} strokeWidth="3" opacity=".75" />}
        </g>
        {/* The tail comes round and tucks under its chin. */}
        <path d="M112 50C112 61 99 61 85 61H56" stroke={dark} strokeWidth="9" />
        <path d="M112 50C112 60 99 60 85 60H57" stroke={fur} strokeWidth="6.4" />
        {striped && <path d="M98 57v5M85 57.5v5M72 57.5v5" stroke={dark} strokeWidth="2.6" opacity=".7" />}
        <g className="g2-head">
          <path d="M15 47C13 39 16 33 19 30L17.5 18Q18.5 16.500 20 17.500L29 25C33 23.800 38 23.800 42 25L51 17.500Q52.500 16.500 53.500 18L52 30C55 33 58 39 56 47C53 59 18 59 15 47Z" fill={fur} />
          <path className="g2-ear" d="M20.500 21.500L21.500 28.500L26.500 25.500Z" fill={pale} opacity=".65" />
          <path d="M50.500 21.500L49.500 28.500L44.500 25.500Z" fill={pale} opacity=".65" />
          {striped && <path d="M35.500 25v5M31 26.500l.6 3.500M40 26.500l-.6 3.500" stroke={dark} strokeWidth="1.8" opacity=".8" />}
          <ellipse cx="35.500" cy="48.500" rx="10" ry="6" fill={pale} opacity={coat === 'negro' ? 0.5 : 0.8} />
          <path d="M22.500 40.500Q26.500 44 30.500 40.500M40.500 40.500Q44.500 44 48.500 40.500" stroke={line} strokeWidth="1.3" />
          <path d="M33.700 45h3.600l-1.800 2.100Z" fill="#b5746b" />
          <path d="M35.500 47.100v1.200Q33.500 50.800 31.600 49.200M35.500 48.300Q37.500 50.800 39.400 49.200" stroke={line} strokeWidth=".8" />
          {whiskers(35.5, 47)}
        </g>
      </svg>
    )
  if (pose === 'sentado')
    return (
      <svg viewBox="0 0 80 112" width="61" height="85" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="g2-cat" data-purring={purring}>
        <g className="g2-tail g2-tail-side">
          <path d="M52 104C70 107 78 94 70 82" stroke={dark} strokeWidth="8" />
          <path d="M52 104C69 106 76.500 94 69.500 83" stroke={fur} strokeWidth="5.600" />
        </g>
        <path d="M17 104C11 91 16 63 27 49H45C56 63 62 91 56 104Q54 110 46 110H27Q19 110 17 104Z" fill={fur} />
        <path d="M27 52C26 66 29 81 36 89C43 81 46 66 45 52Z" fill={pale} opacity={coat === 'negro' ? 0.45 : 0.85} />
        <path d="M28 76C26 88 26 99 27 109M45 76C47 88 47 99 46 109M36.500 92V109" stroke={line} strokeWidth=".9" opacity=".6" />
        <path d="M20 109Q21 103.500 28 104Q35.500 103.500 36.300 109ZM36.700 109Q37.500 103.500 45 104Q52 103.500 53 109Z" fill={coat === 'negro' ? fur : pale} stroke={line} strokeWidth=".6" strokeOpacity=".5" />
        {striped && <path d="M18.500 74l6 2M16.500 84l6 1.500M16 94l6 .5M54 74l-6 2M56 84l-6 1.500M57 94l-6 .5" stroke={dark} strokeWidth="2.500" opacity=".7" />}
        <g className="g2-head">
          <path d="M15 38C13 29 16 22 19 19L17.500 5.500Q18.500 4 20 5L29.500 13.500C33.500 12.300 38.500 12.300 42.500 13.500L52 5Q53.500 4 54.500 5.500L53 19C56 22 59 29 57 38C54 52 18 52 15 38Z" fill={fur} />
          <path className="g2-ear" d="M20.500 9.500L21.500 17.500L27 14Z" fill={pale} opacity=".65" />
          <path d="M51.500 9.500L50.500 17.500L45 14Z" fill={pale} opacity=".65" />
          {striped && <path d="M36 14v5.500M31 15.500l.7 4M41 15.500l-.7 4" stroke={dark} strokeWidth="1.900" opacity=".8" />}
          <ellipse cx="36" cy="39.500" rx="10.500" ry="6.500" fill={pale} opacity={coat === 'negro' ? 0.5 : 0.85} />
          {purring ? (
            <path d="M22.500 30Q27 34.500 31.500 30M40.500 30Q45 34.500 49.500 30" stroke={line} strokeWidth="1.400" />
          ) : (
            <g className="g2-eyes">
              {[27, 45].map((x) => (
                <g key={x}>
                  <path d={`M${x - 4.6} 30.500Q${x} 24.500 ${x + 4.6} 30.500Q${x} 35.500 ${x - 4.6} 30.500Z`} fill={eye} stroke={dark} strokeWidth=".7" />
                  <ellipse cx={x} cy="30.200" rx="1.300" ry="2.600" fill="#1b1f1d" />
                  <circle cx={x + 0.9} cy="28.900" r=".65" fill="#fff" />
                </g>
              ))}
            </g>
          )}
          <path d="M34 36.500h4l-2 2.300Z" fill="#b5746b" />
          <path d="M36 38.800v1.300Q34 42.800 32 41M36 40.100Q38 42.800 40 41" stroke={line} strokeWidth=".85" />
          {whiskers(36, 38.5)}
        </g>
      </svg>
    )
  return (
    <svg viewBox="0 0 80 140" width="59" height="103" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="g2-cat g2-cat-back" data-purring={purring}>
      <path d="M15 103C9 88 16 62 28 48H44C56 62 63 88 57 103Q55 110 46 110H26Q17 110 15 103Z" fill={fur} />
      <path d="M36 54C35 70 35 88 36 101" stroke={line} strokeWidth=".7" opacity=".4" />
      <path d="M17 106C13 92 22 84 29 91M55 106C59 92 50 84 43 91" stroke={line} strokeWidth=".9" opacity=".55" />
      {striped && <path d="M27 60Q36 65 45 60M23.500 71Q36 77 48.500 71M21 82Q36 88 51 82" stroke={dark} strokeWidth="3" opacity=".65" />}
      {/* From behind there is no face: only where it is looking. */}
      <g className="g2-gaze">
        <path d="M16 36C14 28 17 22 20 19L18.500 6Q19.500 4.500 21 5.500L30 13.500C34 12.300 38 12.300 42 13.500L51 5.500Q52.500 4.500 53.500 6L52 19C55 22 58 28 56 36C53 52 19 52 16 36Z" fill={fur} />
        <path d="M21 10l2 7M51 10l-2 7" stroke={dark} strokeWidth="1.400" opacity=".7" />
        {striped && <path d="M36 15v8M30.500 17l1 6M41.500 17l-1 6" stroke={dark} strokeWidth="2.100" opacity=".75" />}
        <path d="M17 35l-8 .5M17.500 37.500l-7.500 2M55 35l8 .5M54.500 37.500l7.500 2" stroke={line} strokeWidth=".5" opacity=".7" />
      </g>
      {/* The tail hangs over the edge of the sill. */}
      <g className="g2-tail g2-tail-down">
        <path d="M41 106C50 112 42 122 49 133" stroke={dark} strokeWidth="8" />
        <path d="M41 106C49 112 41.500 122 48.500 132.500" stroke={fur} strokeWidth="5.600" />
      </g>
    </svg>
  )
}

/* ── The candle made of both waxes ── */

export const FULL = 60

interface SharedProps {
  /** How many times you have burned together this year, up to `FULL`. */
  times: number
  mix: 'vetas' | 'trenza'
  lit?: boolean
  size?: number
  seed?: number
  chosen?: number | null
  onVein?: (vein: number | null) => void
}

const STEP = 2.2
const FOOT = 212

/** The year's candle: one vein of wax for each time, lowest first. It has no wick until the day it is lit. */
export function SharedCandle({ times, mix, lit = false, size = 120, seed = 1, chosen = null, onVein }: SharedProps) {
  const id = useId()
  const height = 6 + times * STEP
  const top = FOOT - height
  const body = `M38 ${top + 1}Q60 ${top - 5} 82 ${top + 1}V209Q81 217 60 217Q39 217 38 209Z`
  const next = chance(seed * 101)
  const veins = Array.from({ length: times }, (_, i) => {
    const a = next()
    const b = next()
    const share = [0, 100, 22, 78, 50][mix === 'trenza' ? [0, 0, 4, 1, 1, 4][i % 6] : Math.floor(a * 5)]
    const y = FOOT - 2 - (i + 1) * STEP
    const edge = mix === 'trenza'
      ? `M34 ${y + 9}C48 ${y + 8} 70 ${y - 8} 86 ${y - 9}`
      : `M34 ${y + (a - 0.5) * 5}C46 ${y - 3 - b * 3} 56 ${y + 3 + a * 2} 66 ${y + (b - 0.5) * 3}S80 ${y - 2 + a * 3} 86 ${y + (b - 0.5) * 5}`
    return { i, edge, fill: `color-mix(in oklab, var(--me) ${share}%, var(--you))` }
  })
  return (
    <svg
      viewBox="0 0 120 240" width={size} height={size * 2} aria-hidden className="candle"
      style={{ cursor: onVein ? 'pointer' : undefined }}
      onClick={onVein && ((event) => {
        const box = event.currentTarget.getBoundingClientRect()
        const y = ((event.clientY - box.top) / box.height) * 240
        const vein = Math.floor((FOOT - 2 - y) / STEP)
        onVein(vein >= 0 && vein < times ? vein : null)
      })}
    >
      <defs>
        <clipPath id={`${id}body`}><path d={body} /></clipPath>
        <linearGradient id={`${id}round`}>
          <stop stopColor="#26342b" stopOpacity=".34" /><stop offset=".2" stopColor="#fff7df" stopOpacity=".42" />
          <stop offset=".45" stopColor="#fff7df" stopOpacity=".06" /><stop offset=".75" stopColor="#26342b" stopOpacity=".05" />
          <stop offset="1" stopColor="#26342b" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id={`${id}brass`} x2=".9" y2=".6">
          <stop stopColor="color-mix(in srgb, var(--brass), #fff1c1 48%)" /><stop offset=".35" stopColor="var(--brass)" />
          <stop offset=".65" stopColor="color-mix(in srgb, var(--brass), #54401e 32%)" /><stop offset="1" stopColor="var(--brass)" />
        </linearGradient>
        <radialGradient id={`${id}glow`}><stop stopColor="#ffc86c" stopOpacity=".45" /><stop offset=".25" stopColor="#f8bd5c" stopOpacity=".2" /><stop offset=".55" stopColor="#f6b653" stopOpacity=".06" /><stop offset=".8" stopColor="#f6b653" stopOpacity=".012" /><stop offset="1" stopColor="#f6b653" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}warm`}><stop stopColor="#ffe9ad" stopOpacity=".85" /><stop offset=".5" stopColor="#ffd98a" stopOpacity=".35" /><stop offset="1" stopColor="#ffc46a" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}flame`} y1="1" x2=".2" y2="0"><stop stopColor="#d75b25" stopOpacity=".7" /><stop offset=".22" stopColor="#ffab35" /><stop offset=".6" stopColor="#ffdc78" /><stop offset="1" stopColor="#fff1bb" /></linearGradient>
      </defs>
      {lit && <ellipse className="glow" cx="60" cy={top - 26} rx="80" ry="88" fill={`url(#${id}glow)`} />}
      <path d="M18 213.500C18 224 102 224 102 213.500Z" fill={`url(#${id}brass)`} />
      <ellipse cx="60" cy="213.500" rx="42" ry="7.500" fill={`url(#${id}brass)`} />
      <ellipse cx="60" cy="213" rx="35.500" ry="5" fill="color-mix(in srgb, var(--brass), #46371e 28%)" />
      {times > 0 ? (
        <>
          <ellipse cx="58" cy="213" rx="27" ry="4.200" fill="color-mix(in oklab, var(--me), var(--you))" />
          <g clipPath={`url(#${id}body)`}>
            <path d={body} fill={veins[times - 1].fill} />
            {/* Painted from the top down: each lower vein covers the foot of the one above it. */}
            {veins.slice().reverse().map(({ i, edge, fill }) => (
              <path key={i} d={`${edge}V224H34Z`} fill={fill} stroke={i === chosen ? '#fff6d2' : '#3a2c1c'} strokeOpacity={i === chosen ? 1 : 0.13} strokeWidth={i === chosen ? 1.8 : 0.5} />
            ))}
            <path d={body} fill={`url(#${id}round)`} />
            {lit && <ellipse cx="60" cy={top + 12} rx="30" ry="52" fill={`url(#${id}warm)`} />}
          </g>
          <ellipse cx="60" cy={top + 1} rx="21.500" ry="4.200" fill="color-mix(in oklab, color-mix(in oklab, var(--me), var(--you)), #fff7df 35%)" />
          <ellipse cx="60" cy={top + 1.300} rx="15" ry="2.700" fill={lit ? '#ffe9ad' : 'color-mix(in oklab, var(--me), var(--you))'} />
        </>
      ) : (
        <g><ellipse cx="51" cy="213" rx="6" ry="2" fill="var(--you)" /><ellipse cx="68" cy="213.500" rx="7" ry="2.200" fill="var(--me)" /></g>
      )}
      {(lit || times >= FULL) && <path d={`M60 ${top + 1}Q62 ${top - 4} 60 ${top - 11}`} stroke="#2b231c" strokeWidth="2" strokeLinecap="round" fill="none" />}
      {lit && (
        <g transform={`translate(60 ${top - 8})`}>
          <path className="flame" d="M0 1C-12 -3 -12 -19 -5 -33C-2 -39 2 -45 1 -52C10 -40 13 -27 10 -15C9 -7 4 -1 0 1Z" fill={`url(#${id}flame)`} />
          <path className="flame-core" d="M0 -4C-4 -7 -5 -16 -2 -25C0 -29 2 -33 1 -37C6 -28 7 -20 4 -13C3 -8 2 -5 0 -4Z" fill="#fff9df" />
        </g>
      )}
    </svg>
  )
}

/** Stands in for a real photo. */
export const SAMPLE_PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#667f8d"/><stop offset=".6" stop-color="#dfa777"/><stop offset="1" stop-color="#f0cf92"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="#8f9a8c"/><stop offset="1" stop-color="#3e6067"/></linearGradient></defs><rect width="160" height="86" fill="url(#a)"/><circle cx="106" cy="77" r="13" fill="#fbe7b0"/><rect y="84" width="160" height="50" fill="url(#b)"/><path d="M96 89h22M91 96h30M98 103h17M94 110h25" stroke="#f8dda2" stroke-width="1.600" stroke-linecap="round" opacity=".75"/><path d="M0 129Q40 118 88 130T160 125V160H0Z" fill="#bd9d71"/><path d="M34 153l4-19 18-3 5 20Z" fill="#8fae93"/><path d="M45 151l4-18 18-2 2 20Z" fill="#e0ad55"/></svg>',
)}`
