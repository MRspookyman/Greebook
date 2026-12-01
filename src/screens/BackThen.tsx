import { useMemo, useState, type CSSProperties } from 'react'
import { positionFor } from '@/lib/lock'
import { stopsOf, thingName } from '@/lib/slips'
import { fmtDay, fmtStamp, isoDate } from '@/lib/time'
import type { Book, Reading, Slip } from '@/lib/types'
import { usePeople } from '@/session'
import { Back, Heart } from '@/ui/icons'
import { Keepsake } from '@/ui/Keepsake'
import { PrintedPage } from '@/ui/PrintedPage'
import { Sheet } from '@/ui/Sheet'
import { useBookWidth } from '@/ui/useBookWidth'
import { useLeaf } from '@/ui/useLeaf'
import { WriteSlip } from '@/ui/WriteSlip'

interface Props {
  book: Book
  /** The bookmark of this time, as it was when the candle was lit. */
  reading: Reading
  /** What comes back (see `comesBack`). */
  ids: string[]
  onDone: () => void
}

/**
 * «Lo de entonces»: the candle is out, and in the pages just read there was something from another time. Each
 * page with the date it was left stamped on it, and room to write something next to it now.
 */
export function BackThen({ book, reading, ids, onDone }: Props) {
  const { db, me, partner } = usePeople()
  const width = useBookWidth(350)
  const [at, setAt] = useState(0)
  const [writing, setWriting] = useState(false)
  const pages = useMemo(() => {
    const began = Date.parse(reading.created_at)
    return stopsOf(db, book.id, reading).flatMap(({ place, slips }) => {
      const then = slips.filter((slip) => ids.includes(slip.id))
      // What I have written on that page this time, next to what it was like before.
      const now = slips.filter((slip) => slip.user_id === reading.user_id && slip.kind !== 'cosa' && Date.parse(slip.created_at) >= began)
      return then.length ? [{ place, then, now, page: positionFor(then[0].at!, reading.total) }] : []
    })
  }, [db, book.id, reading, ids])
  const last = Math.max(0, pages.length - 1)
  const leaf = useLeaf({ at: Math.min(at, last), max: last, stride: width * 0.8, fast: false, onSettle: setAt })

  if (!pages.length) {
    return (
      <main className="night fixed inset-0 grid place-items-center px-6">
        <button className="btn btn-primary" autoFocus onClick={onDone}>
          Seguir
        </button>
      </main>
    )
  }
  const under = Math.floor(leaf.t)
  const turned = leaf.t - under
  const near = Math.min(last, Math.round(leaf.t))
  const open = pages[near]
  const folio = (place: string) => place.replace('p. ', '')

  return (
    <main className="night fixed inset-0 overflow-x-clip overflow-y-auto overscroll-contain" aria-labelledby="then-title">
      <div className="leafing back-then" style={{ '--w': `${width}px` } as CSSProperties}>
        <div className="pt-3 text-center">
          <p className="eyebrow">Entre las páginas que has leído</p>
          <h1 id="then-title" className="display fade">{pages.length === 1 ? 'Algo de entonces' : 'Lo de entonces'}</h1>
        </div>

        <div className="leafing-book" {...leaf.handlers} style={{ '--rest': last ? 1 - leaf.t / last : 0.5 } as CSSProperties}>
          <span className="leafing-block" aria-hidden />
          {(turned > 0 ? [under + 1, under] : [under]).map((index) => {
            const { place, then, now } = pages[index]
            return (
              <div key={then[0].id} className="leafing-leaf" style={index === under && turned > 0 ? { transform: `rotateY(${-172 * turned}deg)`, zIndex: 2 } : undefined}>
                <article className="leafing-page" aria-label={place.startsWith('p.') ? `Página ${folio(place)}` : place}>
                  <PrintedPage seed={`${book.id}${place}`} count={26} />
                  <div className="leafing-page-in">
                    {then.map((slip) => (
                      <Then
                        key={slip.id}
                        slip={slip}
                        name={slip.user_id === me.id ? 'Tú' : (partner?.name ?? 'Tu pareja')}
                        picture={db.photos[slip.id]?.data}
                        scale={Math.min(0.86, (width - 52) / 262)}
                      />
                    ))}
                    {now.map((slip) => (
                      <div key={slip.id} className="leafing-left fade">
                        <div className="leafing-note" style={{ '--wax': 'var(--me)' } as CSSProperties}>{slip.body}</div>
                        <div className="leafing-sign">
                          <i style={{ background: 'var(--me)' }} />
                          <span>Tú, {isoDate(new Date(slip.created_at)) === isoDate(new Date()) ? 'hoy' : `el ${fmtDay(isoDate(new Date(slip.created_at)))}`}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <span className="leafing-number">{folio(place)}</span>
                </article>
              </div>
            )
          })}
        </div>

        <footer>
          <div className="flex min-h-12 items-center justify-between">
            <button type="button" className={`icon-btn ${last ? '' : 'invisible'}`} aria-label="Página anterior" disabled={near === 0} onClick={() => leaf.go(near - 1)}>
              <Back size={20} />
            </button>
            <p aria-live="polite">
              {open.place.startsWith('p.') ? `Página ${folio(open.place)}` : `El ${open.place}`}
              {last > 0 && <small>{near + 1} de {pages.length}</small>}
            </p>
            <button type="button" className={`icon-btn ${last ? '' : 'invisible'}`} aria-label="Página siguiente" disabled={near === last} onClick={() => leaf.go(near + 1)}>
              <Back size={20} className="rotate-180" />
            </button>
          </div>
          <div className="mt-1 flex gap-2">
            {!open.now.length && (
              <button type="button" className="btn btn-soft min-w-0 flex-1 !px-3" onClick={() => setWriting(true)}>
                Escribir al lado
              </button>
            )}
            <button type="button" className="btn btn-primary min-w-0 flex-1 !px-3" onClick={onDone}>
              Seguir
            </button>
          </div>
        </footer>
      </div>

      <Sheet open={writing} onClose={() => setWriting(false)} title={`Al lado, ${open.place.startsWith('p.') ? `en la ${folio(open.place)}` : `en el ${open.place}`}`} night>
        {writing && <WriteSlip book={book} mine={reading} partner={partner} beside={open.page} onDone={() => setWriting(false)} />}
      </Sheet>
    </main>
  )
}

/** Something from then, with its date stamped as on a library card. */
function Then({ slip, name, picture, scale }: { slip: Slip; name: string; picture?: string; scale: number }) {
  const color = name === 'Tú' ? 'var(--me)' : 'var(--you)'
  return (
    <div className="leafing-left">
      <time className="then-stamp" dateTime={isoDate(new Date(slip.created_at))}>{fmtStamp(isoDate(new Date(slip.created_at)))}</time>
      {slip.thing ? (
        <div role="img" aria-label={`${thingName(slip.thing)}${slip.body ? `, «${slip.body}»` : ''}`}>
          <Keepsake thing={slip.thing} words={slip.body ?? ''} picture={picture} scale={scale} />
        </div>
      ) : (
        <div className={`leafing-note ${slip.kind === 'cita' ? 'italic' : ''}`} style={{ '--wax': color } as CSSProperties}>
          {slip.body}
        </div>
      )}
      <div className="leafing-sign">
        <i style={{ background: color }} />
        <span>
          {name}
          {slip.loved && <Heart size={14} filled className="ml-1.5 inline -translate-y-px text-[#b8354f]" />}
        </span>
      </div>
    </div>
  )
}
