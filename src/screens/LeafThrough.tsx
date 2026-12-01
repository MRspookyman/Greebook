import { useMemo, useState, type CSSProperties } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { openSlip } from '@/lib/actions'
import { fractionOf } from '@/lib/lock'
import { bookViews, fmtPosition } from '@/lib/model'
import { isLeftBy, LEFT_BY } from '@/lib/noteBooks'
import { fmtThen } from '@/lib/reread'
import { canSee, isNew, stopsOf, thingName } from '@/lib/slips'
import { fmtDay, isoDate } from '@/lib/time'
import type { Slip } from '@/lib/types'
import { usePeople } from '@/session'
import { Cover } from '@/ui/Book'
import { Back, Heart, Lock } from '@/ui/icons'
import { Keepsake } from '@/ui/Keepsake'
import { PrintedPage } from '@/ui/PrintedPage'
import { Sheet } from '@/ui/Sheet'
import { ThingSheet, type Looking } from '@/ui/ThingSheet'
import { useBack } from '@/ui/useBack'
import { useBookWidth } from '@/ui/useBookWidth'
import { useLeaf } from '@/ui/useLeaf'
import { useTucked } from '@/ui/useTucked'
import { WriteSlip } from '@/ui/WriteSlip'

const day = (iso: string) => fmtDay(isoDate(new Date(iso)))
/** «p. 96» → «96»; «36 %» stays. */
const folio = (place: string) => place.replace('p. ', '')

/**
 * «Hojear»: a book with only the pages where something was left, notes and things together. It is taken from the
 * shelf or from «Las notas», where it can come with only some of it (`?de=`), or opened straight at the page of
 * something (`?en=`). What is still hidden, or tucked away while I read it again, has its page too, but closed.
 */
