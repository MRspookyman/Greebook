import { useEffect, useRef, useState } from 'react'
import { barcodeReader } from '@/lib/books/barcode'
import { isbnFrom } from '@/lib/books/isbn'

type Trouble = 'insecure' | 'denied' | 'missing' | 'busy' | 'reader'

/** What went wrong, said plainly, and the way on. */
const TROUBLES: Record<Trouble, { title: string; body: string; retry: boolean }> = {
  insecure: {
    title: 'Aquí la cámara no se puede abrir',
    body: 'El navegador solo presta la cámara en páginas seguras (https). Abre Greenbook desde su dirección de siempre, o escríbelo a mano.',
    retry: false,
  },
  denied: {
    title: 'No tengo permiso para usar la cámara',
    body: 'Para dármelo, toca el candado (o «aA» en Safari) junto a la dirección y permite la cámara. Con Greenbook instalada, está en los ajustes del teléfono, en el navegador › Cámara. Mientras, puedes escribirlo a mano.',
    retry: true,
  },
  missing: {
    title: 'No encuentro ninguna cámara',
    body: 'Este dispositivo no tiene cámara, o no deja verla. Escríbelo a mano y seguimos.',
    retry: true,
  },
  busy: {
    title: 'La cámara no responde',
    body: 'Puede que otra app la esté usando. Ciérrala y prueba otra vez, o escríbelo a mano.',
    retry: true,
  },
  reader: {
    title: 'No he podido preparar el lector',
    body: 'La primera vez hace falta conexión (¿sin conexión?). Prueba otra vez, o escríbelo a mano.',
    retry: true,
  },
}

const troubleOf = (error: unknown): Trouble => {
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  return 'busy'
}

interface Props {
  /** A book's ISBN-13, read off its barcode; the camera is already off. */
  onIsbn: (isbn: string) => void
  onByHand: () => void
  /** The page went to the background: the camera is let go of, and so is the scanner. */
  onClose: () => void
}

/** The back camera, a frame to hold the barcode in, and an ISBN as soon as one is read. */
export function IsbnScanner({ onIsbn, onByHand, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [trouble, setTrouble] = useState<Trouble | null>(null)
  const [live, setLive] = useState(false)
  const [stranger, setStranger] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const handlers = useRef({ onIsbn, onClose })
  useEffect(() => {
    handlers.current = { onIsbn, onClose }
  })
  // Without https there is no camera to ask for; a secure page without the API is a browser that has none to lend.
  const unavailable: Trouble | null = !window.isSecureContext ? 'insecure' : navigator.mediaDevices ? null : 'missing'

  useEffect(() => {
    const element = video.current
    if (unavailable || !element) return
    // One run of the camera: what it holds and whether it was let go of.
    const run: { stream: MediaStream | null; stopped: boolean; timer: number } = { stream: null, stopped: false, timer: 0 }
    const stop = () => {
      run.stopped = true
      clearTimeout(run.timer)
      for (const track of run.stream?.getTracks() ?? []) track.stop()
      run.stream = null
      element.srcObject = null
    }
    // The reader (perhaps a download) gets ready while the camera is being asked for.
    const reading = barcodeReader().catch(() => null)

    void (async () => {
      try {
        run.stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
      } catch (error) {
        if (!run.stopped) setTrouble(troubleOf(error))
        return
      }
      if (run.stopped) return stop()
      element.srcObject = run.stream
      await element.play().catch(() => undefined)
      const reader = await reading
      if (run.stopped) return
      if (!reader) {
        stop()
        setTrouble('reader')
        return
      }
      setLive(true)
      const scan = async () => {
        if (run.stopped) return
        if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          try {
            const codes = await reader.detect(element)
            const isbn = codes.map((code) => isbnFrom(code.rawValue)).find((found) => found !== null)
            if (isbn && !run.stopped) {
              if ('vibrate' in navigator) navigator.vibrate(60)
              stop()
              handlers.current.onIsbn(isbn)
              return
            }
            if (codes.length) setStranger(true)
          } catch {
            // A frame that could not be read: the next one will do.
          }
        }
        if (!run.stopped) run.timer = window.setTimeout(scan, 160)
      }
      void scan()
    })()

    const onHide = () => {
      if (document.hidden) handlers.current.onClose()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      stop()
    }
  }, [unavailable, attempt])

  const shown = unavailable ?? trouble
  if (shown) {
    const { title, body } = TROUBLES[shown]
    // Asking again only helps when the camera exists and could say yes.
    const retry = !unavailable && TROUBLES[shown].retry
    return (
      <div role="alert" className="flex flex-col gap-3">
        <p className="text-[19px] leading-snug">{title}</p>
        <p className="quiet text-[16px] leading-relaxed">{body}</p>
        <button type="button" className="btn btn-primary mt-2" onClick={onByHand}>
          Escribirlo a mano
        </button>
        {retry && (
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              setTrouble(null)
              setLive(false)
              setAttempt((n) => n + 1)
            }}
          >
            Probar otra vez
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[3/4] max-h-[58dvh] w-full overflow-hidden rounded-[22px] bg-black">
        <video ref={video} className="h-full w-full object-cover" muted playsInline autoPlay aria-hidden />
        {/* The guide: a wide window for a barcode, the rest of the picture dimmed around it. */}
        <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
          <div className="relative h-[30%] w-[80%] rounded-[16px] border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.38)]">
            {live && <div className="absolute inset-x-5 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-[var(--flame)] motion-safe:animate-pulse" />}
          </div>
        </div>
        {!live && <p className="absolute inset-x-0 bottom-4 text-center text-[15px] text-white/90">Abriendo la cámara…</p>}
      </div>
      <p className="quiet text-center text-[16px]" aria-live="polite">
        {stranger
          ? 'Ese código no es de un libro: busca el que empieza por 978 o 979.'
          : 'Busca el código de barras en la contracubierta y ponlo dentro del marco.'}
      </p>
      <button type="button" className="btn btn-text mx-auto" onClick={onByHand}>
        Escribirlo a mano
      </button>
    </div>
  )
}
