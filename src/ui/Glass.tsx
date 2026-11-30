import { useEffect, useRef, type PointerEvent } from 'react'
import { ARCH, GLASS_H, GLASS_W, type Point, type ShownMark } from '@/lib/glass'
import { hash } from '@/lib/shelf'

/** A number from 0 to 1 that is always the same for the same thing. */
const fixed = (text: string) => (hash(text) % 1000) / 1000

/** The mist's own droplets: drawn the same every time. */
const DROPLETS = Array.from({ length: 420 }, (_, i) => ({
  x: 54 + fixed(`x${i}`) * 252, y: 22 + fixed(`y${i}`) * 254, r: 0.3 + fixed(`r${i}`) * 0.75, ink: 0.1 + fixed(`i${i}`) * 0.24,
}))

interface FogProps {
  marks: ShownMark[]
  night: boolean
  /** Writing with a finger; without it the glass is only looked at. */
  onStroke?: (points: Point[]) => void
}

/** Misted glass: a finger clears it, and what it clears runs down a little. */
export function Fog({ marks, night, onStroke }: FogProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const current = useRef<Point[] | null>(null)
  const paint = useRef(() => {})
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(3, (window.devicePixelRatio || 1) * 1.45)
    if (canvas.width !== Math.round(GLASS_W * ratio)) {
      canvas.width = Math.round(GLASS_W * ratio)
      canvas.height = Math.round(GLASS_H * ratio)
    }
    const arch = new Path2D(ARCH)
    const milk = night ? '176, 199, 188' : '247, 250, 245'
    const line = (points: Point[]) => {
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
      ctx.clearRect(0, 0, GLASS_W, GLASS_H)
      ctx.save()
      ctx.clip(arch)
      const mist = ctx.createRadialGradient(180, 140, 20, 180, 150, 180)
      mist.addColorStop(0, `rgba(${milk}, ${night ? 0.34 : 0.74})`)
      mist.addColorStop(1, `rgba(${milk}, ${night ? 0.52 : 0.94})`)
      ctx.fillStyle = mist
      ctx.fillRect(0, 0, GLASS_W, GLASS_H)
      for (const { x, y, r, ink } of DROPLETS) {
        ctx.fillStyle = `rgba(${night ? '222, 236, 228' : '150, 170, 158'}, ${ink})`
        ctx.beginPath()
        ctx.arc(x, y, r, 0, 7)
        ctx.fill()
      }
      const all = current.current?.length ? [...marks, { points: current.current, fade: 0 }] : marks
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.globalCompositeOperation = 'destination-out'
      for (const [width, alpha] of [[12, 0.3], [9, 0.5], [6.5, 1]]) {
        ctx.lineWidth = width
        for (const { points, fade } of all) {
          ctx.globalAlpha = alpha * (1 - fade)
          line(points)
        }
      }
      // By day what is behind is almost as pale as the mist: the wet glass needs a shade of its own to be read.
      if (!night) {
        ctx.globalCompositeOperation = 'source-over'
        ctx.strokeStyle = '#476153'
        for (const [width, alpha] of [[9, 0.1], [6, 0.3]]) {
          ctx.lineWidth = width
          for (const { points, fade } of all) {
            ctx.globalAlpha = alpha * (1 - fade)
            line(points)
          }
        }
        ctx.globalCompositeOperation = 'destination-out'
      }
      // Here and there a drop runs down from a stroke: from the same places, however it was drawn.
      const beads: Array<{ x: number; y: number; alpha: number }> = []
      ctx.lineWidth = 1.5
      for (const { points, fade } of all) {
        let walked = 0
        let due = 34
        for (let i = 1; i < points.length; i++) {
          const [x, y] = points[i]
          walked += Math.hypot(x - points[i - 1][0], y - points[i - 1][1])
          if (walked < due) continue
          const chance = fixed(`${Math.round(points[0][0])},${Math.round(points[0][1])},${beads.length}`)
          const end = y + 8 + chance * 25
          due = walked + 48 + chance * 30
          ctx.globalAlpha = 0.8 * (1 - fade)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + chance - 0.5, end)
          ctx.stroke()
          beads.push({ x, y: end, alpha: 0.75 * (1 - fade) })
        }
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = night ? '#dcece3' : '#8ea79a'
      for (const { x, y, alpha } of beads) {
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.ellipse(x, y, 1.1, 1.7, 0, 0, 7)
        ctx.fill()
      }
      ctx.restore()
    }
    paint.current()
  }, [marks, night])

  const where = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    const scale = Math.min(box.width / GLASS_W, box.height / GLASS_H)
    return [
      (event.clientX - box.left - (box.width - GLASS_W * scale) / 2) / scale,
      (event.clientY - box.top - (box.height - GLASS_H * scale) / 2) / scale,
    ]
  }
  const lift = (kept: boolean) => {
    const points = current.current
    current.current = null
    if (!points) return
    if (kept) onStroke?.(points)
    // Whatever was kept comes back among the marks; the rest is gone.
    paint.current()
  }
  return (
    <canvas
      ref={ref}
      className="window-outside window-glass"
      data-writable={!!onStroke}
      role={onStroke ? 'img' : undefined}
      aria-label={onStroke ? 'El cristal empañado. Escribe o dibuja con el dedo' : undefined}
      aria-hidden={!onStroke}
      onPointerDown={(event) => {
        if (!onStroke || !event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const [x, y] = where(event)
        // A touch with no movement leaves a dot.
        current.current = [[x, y], [x + 0.6, y + 0.6]]
        paint.current()
      }}
      onPointerMove={(event) => {
        if (!current.current || !event.isPrimary) return
        const at = where(event)
        const [x, y] = current.current[current.current.length - 1]
        if (Math.hypot(at[0] - x, at[1] - y) < 0.8) return
        current.current.push(at)
        paint.current()
      }}
      onPointerUp={() => lift(true)}
      onPointerCancel={() => lift(false)}
    />
  )
}

