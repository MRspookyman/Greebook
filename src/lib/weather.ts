import { useEffect, useState } from 'react'
import { addDays, isoDate, parseDay } from './time'
import type { City, SkyNote } from './types'

/**
 * The weather behind the window, from Open-Meteo (https://open-meteo.com, CC BY 4.0): free for personal use and
 * without a key. The city is chosen from a list, and only its rounded coordinates are ever sent. Everything
 * here is a courtesy: without an answer, the window simply has no weather.
 */

export type Weather = 'despejado' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla' | 'viento'
export type Season = 'primavera' | 'verano' | 'otono' | 'invierno'

export interface Now extends SkyNote {
  /** km/h. */
  wind: number
}

const WINDY = 38

/** What a WMO weather code looks like through the window. */
export function weatherOf(code: number, wind = 0): Weather {
  if (code >= 95) return 'tormenta'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'nieve'
  if (code >= 51 && code <= 82) return 'lluvia'
  if (code === 45 || code === 48) return 'niebla'
  if (wind >= WINDY) return 'viento'
  return code >= 2 ? 'nubes' : 'despejado'
}

const NOW: Record<Weather, string> = {
  despejado: 'Cielo despejado', nubes: 'Nublado', lluvia: 'Ahora llueve', tormenta: 'Hay tormenta',
  nieve: 'Está nevando', niebla: 'Hay niebla', viento: 'Sopla el viento',
}
const THEN: Record<Weather, string> = {
  despejado: 'cielo despejado', nubes: 'nublado', lluvia: 'llovía', tormenta: 'había tormenta',
  nieve: 'nevaba', niebla: 'había niebla', viento: 'hacía viento',
}
export const fmtDegrees = (temp: number) => `${Math.round(temp) || 0} °C`
/** «Ahora llueve, 11 °C». */
export const nowLine = (now: Now) => `${NOW[weatherOf(now.code, now.wind)]}, ${fmtDegrees(now.temp)}`
/** «llovía, 11 °C». */
export const thenLine = (sky: SkyNote) => `${THEN[weatherOf(sky.code)]}, ${fmtDegrees(sky.temp)}`

/** The season on a day. South of the equator it is the opposite one. */
export function seasonOf(day: Date, lat = 40): Season {
  const at = (day.getMonth() + 1) * 100 + day.getDate()
  const north: Season = at < 321 || at >= 1221 ? 'invierno' : at < 621 ? 'primavera' : at < 923 ? 'verano' : 'otono'
  if (lat >= 0) return north
  return ({ invierno: 'verano', primavera: 'otono', verano: 'invierno', otono: 'primavera' } as const)[north]
}

/** Whether today is that anniversary. One on 29 February is kept on the 28th in other years. */
export function isAnniversary(date: string | null | undefined, today: string): boolean {
  if (!date || date.slice(0, 4) >= today.slice(0, 4)) return false
  if (date.slice(5) === today.slice(5)) return true
  return date.slice(5) === '02-29' && today.slice(5) === '02-28' && addDays(today, 1).slice(5) === '03-01'
}

// ── Asking ──

const TIMEOUT = 8_000
async function ask(url: string): Promise<unknown> {
  // No cookies and no referrer: Open-Meteo gets the coordinates and nothing about who is asking.
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error('Open-Meteo no responde')
  return response.json()
}

/** One decimal is about ten kilometres: enough for the weather, and no more than that. */
const rounded = (n: number) => Math.round(n * 10) / 10
const at = (city: City) => `latitude=${rounded(city.lat)}&longitude=${rounded(city.lon)}`
const placeKey = (city: City) => `${rounded(city.lat)},${rounded(city.lon)}`
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

export interface FoundCity extends City {
  /** «Andalucía, España», to tell apart cities with the same name. */
  region: string
}

/** Cities by name. */
export async function searchCities(name: string): Promise<FoundCity[]> {
  if (name.trim().length < 2) return []
  const data = (await ask(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=6&language=es&format=json`,
  )) as { results?: Array<{ name?: unknown; latitude?: unknown; longitude?: unknown; admin1?: unknown; country?: unknown }> }
  return (data.results ?? []).flatMap(({ name: found, latitude, longitude, admin1, country }) =>
    typeof found === 'string' && isNumber(latitude) && isNumber(longitude)
      ? [{ name: found.slice(0, 80), lat: rounded(latitude), lon: rounded(longitude), region: [admin1, country].filter((part) => typeof part === 'string').join(', ') }]
      : [],
  )
}

// ── Now ──

const NOW_KEY = 'gb.tiempo'
const FRESH = 20 * 60_000
/** Past this, what was known about the weather no longer says what it is like outside. */
const STALE = 2 * 60 * 60_000

interface Kept {
  place: string
  at: number
  now: Now
}

function kept(city: City | null | undefined, now: number): Kept | null {
  if (!city) return null
  try {
    const found = JSON.parse(localStorage.getItem(NOW_KEY) ?? 'null') as Kept | null
    return found && found.place === placeKey(city) && now - found.at < STALE && found.at <= now ? found : null
  } catch {
    return null
  }
}

/** The weather to write down with an evening that ends now, if this phone knows it. */
export function recentSky(city: City | null | undefined, now: number): SkyNote | null {
  const found = kept(city, now)?.now
  return found ? { code: found.code, temp: Math.round(found.temp) } : null
}

async function fetchNow(city: City): Promise<Now> {
  const { current } = (await ask(
    `https://api.open-meteo.com/v1/forecast?${at(city)}&current=weather_code,temperature_2m,wind_speed_10m`,
  )) as { current?: { weather_code?: unknown; temperature_2m?: unknown; wind_speed_10m?: unknown } }
  if (!isNumber(current?.weather_code) || !isNumber(current.temperature_2m)) throw new Error('Sin datos')
  return { code: current.weather_code, temp: current.temperature_2m, wind: isNumber(current.wind_speed_10m) ? current.wind_speed_10m : 0 }
}

