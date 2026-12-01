import { letterFor, type Letter } from '../../../src/lib/letter'
import { bookViews, live, type BookView } from '../../../src/lib/model'
import { skyFor, type Sky } from '../../../src/lib/sky'
import { isoDate } from '../../../src/lib/time'
import { togetherTimes, yearCandles, type YearCandle } from '../../../src/lib/together'
import { emptyDb, type Book, type Db, type Profile, type Reading, type Session, type Slip, type Thing } from '../../../src/lib/types'
import { chance } from '../ideas-2/drawings'

// Invented people, notes and nights: nothing here comes from the real library. What is worked out from them
// (the letter, the sky, the candle) is worked out by the app itself.
export const ADA = 'Ada'
export const TODAY = '2026-12-01'
const YEAR = 2026

const profile = (id: string, name: string, color: Profile['color'], partner: string): Profile => ({
  id, name, color, partner_id: partner, timezone: 'Europe/Madrid', welcomed_at: '', candle_lit_at: null, candle_reading_id: null, updated_at: '',
})
export const YO = profile('yo', 'Leo', 'miel', 'ada')
export const ADA_PROFILE = profile('ada', ADA, 'salvia', 'yo')

export const book = (id: string, title: string, author: string, pages: number): Book => ({
  id: `maqueta-${id}`, title, author, pages, cover_url: null, year: null, isbn: null, added_by: 'yo', created_at: '', updated_at: '', deleted_at: null,
})
export const reading = (who: string, of: Book, changes: Partial<Reading>): Reading => ({
  id: `${who}-${of.id}`, user_id: who, book_id: of.id, unit: 'paginas', total: of.pages ?? 100, position: 0, status: 'pendiente',
  started_on: null, finished_on: null, rating: null, next_at: null, created_at: '', updated_at: '', deleted_at: null, ...changes,
})

export const CANTO = book('canto-2', 'Canto yo y la montaña baila', 'Irene Solà', 192)
const HURACANES = book('huracanes-4', 'Temporada de huracanes', 'Fernanda Melchor', 232)
const TEA = book('tea-1', 'Tea Rooms', 'Luisa Carnés', 256)
const RAYUELA = book('rayuela-7', 'Rayuela', 'Julio Cortázar', 600)
const NADA = book('nada-3', 'Nada', 'Carmen Laforet', 256)
const PATRIA = book('patria-9', 'Patria', 'Fernando Aramburu', 648)

/** Read by both, the same nights: when it began, how many nights, whether it is finished. */
const TOGETHER: Array<[Book, month: number, day: number, nights: number, done: boolean]> = [
  [CANTO, 1, 3, 8, true], [TEA, 3, 6, 6, true], [HURACANES, 6, 5, 9, true], [RAYUELA, 10, 4, 7, false],
]
const ALONE: Array<[Book, who: string, month: number]> = [
  [NADA, 'yo', 0], [PATRIA, 'ada', 2], [book('paramo-5', 'Pedro Páramo', 'Juan Rulfo', 132), 'yo', 2],
  [book('uruguaya-6', 'La uruguaya', 'Pedro Mairal', 144), 'ada', 4], [book('panza-8', 'Panza de burro', 'Andrea Abreu', 176), 'yo', 4],
  [book('junco-2', 'El infinito en un junco', 'Irene Vallejo', 452), 'yo', 5], [book('camino-1', 'El camino', 'Miguel Delibes', 224), 'ada', 7],
  [book('rescate-3', 'Distancia de rescate', 'Samanta Schweblin', 128), 'yo', 7], [book('sombra-4', 'La sombra del viento', 'Carlos Ruiz Zafón', 576), 'ada', 8],
  [book('detectives-5', 'Los detectives salvajes', 'Roberto Bolaño', 624), 'ada', 9], [book('lluvia-6', 'La lluvia amarilla', 'Julio Llamazares', 144), 'yo', 9],
]
/** How many books there are to give stars to. */
export const CLOSED = ALONE.length + TOGETHER.filter(([, , , , done]) => done).length

interface Left {
  of: Book
  who: 'yo' | 'ada'
  page: number
  day: string
  body: string
  loved?: boolean
  thing?: Thing
}
const LEFT: Left[] = [
  { of: CANTO, who: 'ada', page: 77, day: '2026-02-11', body: 'Esta página la he leído dos veces. La segunda, en voz baja, para que no se acabara.', loved: true },
  { of: CANTO, who: 'yo', page: 120, day: '2026-02-16', body: 'del paseo hasta la ermita', loved: true, thing: { type: 'flor', flower: 'violeta' } },
  { of: TEA, who: 'yo', page: 41, day: '2026-04-08', body: 'Apunta esta cafetería inventada en la lista de sitios a los que ir.' },
  { of: TEA, who: 'ada', page: 130, day: '2026-04-15', body: 'tu cara al llegar', loved: true, thing: { type: 'foto' } },
  { of: HURACANES, who: 'yo', page: 93, day: '2026-07-11', body: 'Si llegas hasta aquí sin parar, te debo una cena.', loved: true },
  { of: HURACANES, who: 'ada', page: 150, day: '2026-07-17', body: 'qué calor hacía', loved: true, thing: { type: 'entrada', title: 'Cine de verano', detail: '17 de julio, fila 7' } },
  { of: HURACANES, who: 'ada', page: 201, day: '2026-07-20', body: 'Me has hecho leer esto antes de dormir. No te lo perdono.' },
  { of: RAYUELA, who: 'yo', page: 31, day: '2026-11-05', body: 'de la ventana', thing: { type: 'flor', flower: 'helecho' } },
  { of: RAYUELA, who: 'ada', page: 96, day: '2026-11-12', body: 'Aquí me acordé de tu cocina, con la radio puesta y los dos sin hablar.', loved: true },
  { of: RAYUELA, who: 'ada', page: 110, day: '2026-11-14', body: 'para ti', thing: { type: 'flor', flower: 'amapola' } },
]

