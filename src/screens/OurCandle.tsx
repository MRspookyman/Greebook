import { useMemo, useState, type CSSProperties } from 'react'
import { Navigate, useParams } from 'react-router'
import { live } from '@/lib/model'
import { fmtDay, fmtMinutes, nightOf } from '@/lib/time'
import { anniversaryCandle, togetherTimes, yearCandles } from '@/lib/together'
import { isAnniversary } from '@/lib/weather'
import { useNow, usePeople } from '@/session'
import { Back } from '@/ui/icons'
import { heightOf, SharedCandle, waxesOf } from '@/ui/SharedCandle'
import { useBack } from '@/ui/useBack'

/** «La vela de los dos»: one year's candle, up close. Touching a vein says which night it was. */
export function OurCandle() {
  const { db, me, partner } = usePeople()
  const { year: param } = useParams()
  const back = useBack()
  const tonight = nightOf(new Date(useNow(60_000)))
  const [chosen, setChosen] = useState<number | null>(null)
  const partnerId = partner?.id ?? null
  const candles = useMemo(
    () => yearCandles(togetherTimes(live(db.sessions), me.id, partnerId), Number(tonight.slice(0, 4))),
    [db.sessions, me.id, partnerId, tonight],
  )
  const candle = candles.find(({ year }) => String(year) === param)
  if (!partner || !candle) return <Navigate to="/estanteria" replace />

  const { veins, year, done } = candle
  const lit =
    veins.length > 0 &&
    (isAnniversary(me.anniversary, tonight) || isAnniversary(partner.anniversary, tonight)) &&
    anniversaryCandle(candles)?.year === year
  // As close as it fits: a low candle has no need of the height of a whole one.
  const room = heightOf(veins.length, { done, lit })
  const vein = chosen != null ? veins[chosen] : undefined
  const step = (by: number) => setChosen(((chosen ?? (by > 0 ? -1 : 0)) + by + veins.length) % veins.length)
  const count = veins.length === 1 ? 'Un rato leyendo a la vez' : `${veins.length} ratos leyendo a la vez`
  return (
    <main className="night our-candle">
      <div className="our-candle-room">
        <header className="w-full text-left">
          <button type="button" className="icon-btn -ml-2" aria-label="Volver" onClick={back}>
            <Back />
          </button>
        </header>
        <p className="eyebrow">{lit ? `${fmtDay(tonight, tonight)} · la vela de ${year}` : year}</p>
        <h1 className="display">{lit ? 'Hoy arde la vuestra' : 'La vela de los dos'}</h1>
        <div className="our-candle-wax" style={{ '--wide': 120 / room } as CSSProperties}>
          <SharedCandle veins={veins} waxes={waxesOf(me, partner)} done={done} lit={lit} room={room} chosen={vein ? chosen : null} onVein={veins.length ? setChosen : undefined} />
        </div>
        <div className="min-h-[78px]" aria-live="polite">
          {vein ? (
            <>
              <p className="text-[21px]">{fmtDay(vein.day, tonight)}</p>
              <p className="quiet">
                {vein.rough && 'Alrededor de '}
                {fmtMinutes(vein.minutes)} con las dos velas encendidas
              </p>
            </>
          ) : veins.length ? (
            <>
              <p className="text-[18px]">{count}.</p>
              <p className="quiet">{lit ? 'No se gasta. Mañana vuelve a su sitio.' : 'Toca una veta para volver a esa noche.'}</p>
            </>
          ) : (
            <>
              <p className="text-[18px]">Aún no hay cera.</p>
              <p className="quiet">Cada rato con las dos velas encendidas añadirá una veta.</p>
            </>
          )}
        </div>
        {veins.length > 0 && (
          <div className="flex items-center justify-center gap-3">
            <button type="button" className="icon-btn" aria-label="Rato anterior" onClick={() => step(-1)}>
              <Back size={20} />
            </button>
            <button type="button" className="icon-btn" aria-label="Rato siguiente" onClick={() => step(1)}>
              <Back size={20} className="rotate-180" />
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
