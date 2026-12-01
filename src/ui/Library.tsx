import { useId, type ReactNode } from 'react'
import { toggleFolded, useFolded } from '@/lib/folded'
import { isNext, type BookView } from '@/lib/model'
import { setShelfView, type ShelfView } from '@/lib/shelfView'
import type { Profile } from '@/lib/types'
import { Cover } from './Book'
import { Chevron, Covers, Spines } from './icons'
import { Plank, Shelf, type ShelfItem } from './Shelf'
import { Wax, type Person } from './Who'

export function ShelfViewSwitch({ view }: { view: ShelfView }) {
  return (
    <div className="shelf-views" role="group" aria-label="Cómo ver la estantería">
      <button
        type="button"
        aria-label="Ver los lomos"
        aria-pressed={view === 'lomos'}
        onClick={() => setShelfView('lomos')}
      >
        <Spines size={20} />
      </button>
      <button
        type="button"
        aria-label="Ver las portadas"
        aria-pressed={view === 'portadas'}
        onClick={() => setShelfView('portadas')}
      >
        <Covers size={20} />
      </button>
    </div>
  )
}

interface CabinetProps {
  id: string
  title: ReactNode
  summary: ReactNode
  open: boolean
  controls?: ReactNode
  archive?: boolean
  children: ReactNode
}

/** The existing remembered folds, with controls beside the heading rather than inside its button. */
export function ShelfCabinet({ id, title, summary, open, controls, archive, children }: CabinetProps) {
  const folded = useFolded().has(id) && !open
  const panel = useId()
  return (
    <section className={`shelf-cabinet ${archive ? 'shelf-cabinet--archive' : ''} ${folded ? 'is-folded' : ''}`}>
      <div className="shelf-cabinet-heading">
        <h2 className="shelf-year-heading">
          <button
            type="button"
            className="shelf-year"
            aria-expanded={!folded}
            aria-controls={panel}
            onClick={() => toggleFolded(id)}
          >
            <span className="shelf-year-name">
              {title}
              <span className="shelf-year-star" aria-hidden>
                ✧
              </span>
            </span>
            <span className="shelf-year-count">{summary}</span>
            <Chevron size={17} />
          </button>
        </h2>
        {controls && <div className="shelf-cabinet-controls">{controls}</div>}
      </div>
      <div id={panel} className="shelf-collection" hidden={folded}>
        {children}
      </div>
    </section>
  )
}

interface PendingProps {
  /** Those of both, in the order of the pile. */
  books: BookView[]
  partner: Profile | null
  searching: boolean
  view: ShelfView
  item: (view: BookView) => ShelfItem
  onTake: (view: BookView) => void
}

/**
 * «Por leer»: the books nobody has begun, on the shelf like the rest. What each of you will read next faces out on
 * its own plank; then the ones you both want to read, mine, and theirs.
 */
export function PendingShelf({ books, partner, searching, view, item, onTake }: PendingProps) {
  if (!books.length) return null
  const waits = (reading: BookView['mine']) => reading?.status === 'pendiente'
  const isNextOf = ({ mine, theirs }: BookView): Person[] => [...(partner && isNext(theirs) ? (['you'] as const) : []), ...(isNext(mine) ? (['me'] as const) : [])]
  const next = books.filter((one) => isNextOf(one).length > 0)
  const rest = books.filter((one) => !next.includes(one))
  const groups: Array<[label: string, wax: Person[], books: BookView[]]> = partner
    ? [
        ['Los dos', ['you', 'me'], rest.filter((one) => waits(one.mine) && waits(one.theirs))],
        ['Tú', ['me'], rest.filter((one) => waits(one.mine) && !waits(one.theirs))],
        [partner.name, ['you'], rest.filter((one) => !waits(one.mine))],
      ]
    : [['', [], rest]]
  return (
    <div className="mt-7">
      <ShelfCabinet
        id="estanteria:porleer"
        title="Por leer"
        summary={books.length === 1 ? 'un libro' : `${books.length} libros`}
        open={searching}
        controls={<ShelfViewSwitch view={view} />}
      >
        <div className="pile">
          {next.length > 0 && (
            <div className="shelf-bay">
              <div className="pile-next">
                {next.map((one) => {
                  const whose = isNextOf(one)
                  const said = whose.length > 1 ? 'El siguiente de los dos' : whose[0] === 'me' ? 'Tu siguiente' : `El siguiente de ${partner?.name}`
                  return (
                    <button key={one.book.id} type="button" aria-label={`${said}: ${one.book.title}${one.book.author ? `, de ${one.book.author}` : ''}`} onClick={() => onTake(one)}>
                      <small>
                        <span className="shelf-dots">{whose.map((who) => <Wax key={who} who={who} size={9} />)}</span>
                        <span>{said}</span>
                      </small>
                      <Cover book={one.book} width={104} />
                    </button>
                  )
                })}
              </div>
              <Plank />
            </div>
          )}
          {groups.map(
            ([label, wax, group]) =>
              group.length > 0 && (
                <div key={label}>
                  {label && (
                    <h3 className="pile-group">
                      <span className="shelf-dots">{wax.map((who) => <Wax key={who} who={who} size={10} />)}</span>
                      <span className="min-w-0 truncate">{label}</span>
                      <small>{group.length}</small>
                    </h3>
                  )}
                  <Shelf items={group.map(item)} view={view} onOpen={(book) => onTake(group.find((one) => one.book.id === book.id)!)} />
                </div>
              ),
          )}
        </div>
      </ShelfCabinet>
    </div>
  )
}
