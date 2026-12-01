import { useState } from 'react'
import { restoreReading, setStatus } from '@/lib/actions'
import { nightOf } from '@/lib/time'
import type { Book, Reading, Status } from '@/lib/types'
import { DayField } from './DayField'
import { Sheet } from './Sheet'
import { toast } from './toast'

const CHOICES: Array<{ status: Status; title: string; detail: string; /** Said of a finished book. */ again?: string; done: string }> = [
  { status: 'leyendo', title: 'Lo estoy leyendo', detail: 'En la mesita.', again: 'Vuelve a la mesita, desde el principio.', done: 'Está en la mesita' },
  {
    status: 'pendiente',
    title: 'Para más adelante',
    detail: 'A la pila de por leer.',
    again: 'A la pila, para volver a leerlo. Sigue también en la estantería.',
    done: 'Guardado para más adelante',
  },
  {
    status: 'terminado',
    title: 'Terminado',
    detail: 'A la estantería, con tu cinta.',
    done: 'Ya está en la estantería',
  },
  {
    status: 'dejado',
    title: 'Dejado a medias',
    detail: 'Sin culpa. Se puede retomar cuando quieras.',
    done: 'Dejado a medias. No pasa nada.',
  },
]

interface Props {
  /** My bookmark in the book whose state is being changed; null keeps the sheet closed. */
  reading: Reading | null
  book?: Book
  onClose: () => void
  /** Called after a change, with the new state. */
  onChanged?: (status: Status) => void
}

/**
 * One place to say how you have a book: reading it, for later, finished or left halfway. The same everywhere.
 * Finished asks when, as it decides the year it stands in on the shelf.
 */
export function StatusSheet({ reading, book, onClose, onChanged }: Props) {
  return (
    <Sheet open={!!reading} onClose={onClose} title={book?.title ?? '¿Cómo lo tienes?'}>
      {reading && <Choices reading={reading} onClose={onClose} onChanged={onChanged} />}
    </Sheet>
  )
}

function Choices({ reading, onClose, onChanged }: Pick<Props, 'onClose' | 'onChanged'> & { reading: Reading }) {
  const [today] = useState(() => nightOf(new Date()))
  const [day, setDay] = useState(today)
  const [when, setWhen] = useState(false)
  const change = ({ status, done }: (typeof CHOICES)[number]) => {
    onClose()
    const left = setStatus(reading, status, status === 'terminado' ? day : undefined)
    toast(left?.saved ? `Velada guardada. ${done}` : done, { label: 'Deshacer', run: () => restoreReading(reading, left) })
    onChanged?.(status)
  }
  if (when) {
    return (
      <div className="flex flex-col gap-6">
        <DayField value={day} onChange={setDay} today={today} label="¿Cuándo lo terminaste?" />
        <button
          className="btn btn-primary"
          onClick={() => change(CHOICES.find(({ status }) => status === 'terminado')!)}
        >
          A la estantería
        </button>
      </div>
    )
  }
  return (
    <div role="radiogroup" aria-label="Cómo tienes este libro" className="flex flex-col gap-2">
      {CHOICES.map((choice) => {
        const on = reading.status === choice.status
        return (
          <button
            key={choice.status}
            type="button"
            role="radio"
            aria-checked={on}
            className="flex min-h-[60px] items-center gap-4 rounded-[18px] border-[1.5px] px-4 text-left transition-colors"
            style={{
              borderColor: on ? 'var(--ink)' : 'var(--rule)',
              background: on ? 'color-mix(in oklab, var(--ink) 7%, transparent)' : 'transparent',
            }}
            onClick={() => {
              if (on) onClose()
              else if (choice.status === 'terminado') setWhen(true)
              else change(choice)
            }}
          >
            <span
              aria-hidden
              className="grid h-5 w-5 flex-none place-items-center rounded-full border-[1.5px]"
              style={{ borderColor: on ? 'var(--ink)' : 'var(--muted)' }}
            >
              {on && <span className="h-2.5 w-2.5 rounded-full bg-ink" />}
            </span>
            <span>
              <span className="block text-[18px] leading-tight">{choice.title}</span>
              <span className="quiet block text-[15px]">
                {reading.status === 'terminado' ? (choice.again ?? choice.detail) : choice.detail}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
