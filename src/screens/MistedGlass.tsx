import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { wipeGlass, writeOnGlass } from '@/lib/actions'
import { useLivingWall } from '@/lib/ambience'
import { marksOf, mists, serverHasGlass, shownMarks } from '@/lib/glass'
import { nightOf, parseDay } from '@/lib/time'
import { nowLine, seasonOf, useWeather, weatherOf } from '@/lib/weather'
import { useNow, usePeople } from '@/session'
import { Back } from '@/ui/icons'
import { useBack } from '@/ui/useBack'
import { WindowScene } from '@/ui/WindowScene'

const NO_STARS: never[] = []

/** Up close to the misted window: what either of you writes with a finger is on both windows, until the night turns. */
export function MistedGlass() {
  const { me, partner } = usePeople()
  const now = useNow(30_000)
  const back = useBack()
  const weather = useWeather(me.city)
  const living = useLivingWall()
  const marks = useMemo(() => shownMarks([partner, me], now), [partner, me, now])
  const theirs = marksOf(partner, now).length > 0
  const mine = marksOf(me, now).length > 0
  // Once here, it doesn't dry under your finger.
  const [misted] = useState(() => mists(weather) || theirs || mine)
  if (!partner || !serverHasGlass(me) || !misted) return <Navigate to="/" replace />

  const tonight = nightOf(new Date(now))
  return (
    <main className="room misted" aria-labelledby="cristal">
      <header className="flex items-center gap-1">
        <button type="button" className="icon-btn -ml-2" aria-label="Volver a las velas" onClick={back}>
          <Back />
        </button>
        {weather && <p className="eyebrow">{nowLine(weather)}</p>}
      </header>
      <h1 id="cristal" className="display text-center">
        {theirs ? `${partner.name} ha estado aquí` : 'El cristal está empañado'}
      </h1>
      <p className="quiet mt-1 text-center">Escribe o dibuja con el dedo.</p>
      <div className="misted-pane">
        <div className="misted-inside">
          <WindowScene
            tonight={tonight}
            weather={weather && weatherOf(weather.code, weather.wind)}
            season={seasonOf(parseDay(tonight), me.city?.lat)}
            south={(me.city?.lat ?? 1) < 0}
            anniversary={false}
            stars={NO_STARS}
            living={living}
            marks={marks}
            onStroke={writeOnGlass}
          />
        </div>
      </div>
      <p className="quiet mt-2 text-center text-[16px]">{partner.name} lo verá en su ventana. Se irá borrando hasta las cuatro.</p>
      <div className="mt-5 flex gap-2">
        <button type="button" className="btn btn-soft flex-1 !px-3" disabled={!mine} onClick={wipeGlass}>
          Borrar lo mío
        </button>
        <Link to="/cielo" className="btn btn-soft flex-1 !px-3">
          Ver el cielo
        </Link>
      </div>
    </main>
  )
}
