import { useEffect, useState } from 'react'
import { openAgain } from '@/lib/openAgain'

/** Less than this is just opening. */
const LONG = 6_000

/** While the room opens there is nothing to see. If it takes long, or can't, it says so and offers a way out. */
export function Starting({ failed = false }: { failed?: boolean }) {
  const [long, setLong] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG)
    return () => clearTimeout(timer)
  }, [])
  if (!failed && !long) return <div className="min-h-dvh bg-bg" aria-busy="true" />
  return (
    <main role="status" className="fade mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 bg-bg px-7">
      <h1 className="display">{failed ? 'No he podido abrir la habitación' : 'Está tardando en abrir'}</h1>
      <p className="quiet">
        {failed ? 'Ha faltado una parte de la app.' : 'Puede que no haya buena conexión o que el servidor no conteste. Sigo intentándolo.'} Lo que ya está guardado en
        este móvil sigue aquí.
      </p>
      <button className="btn btn-primary self-start" onClick={() => void openAgain()}>
        Volver a cargar
      </button>
    </main>
  )
}
