import { refusal } from '../limits'
import { isLocked } from '../lock'
import { emptyDb, type Db, type Profile, type Reading, type Row, type Slip, type Table } from '../types'
import { RemoteError, type Remote, type Signal } from './remote'
import { story } from './demoStory'
import { del } from 'idb-keyval'
import { storageKey } from './store'

/**
 * «Modo ensayo»: a pretend server inside this browser, for trying the app without Supabase.
 * It keeps both people's data in localStorage, applies the same folding rule as the real server and
 * talks between tabs, so two tabs can be the two of you. Who you are is per tab (sessionStorage).
 */
const SERVER = 'gb.ensayo.servidor'
const WHO = 'gb.ensayo.yo'
const INVITES = 'gb.ensayo.invitaciones'
export const LAURA = '00000000-0000-4000-8000-00000000000a'
export const JAVIER = '00000000-0000-4000-8000-00000000000b'

const person = (id: string, name: string, color: Profile['color'], partner_id: string): Profile => ({
  id, name, color, partner_id, timezone: 'Europe/Madrid', welcomed_at: null,
  candle_lit_at: null, candle_reading_id: null, candle_paused_at: null,
  ember_left_at: null, ember_caught_at: null, city: null, anniversary: null,
  glass: null, candle_spans: null, updated_at: new Date(0).toISOString(),
})

function fresh(): Db {
  return {
    ...emptyDb(),
    profiles: { [LAURA]: person(LAURA, 'Laura', 'miel', JAVIER), [JAVIER]: person(JAVIER, 'Javier', 'salvia', LAURA) },
  }
}

function read(): Db {
  try {
    const stored = localStorage.getItem(SERVER)
    if (stored) {
      // A rehearsal kept from before gets what has been added since, like a server after its migrations.
      const db = { ...emptyDb(), ...(JSON.parse(stored) as Db) }
      for (const [id, profile] of Object.entries(db.profiles)) {
        db.profiles[id] = { ember_left_at: null, ember_caught_at: null, city: null, anniversary: null, glass: null, candle_spans: null, ...profile }
      }
      return db
    }
  } catch {
    // A broken rehearsal starts over.
  }
  return fresh()
}
const write = (db: Db) => localStorage.setItem(SERVER, JSON.stringify(db))

/** Invitations waiting to be accepted: code → who made it. */
const invites = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(INVITES) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

let last = 0
/** Server time: always moves forward, like `updated_at` stamped by Postgres. */
function stamp(): string {
  last = Math.max(Date.now(), last + 1)
  return new Date(last).toISOString()
}

/** Every live reading of someone in a book: a note found in any of them stays found. */
const marks = (db: Db, user: string, book: string): Reading[] =>
  Object.values(db.readings).filter((r) => r.user_id === user && r.book_id === book && !r.deleted_at)

function fold(db: Db, slip: Slip, viewer: string): Slip {
  const locked = isLocked(slip, viewer, marks(db, viewer, slip.book_id))
  return { ...slip, locked, body: locked ? null : slip.body, thing: locked ? null : (slip.thing ?? null) }
}

