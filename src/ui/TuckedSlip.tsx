import { fmtThen } from '@/lib/reread'
import type { Slip } from '@/lib/types'
import { Lock } from './icons'

interface Props {
  slip: Slip
  /** I left it. */
  own: boolean
  /** The other's name. */
  name: string
  place: string
  onLook: () => void
}

/** Something from another time I read this book: it comes back at its page, or now if I'd rather. */
export function TuckedSlip({ slip, own, name, place, onLook }: Props) {
  const it = slip.kind === 'cosa' ? 'Verlo' : 'Verla'
  return (
    <div className="note note-closed flex items-center gap-3">
      <span aria-hidden className="absolute inset-y-0 left-0 w-[6px]" style={{ background: own ? 'var(--me)' : 'var(--you)' }} />
      <Lock size={18} className="flex-none opacity-50" />
      <p className="min-w-0 flex-1 text-[16px] leading-snug">
        {[`${own ? 'Tú' : name}, ${fmtThen(slip.created_at)}`, place].filter(Boolean).join(' · ')}
        <span className="block opacity-70">Volverá cuando llegues.</span>
      </p>
      <button type="button" className="-my-2 min-h-11 flex-none px-1 text-[15px] underline underline-offset-4" aria-label={`${it} ya${place ? `, ${place}` : ''}`} onClick={onLook}>
        {it} ya
      </button>
    </div>
  )
}
