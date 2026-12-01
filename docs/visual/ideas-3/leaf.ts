import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

interface Options {
  /** The leaf it is open at. */
  at: number
  max: number
  /** How far the finger goes to turn one leaf, in px. */
  stride: number
  /** Going quickly turns many at once, and they keep turning when let go. Otherwise it is one each time. */
  fast: boolean
  onSettle: (leaf: number) => void
  onTap?: (event: PointerEvent<HTMLElement>) => void
}

/** Below this speed (px per ms) the finger turns leaves one by one. */
const SLOW = 0.4
const MOST = 14
/** Less than this is a tap. */
const TAP = 8

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Leaves that follow the finger, go on by themselves when thrown, and always come to rest on a whole one. */
export function useLeaf({ at, max, stride, fast, onSettle, onTap }: Options) {
  // While it moves: between which leaves it is, and how fast it goes (leaves per ms).
  const [moving, setMoving] = useState<{ t: number; v: number } | null>(null)
  const run = useRef({ frame: 0, down: false, dragging: false, justDragged: false, x0: 0, x: 0, time: 0, px: 0, v: 0, t: 0, start: 0 })
  useEffect(() => {
    const { current } = run
    return () => cancelAnimationFrame(current.frame)
  }, [])

  const t = moving?.t ?? at
  const keep = (value: number) => Math.max(0, Math.min(max, value))

  const settle = (to: number, ms = 260) => {
    const r = run.current
    cancelAnimationFrame(r.frame)
    const from = r.t
    const goal = keep(to)
    const end = () => {
      r.t = goal
      setMoving(null)
      onSettle(goal)
    }
    if (still() || Math.abs(goal - from) < 0.001) {
      end()
      return
    }
    let began = 0
    const step = (now: number) => {
      began ||= now
      const p = Math.min(1, (now - began) / ms)
      if (p >= 1) {
        end()
        return
      }
      const next = from + (goal - from) * (1 - (1 - p) ** 3)
      const v = (next - r.t) / 16
      r.t = next
      setMoving({ t: next, v })
      r.frame = requestAnimationFrame(step)
    }
    r.frame = requestAnimationFrame(step)
  }

  const coast = () => {
    const r = run.current
    let last = 0
    const step = (now: number) => {
      const dt = last ? Math.min(40, now - last) : 16
      last = now
      r.t = keep(r.t + r.v * dt)
      r.v *= Math.exp(-dt / 220)
      if (Math.abs(r.v) < 0.004 || r.t === 0 || r.t === max) {
        settle(r.v > 0 ? Math.ceil(r.t) : Math.floor(r.t))
        return
      }
      setMoving({ t: r.t, v: r.v })
      r.frame = requestAnimationFrame(step)
    }
    r.frame = requestAnimationFrame(step)
  }

  const release = (event: PointerEvent<HTMLElement>, kept: boolean) => {
    const r = run.current
    if (!r.down) return
    r.down = false
    if (!r.dragging) {
      // It was stopped halfway by a finger that then did nothing else.
      if (moving) settle(Math.round(r.t))
      else if (kept) onTap?.(event)
      return
    }
    r.dragging = false
    r.justDragged = true
    setTimeout(() => {
      r.justDragged = false
    }, 0)
    if (event.timeStamp - r.time > 90) r.px = 0
    if (kept && fast && !still() && r.px > SLOW) {
      coast()
      return
    }
    const gone = r.t - r.start
    // A quarter of a leaf is enough to turn it.
    settle(!kept || Math.abs(gone) < 0.25 ? Math.round(r.t) : gone > 0 ? Math.floor(r.t + 0.75) : Math.ceil(r.t - 0.75))
  }

  return {
    t,
    speed: Math.abs(moving?.v ?? 0),
    moving: !!moving,
    /** Goes to a leaf turning the ones in between. */
    go: (to: number) => {
      const r = run.current
      r.t = t
      settle(to, Math.min(900, 420 + Math.abs(to - t) * 12))
    },
    /** Leaves it where it is told from outside. */
    stop: () => {
      cancelAnimationFrame(run.current.frame)
      setMoving(null)
    },
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary || event.button !== 0) return
        const r = run.current
        cancelAnimationFrame(r.frame)
        Object.assign(r, { down: true, dragging: false, x0: event.clientX, x: event.clientX, time: event.timeStamp, px: 0, v: 0, t, start: Math.round(t) })
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const r = run.current
        if (!r.down || !event.isPrimary) return
        if (!r.dragging) {
          if (Math.abs(event.clientX - r.x0) < TAP) return
          // Only now is it a drag: until then, what is on the page can still be touched.
          r.dragging = true
          event.currentTarget.setPointerCapture(event.pointerId)
          r.x = event.clientX
          r.time = event.timeStamp
          return
        }
        const dt = Math.max(1, event.timeStamp - r.time)
        const dx = event.clientX - r.x
        r.x = event.clientX
        r.time = event.timeStamp
        r.px = r.px * 0.6 + (Math.abs(dx) / dt) * 0.4
        const many = fast ? 1 + Math.min(MOST - 1, Math.max(0, r.px - SLOW) * 9) : 1
        const step = (-dx / stride) * many
        r.v = r.v * 0.5 + (step / dt) * 0.5
        r.t = keep(r.t + step)
        if (!fast) r.t = Math.max(r.start - 1, Math.min(r.start + 1, r.t))
        setMoving({ t: r.t, v: r.v })
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => release(event, true),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => release(event, false),
      // Letting go over something must not touch it.
      onClickCapture: (event: MouseEvent<HTMLElement>) => {
        if (!run.current.justDragged) return
        event.preventDefault()
        event.stopPropagation()
      },
    },
  }
}