export function LeafThrough() {
  const { bookId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { db, me, partner } = usePeople()
  const back = useBack()
  const width = useBookWidth(290)
  const { isTucked, look } = useTucked()
  const [looking, setLooking] = useState<Looking | null>(null)
  const [editing, setEditing] = useState<Slip | null>(null)

  const view = useMemo(() => bookViews(db, me.id).find((v) => v.book.id === bookId), [db, me.id, bookId])
  const all = useMemo(() => stopsOf(db, bookId, view?.mine ?? view?.theirs), [db, bookId, view])
  const by = LEFT_BY.find((value) => value !== 'todas' && value === params.get('de'))
  // Settled on opening the book: taking a heart back must not take the page away from under the finger.
  const [some] = useState(() => new Set(by ? all.flatMap(({ slips }) => slips.filter((slip) => isLeftBy(slip, by, me.id)).map((slip) => slip.id)) : []))
  const part = by && all.some(({ slips }) => slips.some((slip) => some.has(slip.id))) ? by : null
  const stops = useMemo(
    () => (part ? all.map((stop) => ({ ...stop, slips: stop.slips.filter((slip) => some.has(slip.id)) })).filter(({ slips }) => slips.length > 0) : all),
    [all, part, some],
  )
  /** 0 is its cover. */
  const [page, setPage] = useState(() => 1 + stops.findIndex(({ slips }) => slips.some((slip) => slip.id === params.get('en'))))
  const last = stops.length
  const leaf = useLeaf({
    at: Math.min(page, last),
    max: last,
    stride: width * 0.8,
    fast: false,
    onSettle: setPage,
    onTap: () => {
      if (page === 0) leaf.go(1)
    },
  })
  if (!view) return <Navigate to="/" replace />
  if (!last) return <Navigate to={`/libro/${bookId}`} replace />

  const { book, mine } = view
  const at = Math.floor(leaf.t)
  const turned = leaf.t - at
  /** The page it would stop at. */
  const near = Math.round(leaf.t)
  const stop = near > 0 ? stops[near - 1] : null
  // My bookmark hangs between the last page I have reached and the next one.
  const here = mine?.status === 'leyendo' ? fractionOf(mine.position, mine.total) : null
  const reached = here == null ? 0 : stops.filter(({ slips }) => slips[0].at! <= here).length
  const left = (index: number) => `${((index + 0.5) / last) * 100}%`

  const sheet = (index: number) => {
    if (index === 0) return <span className="leafing-cover"><Cover book={book} width={width} /></span>
    const { place, slips } = stops[index - 1]
    return (
      <article className="leafing-page" aria-label={place.startsWith('p.') ? `Página ${folio(place)}` : place}>
        <PrintedPage seed={`${book.id}${place}`} count={26} />
        <div className="leafing-page-in">
          {slips.map((slip) => (
            <Left
              key={slip.id}
              slip={slip}
              own={slip.user_id === me.id}
              fresh={isNew(slip, me.id)}
              closed={!canSee(slip, me.id)}
              tucked={isTucked(slip)}
              name={partner?.name ?? 'Tu pareja'}
              alone={!partner}
              picture={db.photos[slip.id]?.data}
              scale={Math.min(0.92, (width - 52) / 262)}
              where={mine?.status === 'leyendo' ? (mine.unit === 'porcentaje' ? `Vas por el ${fmtPosition(mine)}.` : `Vas por la ${mine.position}.`) : ''}
              onLook={() => setLooking({ id: slip.id, inside: isNew(slip, me.id) })}
              onEdit={() => setEditing(slip)}
              onEarly={() => look(slip)}
            />
          ))}
        </div>
        <span className="leafing-number">{folio(place)}</span>
      </article>
    )
  }

  return (
    <main className="leafing fade" style={{ '--w': `${width}px` } as CSSProperties}>
      <header>
        <button type="button" className="icon-btn" aria-label="Volver" onClick={back}>
          <Back />
        </button>
        <h1>
          {part ? (
            <button
              type="button"
              aria-label={`${book.title}. Ver también lo demás`}
              onClick={() => {
                // Still at the same page, now among all of them.
                setPage(stop ? 1 + all.findIndex(({ slips }) => slips.includes(stop.slips[0])) : 0)
                setParams({}, { replace: true })
              }}
            >
              {book.title}
              <small>
                {part === 'queridas' ? 'Con corazón' : part === 'mias' ? 'Lo tuyo' : `Lo de ${partner?.name ?? 'tu pareja'}`} · <u>ver todo</u>
              </small>
            </button>
          ) : (
            book.title
          )}
        </h1>
        <span className="w-11" aria-hidden />
      </header>

      <div className="leafing-book" {...leaf.handlers} style={{ '--rest': 1 - leaf.t / last } as CSSProperties}>
        <span className="leafing-block" aria-hidden />
        {/* The one underneath first. Each keeps its own element while it turns: the finger is on it. */}
        {(turned > 0 ? [at + 1, at] : [at]).map((index) => (
          <div
            key={index ? stops[index - 1].slips[0].id : 'tapa'}
            className="leafing-leaf"
            style={index === at && turned > 0 ? { transform: `rotateY(${-172 * turned}deg)`, zIndex: 2 } : undefined}
          >
            {sheet(index)}
          </div>
        ))}
      </div>

      <footer>
        {/* A dot for each note and a diamond for each thing (hollow while it is closed to me). The pages are evenly
            apart, so each can be touched however close they are in the book. */}
        <div
          className="leafing-line"
          aria-hidden
          style={{ '--dot': `${Math.max(6, Math.min(13, (width / last) * 0.5))}px` } as CSSProperties}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            leaf.go(1 + Math.max(0, Math.min(last - 1, Math.floor(((event.clientX - box.left) / box.width) * last))))
          }}
        >
          <i />
          {stops.map(({ slips }, index) => (
            <span key={slips[0].id} className="leafing-marks" data-here={near === index + 1} style={{ left: left(index) }}>
              {slips.slice(0, 3).map((slip) => {
                const color = slip.user_id === me.id ? 'var(--me)' : 'var(--you)'
                return <b key={slip.id} data-thing={slip.kind === 'cosa'} style={{ borderColor: color, background: canSee(slip, me.id) && !isTucked(slip) ? color : 'var(--bg)' }} />
              })}
            </span>
          ))}
          {here != null && <em style={{ left: `clamp(4px, ${left(reached - 0.5)}, calc(100% - 4px))` }} />}
        </div>
        <div className="flex items-center justify-between">
          <button type="button" className="icon-btn" aria-label="Página anterior con algo" disabled={near === 0} onClick={() => leaf.go(near - 1)}>
            <Back size={20} />
          </button>
          <p aria-live="polite">
            {!stop ? 'Abre el libro con el dedo' : stop.place.startsWith('p.') ? `Página ${folio(stop.place)}` : `El ${stop.place}`}
            <small>{!stop ? (last === 1 ? 'Una página con algo dentro' : `${last} páginas con algo dentro`) : `${near} de ${last}`}</small>
          </p>
          <button type="button" className="icon-btn" aria-label="Página siguiente con algo" disabled={near === last} onClick={() => leaf.go(near + 1)}>
            <Back size={20} className="rotate-180" />
          </button>
        </div>
      </footer>

      <ThingSheet looking={looking} onClose={() => setLooking(null)} />
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Cambiar la nota">
        {editing && <WriteSlip book={book} mine={mine} partner={partner} editing={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </main>
  )
}

interface LeftProps {
  slip: Slip
  own: boolean
  /** Theirs, and I haven't opened it yet. */
  fresh: boolean
  /** Hidden from me (or still on its way to this phone). */
  closed: boolean
  /** From another time I read it, and still ahead this time. */
  tucked: boolean
  name: string
  alone: boolean
  picture?: string
  scale: number
  /** «Vas por la 142.», while I am reading it. */
  where: string
  onLook: () => void
  onEdit: () => void
  /** Looking at what is tucked away before its page. */
  onEarly: () => void
}

/** Something on the page where it was left. */
function Left({ slip, own, fresh, closed, tucked, name, alone, picture, scale, where, onLook, onEdit, onEarly }: LeftProps) {
  const { thing } = slip
  const color = own ? 'var(--me)' : 'var(--you)'
  if (closed) {
    return (
      <div className="leafing-folded">
        <Lock size={20} />
        <p>
          {slip.kind === 'cosa' ? `Algo de ${name}` : `Una nota de ${name}`}
          <span>{slip.kind === 'cosa' ? 'Lo' : 'La'} encontrarás al llegar. {where}</span>
        </p>
      </div>
    )
  }
  if (tucked) {
    return (
      <button type="button" className="leafing-folded" onClick={onEarly}>
        <Lock size={20} />
        <p>
          {own ? 'Tú' : name}, {fmtThen(slip.created_at)}
          <span>Volverá cuando llegues. {where}</span>
          <span className="underline underline-offset-4">{thing ? 'Verlo' : 'Verla'} ya</span>
        </p>
      </button>
    )
  }
  if (fresh && thing) {
    return (
      <button type="button" className="leafing-peek" aria-label={`${name} ha dejado algo. Sacarlo`} onClick={onLook}>
        <span aria-hidden><Keepsake thing={thing} words="" picture={picture} scale={scale} /></span>
        <p>Algo asoma<small>Toca para sacarlo</small></p>
      </button>
    )
  }
  if (fresh) {
    return (
      <button type="button" className="leafing-folded" onClick={() => openSlip(slip)}>
        <i style={{ background: color }} />
        <p>Una nota de {name}<span>Toca para abrirla</span></p>
      </button>
    )
  }
  const said = !own
    ? `${name}, el ${day(slip.created_at)}`
    : alone
      ? `El ${day(slip.created_at)}`
      : slip.seen_at
        ? `Tú · ${name} ${thing ? 'lo encontró' : 'la leyó'} el ${day(slip.seen_at)}`
        : `Tú · ${name} aún no ${thing ? 'lo ha encontrado' : 'la ha leído'}`
  return (
    <div className="leafing-left">
      {thing ? (
        <button type="button" className="unfold" aria-label={`${thingName(thing)}${slip.body ? `, «${slip.body}»` : ''}. Verlo de cerca`} onClick={onLook}>
          <Keepsake thing={thing} words={slip.body ?? ''} picture={picture} scale={scale} />
        </button>
      ) : (
        <div className={`leafing-note unfold ${slip.kind === 'cita' ? 'italic' : ''}`} style={{ '--wax': color } as CSSProperties}>
          {slip.body}
        </div>
      )}
      <div className="leafing-sign">
        <i style={{ background: color }} />
        <span>
          {said}
          {own && slip.loved && <Heart size={14} filled className="ml-1.5 inline -translate-y-px text-[#b8354f]" />}
        </span>
        {own && !thing && (
          <button type="button" className="leafing-change" onClick={onEdit}>
            Cambiar
          </button>
        )}
        {!own && (
          <button
            type="button"
            className="leafing-love"
            aria-pressed={slip.loved}
            aria-label={slip.loved ? 'Te ha llegado. Quitar' : 'Decirle que te ha llegado'}
            style={{ color: slip.loved ? '#b8354f' : undefined }}
            onClick={() => openSlip(slip, !slip.loved)}
          >
            <Heart size={21} filled={slip.loved} />
          </button>
        )}
      </div>
    </div>
  )
}
