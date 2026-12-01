import type { CSSProperties } from 'react'
import type { Reading } from '@/lib/types'
import { NumberDial } from './NumberDial'
import { PrintedPage } from './PrintedPage'
import { useLeaf } from './useLeaf'

interface Props {
  /** Its position is where the bookmark was left: a ribbon marks it. */
  reading: Reading
  position: number
  /** What is said under the book, for the page it is open at; `moved` once that is not where it opened. */
  hint: (position: number, moved: boolean) => string
  /** It has already been moved from where it opened by itself. */
  moved: boolean
  onPick: (position: number) => void
}

/**
 * Finding your page in the book itself: the leaves follow the finger, one by one or many at once, and then one of
 * the two pages is touched. Counted in %, it is an e-reader. The number can always be typed or nudged.
 */
export function PageFinder({ reading, position, hint, moved, onPick }: Props) {
  const { total } = reading
  const percent = reading.unit === 'porcentaje'
  /** Turning leaves keeps to the same side of the book. */
  const side = position % 2
  const positionAt = (leaf: number) => Math.min(total, percent ? leaf : leaf * 2 + side)
  const pick = (to: number) => {
    if (to !== position) onPick(to)
  }
  const leaf = useLeaf({
    at: percent ? position : Math.floor(position / 2),
    max: percent ? total : Math.floor(total / 2),
    stride: percent ? 34 : 120,
    fast: true,
    onSettle: (to) => pick(positionAt(to)),
    onTap: (event) => {
      if (percent) return
      const box = event.currentTarget.getBoundingClientRect()
      const left = Math.floor(position / 2) * 2
      const touched = event.clientX - box.left < box.width / 2 ? left : left + 1
      if (touched >= 1 && touched <= total) pick(touched)
    },
  })
  const shown = leaf.moving ? positionAt(Math.round(leaf.t)) : position
  return (
    <div className="flex flex-col items-center">
      <div
        className="finder"
        role="img"
        aria-label={percent ? `El lector, por el ${shown} %` : `El libro, abierto por la página ${shown}`}
        {...leaf.handlers}
      >
        {percent ? (
          <div className="finder-reader">
            <div>
              <span key={shown} className="finder-reader-page">
                <PrintedPage seed={`${reading.book_id}${shown}`} count={15} />
              </span>
              <span className="finder-reader-percent">{shown} %</span>
              <i style={{ width: `${shown}%` }} />
            </div>
          </div>
        ) : (
          <Spread reading={reading} t={leaf.t} speed={leaf.speed} chosen={leaf.moving ? null : position} />
        )}
      </div>
      <p className="finder-hint" aria-live={leaf.moving ? 'off' : 'polite'}>
        {hint(shown, moved || shown !== position)}
      </p>
      <NumberDial
        compact
        value={shown}
        max={total}
        label={percent ? 'Porcentaje del libro' : 'Página'}
        suffix={percent ? '%' : `de ${total}`}
        onChange={(to) => {
          leaf.stop()
          pick(to)
        }}
      />
    </div>
  )
}

interface SpreadProps {
  reading: Reading
  t: number
  speed: number
  /** The page chosen, once it is at rest. */
  chosen: number | null
}

/** A book open in two, with the leaf being turned; going fast, several are in the air at once. */
function Spread({ reading, t, speed, chosen }: SpreadProps) {
  const { book_id, total, position: left } = reading
  const at = Math.floor(t)
  const turned = t - at
  const face = (page: number) =>
    page >= 1 &&
    page <= total && (
      <>
        <PrintedPage seed={`${book_id}${page}`} count={17} />
        <span className="finder-number" data-chosen={page === chosen}>{page}</span>
        {page === left && <i className="finder-ribbon" />}
      </>
    )
  const flying = speed > 0.02 ? [0.25, 0.5, 0.75] : speed > 0.01 ? [0.5] : []
  const ribbonAt = Math.floor(left / 2)
  return (
    <div className="finder-spread" style={{ '--read': Math.min(1, (t * 2) / total) } as CSSProperties}>
      <span className="finder-edge finder-edge--left" />
      <span className="finder-edge finder-edge--right" />
      {left >= 1 && ribbonAt !== at && <i className="finder-tail" data-side={ribbonAt < at ? 'left' : 'right'} />}
      <div className="finder-page finder-page--left">{face(at * 2)}</div>
      <div className="finder-page finder-page--right">{face(at * 2 + (turned > 0 ? 3 : 1))}</div>
      {flying.map((ahead) => (
        <div key={ahead} className="finder-leaf" style={{ transform: `rotateY(${-180 * ((turned + ahead) % 1)}deg)` }}>
          <div className="finder-page" />
          <div className="finder-page finder-page--back" />
        </div>
      ))}
      {turned > 0 && (
        <div className="finder-leaf" style={{ transform: `rotateY(${-180 * turned}deg)` }}>
          <div className="finder-page">{face(at * 2 + 1)}</div>
          <div className="finder-page finder-page--back">{face(at * 2 + 2)}</div>
        </div>
      )}
    </div>
  )
}
