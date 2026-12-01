import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { openSlip } from '@/lib/actions'
import { bookViews } from '@/lib/model'
import { canSee, isNew, mailbox, slipPlace, thingName } from '@/lib/slips'
import { capital } from '@/lib/time'
import type { Slip } from '@/lib/types'
import { usePeople } from '@/session'
import { Cover } from '@/ui/Book'
import { Lock, Paper } from '@/ui/icons'
import { Keepsake } from '@/ui/Keepsake'
import { Sheet } from '@/ui/Sheet'
import { SlipPaper } from '@/ui/SlipPaper'
import { ThingSheet, type Looking } from '@/ui/ThingSheet'
import { WriteSlip } from '@/ui/WriteSlip'

type Whose = 'todas' | 'suyas' | 'mias' | 'queridas'

/**
 * «Las notas»: everything you two have left between pages, notes and things, in one place and book by book. The
 * same ones live in each book; here they are read as what they are together: a correspondence.
 */
export function Notes() {
  const { db, me, partner } = usePeople()
  const [whose, setWhose] = useState<Whose>('todas')
  const [editing, setEditing] = useState<Slip | null>(null)
  const [looking, setLooking] = useState<Looking | null>(null)
  const bundles = useMemo(() => mailbox(db, me.id), [db, me.id])
  const views = useMemo(() => bookViews(db, me.id), [db, me.id])
  const name = partner?.name ?? 'Tu pareja'

  const total = bundles.reduce((sum, bundle) => sum + bundle.slips.length, 0)
  const things = bundles.reduce((sum, bundle) => sum + bundle.slips.filter((slip) => slip.kind === 'cosa').length, 0)
  const notes = total - things
  const unread = bundles.reduce((sum, bundle) => sum + bundle.unread, 0)
  const ahead = bundles.reduce((sum, bundle) => sum + bundle.ahead, 0)
  const wanted = (slip: Slip) =>
    whose === 'todas' ? true : whose === 'suyas' ? slip.user_id !== me.id : whose === 'mias' ? slip.user_id === me.id : slip.loved
  const shown = bundles.map((bundle) => ({ ...bundle, slips: bundle.slips.filter(wanted) })).filter((bundle) => bundle.slips.length > 0)
  const editingView = editing ? views.find((view) => view.book.id === editing.book_id) : undefined

  return (
    <main className="notes-screen fade mx-auto min-h-dvh max-w-xl px-5 pb-28" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
      <p className="eyebrow notes-eyebrow">Entre páginas</p>
      <h1 className="title room-section-title mt-9">Las <em>notas</em></h1>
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
            ] as Array<[Whose, string]>
          ).map(([value, label]) => (
            <button key={value} type="button" className="chip shrink-0 whitespace-nowrap" aria-pressed={whose === value} onClick={() => setWhose(value)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {shown.map((bundle) => {
        const view = views.find((v) => v.book.id === bundle.book.id)
        return (
          <section key={bundle.book.id} className="mt-8" aria-labelledby={`notas-${bundle.book.id}`}>
            <div className="mb-3 flex items-center gap-3">
            <h2 id={`notas-${bundle.book.id}`} className="min-w-0 flex-1 leading-normal font-normal tracking-normal">
            <Link to={`/libro/${bundle.book.id}#papeles`} className="pressable flex items-center gap-3">
              <Cover book={bundle.book} width={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[19px] leading-tight">{bundle.book.title}</span>
                <span className="quiet block truncate text-[15px]">
                  {[
                    bundle.book.author && <em key="a">{bundle.book.author}</em>,
                    bundle.unread > 0 && `${bundle.unread} por descubrir`,
                  ]
                    .filter(Boolean)
                    .flatMap((part, i) => (i ? [' · ', part] : [part]))}
                </span>
              </span>
            </Link>
            </h2>
            <Link to={`/hojear/${bundle.book.id}`} className="chip flex-none" aria-label={`Hojear ${bundle.book.title}`}>
              Hojear
            </Link>
            </div>
            <ul className="flex flex-col gap-2.5">
              {bundle.slips.map((slip) => {
                const own = slip.user_id === me.id
                const place = slipPlace(slip, view?.mine ?? (own ? undefined : view?.theirs))
                if (slip.kind === 'cosa') {
                  const color = own ? 'var(--me)' : 'var(--you)'
                  const edge = <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: color }} />
                  if (!canSee(slip, me.id)) {
                    return (
                      <li key={slip.id} className="note note-closed flex items-center gap-3">
                        {edge}
                        <Lock size={18} className="flex-none opacity-50" />
                        <p className="text-[16px] leading-snug">
                          {[`Algo de ${name}`, place].filter(Boolean).join(' · ')}
                          <span className="block opacity-70">Lo encontrarás al llegar.</span>
                        </p>
                      </li>
                    )
                  }
                  const inside = isNew(slip, me.id)
                  return (
                    <li key={slip.id}>
                      <button type="button" className="note note-thing pressable" onClick={() => setLooking({ id: slip.id, inside })}>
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
                    </li>
                  )
                }
                return (
                  <li key={slip.id}>
                    <SlipPaper
                      slip={slip}
                      mine={own}
                      author={own ? 'Tú' : name}
                      other={name}
                      color={own ? 'var(--me)' : 'var(--you)'}
                      place={place}
                      onOpen={() => openSlip(slip)}
                      onLove={(loved) => openSlip(slip, loved)}
                      onEdit={() => setEditing(slip)}
                    />
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      {total > 0 && !shown.length && <p className="quiet mt-8">{whose === 'queridas' ? 'Todavía no hay ninguna con corazón.' : 'Ninguna así todavía.'}</p>}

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
        {editing && editingView && <WriteSlip book={editingView.book} mine={editingView.mine} partner={partner} editing={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </main>
  )
}
