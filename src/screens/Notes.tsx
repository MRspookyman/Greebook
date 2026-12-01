import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { openSlip } from '@/lib/actions'
import { useKept } from '@/lib/kept'
import { bookViews, matchesText, type BookView } from '@/lib/model'
import { isLeftBy, noteGroups, setNotesView, useNotesView, type LeftBy } from '@/lib/noteBooks'
import { canSee, isNew, mailbox, slipPlace, thingName, type Bundle } from '@/lib/slips'
import { capital } from '@/lib/time'
import type { Slip } from '@/lib/types'
import { papersOfBook } from '@/lib/wear'
import { usePeople } from '@/session'
import { Cover } from '@/ui/Book'
import { Chevron, Covers, Lock, Paper, Search } from '@/ui/icons'
import { Keepsake } from '@/ui/Keepsake'
import { Sheet } from '@/ui/Sheet'
import { CoverPapers } from '@/ui/Shelf'
import { SlipPaper } from '@/ui/SlipPaper'
import { ThingSheet, type Looking } from '@/ui/ThingSheet'
import { TuckedSlip } from '@/ui/TuckedSlip'
import { useTucked } from '@/ui/useTucked'
import { WriteSlip } from '@/ui/WriteSlip'

interface Filters {
  by: LeftBy
  /** Title or author. */
  text: string
  /** One of `noteGroups`, or all the books. */
  group: string
}
const ALL: Filters = { by: 'todas', text: '', group: 'todos' }

/**
 * «Las notas»: everything you two have left between pages, notes and things, in one place. First the books, with
 * what sticks out of them, to choose one and leaf through it; or all of it in a list, book by book, read as what
 * it is together: a correspondence.
 */
