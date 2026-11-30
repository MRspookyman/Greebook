/** Wax colours: each person is one. Their candle, their bookmarks, their slips. */
export const COLORS = ['salvia', 'miel', 'ciruela', 'cielo', 'coral', 'lavanda'] as const
export type Color = (typeof COLORS)[number]

/** A place chosen from a list, never from the phone's GPS. */
export interface City {
  name: string
  lat: number
  lon: number
}

/** The weather at one moment: a WMO code and degrees. */
export interface SkyNote {
  code: number
  temp: number
}

/** One stroke on the misted glass: when, and its points one after another (x, y, x, y…), in half units. */
export interface GlassMark {
  at: string
  points: number[]
}

/** When the candle that is lit now has burned: since when it burns, and the stretches before each pause, in seconds. */
export interface CandleSpans {
  from: string
  done: Array<[from: number, to: number]>
}

export interface Profile {
  id: string
  name: string
  color: Color
  partner_id: string | null
  timezone: string
  welcomed_at: string | null
  /** The candle: lit since when, and with which reading. This is the presence. */
  candle_lit_at: string | null
  candle_reading_id: string | null
  /** The evening is paused since then: the candle is still lit (the evening is open) but its flame is out. */
  candle_paused_at?: string | null
  // From here on, only once the server has them (migration 0010): see `serverKnows` in model.ts.
  /** When I left an ember for the other. It is only good for that night. */
  ember_left_at?: string | null
  /** The ember of theirs my candle caught from: the `ember_left_at` they had then. */
  ember_caught_at?: string | null
  /** Whose weather my window shows. */
  city?: City | null
  /** Your anniversary, 'yyyy-mm-dd'. Either of you can write it. */
  anniversary?: string | null
  // And these, once it has migration 0011: see `serverHasGlass` in glass.ts.
  /** What I have written on the glass. It is only good for that night. */
  glass?: { marks: GlassMark[] } | null
  candle_spans?: CandleSpans | null
  updated_at: string
}

export interface Book {
  id: string
  title: string
  author: string
  cover_url: string | null
  pages: number | null
  year: number | null
  isbn: string | null
  added_by: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type Unit = 'paginas' | 'porcentaje'
export type Status = 'pendiente' | 'leyendo' | 'terminado' | 'dejado'

/** One person's bookmark in a book. Both having one in the same book is «reading it together». */
export interface Reading {
  id: string
  user_id: string
  book_id: string
  unit: Unit
  total: number
  position: number
  status: Status
  started_on: string | null
  finished_on: string | null
  rating: number | null
  /** Marked as «el siguiente» of my pile, and since when. Only means something while it is pending. */
  next_at?: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

/** A «velada»: from lighting the candle to blowing it out. */
export interface Session {
  id: string
  reading_id: string
  user_id: string
  /** The night it belongs to ('yyyy-mm-dd'); the day turns at 4 a.m. */
  day: string
  started_at: string | null
  minutes: number | null
  from_pos: number
  to_pos: number
  place: string | null
  /** The weather in my city when the evening ended, if it was known. */
  sky?: SkyNote | null
  /** When its candle really burned, in seconds. Empty without a candle; missing in evenings from before. */
  lit?: Array<[from: number, to: number]> | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type SlipKind = 'cita' | 'nota' | 'prediccion' | 'carta' | 'cosa'

export const FLOWERS = ['amapola', 'violeta', 'helecho'] as const
export type Flower = (typeof FLOWERS)[number]

/** What was left between two pages. A photo and a drawing keep their picture apart (see `Photo`). */
export type Thing =
  | { type: 'foto' }
  | { type: 'dibujo' }
  | { type: 'entrada'; title: string; detail: string }
  | { type: 'flor'; flower: Flower }

/**
 * A note between the pages of a book: the only thing written inside one. Its author chooses whether both see it
 * from the start or the other finds it on reaching its page. New ones
 * are all «nota»; the other kinds are from before and are shown the same way.
 */
export interface Slip {
  id: string
  user_id: string
  book_id: string
  kind: SlipKind
  page: number | null
  /** Where in the book it sits, 0–1. null = spoils nothing. */
  at: number | null
  /** null while folded: the server does not send the text. */
  body: string | null
  seen_at: string | null
  loved: boolean
  /** The author chose to hide it from the other until they reach its page. Only means something with a page. */
  hidden?: boolean
  /** Only for a «cosa»; null while it is hidden from me: not even what it is gets told. */
  thing?: Thing | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  /** Set by the server for the partner's slips. */
  locked?: boolean
}

/** The picture of a thing, with the id of its slip. It never changes, and each phone asks for it once. */
export interface Photo {
  id: string
  user_id: string
  /** A small picture as a data URL. */
  data: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Db {
  profiles: Record<string, Profile>
  books: Record<string, Book>
  readings: Record<string, Reading>
  sessions: Record<string, Session>
  slips: Record<string, Slip>
  photos: Record<string, Photo>
}
export type Table = keyof Db
export type Row<T extends Table = Table> = Db[T][string]

export const emptyDb = (): Db => ({ profiles: {}, books: {}, readings: {}, sessions: {}, slips: {}, photos: {} })
