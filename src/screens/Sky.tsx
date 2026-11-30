import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { eveningOf, MOON, moonName, moonPhase, SKY_H, SKY_W, skyFor, skyYears, starNights } from '@/lib/sky'
import { live, serverKnows } from '@/lib/model'
import { fmtDay, fmtMinutes, nightOf } from '@/lib/time'
import { fmtDegrees, nowLine, thenLine, usePastWeather, useWeather, weatherOf } from '@/lib/weather'
import { useNow, usePeople } from '@/session'
import { Back } from '@/ui/icons'
import { useBack } from '@/ui/useBack'
import { Moon, Spark } from '@/ui/WindowScene'

/** A book's title as it is written under its figure, and where it fits between the edges of the sky. */
const TITLE_MAX = 29
const LETTER = 6.1
function label(title: string, x: number): { text: string; x: number } {
  const text = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title
  const half = (text.length * LETTER) / 2 + 4
  return { text, x: Math.max(half, Math.min(SKY_W - half, x)) }
}

/** How near a star a finger has to land, in the sky's own units. */
const REACH = 30

const list = (titles: string[]) =>
  titles.map((title, i) => (
    <span key={title}>
      {i > 0 && (i === titles.length - 1 ? ' y ' : ', ')}
      <em>{title}</em>
    </span>
  ))