export function Notes() {
  const { db, me, partner } = usePeople()
  const view = useNotesView()
  const [filters, setFilters] = useKept('notas', ALL)
  const [editing, setEditing] = useState<Slip | null>(null)
  const [looking, setLooking] = useState<Looking | null>(null)
  const bundles = useMemo(() => mailbox(db, me.id), [db, me.id])
  const views = useMemo(() => new Map(bookViews(db, me.id).map((v) => [v.book.id, v])), [db, me.id])
  const groups = useMemo(() => noteGroups(bundles, [...views.values()]), [bundles, views])
  const filter = (changes: Partial<Filters>) => setFilters((now) => ({ ...now, ...changes }))

  const total = bundles.reduce((sum, bundle) => sum + bundle.slips.length, 0)
  const things = bundles.reduce((sum, bundle) => sum + bundle.slips.filter((slip) => slip.kind === 'cosa').length, 0)
  const notes = total - things
  const unread = bundles.reduce((sum, bundle) => sum + bundle.unread, 0)
  const ahead = bundles.reduce((sum, bundle) => sum + bundle.ahead, 0)

  const { by, text } = filters
  // A group can run out of books (everything in them has been found, say): then it is all of them again.
  const group = groups.find(({ value }) => value === filters.group)
  const searching = text.trim() !== ''
  const shown = bundles
    .filter(({ book }) => (!group || group.books.has(book.id)) && matchesText({ book }, text))
    .map((bundle) => ({ ...bundle, slips: bundle.slips.filter((slip) => isLeftBy(slip, by, me.id)) }))
    .filter((bundle) => bundle.slips.length > 0)
  const leafing = (id: string) => `/hojear/${id}${by === 'todas' ? '' : `?de=${by}`}`
  const years = groups.filter(({ year }) => year)
  const option = ({ value, label }: (typeof groups)[number]) => <option key={value} value={value}>{label}</option>

  return (
    <main className="notes-screen fade mx-auto min-h-dvh max-w-xl px-5 pb-28" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
      <p className="eyebrow notes-eyebrow">Entre páginas</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <h1 className="title room-section-title">Las <em>notas</em></h1>
        {total > 0 && (
          <div className="shelf-views" role="group" aria-label="Cómo ver las notas">
            <button type="button" aria-label="Ver los libros" aria-pressed={view === 'libros'} onClick={() => setNotesView('libros')}>
              <Covers size={20} />
            </button>
            <button type="button" aria-label="Ver la lista" aria-pressed={view === 'lista'} onClick={() => setNotesView('lista')}>
              <Paper size={20} />
            </button>
          </div>
        )}
      </div>
      {total > 0 && (
        <p className="quiet mt-1.5 text-[16px]">
          {[
            capital([notes > 0 && (notes === 1 ? 'una nota' : `${notes} notas`), things > 0 && (things === 1 ? 'una cosa' : `${things} cosas`)].filter(Boolean).join(' y ')),
            unread > 0 && `${unread} por descubrir`,
            ahead > 0 && `${ahead} más adelante`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      {total > 0 && partner && (
        <div role="group" aria-label="Qué notas ver" className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 py-1">
          {(
            [
              ['todas', 'Todas'],
              ['suyas', `De ${partner.name}`],
              ['mias', 'Tuyas'],
              ['queridas', 'Con corazón'],
            ] as Array<[LeftBy, string]>
          ).map(([value, label]) => (
            <button key={value} type="button" className="chip shrink-0 whitespace-nowrap" aria-pressed={by === value} onClick={() => filter({ by: value })}>
              {label}
            </button>
          ))}
        </div>
      )}

      {bundles.length > 1 && (
        <div className="shelf-tools">
          <label className="shelf-search">
            <Search size={18} />
            <span className="sr-only">Buscar un libro por título o autor</span>
            <input type="search" enterKeyHint="search" placeholder="Título o autor" value={text} onChange={(event) => filter({ text: event.currentTarget.value })} />
          </label>
          <label className="shelf-order">
            <span className="sr-only">Qué libros ver</span>
            <select value={group?.value ?? ALL.group} onChange={(event) => filter({ group: event.currentTarget.value })}>
              <option value={ALL.group}>Todos</option>
              {groups.filter(({ value }) => value === 'nuevos' || value === 'leyendo').map(option)}
              {years.length > 0 && <optgroup label="Terminados en">{years.map(option)}</optgroup>}
              {groups.filter(({ value }) => value === 'pendientes' || value === 'dejados').map(option)}
            </select>
            <Chevron size={13} />
          </label>
        </div>
      )}
      {/* Always there, so it is heard when it changes. */}
      <p className={group || searching ? 'quiet -mt-1 text-[15px]' : 'sr-only'} role="status">
        {(group || searching) && shown.length > 0 && (shown.length === 1 ? 'Un libro' : `${shown.length} libros`)}
      </p>

      {view === 'libros' && shown.length > 0 && (
        <ul className="note-books">
          {shown.map((bundle) => (
            <NoteBook key={bundle.book.id} bundle={bundle} view={views.get(bundle.book.id)} me={me.id} to={leafing(bundle.book.id)} />
          ))}
        </ul>
      )}

      {view === 'lista' &&
        shown.map((bundle) => {
          const { book } = bundle
          return (
            <section key={book.id} className="mt-8" aria-labelledby={`notas-${book.id}`}>
              <div className="mb-3 flex items-center gap-3">
                <h2 id={`notas-${book.id}`} className="min-w-0 flex-1 leading-normal font-normal tracking-normal">
                  <Link to={`/libro/${book.id}#papeles`} className="pressable flex items-center gap-3">
                    <Cover book={book} width={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[19px] leading-tight">{book.title}</span>
                      <span className="quiet block truncate text-[15px]">
                        {[book.author && <em key="a">{book.author}</em>, bundle.unread > 0 && `${bundle.unread} por descubrir`]
                          .filter(Boolean)
                          .flatMap((part, i) => (i ? [' · ', part] : [part]))}
                      </span>
                    </span>
                  </Link>
                </h2>
                <Link to={leafing(book.id)} className="chip flex-none" aria-label={`Hojear ${book.title}`}>
                  Hojear
                </Link>
              </div>
              <ul className="flex flex-col gap-2.5">
                {bundle.slips.map((slip) => (
                  <li key={slip.id}>
                    <Listed
                      slip={slip}
                      view={views.get(book.id)}
                      onEdit={() => setEditing(slip)}
                      onLook={() => setLooking({ id: slip.id, inside: isNew(slip, me.id) })}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

      {total > 0 && !shown.length && (
        <div className="mt-8 text-center">
          <p className="quiet">
            {group || searching ? 'No hay libros con estos filtros.' : by === 'queridas' ? 'Todavía no hay ninguna con corazón.' : 'Ninguna así todavía.'}
          </p>
          {(group || searching) && (
            <button type="button" className="btn btn-text" onClick={() => filter(ALL)}>
              Ver todos los libros
            </button>
          )}
        </div>
      )}

      {total === 0 && (
        <div className="mt-6 rounded-[22px] border-[1.5px] border-dashed border-rule px-5 py-7 text-center">
          <p className="text-[19px]">Aún no hay ninguna nota.</p>
          <p className="quiet mt-1">
            Se escriben dentro de un libro, o mientras arde tu vela: una frase que subrayarías, lo que te ha hecho sentir una página.
            {partner ? ` ${partner.name} la encontrará al llegar.` : ''}
          </p>
          <Link to="/mesilla" className="btn btn-soft mt-5">
            Ir a la mesita
          </Link>
        </div>
      )}

      <ThingSheet looking={looking} onClose={() => setLooking(null)} />
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Cambiar la nota">
        {editing && db.books[editing.book_id] && (
          <WriteSlip book={db.books[editing.book_id]} mine={views.get(editing.book_id)?.mine} partner={partner} editing={editing} onDone={() => setEditing(null)} />
        )}
      </Sheet>
    </main>
  )
}

interface NoteBookProps {
  /** Only with what is being looked for. */
  bundle: Bundle
  view?: BookView
  me: string
  to: string
}

/** A book with what sticks out of it: touched, it is leafed through. */
function NoteBook({ bundle: { book, slips }, view, me, to }: NoteBookProps) {
  const fresh = slips.filter((slip) => isNew(slip, me)).length
  const pages = new Set(slips.map((slip) => slipPlace(slip, view?.mine ?? view?.theirs))).size
  const said = fresh > 0 ? `${fresh} por descubrir` : pages === 1 ? '1 página' : `${pages} páginas`
  return (
    <li>
      <Link to={to} className="pressable" aria-label={`Hojear ${book.title}${book.author ? `, de ${book.author}` : ''}: ${said}`}>
        <span className="note-book">
          <CoverPapers papers={papersOfBook(slips, me)} />
          <Cover book={book} width={96} />
        </span>
        <strong>{book.title}</strong>
        <small className={fresh > 0 ? 'text-flame-ink' : 'quiet'}>{said}</small>
      </Link>
    </li>
  )
}

interface ListedProps {
  slip: Slip
  view?: BookView
  onEdit: () => void
  /** Looking at a thing up close. */
  onLook: () => void
}

/** A note or a thing, in the list. */
function Listed({ slip, view, onEdit, onLook }: ListedProps) {
  const { db, me, partner } = usePeople()
  const name = partner?.name ?? 'Tu pareja'
  const own = slip.user_id === me.id
  const color = own ? 'var(--me)' : 'var(--you)'
  const place = slipPlace(slip, view?.mine ?? (own ? undefined : view?.theirs))
  const { isTucked, look } = useTucked()
  if (isTucked(slip)) return <TuckedSlip slip={slip} own={own} name={name} place={place} onLook={() => look(slip)} />
  if (slip.kind !== 'cosa') {
    return (
      <SlipPaper
        slip={slip}
        mine={own}
        author={own ? 'Tú' : name}
        other={name}
        color={color}
        place={place}
        onOpen={() => openSlip(slip)}
        onLove={(loved) => openSlip(slip, loved)}
        onEdit={onEdit}
      />
    )
  }
  const edge = <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: color }} />
  if (!canSee(slip, me.id)) {
    return (
      <div className="note note-closed flex items-center gap-3">
        {edge}
        <Lock size={18} className="flex-none opacity-50" />
        <p className="text-[16px] leading-snug">
          {[`Algo de ${name}`, place].filter(Boolean).join(' · ')}
          <span className="block opacity-70">Lo encontrarás al llegar.</span>
        </p>
      </div>
    )
  }
  const inside = isNew(slip, me.id)
  return (
    <button type="button" className="note note-thing pressable" onClick={onLook}>
      {edge}
      {inside ? (
        <Paper size={26} className="flex-none text-flame-ink" />
      ) : (
        <span className="note-thing-picture" aria-hidden>
          <Keepsake thing={slip.thing!} words="" picture={db.photos[slip.id]?.data} scale={slip.thing!.type === 'entrada' ? 0.36 : 0.42} />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold tracking-[0.14em] uppercase opacity-70">{[own ? 'Tú' : name, place].filter(Boolean).join(' · ')}</span>
        <span className="block text-[17.5px] leading-snug">
          {inside ? 'Algo asoma. Toca para sacarlo' : slip.body ? <span className="hand">{slip.body}</span> : capital(thingName(slip.thing))}
        </span>
      </span>
    </button>
  )
}
