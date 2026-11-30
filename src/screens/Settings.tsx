import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { exportSheets } from '@/lib/export'
import { xlsx } from '@/lib/xlsx'
import { updateMe } from '@/lib/actions'
import { setLivingWall, useLivingWall } from '@/lib/ambience'
import { disablePush, enablePush, pushState, type PushState } from '@/lib/push'
import { discardRefused, getDb, retryRefused, useDb, useSyncStatus, type Refusal } from '@/lib/sync/store'
import type { Db } from '@/lib/types'
import { usePeople, useSession } from '@/session'
import { Candle } from '@/ui/Candle'
import { ColorPicker } from '@/ui/ColorPicker'
import { Pairing } from '@/ui/Pairing'
import { NAME_MAX } from '@/lib/limits'
import { deliverFile } from '@/lib/backup'
import { serverKnows } from '@/lib/model'
import { DataTools } from '@/ui/DataTools'
import { WindowSettings } from '@/ui/WindowSettings'

/** The little there is to adjust: who you are here. */
export function Settings() {
  const { me, partner } = usePeople()
  const { remote, signOut } = useSession()
  const status = useSyncStatus()
  const [name, setName] = useState(me.name)
  const [leaving, setLeaving] = useState(false)
  const livingWall = useLivingWall()
  const [push, setPush] = useState<PushState | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushError, setPushError] = useState('')
  useEffect(() => {
    let alive = true
    void pushState(remote).then((state) => alive && setPush(state)).catch(() => {})
    return () => {
      alive = false
    }
  }, [remote])
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])
  const partnerName = partner?.name ?? 'tu pareja'
  const PUSH_LINES: Record<PushState, string> = {
    on: `Este móvil te avisa cuando ${partnerName} enciende su vela, te deja lumbre o algo entre las páginas, o encuentra lo que le dejaste.`,
    off: `Que este móvil te avise cuando ${partnerName} encienda su vela o te deje algo.`,
    denied: 'Los avisos están bloqueados para Greenbook en los ajustes de este móvil.',
    'needs-install': 'En el iPhone los avisos funcionan al añadir Greenbook a la pantalla de inicio (Compartir → Añadir a inicio).',
    unsupported: 'Este navegador no admite avisos.',
    unconfigured: 'Los avisos aún no están configurados en este despliegue.',
  }
  const exportAll = () => {
    const bytes = xlsx(exportSheets(getDb(), me.id))
    const file = new File([bytes.buffer as ArrayBuffer], `greenbook-${new Date().toISOString().slice(0, 10)}.xlsx`, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    void deliverFile(file)
  }

  return (
    <main className="fade mx-auto min-h-dvh max-w-xl px-5 pb-28" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)' }}>
      <div className="mt-4 flex items-end gap-3">
        <div className="-ml-2">
          <Candle color={me.color} lit size={60} />
        </div>
        <h1 className="display pb-3">Tú</h1>
      </div>

      <section className="mt-6 flex flex-col gap-6">
        <div>
          <label className="label" htmlFor="name">
            Tu nombre
          </label>
          <input
            id="name"
            className="field"
            value={name}
            maxLength={NAME_MAX}
            onChange={(event) => setName(event.currentTarget.value)}
            onBlur={() => {
              const trimmed = name.trim()
              setName(trimmed || me.name)
              if (trimmed && trimmed !== me.name) updateMe({ name: trimmed })
            }}
          />
        </div>
        <div>
          <p className="label">El color de tu cera</p>
          <ColorPicker
            value={me.color}
            onChange={(color) => updateMe({ color })}
            taken={partner?.color}
            takenBy={partner?.name}
          />
        </div>
      </section>

      {!partner && (
        <section id="pareja" className="mt-10 scroll-mt-6 border-t border-rule pt-6">
          <h2 className="title">Leer con alguien</h2>
          <p className="quiet mt-2 mb-6 text-[16px]">Ahora lees a solas. Con otra persona, cada uno ve la vela del otro y os dejáis notas entre las páginas.</p>
          <Pairing />
        </section>
      )}

      {!remote.ensayo && push && partner && (
        <section className="mt-10 border-t border-rule pt-6">
          <h2 className="title">Avisos</h2>
          <p className="quiet mt-2 text-[16px]">{PUSH_LINES[push]}</p>
          {(push === 'on' || push === 'off') && (
            <button
              className={`btn mt-4 ${push === 'on' ? 'btn-line' : 'btn-primary'}`}
              disabled={pushBusy}
              aria-busy={pushBusy}
              onClick={() => {
                if (pushBusy) return
                setPushBusy(true)
                setPushError('')
                void (push === 'on' ? disablePush(remote) : enablePush(remote))
                  .then((next) => {
                    setPush(next)
                    if (push === 'off' && next === 'off') setPushError('No se han activado los avisos. Puedes volver a intentarlo.')
                  })
                  .catch(() => setPushError('No he podido cambiar los avisos. Revisa la conexión y prueba otra vez.'))
                  .finally(() => setPushBusy(false))
              }}
            >
              {pushBusy ? 'Un momento…' : push === 'on' ? 'Dejar de avisarme aquí' : 'Avisarme en este móvil'}
            </button>
          )}
          {pushError && <p role="status" className="quiet mt-3 text-[16px]">{pushError}</p>}
        </section>
      )}

      <section className="mt-10 border-t border-rule pt-6">
        <h2 className="title">Lo que se mueve</h2>
        <label className="mt-3 flex min-h-11 items-start gap-3 text-[17px]">
          <input type="checkbox" className="mt-1 h-5 w-5 flex-none accent-[var(--primary)]" checked={livingWall} onChange={(event) => setLivingWall(event.currentTarget.checked)} />
          <span>
            Pared y ventana vivas
            <span className="quiet block text-[16px]">En la velada, la luz de la vela se dibuja en la pared y unas polillas la rondan; en la ventana, cae la lluvia, vuelan las hojas y, algunas noches, pasan estrellas fugaces. Si notas que gasta batería, quítalo en este móvil.</span>
          </span>
        </label>
      </section>

      {serverKnows(me) && <WindowSettings />}

      <section className="mt-10 border-t border-rule pt-6">
        <h2 className="title">Lo vuestro es vuestro</h2>
        <p className="quiet mt-2 text-[16px]">Un Excel con tus lecturas, una hoja por año: cada libro con sus estrellas, cuándo lo empezaste y lo terminaste, y lo que te pareció.</p>
        <button className="btn btn-line mt-4" onClick={exportAll}>
          Descargar el Excel
        </button>
      </section>

      <DataTools />

      <section className="mt-10 border-t border-rule pt-6">
        {remote.ensayo ? <p className="quiet text-[16px]">Modo ensayo: todo se guarda solo en este navegador.</p> : <SyncState />}
        {leaving ? (
          <div className="mt-4 flex flex-col gap-3">
            <p>
              {status.pending || status.refused.length
                ? 'Si sales ahora se pierden los cambios que aún no se han subido.'
                : 'Al salir, este móvil olvida lo vuestro. Volverá al entrar.'}
            </p>
            <div className="flex gap-3">
              <button className="btn btn-soft" disabled={signingOut} onClick={() => setLeaving(false)}>
                Me quedo
              </button>
              <button
                className="btn btn-line btn-danger"
                disabled={signingOut}
                aria-busy={signingOut}
                onClick={() => {
                  if (signingOut) return
                  setSigningOut(true)
                  void signOut().finally(() => setSigningOut(false))
                }}
              >
                {signingOut ? 'Saliendo…' : 'Salir'}
              </button>
            </div>
          </div>
        ) : (
          <button className="btn-text btn -ml-2 mt-2" onClick={() => setLeaving(true)}>
            Cerrar sesión
          </button>
        )}
        <p className="quiet mt-8 text-[15px]">Greenbook · {__APP_VERSION__}</p>
      </section>
    </main>
  )
}

