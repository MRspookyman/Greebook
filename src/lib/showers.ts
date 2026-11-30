import type { City } from './types'
import type { Weather } from './weather'

/**
 * The great meteor showers come back on nearly the same nights every year. On those nights, once it is dark and
 * if the sky is clear, one crosses your window now and then: outside there are real ones.
 */

interface Shower {
  name: string
  /** The evenings they are worth going out for, as «mm-dd». */
  nights: string[]
  /** How far south they can still be seen. */
  south: number
}

const SHOWERS: Shower[] = [
  { name: 'Cuadrántidas', nights: ['01-03'], south: 0 },
  { name: 'Líridas', nights: ['04-21', '04-22'], south: -30 },
  { name: 'Eta Acuáridas', nights: ['05-05', '05-06'], south: -90 },
  { name: 'Perseidas', nights: ['08-11', '08-12', '08-13'], south: -15 },
  { name: 'Oriónidas', nights: ['10-21'], south: -90 },
  { name: 'Leónidas', nights: ['11-17'], south: -60 },
  { name: 'Gemínidas', nights: ['12-13', '12-14'], south: -45 },
]

const DEG = Math.PI / 180

/** How high the sun is over a place, in degrees; below zero it has set. Good to a fraction of a degree. */
export function sunHeight(now: number, lat: number, lon: number): number {
  const d = (now - Date.UTC(2000, 0, 1, 12)) / 86_400_000
  const g = (357.529 + 0.98560028 * d) * DEG
  const along = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG
  const tilt = 23.439 * DEG
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along))
  const declination = Math.asin(Math.sin(tilt) * Math.sin(along))
  const hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * DEG - ascension
  return Math.asin(Math.sin(lat * DEG) * Math.sin(declination) + Math.cos(lat * DEG) * Math.cos(declination) * Math.cos(hour)) / DEG
}

/** The sun is far enough down for stars to be out. */
const DARK = -8

/** Whether it is dark. Without a city nobody knows where the sun is: hours that are dark all year round. */
export function isDark(city: City | null | undefined, now: number): boolean {
  if (city) return sunHeight(now, city.lat, city.lon) < DARK
  const hour = new Date(now).getHours()
  return hour >= 23 || hour < 5
}

/** The shower that can be seen from here right now, by name. Null if there is none, it is day, or it is cloudy. */
export function showerNow(tonight: string, city: City | null | undefined, weather: Weather | null, now: number): string | null {
  // What isn't known doesn't hide anything.
  if (weather && weather !== 'despejado' && weather !== 'viento') return null
  const shower = SHOWERS.find(({ nights }) => nights.includes(tonight.slice(5)))
  return shower && (city?.lat ?? 40) >= shower.south && isDark(city, now) ? shower.name : null
}