export interface Year {
  letter: Letter
  sky: Sky
  candle: YearCandle
  /** The things that are no longer a surprise, in the order they were left. */
  things: Slip[]
  books: Record<string, Book>
}

/** A year of the two of them. Not a `full` one has only a few nights and one book. `stars` books got five. */
export function yearOf(full: boolean, stars: number): Year {
  const db: Db = { ...emptyDb(), profiles: { yo: YO, ada: ADA_PROFILE } }
  const next = chance(YEAR)
  const read = (who: string, of: Book, day: Date, hour: number, minutes: number) => {
    const began = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 21, hour)
    const from = began.getTime() / 1000
    const session: Session = {
      id: `${who}-${isoDate(day)}`, reading_id: `${who}-${of.id}`, user_id: who, day: isoDate(day), started_at: began.toISOString(), minutes,
      from_pos: 0, to_pos: 20, place: next() < 0.7 ? 'en la cama' : 'en el sofá', lit: [[from, from + minutes * 60]], created_at: began.toISOString(), updated_at: '', deleted_at: null,
    }
    db.sessions[session.id] = session
  }
  const keep = (who: string, of: Book, changes: Partial<Reading>) => {
    db.books[of.id] = of
    const one = reading(who, of, changes)
    db.readings[one.id] = one
  }
  let given = 0
  const rate = () => (given++ < stars ? 5 : 3 + Math.floor(next() * 2))

  for (const [of, month, start, nights, done] of full ? TOGETHER : TOGETHER.slice(0, 1)) {
    const day = new Date(YEAR, month, start)
    for (let i = 0; i < (full ? nights : 4); i++) {
      // Three nights out of four, at the same time.
      const apart = i % 4 === 3
      read('yo', of, day, 10, 35 + Math.floor(next() * 40))
      read('ada', of, day, apart ? 115 : 20, 30 + Math.floor(next() * 35))
      if (i < nights - 1) day.setDate(day.getDate() + 1 + Math.floor(next() * 2))
    }
    const state: Partial<Reading> = done ? { status: 'terminado', finished_on: isoDate(day), position: of.pages! } : { status: 'leyendo', position: 142 }
    const rating = done ? rate() : null
    keep('yo', of, { ...state, rating })
    keep('ada', of, { ...state, rating })
  }
  keep('yo', NADA, { status: 'leyendo' })
  keep('ada', PATRIA, { status: 'leyendo' })
  if (full) {
    for (const [of, who, month] of ALONE) keep(who, of, { status: 'terminado', finished_on: isoDate(new Date(YEAR, month, 22)), rating: rate() })
    for (let i = 0; i < 34; i++) {
      const day = new Date(YEAR, 0, 6 + Math.floor(i * 9.4 + next() * 5))
      if (db.sessions[`yo-${isoDate(day)}`] || isoDate(day) > TODAY) continue
      read('yo', NADA, day, 5, 25 + Math.floor(next() * 40))
      if (next() < 0.8) read('ada', PATRIA, day, next() < 0.5 ? 12 : 110, 25 + Math.floor(next() * 40))
    }
    LEFT.forEach(({ of, who, page, day, body, loved = false, thing }, i) => {
      const id = `dejado-${i}`
      db.slips[id] = {
        id, user_id: who, book_id: of.id, kind: thing ? 'cosa' : 'nota', page, at: page / of.pages!, body, thing: thing ?? null, loved, hidden: false,
        seen_at: `${day}T22:00:00`, created_at: `${day}T21:00:00`, updated_at: '', deleted_at: null,
      }
    })
  }
  return {
    letter: letterFor(db, 'yo', YEAR)!,
    sky: skyFor(db, 'yo', 'ada', YEAR),
    candle: yearCandles(togetherTimes(live(db.sessions), 'yo', 'ada'), YEAR).find(({ year }) => year === YEAR)!,
    things: live(db.slips).filter((slip) => slip.kind === 'cosa').sort((a, b) => a.created_at.localeCompare(b.created_at)),
    books: db.books,
  }
}

/* ── Releer ── */

