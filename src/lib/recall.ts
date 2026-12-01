import { fractionOf } from './lock'
import { byNewest, live } from './model'
import { papersOf } from './slips'
import { nightOf, parseDay } from './time'
import type { Db, Reading, Slip } from './types'

/** From how many nights without reading a book it is worth saying where it was left. */
export const LONG_AGO = 7

export interface Recall {
  /** Nights since the last evening with it. */
  nights: number
  /** Where it was read, if it was said. */
  place: string | null
  /** The last note I wrote in what I have already read. */
  note: Slip | null
}

/** «¿Por dónde iba?»: what helps to pick a book up again; null when it was read not long ago. */
export function recallFor(db: Db, reading: Reading, litAt: string): Recall | null {
  if (reading.position <= 0) return null
  const tonight = nightOf(new Date(litAt))
  const [last] = byNewest(live(db.sessions).filter((s) => s.reading_id === reading.id)).sort((a, b) => b.day.localeCompare(a.day))
  if (!last) return null
  const nights = Math.round((parseDay(tonight).getTime() - parseDay(last.day).getTime()) / 86_400_000)
  if (nights < LONG_AGO) return null
  const here = fractionOf(reading.position, reading.total)
  const note = papersOf(db, reading.book_id)
    .filter((slip) => slip.user_id === reading.user_id && slip.at! <= here && slip.body)
    .reduce<Slip | null>((newest, slip) => (newest && newest.created_at >= slip.created_at ? newest : slip), null)
  return { nights, place: last.place, note }
}

/** «Hace 12 días», «Hace dos meses», «Hace más de un año». */
export function fmtAgo(nights: number): string {
  if (nights < 45) return `Hace ${nights} días`
  if (nights < 350) return `Hace ${['', '', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once'][Math.max(2, Math.min(11, Math.round(nights / 30.4)))]} meses`
  const years = Math.round(nights / 365)
  return years < 2 ? 'Hace un año' : `Hace ${years} años`
}

// The one put away, on this phone: going out to the room and back must not bring it again.
const KEY = 'gb.recuerdo'
const mark = (reading: Reading, litAt: string) => `${reading.id} ${litAt}`

export function recallPutAway(reading: Reading, litAt: string): boolean {
  try {
    return localStorage.getItem(KEY) === mark(reading, litAt)
  } catch {
    return false
  }
}

export function putRecallAway(reading: Reading, litAt: string) {
  try {
    localStorage.setItem(KEY, mark(reading, litAt))
  } catch {
    // Without storage it only comes back if you leave the evening and return.
  }
}
