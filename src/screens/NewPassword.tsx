import { useState, type FormEvent } from 'react'
import type { Remote } from '@/lib/sync/remote'
import { RemoteError } from '@/lib/sync/remote'
import { Candle } from '@/ui/Candle'
import { toast } from '@/ui/toast'

/**
 * Back from a «forgot password» email: the link has already signed you in, and before the room you choose
 * the password you will use from now on.
 */
export function NewPassword({ remote, onDone }: { remote: Remote; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await remote.setPassword(password)
      toast('Contraseña cambiada')
      onDone()
    } catch (cause) {
      setError(
        cause instanceof RemoteError && cause.permanent
          ? 'No he podido guardarla. Tiene que tener al menos 6 caracteres y ser distinta de la anterior.'
          : 'No hay conexión. Prueba otra vez en un momento.',
      )
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-7 pt-safe pb-safe">
      <div className="fade -ml-3 flex items-end" aria-hidden>
        <Candle color="salvia" lit={false} size={64} wax={0.8} />
        <Candle color="miel" lit size={64} lean={-1} />
      </div>
      <h1 className="display mt-2">Nueva contraseña</h1>
      <p className="quiet mt-2 text-[19px] italic">Elige la que usarás a partir de ahora para entrar.</p>

      <form onSubmit={save} className="mt-9 flex flex-col gap-4">
        <div>
          <label className="label" htmlFor="new-password">
            Contraseña nueva
          </label>
          <input
            id="new-password"
            className="field"
            type={shown ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={6}
            required
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--primary)]"
            checked={shown}
            onChange={(event) => setShown(event.currentTarget.checked)}
          />
          Mostrar la contraseña
        </label>
        {error && (
          <p role="alert" className="text-[16px] text-danger">
            {error}
          </p>
        )}
        <button className="btn btn-primary mt-2" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar y entrar'}
        </button>
        <button type="button" className="btn btn-text self-center" disabled={busy} onClick={onDone}>
          Ahora no, entrar sin cambiarla
        </button>
      </form>
    </main>
  )
}
