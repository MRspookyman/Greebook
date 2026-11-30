import { useId } from 'react'
import { hash } from '@/lib/shelf'
import type { Vein } from '@/lib/together'
import type { Color, Profile } from '@/lib/types'

/** Where the candle stands on its dish, in the drawing's own units, and how tall it can get. */
const FOOT = 212
const TALLEST = 132
/** Each while adds this much, until there are so many that they have to be thinner. */
const THICK = 2.2

const WICK = 18
const FLAME = 74

/** How much of the drawing's height a candle takes up, from below its dish: the rest of it is empty. */
export function heightOf(count: number, { done = false, lit = false } = {}): number {
  return Math.round(240 - FOOT + 12 + count * thickness(count) + (lit ? FLAME : done ? WICK : 0))
}

/** How much of the first wax each vein has. */
const SHARES = [0, 100, 22, 78, 50]

const thickness = (count: number) => Math.min(THICK, TALLEST / Math.max(1, count))

/** Your two waxes, always in the same order: the candle has to be the same one on both phones. */
export function waxesOf(me: Profile, partner: Profile): [Color, Color] {
  return me.id < partner.id ? [me.color, partner.color] : [partner.color, me.color]
}

interface Props {
  veins: Vein[]
  waxes: [Color, Color]
  /** Its year is over: it has its wick. */
  done?: boolean
  lit?: boolean
  size?: number
  /** How much of its height to draw, from the bottom up (see `heightOf`): all of it if missing. */
  room?: number
  /** The vein being looked at. */
  chosen?: number | null
  /** Touched, at a vein or (null) anywhere else. */
  onVein?: (vein: number | null) => void
}