/** The weather in a city now, kept up to date while the screen is being looked at. Null when it isn't known. */
export function useWeather(city: City | null | undefined): Now | null {
  const place = city ? placeKey(city) : ''
  const [found, setFound] = useState<Kept | null>(() => kept(city, Date.now()))
  useEffect(() => {
    if (!city) return
    let alive = true
    let asking = false
    const look = async () => {
      if (document.visibilityState !== 'visible' || asking) return
      const known = kept(city, Date.now())
      setFound(known)
      if (known && Date.now() - known.at < FRESH) return
      asking = true
      try {
        const next: Kept = { place, at: Date.now(), now: await fetchNow(city) }
        try {
          localStorage.setItem(NOW_KEY, JSON.stringify(next))
        } catch {
          // It is asked for again next time.
        }
        if (alive) setFound(next)
      } catch {
        // Whatever was known still stands, until it is too old.
      } finally {
        asking = false
      }
    }
    void look()
    const timer = setInterval(() => void look(), 5 * 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
    // The city is the same one for as long as its place is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place])
  return found && found.place === place ? found.now : null
}

// ── A night gone by ──

const PAST_KEY = 'gb.tiempo.noches'
const PAST_MAX = 400
/** The archive is a few days behind; until then, the forecast service still remembers. */
const ARCHIVE_AFTER_DAYS = 8

function pastNights(): Record<string, SkyNote> {
  try {
    return JSON.parse(localStorage.getItem(PAST_KEY) ?? '{}') as Record<string, SkyNote>
  } catch {
    return {}
  }
}

/** Where to ask for the weather of a night. */
export function pastUrl(city: City, day: string, today: string): string {
  const days = Math.round((parseDay(today).getTime() - parseDay(day).getTime()) / 86_400_000)
  const what = 'hourly=weather_code,temperature_2m&timezone=auto'
  return days > ARCHIVE_AFTER_DAYS
    ? `https://archive-api.open-meteo.com/v1/archive?${at(city)}&start_date=${day}&end_date=${day}&${what}`
    : `https://api.open-meteo.com/v1/forecast?${at(city)}&past_days=${ARCHIVE_AFTER_DAYS}&forecast_days=1&${what}`
}

/** Ten at night of that day, out of an hourly answer. */
export function tenAtNight(data: unknown, day: string): SkyNote | null {
  const hourly = (data as { hourly?: { time?: unknown[]; weather_code?: unknown[]; temperature_2m?: unknown[] } } | null)?.hourly
  const i = hourly?.time?.indexOf(`${day}T22:00`) ?? -1
  const code = hourly?.weather_code?.[i]
  const temp = hourly?.temperature_2m?.[i]
  return isNumber(code) && isNumber(temp) ? { code, temp: Math.round(temp) } : null
}

/**
 * What the weather was like on a night with none written down: at ten, in the city chosen now. Asked for
 * only when that night is looked at, and only once. Null while it isn't known.
 */
export function usePastWeather(city: City | null | undefined, day: string | null): SkyNote | null {
  const key = city && day ? `${placeKey(city)} ${day}` : ''
  const [found, setFound] = useState<{ key: string; sky: SkyNote } | null>(null)
  useEffect(() => {
    if (!city || !day || day >= isoDate(new Date())) return
    let alive = true
    const known = pastNights()[key]
    // Going quickly from star to star should not ask for every one on the way.
    const timer = setTimeout(
      () => {
        if (known) return setFound({ key, sky: known })
        ask(pastUrl(city, day, isoDate(new Date())))
          .then((data) => {
            const sky = tenAtNight(data, day)
            if (!sky) return
            try {
              const nights = Object.entries(pastNights()).slice(-(PAST_MAX - 1))
              localStorage.setItem(PAST_KEY, JSON.stringify(Object.fromEntries([...nights, [key, sky]])))
            } catch {
              // It is asked for again next time.
            }
            if (alive) setFound({ key, sky })
          })
          .catch(() => {})
      },
      known ? 0 : 450,
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return found?.key === key ? found.sky : null
}