export function create(): Remote {
  const listeners = new Set<(userId: string | null) => void>()
  const who = () => sessionStorage.getItem(WHO)
  const wire = 'BroadcastChannel' in globalThis ? new BroadcastChannel('gb.ensayo') : null

  return {
    ensayo: true,

    async userId() {
      return who()
    },
    onAuth(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    /** Any password works; the «email» only has to say which of the two you are. */
    async signIn(email) {
      const id = /javier/i.test(email) ? JAVIER : LAURA
      if (/sin-pareja/i.test(email)) {
        // To rehearse the invitation: both start alone, as two people who have just made their accounts.
        const db = fresh()
        for (const profile of Object.values(db.profiles)) profile.partner_id = null
        write(db)
        localStorage.removeItem(INVITES)
        await Promise.all([LAURA, JAVIER].map((user) => del(storageKey(user)).catch(() => {})))
      } else if (/historia/i.test(email)) {
        write(story(fresh(), LAURA, JAVIER))
        // A new story replaces the server: copies kept from the previous one would look newer and win.
        await Promise.all([LAURA, JAVIER].map((user) => del(storageKey(user)).catch(() => {})))
      }
      sessionStorage.setItem(WHO, id)
      listeners.forEach((listener) => listener(id))
    },
    async signOut() {
      sessionStorage.removeItem(WHO)
      listeners.forEach((listener) => listener(null))
    },

    async signUp() {
      throw new RemoteError('El ensayo no crea cuentas', true)
    },
    async resetPassword() {
      throw new RemoteError('El ensayo no tiene contraseñas', true)
    },
    async setPassword() {},
    onRecovery() {
      return () => {}
    },
    async ensureProfile() {},
    async invite() {
      const me = who()
      if (!me) throw new RemoteError('sin_perfil', true)
      if (read().profiles[me]?.partner_id) throw new RemoteError('ya_emparejado', true)
      const all = invites()
      const mine = Object.keys(all).find((code) => all[code] === me)
      if (mine) return mine
      const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()
      localStorage.setItem(INVITES, JSON.stringify({ ...all, [code]: me }))
      return code
    },
    async acceptInvite(code) {
      const me = who()
      const all = invites()
      const other = all[code.replace(/[^0-9a-z]/gi, '').toUpperCase()]
      if (!me) throw new RemoteError('sin_perfil', true)
      if (!other) throw new RemoteError('invitacion_no_vale', true)
      if (other === me) throw new RemoteError('invitacion_propia', true)
      const db = read()
      if (db.profiles[me]?.partner_id || db.profiles[other]?.partner_id) throw new RemoteError('ya_emparejado', true)
      db.profiles[me] = { ...db.profiles[me], partner_id: other, updated_at: stamp() }
      db.profiles[other] = { ...db.profiles[other], partner_id: me, updated_at: stamp() }
      write(db)
      localStorage.setItem(INVITES, JSON.stringify(Object.fromEntries(Object.entries(all).filter(([, from]) => from !== me && from !== other))))
    },

    async pull(cursors) {
      const me = who()
      if (!me) throw new RemoteError('Sin sesión', false)
      const db = read()
      const since = <T extends { updated_at: string }>(rows: Record<string, T>, cursor?: string) =>
        Object.values(rows).filter((row) => !cursor || row.updated_at >= cursor)
      return {
        profiles: Object.values(db.profiles),
        books: since(db.books, cursors.books),
        readings: since(db.readings, cursors.readings),
        sessions: since(db.sessions, cursors.sessions),
        slips: Object.values(db.slips).filter((s) => !s.deleted_at).map((s) => fold(db, s, me)),
      }
    },

    async push<T extends Table>(table: T, row: Row<T>) {
      const me = who()
      const db = read()
      const rows = db[table] as Record<string, Row<T>>
      const before = rows[row.id] as (Row<T> & Partial<Slip>) | undefined
      const owner = (row as { user_id?: string }).user_id ?? (table === 'profiles' ? row.id : me)
      if (owner !== me && table !== 'books') throw new RemoteError('Eso no es tuyo', true)
      // The same checks as the tables in Postgres: what Supabase would refuse, the rehearsal refuses too.
      const refused = refusal(table, row)
      if (refused) throw new RemoteError(`No cumple la regla de ${table}.${refused}`, true)
      const next = { ...row, updated_at: stamp() } as Row<T> & Partial<Slip & Profile>
      delete next.locked
      if (table === 'slips') {
        next.seen_at = before?.seen_at ?? null
        next.loved = before?.loved ?? false
        if ((row as Slip).deleted_at) delete db.photos[row.id]
      }
      if (table === 'photos') {
        const slip = db.slips[row.id]
        if (!slip || slip.deleted_at || slip.user_id !== me || slip.kind !== 'cosa') throw new RemoteError('Esa foto no tiene dónde ir', true)
      }
      if (table === 'profiles') next.partner_id = (before as Profile | undefined)?.partner_id ?? null
      rows[row.id] = next
      write(db)
    },

    async photo(id) {
      const me = who()
      const db = read()
      const slip = db.slips[id]
      if (!me || !slip || slip.deleted_at || fold(db, slip, me).locked) return null
      return db.photos[id]?.data ?? null
    },

    async openSlip(id, loved) {
      const me = who()
      const db = read()
      const slip = db.slips[id]
      if (!slip || !me || slip.user_id === me || fold(db, slip, me).locked) {
        throw new RemoteError('Todavía está doblado', true)
      }
      db.slips[id] = { ...slip, seen_at: slip.seen_at ?? stamp(), loved: loved ?? slip.loved, updated_at: stamp() }
      write(db)
    },

    async notify(what, ref) {
      console.info(`[ensayo] aviso a la pareja: ${what} (${ref})`)
    },

    channel(me, partner, on) {
      const topic = [me, partner].sort().join(':')
      const hear = (event: MessageEvent<{ topic: string; signal: Signal }>) => {
        if (event.data.topic === topic) on(event.data.signal)
      }
      wire?.addEventListener('message', hear)
      return {
        send: (signal) => wire?.postMessage({ topic, signal }),
        close: () => wire?.removeEventListener('message', hear),
      }
    },

    async claimPush() {},
    async dropPush() {},
    async hasPush() {
      return false
    },
  }
}