/** Read for the first time in 2024; tonight began here. */
export const FROM = 61
const then = (id: string, who: 'yo' | 'ada', page: number, day: string, body: string, changes: Partial<Slip> = {}): Slip => ({
  id, user_id: who, book_id: CANTO.id, kind: changes.thing ? 'cosa' : 'nota', page, at: page / CANTO.pages!, body, hidden: false, loved: false,
  seen_at: `${day}T23:00:00`, created_at: `${day}T21:30:00`, updated_at: '', deleted_at: null, ...changes,
})
export const THEN: Slip[] = [
  then('e1', 'yo', 24, '2024-02-05', 'No sé si voy a entrar en este libro. Le doy otras veinte páginas.'),
  then('e2', 'yo', 72, '2024-02-09', 'Hoy he leído esto en el autobús y me he pasado de parada. Dos paradas.', { loved: true }),
  then('e3', 'ada', 77, '2024-02-10', 'Aquí supe que te iba a gustar. ¿He acertado?', { loved: true }),
  then('e4', 'yo', 90, '2024-02-12', 'de la excursión', { thing: { type: 'flor', flower: 'violeta' }, loved: true }),
  then('e5', 'ada', 104, '2024-02-14', 'Léelo despacio, que luego se echa de menos.'),
  then('e6', 'yo', 131, '2024-02-17', 'Cuando lo acabe, quiero subir a una montaña. A una pequeña.'),
  then('e7', 'ada', 158, '2024-02-20', 'Ya no queda nada. Yo tampoco quería que se acabara.'),
]

/* ── «Por leer», en una balda ── */

const TITLES: Array<[title: string, author: string, pages: number]> = [
  ['La ciudad y los perros', 'Mario Vargas Llosa', 448], ['Los santos inocentes', 'Miguel Delibes', 176], ['La trenza', 'Laetitia Colombani', 208],
  ['Un amor', 'Sara Mesa', 192], ['Lectura fácil', 'Cristina Morales', 424], ['Ordesa', 'Manuel Vilas', 400], ['El túnel', 'Ernesto Sabato', 160],
  ['Las malas', 'Camila Sosa Villada', 224], ['Feria', 'Ana Iris Simón', 232], ['Cumbres borrascosas', 'Emily Brontë', 464],
  ['La plaza del diamante', 'Mercè Rodoreda', 256], ['Los girasoles ciegos', 'Alberto Méndez', 160], ['Nuestra parte de noche', 'Mariana Enriquez', 672],
  ['El cuarto de atrás', 'Carmen Martín Gaite', 216], ['Soldados de Salamina', 'Javier Cercas', 216], ['La casa de los espíritus', 'Isabel Allende', 456],
  ['Frankenstein', 'Mary Shelley', 288], ['Los asquerosos', 'Santiago Lorenzo', 224], ['Orlando', 'Virginia Woolf', 272], ['Ficciones', 'Jorge Luis Borges', 224],
  ['La hija única', 'Guadalupe Nettel', 240], ['Niebla', 'Miguel de Unamuno', 288], ['Jane Eyre', 'Charlotte Brontë', 656], ['Mandíbula', 'Mónica Ojeda', 288],
  ['El jinete polaco', 'Antonio Muñoz Molina', 592], ['Kentukis', 'Samanta Schweblin', 224], ['Crematorio', 'Rafael Chirbes', 424], ['Drácula', 'Bram Stoker', 528],
  ['Las voladoras', 'Mónica Ojeda', 128], ['Marianela', 'Benito Pérez Galdós', 240], ['La señora Dalloway', 'Virginia Woolf', 232], ['Aves sin nido', 'Clorinda Matto', 240],
  ['El Aleph', 'Jorge Luis Borges', 224], ['Persuasión', 'Jane Austen', 288], ['Malaherba', 'Manuel Jabois', 192], ['La Regenta', 'Leopoldo Alas Clarín', 976],
  ['Hamnet', "Maggie O'Farrell", 352], ['Teresa Raquin', 'Émile Zola', 240], ['Insolación', 'Emilia Pardo Bazán', 208], ['Middlemarch', 'George Eliot', 912],
]
export const MOST = TITLES.length
export type Owner = 'dos' | 'yo' | 'ada'
export interface Waiting {
  book: Book
  owner: Owner
}
export const PILE: Waiting[] = TITLES.map(([title, author, pages], i) => ({
  book: book(`pila-${i}`, title, author, pages),
  owner: i % 5 === 1 ? 'dos' : i % 5 === 2 || i % 5 === 4 ? 'ada' : 'yo',
}))

/** Those books as the shelf sees them today, with each one's next first. */
export function asViews(pile: Waiting[], next: Record<'yo' | 'ada', string | null>): BookView[] {
  const db: Db = { ...emptyDb(), books: Object.fromEntries(pile.map(({ book: one }) => [one.id, one])) }
  for (const { book: one, owner } of pile) {
    for (const who of ['yo', 'ada'] as const) {
      if (owner !== 'dos' && owner !== who) continue
      const held = reading(who, one, { next_at: next[who] === one.id ? TODAY : null })
      db.readings[held.id] = held
    }
  }
  return bookViews(db, 'yo')
}