/** «El cielo»: every night you both read is a star. Touching one takes you back to it. */
export function Sky() {
  const { db, me, partner } = usePeople()
  const now = useNow(60_000)
  const back = useBack()
  const tonight = nightOf(new Date(now))
  const thisYear = Number(tonight.slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [chosen, setChosen] = useState<string | null>(null)
  const other = partner?.id ?? null
  const nights = useMemo(() => starNights(live(db.sessions), me.id, other), [db.sessions, me.id, other])
  const years = skyYears(nights, thisYear)
  const { stars, figures } = useMemo(() => skyFor(db, me.id, other, year), [db, me.id, other, year])
  const at = stars.findIndex((star) => star.day === chosen)
  const star = stars[at]
  const weather = useWeather(me.city)
  // A night with its weather written down needs nothing more; for the rest, what the archive says.
  const past = usePastWeather(me.city, star && !star.sky ? star.day : null)
  const south = (me.city?.lat ?? 1) < 0
  const step = (by: number) => {
    if (!stars.length) return
    setChosen(stars[at < 0 ? (by > 0 ? 0 : stars.length - 1) : (at + by + stars.length) % stars.length].day)
  }
  const count = stars.length === 1 ? 'Una noche' : `${stars.length} noches`

  return (
    <main className="night sky-screen">
      <div className="sky-room room">
        <header className="flex items-center justify-between gap-2">
          <button type="button" className="icon-btn -ml-2 flex-none" aria-label="Volver" onClick={back}>
            <Back />
          </button>
          {years.length > 1 && (
            <div className="no-scrollbar flex gap-1 overflow-x-auto" role="group" aria-label="Año">
              {[...years].reverse().map((y) => (
                <button key={y} type="button" className="chip flex-none" aria-pressed={y === year} onClick={() => { setYear(y); setChosen(null) }}>
                  {y}
                </button>
              ))}
            </div>
          )}
        </header>
        <h1 className="display mt-2 text-center">
          El cielo de <em>{year}</em>
        </h1>
        <p className="quiet mt-1 text-center text-[15px]">
          {count} {partner ? 'leyendo los dos' : 'leyendo'} · hoy, {moonName(moonPhase(eveningOf(tonight)))}
        </p>
        {weather && me.city ? (
          <p className="text-center text-[15px]">
            {nowLine(weather)} en {me.city.name}
          </p>
        ) : (
          serverKnows(me) && !me.city && (
            <Link to="/ajustes#ventana" className="quiet mx-auto flex min-h-11 items-center text-[15px] underline decoration-rule underline-offset-4">
              Elegir tu ciudad para ver el tiempo
            </Link>
          )
        )}

        <svg
          className="sky-map"
          viewBox={`0 0 ${SKY_W} ${SKY_H}`}
          role="img"
          aria-label={`${count}, cada una con su estrella.${figures.length ? ` Forman: ${figures.map((figure) => figure.title).join(', ')}.` : ''} Recórrelas con los botones de abajo.`}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const scale = Math.min(box.width / SKY_W, box.height / SKY_H)
            const x = (event.clientX - box.left - (box.width - SKY_W * scale) / 2) / scale
            const y = (event.clientY - box.top - (box.height - SKY_H * scale) / 2) / scale
            const near = stars.map((s) => ({ day: s.day, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d)[0]
            setChosen(near && near.d < REACH ? near.day : null)
          }}
        >
          <Moon at={eveningOf(tonight)} x={MOON.x} y={MOON.y} r={MOON.r} color="#e3d29a" dark="#1b3227" south={south} />
          {figures.map((figure) => {
            const on = star?.book === figure.book
            const name = label(figure.title, figure.x)
            return (
              <g key={figure.book}>
                <path
                  d={figure.lines.map(([a, b]) => `M${stars[a].x} ${stars[a].y}L${stars[b].x} ${stars[b].y}`).join('')}
                  fill="none"
                  stroke="#e3d29a"
                  strokeOpacity={on ? 0.95 : 0.42}
                  strokeWidth={on ? 1.2 : 0.8}
                />
                <text x={name.x} y={figure.y} textAnchor="middle" className="sky-figure" fill={on ? '#f6e7b4' : '#c9c69f'}>
                  {name.text}
                </text>
              </g>
            )
          })}
          {stars.map((s, i) =>
            s.book || s.day === tonight ? (
              <Spark key={s.day} x={s.x} y={s.y} r={s.day === tonight ? 8 : 4.2 + s.size * 2.4} color="#f4e3a9" />
            ) : (
              <circle key={s.day} cx={s.x} cy={s.y} r={1 + s.size} fill="#d9d4ae" className="star-twinkle" style={{ animationDelay: `${-(i % 9)}s` }} />
            ),
          )}
          {star && <circle cx={star.x} cy={star.y} r="12" fill="none" stroke="var(--flame)" strokeWidth="1.3" />}
        </svg>

        <div className="sky-night">
          <button type="button" className="icon-btn" aria-label="Noche anterior" disabled={!stars.length} onClick={() => step(-1)}>
            <Back size={20} />
          </button>
          <div className="min-w-0 flex-1 text-center" aria-live="polite">
            {star ? (
              <>
                <p className="text-[19px] leading-tight">{fmtDay(star.day, tonight)}</p>
                {star.mine.length > 0 && (
                  <p className="mt-1 text-[16px] leading-snug">
                    {!partner ? (
                      list(star.mine)
                    ) : star.mine.join() === star.theirs.join() ? (
                      <>Los dos con {list(star.mine)}</>
                    ) : (
                      <>
                        Tú, {list(star.mine)}.{star.theirs.length > 0 && <> {partner.name}, {list(star.theirs)}.</>}
                      </>
                    )}
                  </p>
                )}
                <p className="quiet mt-0.5 text-[14.5px] leading-snug">
                  {[
                    star.minutes > 0 && `${fmtMinutes(star.minutes)}${partner ? ' entre los dos' : ''}`,
                    star.sky ? thenLine(star.sky) : past && me.city && `${weatherOf(past.code) === 'despejado' ? 'cielo despejado' : thenLine(past).split(',')[0]} en ${me.city.name}, ${fmtDegrees(past.temp)}`,
                    moonName(moonPhase(eveningOf(star.day))),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </>
            ) : (
              <p className="quiet text-[16px]">
                {stars.length
                  ? 'Toca una estrella para volver a esa noche.'
                  : partner
                    ? 'La primera noche que leáis los dos encenderá la primera estrella.'
                    : 'La primera noche que leas encenderá la primera estrella.'}
              </p>
            )}
          </div>
          <button type="button" className="icon-btn" aria-label="Noche siguiente" disabled={!stars.length} onClick={() => step(1)}>
            <Back size={20} className="rotate-180" />
          </button>
        </div>
        {me.city && (
          <p className="quiet text-center text-[12px]">
            El tiempo es de{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Open-Meteo
            </a>{' '}
            (CC BY 4.0)
          </p>
        )}
      </div>
    </main>
  )
}
