import type { Row, Table } from './types'

/**
 * What the server accepts, as written in the checks of `supabase/migrations/*.sql`. Anything outside these
 * is refused there for good, so it is trimmed or dropped here before it is ever written down.
 */

export const NAME_MAX = 40
export const TITLE_MAX = 300
export const AUTHOR_MAX = 300
export const ISBN_MAX = 20
export const PAGES_MAX = 20_000
export const YEAR_MIN = 1
export const YEAR_MAX = 9_999
/** Minutes of one evening. */
export const MINUTES_MAX = 1_440
export const PLACE_MAX = 40
export const SLIP_MAX = 4_000
export const RATING_MAX = 5
/** A photo kept as a cover inside the book's row. */
export const COVER_DATA_MAX = 200_000

/** The words that go with a thing left between pages, and the two lines of a ticket. */
export const THING_WORDS_MAX = 60
export const TICKET_TITLE_MAX = 32
export const TICKET_DETAIL_MAX = 44
/** A picture left between pages. */
export const PHOTO_DATA_MAX = 120_000

/** What is written on the glass, and when a candle burned, as JSON. The server measures them with more spaces. */
const GLASS_JSON_MAX = 20_000
const SPANS_JSON_MAX = 2_500

const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value)
const within = (value: unknown, min: number, max: number): value is number => whole(value) && value >= min && value <= max

/** A book's page count, or null when it cannot be one. */
export const pagesOrNull = (value: number | null | undefined): number | null =>
  value != null && Number.isFinite(value) && within(Math.round(value), 1, PAGES_MAX) ? Math.round(value) : null

/** A publication year, or null when it cannot be one (Google sometimes says year 0, or 20201). */
export const yearOrNull = (value: number | null | undefined): number | null => (within(value, YEAR_MIN, YEAR_MAX) ? value : null)

export const isbnOrNull = (value: string | null | undefined): string | null => {
  const isbn = value?.trim()
  return isbn && isbn.length <= ISBN_MAX ? isbn : null
}

/** The size of a bookmark's edition: pages, or 100 for a percentage. Always something the server takes. */
export const totalWithin = (value: number): number => Math.max(1, Math.min(PAGES_MAX, Math.round(value) || 1))

export const minutesOrNull = (value: number | null | undefined): number | null =>
  value && value > 0 ? Math.min(MINUTES_MAX, Math.max(1, Math.round(value))) : null

export const placeOrNull = (value: string | null | undefined): string | null => value?.trim().slice(0, PLACE_MAX) || null

export const ratingOrNull = (value: number | null | undefined): number | null => (within(value, 1, RATING_MAX) ? value : null)

const text = (value: unknown, min: number, max: number) => typeof value === 'string' && value.trim().length >= min && value.length <= max

/**
 * Why the server would refuse this row, or null if it would take it. The rehearsal server answers with it,
 * so that «modo ensayo» refuses exactly what Supabase refuses.
 */
export function refusal<T extends Table>(table: T, row: Row<T>): string | null {
  const r = row as unknown as Record<string, unknown>
  const optional = (key: string, min: number, max: number) => r[key] == null || within(r[key], min, max)
  switch (table) {
    case 'profiles':
      if (r.glass != null && JSON.stringify(r.glass).length > GLASS_JSON_MAX) return 'glass'
      if (r.candle_spans != null && JSON.stringify(r.candle_spans).length > SPANS_JSON_MAX) return 'candle_spans'
      return text(r.name, 1, NAME_MAX) ? null : 'name'
    case 'books': {
      if (!text(r.title, 1, TITLE_MAX)) return 'title'
      if (typeof r.author === 'string' && r.author.length > AUTHOR_MAX) return 'author'
      if (!optional('pages', 1, PAGES_MAX)) return 'pages'
      if (!optional('year', YEAR_MIN, YEAR_MAX)) return 'year'
      if (typeof r.isbn === 'string' && r.isbn.length > ISBN_MAX) return 'isbn'
      const cover = r.cover_url
      if (cover != null && !(typeof cover === 'string' && (cover.startsWith('https://') || (/^data:image\/(jpeg|webp|png);base64,/.test(cover) && cover.length <= COVER_DATA_MAX)))) return 'cover_url'
      return null
    }
    case 'readings':
      if (!within(r.total, 1, PAGES_MAX)) return 'total'
      if (!within(r.position, 0, r.total as number)) return 'position'
      if (!optional('rating', 1, RATING_MAX)) return 'rating'
      return null
    case 'sessions':
      if (!optional('minutes', 1, MINUTES_MAX)) return 'minutes'
      if (!within(r.from_pos, 0, Number.MAX_SAFE_INTEGER) || !within(r.to_pos, r.from_pos as number, Number.MAX_SAFE_INTEGER)) return 'to_pos'
      if (typeof r.place === 'string' && r.place.length > PLACE_MAX) return 'place'
      if (r.lit != null && (!Array.isArray(r.lit) || JSON.stringify(r.lit).length > SPANS_JSON_MAX)) return 'lit'
      return null
    case 'slips':
      if (r.page != null && !within(r.page, 0, Number.MAX_SAFE_INTEGER)) return 'page'
      if (r.at != null && !(typeof r.at === 'number' && r.at >= 0 && r.at <= 1)) return 'at'
      if (r.kind === 'cosa') {
        const type = (r.thing as { type?: unknown } | null | undefined)?.type
        if (r.at == null || !['foto', 'entrada', 'flor', 'dibujo'].includes(String(type)) || JSON.stringify(r.thing).length > 450) return 'thing'
        return typeof r.body === 'string' && r.body.length <= SLIP_MAX ? null : 'body'
      }
      if (r.thing != null) return 'thing'
      return text(r.body, 1, SLIP_MAX) ? null : 'body'
    case 'photos':
      return typeof r.data === 'string' && r.data.length <= PHOTO_DATA_MAX && /^data:image\/(jpeg|png|webp);base64,/.test(r.data) ? null : 'data'
    default:
      return null
  }
}
