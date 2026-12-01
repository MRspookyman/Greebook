import { useState } from 'react'
import { openSlip, removeSlip } from '@/lib/actions'
import { currentReading } from '@/lib/model'
import { slipPlace } from '@/lib/slips'
import { fmtDay, isoDate } from '@/lib/time'
import type { Slip } from '@/lib/types'
import { usePeople } from '@/session'
import { Heart } from './icons'
import { Keepsake } from './Keepsake'
import { PullOut } from './PullOut'
import { Sheet } from './Sheet'

/** The thing being looked at, and whether it was still in the book when it was touched. */
export interface Looking {
  id: string
  inside: boolean
}

/** A thing left between pages, up close: pulled out of the book the first time, and just looked at after that. */
export function ThingSheet({ looking, onClose }: { looking: Looking | null; onClose: () => void }) {
  const { db, me, partner } = usePeople()
  const slip = looking ? db.slips[looking.id] : undefined
  const book = slip && db.books[slip.book_id]
  const name = partner?.name ?? 'Tu pareja'
  return (
    <Sheet open={!!slip && !slip.deleted_at} onClose={onClose} label="Lo que hay entre las páginas" night>
      {slip?.thing && book && looking && (
        looking.inside ? (
          <PullOut
            key={slip.id}
            book={book}
            slip={slip}
            picture={db.photos[slip.id]?.data}
            author={name}
            place={slipPlace(slip, currentReading(db, me.id, book.id))}
            onOut={() => openSlip(slip)}
            onLove={(loved) => openSlip(slip, loved)}
            onDone={onClose}
          />
        ) : (
          <LookAt key={slip.id} slip={slip} picture={db.photos[slip.id]?.data} own={slip.user_id === me.id} name={name} alone={!partner} onDone={onClose} />
        )
      )}
    </Sheet>
  )
}

/** Who left it and when, and what can be done with it. */
function LookAt({ slip, picture, own, name, alone, onDone }: { slip: Slip; picture?: string; own: boolean; name: string; alone: boolean; onDone: () => void }) {
  const [sure, setSure] = useState(false)
  const day = (iso: string) => fmtDay(isoDate(new Date(iso)))
  return (
    <div className="flex flex-col items-center gap-7 pt-2 text-center">
      <Keepsake thing={slip.thing!} words={slip.body ?? ''} picture={picture} scale={1.2} />
      <p className="quiet text-[16px]">
        {own ? `Lo dejaste el ${day(slip.created_at)}` : `${name} lo dejó el ${day(slip.created_at)}`}
        {own && !alone && (
          <span className="block">
            {slip.seen_at ? (
              <>
                {slip.loved && <Heart size={15} filled className="mr-1.5 inline -translate-y-px text-[#e0667c]" />}
                {name} lo encontró el {day(slip.seen_at)}
              </>
            ) : (
              `${name} aún no lo ha encontrado`
            )}
          </span>
        )}
      </p>
      {!own ? (
        <button
          type="button"
          className="icon-btn"
          aria-pressed={slip.loved}
          aria-label={slip.loved ? 'Te ha llegado. Quitar' : 'Decirle que te ha llegado'}
          style={{ color: slip.loved ? '#e0667c' : undefined }}
          onClick={() => openSlip(slip, !slip.loved)}
        >
          <Heart size={24} filled={slip.loved} />
        </button>
      ) : sure ? (
        <div className="flex items-center gap-3">
          <span className="quiet">¿Seguro? No se puede recuperar.</span>
          <button
            type="button"
            className="btn btn-text btn-danger"
            onClick={() => {
              removeSlip(slip)
              onDone()
            }}
          >
            Sí, quitarlo
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-text btn-danger" onClick={() => setSure(true)}>
          Quitarlo del libro
        </button>
      )}
    </div>
  )
}
