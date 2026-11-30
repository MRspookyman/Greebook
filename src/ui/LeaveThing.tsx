import { useRef, useState, type PointerEvent } from 'react'
import { leaveThing } from '@/lib/actions'
import { THING_WORDS_MAX, TICKET_DETAIL_MAX, TICKET_TITLE_MAX } from '@/lib/limits'
import { drawingFromCanvas, photoFromFile } from '@/lib/photo'
import { FLOWERS, type Book, type Flower, type Profile, type Reading, type Thing } from '@/lib/types'
import { Keepsake, Pressed } from './Keepsake'
import { toast } from './toast'

const KINDS: Array<[Thing['type'], string]> = [['foto', 'Foto'], ['entrada', 'Entrada'], ['flor', 'Flor'], ['dibujo', 'Dibujo']]
const FLOWER_NAMES: Record<Flower, string> = { amapola: 'Amapola', violeta: 'Violeta', helecho: 'Helecho' }

interface Props {
  book: Book
  /** My bookmark in this book, if I have one. */
  mine?: Reading
  partner: Profile | null
  onDone: () => void
}

/** Leaving something between two pages: what it is, a few words, at which page, and whether it waits there. */
export function LeaveThing({ book, mine, partner, onDone }: Props) {
  const [type, setType] = useState<Thing['type']>('foto')
  const [flower, setFlower] = useState<Flower>('amapola')
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<string | null>(null)
  const [words, setWords] = useState('')
  const [page, setPage] = useState(mine && mine.position > 0 ? String(mine.position) : '')
  const [hidden, setHidden] = useState(!!partner)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const percent = mine?.unit === 'porcentaje'
  const total = mine?.total ?? book.pages ?? 0
  const number = Number(page)
  const tooFar = page !== '' && number > total
  const picture = type === 'foto' ? photo : type === 'dibujo' ? drawing : null
  const thing: Thing =
    type === 'entrada' ? { type, title: title.trim(), detail: detail.trim() } : type === 'flor' ? { type, flower } : { type }
  const made = type === 'flor' || (type === 'entrada' ? title.trim() !== '' : !!picture)
  const ready = made && page !== '' && !tooFar && total > 0 && !busy

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      setPhoto(await photoFromFile(file))
    } catch {
      setError('No he podido abrir esa foto. Prueba con otra.')
    } finally {
      setBusy(false)
    }
  }
  const leave = () => {
    if (!ready) return
    if (!leaveThing({ book, page: number, thing, words, picture, hidden: hidden && !!partner })) {
      setError('No he podido dejarlo en el libro. Prueba otra vez.')
      return
    }
    toast(`Se ha quedado en ${percent ? `el ${number} %` : `la página ${number}`}`)
    onDone()
  }

  if (total <= 0) {
    return <p className="quiet pb-2">Pon antes tu marcapáginas en este libro: hace falta saber cuántas páginas tiene.</p>
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Qué quieres dejar">
        {KINDS.map(([kind, label]) => (
          <button key={kind} type="button" className="chip justify-center !px-1" aria-pressed={type === kind} onClick={() => { setType(kind); setError('') }}>
            {label}
          </button>
        ))}
      </div>

      <div className="leave-page">
        {type === 'dibujo' ? (
          <DrawingPad onDraw={setDrawing} />
        ) : type === 'foto' && !photo ? (
          <p className="px-8 text-center text-[16px] opacity-75">Elige una foto, o hazla ahora.</p>
        ) : (
          <Keepsake
            thing={type === 'entrada' ? { type, title: title.trim() || '¿De qué era?', detail: detail.trim() } : thing}
            words={words.trim()}
            picture={picture}
          />
        )}
      </div>

      {type === 'foto' && (
        <label className="btn btn-soft cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-flame" aria-busy={busy}>
          {busy ? 'Un momento…' : photo ? 'Cambiar la foto' : 'Elegir una foto'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              void choosePhoto(event.currentTarget.files?.[0])
              // Choosing the same photo again should count as choosing it.
              event.currentTarget.value = ''
            }}
          />
        </label>
      )}
      {type === 'flor' && (
        <div className="leave-flowers" role="group" aria-label="Qué flor">
          {FLOWERS.map((name) => (
            <button key={name} type="button" aria-pressed={flower === name} onClick={() => setFlower(name)}>
              <Pressed flower={name} size={52} />
              <span>{FLOWER_NAMES[name]}</span>
            </button>
          ))}
        </div>
      )}
      {type === 'entrada' && (
        <div className="flex flex-col gap-3">
          <label>
            <span className="label">¿De qué era?</span>
            <input className="field" maxLength={TICKET_TITLE_MAX} placeholder="Cine de verano" value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
          </label>
          <label>
            <span className="label">Cuándo, dónde… (si quieres)</span>
            <input className="field" maxLength={TICKET_DETAIL_MAX} placeholder="14 de agosto, fila 7" value={detail} onChange={(event) => setDetail(event.currentTarget.value)} />
          </label>
        </div>
      )}

      <label>
        <span className="label">Unas palabras (si quieres)</span>
        <input className="field" maxLength={THING_WORDS_MAX} value={words} onChange={(event) => setWords(event.currentTarget.value)} />
      </label>

      <label className="flex items-center gap-3">
        <span>{percent ? 'En el' : 'En la página'}</span>
        <input
          className="field !min-h-11 !w-[5.2em] !px-3 !py-1 text-center"
          inputMode="numeric"
          aria-label={percent ? 'Porcentaje' : 'Página'}
          aria-invalid={tooFar}
          value={page}
          onChange={(event) => setPage(event.currentTarget.value.replace(/\D/g, '').slice(0, 5))}
        />
        {percent && <span>%</span>}
      </label>

      {partner && (
        <div role="group" aria-label={`Cómo lo encuentra ${partner.name}`} className="flex flex-wrap gap-2">
          <button type="button" className="chip" aria-pressed={hidden} onClick={() => setHidden(true)}>
            Escondido hasta que llegue
          </button>
          <button type="button" className="chip" aria-pressed={!hidden} onClick={() => setHidden(false)}>
            A la vista
          </button>
        </div>
      )}
      <p className={`-mt-1 text-[15.5px] ${tooFar || error ? 'text-danger' : 'quiet'}`} role="status">
        {error ||
          (tooFar
            ? percent ? 'El porcentaje máximo es 100 %.' : `Tu edición tiene ${total} páginas.`
            : !partner
              ? 'Se queda guardado con el libro.'
              : hidden
                ? `${partner.name} verá que hay algo más adelante, pero no qué es.`
                : `${partner.name} puede sacarlo desde ya, vaya por donde vaya.`)}
      </p>

      <button type="button" className="btn btn-primary" disabled={!ready} onClick={leave}>
        Dejarlo en el libro
      </button>
    </div>
  )
}

