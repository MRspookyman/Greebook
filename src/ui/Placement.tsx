import { useId, useState } from 'react'
import type { Placement } from '@/lib/actions'
import { nightOf } from '@/lib/time'
import { alreadyPosition, type AlreadyDraft } from '@/lib/already'
import { PAGES_MAX } from '@/lib/limits'
import { AlreadyStartedFields } from './AlreadyStarted'
import type { Status, Unit } from '@/lib/types'

interface Props {
  /** Pages the book says it has, if known. */
  pages: number | null
  /** Label of the confirm button. */
  action?: string
  onDone: (placement: Placement) => void
}

/** One question: where it goes, and for a book in hand, whether the bookmark is already somewhere. */
const CHOICES: Array<{ status: Status; started?: boolean; title: string; detail: string }> = [
  { status: 'leyendo', title: 'Lo empiezo ahora', detail: 'Va a la mesita, desde la primera página.' },
  { status: 'leyendo', started: true, title: 'Ya lo tenía empezado', detail: 'Va a la mesita, por donde vas.' },
  { status: 'pendiente', title: 'Para más adelante', detail: 'A la pila de por leer.' },
  { status: 'terminado', title: 'Ya lo leí', detail: 'Directo a la estantería.' },
]

/** Where a book goes when it enters the room, and how you count it: pages or Kindle's %. */
export function PlacementForm({ pages, action = 'Añadir', onDone }: Props) {
  // The night's, like the day it is saved with: just after midnight on New Year's Eve it is still that year.
  const [thisYear] = useState(() => Number(nightOf(new Date()).slice(0, 4)))
  const [status, setStatus] = useState<Status>('leyendo')
  const [unit, setUnit] = useState<Unit>('paginas')
  const [total, setTotal] = useState(pages ? String(pages) : '')
  const [year, setYear] = useState(String(thisYear))
  const [today] = useState(() => nightOf(new Date()))
  /** Already under way when it comes into the room. */
  const [started, setStarted] = useState(false)
  const [already, setAlready] = useState<AlreadyDraft>({ position: '', startedOn: '' })
  const count = Number(total)
  const valid = unit === 'porcentaje' || (Number.isInteger(count) && count > 0 && count <= PAGES_MAX)
  const finishedYear = Number(year)
  const yearValid = status !== 'terminado' || (Number.isInteger(finishedYear) && finishedYear > 1900 && finishedYear <= thisYear)
  const size = unit === 'porcentaje' ? 100 : count
  const at = alreadyPosition(already, size)
  const asking = status === 'leyendo' && started
  const alreadyValid = !asking || at != null
  // Said beside «Añadir» while it can't be pressed, so nobody is left guessing what is missing.
  const missing = !valid
    ? total === '' ? 'Falta cuántas páginas tiene tu edición.' : `Las páginas van de 1 a ${PAGES_MAX.toLocaleString('es')}.`
    : !yearValid
      ? `Falta el año en que lo leíste (hasta ${thisYear}).`
      : !alreadyValid
        ? already.position === '' ? (unit === 'porcentaje' ? 'Falta por qué % vas.' : 'Falta por qué página vas.') : 'Revisa por dónde vas.'
        : null
  const why = useId()

  return (
    <div className="flex flex-col gap-6">
      <div role="radiogroup" aria-label="¿Dónde lo ponemos?" className="flex flex-col gap-2">
        {CHOICES.map((choice) => {
          const on = status === choice.status && (choice.status !== 'leyendo' || started === !!choice.started)
          return (
            <button
              key={choice.title}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setStatus(choice.status)
                setStarted(!!choice.started)
              }}
              className="flex min-h-[60px] items-center gap-4 rounded-[18px] border-[1.5px] px-4 text-left transition-colors"
              style={{
                borderColor: on ? 'var(--ink)' : 'var(--rule)',
                background: on ? 'color-mix(in oklab, var(--ink) 7%, transparent)' : 'transparent',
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
                <span className="quiet block text-[15px]">{choice.detail}</span>
              </span>
            </button>
          )
        })}
      </div>

      {status === 'terminado' && (
        <div>
          <label className="label" htmlFor="finished-year">
            ¿En qué año?
          </label>
          <input
            id="finished-year"
            className="field"
            inputMode="numeric"
            value={year}
            onChange={(event) => setYear(event.currentTarget.value.replace(/\D/g, '').slice(0, 4))}
          />
        </div>
      )}

      <div>
        <p className="label">¿Cómo lo lees?</p>
        <div className="flex gap-2">
          <button type="button" className="chip" aria-pressed={unit === 'paginas'} onClick={() => setUnit('paginas')}>
            En papel, por páginas
          </button>
          <button type="button" className="chip" aria-pressed={unit === 'porcentaje'} onClick={() => setUnit('porcentaje')}>
            En Kindle, por %
          </button>
        </div>
        {unit === 'paginas' && (
          <div className="mt-4">
            <label className="label" htmlFor="total-pages">
              Páginas de tu edición
            </label>
            <input
              id="total-pages"
              className="field"
              inputMode="numeric"
              placeholder="Míralo en la última página"
              value={total}
              onChange={(event) => setTotal(event.currentTarget.value.replace(/\D/g, '').slice(0, String(PAGES_MAX).length))}
            />
          </div>
        )}
      </div>

      {asking && <AlreadyStartedFields unit={unit} total={size} today={today} value={already} onChange={setAlready} />}

      <div className="flex flex-col gap-2">
        <button
          className="btn btn-primary"
          disabled={!!missing}
          aria-describedby={missing ? why : undefined}
          onClick={() =>
            onDone({
              status,
              unit,
              total: unit === 'porcentaje' ? 100 : count,
              finishedYear: status === 'terminado' ? finishedYear : undefined,
              already: asking && at != null ? { position: at, startedOn: already.startedOn || null } : undefined,
            })
          }
        >
          {action}
        </button>
        {missing && (
          <p id={why} className="quiet text-center text-[15px]">
            {missing}
          </p>
        )}
      </div>
    </div>
  )
}