/** What a refused change was, in words. The row is still here: it is kept until you decide. */
function refusedText(db: Db, { table, id }: Refusal): string {
  const titleOf = (bookId: string | undefined) => db.books[bookId ?? '']?.title ?? 'un libro'
  if (table === 'books') return `El libro «${titleOf(id)}»`
  if (table === 'readings') return `Tu marcapáginas de «${titleOf(db.readings[id]?.book_id)}»`
  if (table === 'sessions') return `Una velada de «${titleOf(db.readings[db.sessions[id]?.reading_id ?? '']?.book_id)}»`
  if (table === 'slips') return `Una nota en «${titleOf(db.slips[id]?.book_id)}»`
  if (table === 'photos') return `Una foto en «${titleOf(db.slips[id]?.book_id)}»`
  return 'Tu nombre, tu color o tu vela'
}

/** Whether everything has reached the server, and what to do with what the server would not take. */
function SyncState() {
  const status = useSyncStatus()
  const db = useDb()
  const waiting = status.pending === 1 ? 'Un cambio espera' : `${status.pending} cambios esperan`
  return (
    <>
      <p className="quiet text-[16px]" role="status">
        {status.offline
          ? status.pending
            ? `Sin conexión. ${waiting} en este móvil; subirán solos cuando vuelva.`
            : 'Sin conexión. Todo sigue funcionando.'
          : status.failing
            ? `El servidor no responde ahora mismo; lo reintentamos solos, sin que hagas nada.${status.pending ? ` ${waiting} en este móvil.` : ''}`
            : status.pending
              ? 'Guardando…'
              : status.refused.length
                ? 'Lo demás está guardado.'
                : 'Todo está guardado.'}
      </p>
      {status.refused.length > 0 && (
        <div className="mt-4">
          <p className="text-[16px]">
            {status.refused.length === 1 ? 'Hay un cambio que no se ha podido guardar.' : 'Hay cambios que no se han podido guardar.'} Siguen en este móvil hasta que decidas: puedes probar otra vez o descartarlos y quedarte con lo que ya estaba guardado.
          </p>
          <ul className="mt-3 flex flex-col gap-4">
            {status.refused.map((refusal) => (
              <li key={refusal.key} className="flex flex-col gap-2">
                <span>
                  {refusedText(db, refusal)}
                  {refusal.waiting > 0 && (
                    <span className="quiet block text-[15px]">
                      {refusal.waiting === 1 ? 'Y otro cambio que va con él.' : `Y ${refusal.waiting} cambios más que van con él.`}
                    </span>
                  )}
                </span>
                {refusal.reason && (
                  <details className="quiet text-[15px]">
                    <summary>Qué ha dicho el servidor</summary>
                    <p className="mt-1 break-words">{refusal.reason}</p>
                  </details>
                )}
                <div className="flex gap-3">
                  <button className="btn btn-soft" onClick={() => retryRefused(refusal.key)}>
                    Reintentar
                  </button>
                  <button className="btn-text btn" onClick={() => discardRefused(refusal.key)}>
                    Descartar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
