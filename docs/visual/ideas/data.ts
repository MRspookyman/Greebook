import type { Book } from '../../../src/lib/types'

// Invented people, books and nights: nothing here comes from the real library.
export const ADA = 'Ada'

export function book(n: number, title: string, author: string, pages: number): Book {
  return {
    id: `00000001-0000-4000-8000-${String(n).padStart(12, '0')}`,
    title, author, pages,
    cover_url: null, year: null, isbn: null, added_by: 'maqueta', created_at: '', updated_at: '', deleted_at: null,
  }
}

export const RAYUELA = { ...book(3, 'Rayuela', 'Julio Cortázar', 600), id: 'maqueta-rayuela-7' }

export interface Aged {
  book: Book
  who: 'me' | 'you' | 'both'
  stars: number
  evenings: number
  rereads: number
  notes: number
}
const aged = (n: number, title: string, author: string, pages: number, who: Aged['who'], stars: number, evenings: number, rereads: number, notes: number): Aged =>
  ({ book: book(n, title, author, pages), who, stars, evenings, rereads, notes })

export const SHELF: Aged[] = [
  aged(6, 'Distancia de rescate', 'Samanta Schweblin', 128, 'me', 3, 3, 0, 0),
  aged(7, 'Los detectives salvajes', 'Roberto Bolaño', 624, 'you', 4, 24, 0, 2),
  aged(8, 'Canto yo y la montaña baila', 'Irene Solà', 192, 'both', 5, 14, 2, 4),
  aged(9, 'El infinito en un junco', 'Irene Vallejo', 452, 'me', 5, 19, 1, 3),
  aged(10, 'La uruguaya', 'Pedro Mairal', 144, 'you', 4, 4, 0, 0),
  aged(11, 'Temporada de huracanes', 'Fernanda Melchor', 232, 'both', 5, 16, 1, 5),
  aged(12, 'Panza de burro', 'Andrea Abreu', 176, 'me', 3, 5, 0, 1),
  aged(13, 'Patria', 'Fernando Aramburu', 648, 'you', 4, 27, 1, 0),
]

/** A repeatable source of chance: the same sky every time it is opened. */
export function chance(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Star {
  day: Date
  /** 0–100 across and 0–100 down, in «cielo libre». */
  x: number
  y: number
  size: number
  mine: string
  theirs: string
  minutes: number
  sky: string
  /** The constellation it belongs to: a book you both read that night, and both finished. */
  figure: number | null
}
export interface Figure {
  title: string
  /** Where its name is written. */
  at: [number, number]
}
export interface Sky {
  stars: Star[]
  figures: Figure[]
}

const SKIES = ['cielo despejado', 'llovía', 'algunas nubes', 'niebla', 'mucho viento', 'noche despejada', 'llovía a ratos']
const OTHERS = ['Nada', 'Patria', 'La uruguaya', 'Tea Rooms', 'El camino', 'Panza de burro']

function sky(year: number, loose: number, lastMonth: number, shapes: Array<{ title: string; from: [number, number]; at: [number, number]; points: Array<[number, number]> }>): Sky {
  const next = chance(year)
  const stars: Star[] = []
  shapes.forEach((shape, figure) => {
    shape.points.forEach(([x, y], i) => {
      stars.push({
        day: new Date(year, shape.from[0], shape.from[1] + i * 2 + Math.floor(next() * 2)),
        x, y, size: 1.5 + next() * 0.8, mine: shape.title, theirs: shape.title,
        minutes: 40 + Math.floor(next() * 70), sky: SKIES[Math.floor(next() * SKIES.length)], figure,
      })
    })
  })
  const taken = new Set(stars.map((star) => star.day.toDateString()))
  for (let tries = 0, placed = 0; placed < loose && tries < 4000; tries++) {
    const day = new Date(year, Math.floor(next() * (lastMonth + 1)), 1 + Math.floor(next() * 28))
    const x = 5 + next() * 90
    const y = 4 + next() * 92
    if (taken.has(day.toDateString()) || stars.some((star) => Math.hypot(star.x - x, star.y - y) < 5)) continue
    taken.add(day.toDateString())
    placed++
    stars.push({
      day, x, y, size: 0.7 + next() * 0.7,
      mine: OTHERS[Math.floor(next() * OTHERS.length)], theirs: OTHERS[Math.floor(next() * OTHERS.length)],
      minutes: 30 + Math.floor(next() * 80), sky: SKIES[Math.floor(next() * SKIES.length)], figure: null,
    })
  }
  stars.sort((a, b) => a.day.getTime() - b.day.getTime())
  return { stars, figures: shapes.map(({ title, at }) => ({ title, at })) }
}

export const SKIES_BY_YEAR: Record<number, Sky> = {
  2026: sky(2026, 36, 10, [
    { title: 'Canto yo y la montaña baila', from: [1, 3], at: [29, 45], points: [[10, 38], [18, 26], [26, 15], [33, 24], [41, 12], [50, 27], [57, 37]] },
    { title: 'Temporada de huracanes', from: [6, 5], at: [66, 91], points: [[70, 70], [64, 65], [59, 71], [63, 80], [75, 82], [84, 73], [81, 60], [68, 54]] },
  ]),
  2025: sky(2025, 22, 11, [
    { title: 'Pedro Páramo', from: [3, 8], at: [28, 40], points: [[16, 16], [22, 25], [30, 31], [39, 24], [44, 13]] },
    { title: 'La sombra del viento', from: [9, 2], at: [62, 85], points: [[42, 72], [50, 64], [58, 70], [67, 60], [75, 66], [82, 56], [88, 62]] },
  ]),
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const fmt = (day: Date) => `${day.getDate()} de ${MONTHS[day.getMonth()]}`

/** The real age of the moon: 0 new, 0.5 full, 1 new again. */
export function moonPhase(day: Date): number {
  const synodic = 29.530588853
  const days = (day.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000
  return (((days % synodic) + synodic) % synodic) / synodic
}
export function moonName(phase: number): string {
  return ['luna nueva', 'luna creciente', 'cuarto creciente', 'luna casi llena', 'luna llena', 'luna menguante', 'cuarto menguante', 'luna casi nueva'][Math.round(phase * 8) % 8]
}
