import { useRef, useState, type CSSProperties } from 'react'
import { thingName } from '@/lib/slips'
import type { Book, Slip } from '@/lib/types'
import { Cover } from './Book'
import { Heart } from './icons'
import { Keepsake } from './Keepsake'

/** How far it has to be pulled before it comes out. */
const ENOUGH = 70

interface Props {
  book: Book
  slip: Slip
  picture?: string | null
  /** Who left it. */
  author: string
  /** «p. 138». */
  place: string
  /** It has just come out: this is when it counts as found. */
  onOut: () => void
  onLove: (loved: boolean) => void
  onDone: () => void
}

/** Something sticks out of the book: pull it up with a finger and it comes out. */
export function PullOut({ book, slip, picture, author, place, onOut, onLove, onDone }: Props) {
  const [out, setOut] = useState(false)
  const [lift, setLift] = useState<number | null>(null)
  const start = useRef<number | null>(null)
  const [tapped, setTapped] = useState(false)
  if (!slip.thing) return null
  const take = () => {
    if (out) return
    navigator.vibrate?.(14)
    setOut(true)
    onOut()
  }
  const release = (taken: boolean) => {
    if (start.current == null) return
    start.current = null
    if (taken && (lift ?? 0) > ENOUGH) take()
    else if (taken && (lift ?? 0) < 6) setTapped(true)
    setLift(null)
  }
  return (
    <div className="pull-out">
      <p className="eyebrow">Entre las páginas</p>
      <h2 className="display mt-1.5">{out ? [`De ${author}`, place].filter(Boolean).join(', ') : 'Algo asoma'}</h2>
      <div className={`pull-out-book ${out ? 'is-out' : ''}`}>
        <span className="pull-out-pages" aria-hidden />
        <button
          type="button"
          className="pull-out-thing"
          aria-label={out ? `${thingName(slip.thing)}${slip.body ? `, «${slip.body}»` : ''}` : 'Sacar lo que asoma del libro'}
          style={{ '--lift': `${-(lift ?? 0)}px`, ...(lift != null ? { transition: 'none' } : {}) } as CSSProperties}
          onPointerDown={(event) => {
            if (out || !event.isPrimary || event.button !== 0) return
            start.current = event.clientY
            event.currentTarget.setPointerCapture(event.pointerId)
            setLift(0)
          }}
          onPointerMove={(event) => {
            if (start.current != null) setLift(Math.max(0, Math.min(190, start.current - event.clientY)))
          }}
          onPointerUp={() => release(true)}
          onPointerCancel={() => release(false)}
          // A click with no pointer behind it comes from a keyboard or a screen reader: it comes straight out.
          onClick={(event) => {
            if (event.detail === 0) take()
          }}
        >
          <Keepsake thing={slip.thing} words={slip.body ?? ''} picture={picture} />
        </button>
        <span className="pull-out-cover">
          <Cover book={book} width={206} />
        </span>
      </div>
      <div className="pull-out-foot" aria-live="polite">
        {out ? (
          <div className="fade flex items-center justify-center gap-2">
            <button
              type="button"
              className="icon-btn"
              aria-pressed={slip.loved}
              aria-label={slip.loved ? 'Te ha llegado. Quitar' : 'Decirle que te ha llegado'}
              style={{ color: slip.loved ? '#e0667c' : undefined }}
              onClick={() => onLove(!slip.loved)}
            >
              <Heart size={24} filled={slip.loved} />
            </button>
            <button type="button" className="btn btn-primary" onClick={onDone}>
              Guardarlo en el libro
            </button>
          </div>
        ) : (
          <p className="text-[17px] text-flame-ink">{tapped ? 'Arrástralo hacia arriba hasta que salga.' : 'Tira de ello hacia arriba.'}</p>
        )}
      </div>
    </div>
  )
}