/** How long one takes to cross, and how long between one and the next, in ms. */
const LIFE = 1150
const FIRST = [3_000, 6_000]
const BETWEEN = [9_000, 26_000]
const between = ([from, to]: number[]) => from + Math.random() * (to - from)

/** Now and then a shooting star crosses the glass. Drawn still, there is a single one. Stopped while nobody looks. */
export function Meteors({ night, still }: { night: boolean; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1) * 1.1
    canvas.width = GLASS_W * ratio
    canvas.height = GLASS_H * ratio
    const arch = new Path2D(ARCH)
    const ink = night ? '255, 244, 205' : '150, 116, 48'
    const clear = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, GLASS_W, GLASS_H)
    }
    const draw = (from: Point, size: number, t: number) => {
      const x = from[0] - t * 125
      const y = from[1] + t * 66
      const glow = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.7
      const tail = 56 * size
      clear()
      ctx.save()
      ctx.clip(arch)
      const trail = ctx.createLinearGradient(x, y, x + tail, y - tail * 0.53)
      trail.addColorStop(0, `rgba(${ink}, ${0.95 * glow})`)
      trail.addColorStop(1, `rgba(${ink}, 0)`)
      ctx.strokeStyle = trail
      ctx.lineWidth = 1.7 * size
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
      ctx.restore()
    }
    if (still) {
      draw([240, 55], 1, 0.5)
      return
    }
    // Between one and the next there is nothing to draw: only a timer runs.
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const cross = () => {
      const from: Point = [170 + Math.random() * 125, 32 + Math.random() * 50]
      const size = 0.7 + Math.random() * 0.6
      let began = 0
      const loop = (now: number) => {
        began ||= now
        const t = (now - began) / LIFE
        if (t >= 1) {
          clear()
          timer = setTimeout(cross, between(BETWEEN))
          return
        }
        draw(from, size, t)
        frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
    }
    const look = () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      clear()
      if (document.visibilityState === 'visible') timer = setTimeout(cross, between(FIRST))
    }
    look()
    document.addEventListener('visibilitychange', look)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [night, still])
  return <canvas ref={ref} className="window-outside window-meteors" aria-hidden />
}