/** The candle of a year: a vein of both waxes for each while reading at once, the oldest at its foot. */
export function SharedCandle({ veins, waxes, done = false, lit = false, size = 120, room = 240, chosen = null, onVein }: Props) {
  const id = useId()
  const thick = thickness(veins.length)
  const top = FOOT - 6 - veins.length * thick
  const body = `M38 ${top + 1}Q60 ${top - 5} 82 ${top + 1}V209Q81 217 60 217Q39 217 38 209Z`
  const [a, b] = waxes.map((wax) => `var(--${wax})`)
  const mixed = `color-mix(in oklab, ${a}, ${b})`
  // Thinner veins wave less, so none gets lost behind another.
  const wave = thick / THICK
  const painted = veins.map((vein, i) => {
    const n = hash(String(vein.at))
    const u = (n % 100) / 100
    const v = ((n >>> 8) % 100) / 100
    const y = FOOT - 2 - (i + 1) * thick
    const by = (offset: number) => (y + offset * wave).toFixed(2)
    return {
      edge: `M34 ${by((u - 0.5) * 5)}C46 ${by(-3 - v * 3)} 56 ${by(3 + u * 2)} 66 ${by((v - 0.5) * 3)}S80 ${by(-2 + u * 3)} 86 ${by((v - 0.5) * 5)}`,
      fill: `color-mix(in oklab, ${a} ${SHARES[(n >>> 16) % SHARES.length]}%, ${b})`,
    }
  })
  return (
    <svg
      viewBox={`0 ${240 - room} 120 ${room}`}
      width={size}
      height={(size * room) / 120}
      aria-hidden
      className={`candle ${onVein ? 'cursor-pointer' : ''}`}
      onClick={
        onVein &&
        ((event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const x = ((event.clientX - box.left) / box.width) * 120
          const y = 240 - room + ((event.clientY - box.top) / box.height) * room
          const vein = Math.floor((FOOT - 2 - y) / thick)
          onVein(x > 26 && x < 94 && vein >= 0 && vein < veins.length ? vein : null)
        })
      }
    >
      <defs>
        <clipPath id={`${id}body`}>
          <path d={body} />
        </clipPath>
        <linearGradient id={`${id}round`}>
          <stop stopColor="#26342b" stopOpacity=".34" />
          <stop offset=".2" stopColor="#fff7df" stopOpacity=".42" />
          <stop offset=".45" stopColor="#fff7df" stopOpacity=".06" />
          <stop offset=".75" stopColor="#26342b" stopOpacity=".05" />
          <stop offset="1" stopColor="#26342b" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id={`${id}brass`} x2=".9" y2=".6">
          <stop stopColor="color-mix(in srgb, var(--brass), #fff1c1 48%)" />
          <stop offset=".35" stopColor="var(--brass)" />
          <stop offset=".65" stopColor="color-mix(in srgb, var(--brass), #54401e 32%)" />
          <stop offset="1" stopColor="var(--brass)" />
        </linearGradient>
        {lit && (
          <>
            <radialGradient id={`${id}glow`}>
              <stop stopColor="#ffc86c" stopOpacity=".45" />
              <stop offset=".25" stopColor="#f8bd5c" stopOpacity=".2" />
              <stop offset=".55" stopColor="#f6b653" stopOpacity=".06" />
              <stop offset=".8" stopColor="#f6b653" stopOpacity=".012" />
              <stop offset="1" stopColor="#f6b653" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}warm`}>
              <stop stopColor="#ffe9ad" stopOpacity=".85" />
              <stop offset=".5" stopColor="#ffd98a" stopOpacity=".35" />
              <stop offset="1" stopColor="#ffc46a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}flame`} y1="1" x2=".2" y2="0">
              <stop stopColor="#d75b25" stopOpacity=".7" />
              <stop offset=".22" stopColor="#ffab35" />
              <stop offset=".6" stopColor="#ffdc78" />
              <stop offset="1" stopColor="#fff1bb" />
            </linearGradient>
          </>
        )}
      </defs>
      {lit && <ellipse className="glow" cx="60" cy={top - 26} rx="80" ry="88" fill={`url(#${id}glow)`} />}
      <path d="M18 213.5C18 224 102 224 102 213.5Z" fill={`url(#${id}brass)`} />
      <ellipse cx="60" cy="213.5" rx="42" ry="7.5" fill={`url(#${id}brass)`} />
      <ellipse cx="60" cy="213" rx="35.5" ry="5" fill="color-mix(in srgb, var(--brass), #46371e 28%)" />
      {veins.length > 0 ? (
        <>
          <ellipse cx="58" cy="213" rx="27" ry="4.2" fill={mixed} />
          <g clipPath={`url(#${id}body)`}>
            <path d={body} fill={painted[painted.length - 1].fill} />
            {/* Painted from the top down: each lower vein covers the foot of the one above it. */}
            {painted.toReversed().map(({ edge, fill }, i) => (
              <path key={veins[veins.length - 1 - i].at} d={`${edge}V224H34Z`} fill={fill} stroke="#3a2c1c" strokeOpacity=".13" strokeWidth={0.5 * wave} />
            ))}
            {chosen != null && painted[chosen] && <path d={painted[chosen].edge} fill="none" stroke="#fff6d2" strokeWidth="1.8" />}
            <path d={body} fill={`url(#${id}round)`} />
            {lit && <ellipse cx="60" cy={top + 12} rx="30" ry="52" fill={`url(#${id}warm)`} />}
          </g>
          <ellipse cx="60" cy={top + 1} rx="21.5" ry="4.2" fill={`color-mix(in oklab, ${mixed}, #fff7df 35%)`} />
          <ellipse cx="60" cy={top + 1.3} rx="15" ry="2.7" fill={lit ? '#ffe9ad' : mixed} />
          {(done || lit) && <path d={`M60 ${top + 1}Q62 ${top - 4} 60 ${top - 11}`} stroke="var(--wick, #4a3b2e)" strokeWidth="2" strokeLinecap="round" fill="none" />}
        </>
      ) : (
        // Not a vein yet: a drop of each on the dish.
        <>
          <ellipse cx="51" cy="213" rx="6" ry="2" fill={a} />
          <ellipse cx="68" cy="213.5" rx="7" ry="2.2" fill={b} />
        </>
      )}
      {lit && (
        <g transform={`translate(60 ${top - 8})`}>
          <path className="flame" d="M0 1C-12 -3 -12 -19 -5 -33C-2 -39 2 -45 1 -52C10 -40 13 -27 10 -15C9 -7 4 -1 0 1Z" fill={`url(#${id}flame)`} />
          <path className="flame-core" d="M0 -4C-4 -7 -5 -16 -2 -25C0 -29 2 -33 1 -37C6 -28 7 -20 4 -13C3 -8 2 -5 0 -4Z" fill="#fff9df" />
        </g>
      )}
    </svg>
  )
}
