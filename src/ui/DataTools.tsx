import { useRef, useState, type ChangeEvent } from 'react'
import {
  applyRestore, backupFile, BackupError, countsText, deliverFile, makeBackup, planRestore, readBackup, total, type Backup, type RestorePlan,
} from '@/lib/backup'
import { ImportError, planImport, readExport, runImport, type Planned, type Source } from '@/lib/importCsv'
import { getDb, getMe } from '@/lib/sync/store'
import type { Status } from '@/lib/types'
import { usePeople } from '@/session'
import { Sheet } from './Sheet'
import { toast } from './toast'

const SOURCE: Record<Source, string> = { goodreads: 'Goodreads', storygraph: 'StoryGraph' }
const STATUS: Record<Status, string> = { pendiente: 'Por leer', leyendo: 'Leyendo', terminado: 'Terminado', dejado: 'Dejado a medias' }
/** A preview of a few hundred lines is plenty to recognise a library; the rest is counted. */
const LISTED = 300

const fmtDate = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })
}
const books = (n: number) => (n === 1 ? 'un libro' : `${n} libros`)

/** «Vuestros datos»: a whole copy to keep, the way back from it, and bringing a library over from another app. */
export function DataTools() {
  const { partner } = usePeople()
  const copyInput = useRef<HTMLInputElement>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const [restore, setRestore] = useState<{ backup: Backup; plan: RestorePlan; madeOn: string | null } | null>(null)
  const [incoming, setIncoming] = useState<{ source: Source; planned: Planned[] } | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const working = progress !== null
  const partnerName = partner?.name ?? 'tu pareja'

  const saveCopy = async () => {
    if (saving) return
    setSaving(true)
    setProblem('')
    try {
      if (await deliverFile(backupFile(makeBackup(getDb(), getMe())))) toast('Copia lista')
    } catch {
      setProblem('No he podido preparar la copia. Prueba otra vez.')
    } finally {
      setSaving(false)
    }
  }

  /** The file just chosen, and the input emptied so the same file can be chosen again. */
  const picked = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    setProblem('')
    return file
  }

  const openCopy = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = picked(event)
    if (!file) return
    try {
      const backup = readBackup(await file.text())
      setRestore({ backup, plan: planRestore(getDb(), backup, getMe()), madeOn: fmtDate(backup.exported_at) })
    } catch (cause) {
      setProblem(cause instanceof BackupError ? cause.message : 'No he podido leer ese archivo.')
    }
  }

  const openCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = picked(event)
    if (!file) return
    try {
      const { source, books: lines } = readExport(await file.text())
      if (!lines.length) {
        setProblem(`El archivo de ${SOURCE[source]} no trae ningún libro.`)
        return
      }
      setIncoming({ source, planned: planImport(getDb(), getMe(), lines) })
    } catch (cause) {
      setProblem(cause instanceof ImportError ? cause.message : 'No he podido leer ese archivo.')
    }
  }

  const doRestore = async () => {
    if (!restore || working) return
    // Planned again against this moment: something may have changed while the summary was open.
    const plan = planRestore(getDb(), restore.backup, getMe())
    setProgress({ done: 0, total: plan.rows.length })
    try {
      await applyRestore(plan, (done, all) => setProgress({ done, total: all }))
      toast('Copia recuperada. Se sube sola en cuanto haya conexión.')
      setRestore(null)
    } catch {
      setProblem('La recuperación se ha quedado a medias. Puedes volver a elegir la copia: lo que ya entró no se repite.')
      setRestore(null)
    } finally {
      setProgress(null)
    }
  }

  const doImport = async () => {
    if (!incoming || working) return
    const planned = planImport(getDb(), getMe(), incoming.planned.map((entry) => entry.item))
    setProgress({ done: 0, total: planned.filter((entry) => entry.fate !== 'ya').length })
    try {
      const placed = await runImport(planned, (done, all) => setProgress({ done, total: all }))
      toast(placed ? `${books(placed)} en tu estantería` : 'No había nada nuevo que traer')
      setIncoming(null)
    } catch {
      setProblem('La importación se ha quedado a medias. Puedes volver a elegir el archivo: lo que ya entró no se repite.')
      setIncoming(null)
    } finally {
      setProgress(null)
    }
  }

  const plan = restore?.plan
  const coming = plan ? total(plan.missing) + total(plan.newer) : 0
  const counts = incoming && {
    nuevo: incoming.planned.filter((entry) => entry.fate === 'nuevo').length,
    marcapaginas: incoming.planned.filter((entry) => entry.fate === 'marcapaginas').length,
    ya: incoming.planned.filter((entry) => entry.fate === 'ya').length,
  }

  return (
    <section className="mt-10 border-t border-rule pt-6">
      <h2 className="title">Vuestros datos</h2>
      <p className="quiet mt-2 text-[16px]">
        Una copia de todo en un solo archivo: los libros, los marcapáginas, las veladas y las notas. Guárdala donde quieras; si un día falta algo, con ella vuelve.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="btn btn-line" disabled={saving} aria-busy={saving} onClick={() => void saveCopy()}>
          {saving ? 'Preparando…' : 'Guardar una copia'}
        </button>
        <button className="btn btn-soft" disabled={working} onClick={() => copyInput.current?.click()}>
          Recuperar de una copia
        </button>
      </div>
      <input ref={copyInput} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void openCopy(event)} />

      <h3 className="mt-8 text-[19px] font-medium">Traer tus libros de otra app</h3>
      <p className="quiet mt-1 text-[16px]">
        Si llevabas tus lecturas en Goodreads o StoryGraph, exporta allí tu biblioteca (te dan un archivo .csv) y elígelo aquí. Antes de añadir nada verás qué entra.
      </p>
      <button className="btn btn-line mt-4" disabled={working} onClick={() => csvInput.current?.click()}>
        Elegir el archivo
      </button>
      <input ref={csvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void openCsv(event)} />

      {problem && (
        <p role="status" className="quiet mt-3 text-[16px]">
          {problem}
        </p>
      )}

      <Sheet open={!!restore} onClose={() => !working && setRestore(null)} title="Recuperar de una copia">
        {plan && (
          <div className="flex flex-col gap-3 text-[17px]">
            {plan.foreign && <p>Esta copia la hizo otra cuenta. De ella solo puedes recuperar lo que es tuyo.</p>}
            <p>
              {restore.madeOn ? `La copia del ${restore.madeOn}` : 'La copia'} guarda {countsText(plan.inCopy)}.
            </p>
            {coming ? (
              <>
                {total(plan.missing) > 0 && <p>Se recuperarán {countsText(plan.missing)} que faltan aquí.</p>}
                {total(plan.newer) > 0 && <p>Y se pondrán al día {countsText(plan.newer)} que en la copia están más recientes.</p>}
                <p className="quiet text-[16px]">Lo que hayas cambiado después de hacer la copia se queda como está.</p>
              </>
            ) : (
              <p>Todo lo que guarda ya está aquí. No hay nada que recuperar.</p>
            )}
            {plan.notMine > 0 && (
              <p className="quiet text-[16px]">
                {plan.notMine === 1 ? 'Falta una cosa' : `Faltan ${plan.notMine} cosas`} de {partnerName}: eso solo puede recuperarlo {partnerName} desde su cuenta.
              </p>
            )}
            <div className="mt-3 flex gap-3">
              <button className="btn btn-soft" disabled={working} onClick={() => setRestore(null)}>
                {coming ? 'Ahora no' : 'Entendido'}
              </button>
              {coming > 0 && (
                <button className="btn btn-primary" disabled={working} aria-busy={working} onClick={() => void doRestore()}>
                  {progress ? `Recuperando… ${progress.done} de ${progress.total}` : 'Recuperar'}
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!incoming} onClose={() => !working && setIncoming(null)} title={incoming ? `Desde ${SOURCE[incoming.source]}` : undefined}>
        {incoming && counts && (
          <div className="flex flex-col gap-3 text-[17px]">
            <p>En el archivo hay {books(incoming.planned.length)}.</p>
            {counts.nuevo > 0 && <p>{counts.nuevo === 1 ? 'Entrará un libro nuevo' : `Entrarán ${counts.nuevo} libros nuevos`} en la estantería, con tu marcapáginas.</p>}
            {counts.marcapaginas > 0 && (
              <p>{counts.marcapaginas === 1 ? 'En un libro que ya estaba pondrás' : `En ${counts.marcapaginas} libros que ya estaban pondrás`} tu marcapáginas.</p>
            )}
            {counts.ya > 0 && (
              <p className="quiet text-[16px]">
                {counts.nuevo + counts.marcapaginas === 0
                  ? 'Todos ya están en tu estantería con tu marcapáginas.'
                  : counts.ya === 1
                    ? 'Uno ya lo tienes y se queda como está.'
                    : `${counts.ya} ya los tienes y se quedan como están.`}
              </p>
            )}
            <ul className="flex flex-col gap-2 border-t border-rule pt-3">
              {incoming.planned.slice(0, LISTED).map(({ item, fate }, at) => (
                <li key={at} className={fate === 'ya' ? 'quiet' : undefined}>
                  <span className="block">{item.title}</span>
                  <span className="quiet block text-[15px]">
                    {[item.author, STATUS[item.status], item.rating && '★'.repeat(item.rating), fate === 'ya' && 'ya lo tienes'].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
              {incoming.planned.length > LISTED && <li className="quiet text-[15px]">Y {books(incoming.planned.length - LISTED)} más.</li>}
            </ul>
            <div className="mt-3 flex gap-3">
              <button className="btn btn-soft" disabled={working} onClick={() => setIncoming(null)}>
                {counts.nuevo + counts.marcapaginas ? 'Ahora no' : 'Entendido'}
              </button>
              {counts.nuevo + counts.marcapaginas > 0 && (
                <button className="btn btn-primary" disabled={working} aria-busy={working} onClick={() => void doImport()}>
                  {progress ? `Trayendo… ${progress.done} de ${progress.total}` : `Traer ${books(counts.nuevo + counts.marcapaginas)}`}
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </section>
  )
}