const PAD_W = 480
const PAD_H = 360

/** A scrap of paper to draw on with a finger. */
function DrawingPad({ onDraw }: { onDraw: (picture: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<[number, number] | null>(null)
  const [drawn, setDrawn] = useState(false)
  const where = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = event.currentTarget.getBoundingClientRect()
    return [((event.clientX - box.left) / box.width) * PAD_W, ((event.clientY - box.top) / box.height) * PAD_H]
  }
  const stroke = (to: [number, number]) => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || !last.current) return
    ctx.strokeStyle = '#3c4a3e'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(...last.current)
    ctx.lineTo(...to)
    ctx.stroke()
    last.current = to
  }
  const lift = () => {
    if (!last.current || !ref.current) return
    last.current = null
    setDrawn(true)
    onDraw(drawingFromCanvas(ref.current))
  }
  return (
    <div className="leave-pad">
      <canvas
        ref={ref}
        width={PAD_W}
        height={PAD_H}
        role="img"
        aria-label="Papel para dibujar con el dedo"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          last.current = where(event)
          // A touch with no movement leaves a dot.
          stroke(last.current)
        }}
        onPointerMove={(event) => {
          if (event.isPrimary) stroke(where(event))
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
      />
      {drawn ? (
        <button
          type="button"
          className="btn btn-text"
          onClick={() => {
            ref.current?.getContext('2d')?.clearRect(0, 0, PAD_W, PAD_H)
            setDrawn(false)
            onDraw(null)
          }}
        >
          Borrar y empezar otra vez
        </button>
      ) : (
        <p className="grid min-h-11 place-items-center text-[16px] opacity-75">Dibuja aquí con el dedo.</p>
      )}
    </div>
  )
}
