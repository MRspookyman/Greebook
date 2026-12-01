import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { Book, Profile, Reading, Session, Slip } from '../types'
import { guardedFetch, keptUser, sessionKey } from './guard'
import { RemoteError, type Remote } from './remote'

const PAGE = 1000
const RETRY = new Set([401, 408, 429])

/**
 * Rejected data fails for good; anything else (expired session, server down) is retried. Status 0 means the
 * request never got an answer: that is the network, not the server.
 */
function failure(error: { message: string }, status = 0): RemoteError {
  return new RemoteError(error.message, status >= 400 && status < 500 && !RETRY.has(status), status === 0)
}

export function create(): Remote {
  const url = import.meta.env.VITE_SUPABASE_URL!
  const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY!
  // Supabase's own place for it, said out loud because it is also read here.
  const storageKey = sessionKey(url)
  const supabase = createClient(url, publicKey, { auth: { storageKey }, global: { fetch: guardedFetch(publicKey) } })
  // Back from a «forgot password» link the client signs you in and says so once, perhaps before anyone listens.
  let recovering = false
  const recovery = new Set<() => void>()
  supabase.auth.onAuthStateChange((event) => {
    if (event !== 'PASSWORD_RECOVERY') return
    recovering = true
    recovery.forEach((listener) => listener())
  })

  /** Rows changed since the cursor, oldest first, paging past PostgREST's row cap. */
  async function since<T>(table: 'books' | 'readings' | 'sessions', cursor: string | undefined): Promise<T[]> {
    const rows: T[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error, status } = await supabase
        .from(table)
        .select('*')
        // `gte`: a row written in the same instant as the cursor is fetched again rather than missed.
        .gte('updated_at', cursor ?? '1970-01-01')
        .order('updated_at')
        .order('id')
        .range(from, from + PAGE - 1)
      if (error) throw failure(error, status)
      rows.push(...(data as T[]))
      if (data.length < PAGE) return rows
    }
  }

  return {
    ensayo: false,

    async userId() {
      // Renewing the session can take as long as the server does. Whose room this is, the phone already knows.
      const kept = keptUser(storageKey)
      if (kept) return kept
      const { data } = await supabase.auth.getSession()
      return data.session?.user.id ?? null
    },
    onAuth(listener) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        // With no server to renew it there is no session for now, but nobody has left.
        listener(session?.user.id ?? (event === 'SIGNED_OUT' ? null : keptUser(storageKey)))
      })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw failure(error, error.status)
    },
    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (!error) return
      // It couldn't be closed everywhere (no network, most likely). This phone can still forget its own, which
      // doesn't need the server, whatever it answers.
      const local = await supabase.auth.signOut({ scope: 'local' })
      if (keptUser(storageKey)) throw failure(local.error ?? error)
    },
    async signUp(email, password) {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw failure(error, error.status)
      return !!data.session
    },
    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin })
      if (error) throw failure(error, error.status)
    },
    async setPassword(password) {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw failure(error, error.status)
      recovering = false
    },
    onRecovery(listener) {
      if (recovering) listener()
      recovery.add(listener)
      return () => void recovery.delete(listener)
    },
    async ensureProfile() {
      const { error, status } = await supabase.rpc('ensure_profile')
      if (error) throw failure(error, status)
    },
    async invite() {
      const { data, error, status } = await supabase.rpc('invite')
      if (error) throw failure(error, status)
      return data as string
    },
    async acceptInvite(code) {
      const { error, status } = await supabase.rpc('accept_invitation', { p_code: code })
      if (error) throw failure(error, status)
    },

    async pull(cursors) {
      const [profiles, books, readings, sessions, slips] = await Promise.all([
        supabase.from('profiles').select('*'),
        since<Book>('books', cursors.books),
        since<Reading>('readings', cursors.readings),
        since<Session>('sessions', cursors.sessions),
        supabase.rpc('slips_for_me'),
      ])
      if (profiles.error) throw failure(profiles.error, profiles.status)
      if (slips.error) throw failure(slips.error, slips.status)
      return {
        profiles: profiles.data as Profile[],
        books,
        readings,
        sessions,
        slips: (slips.data as Slip[]).map((s) => ({ ...s, at: s.at == null ? null : Number(s.at) })),
      }
    },

    async push(table, row) {
      // The server stamps `updated_at`; `locked` only exists on the way down.
      const rest: Record<string, unknown> = { ...row }
      delete rest.updated_at
      delete rest.locked
      if (table === 'profiles') {
        const p = row as Profile
        const { error, status } = await supabase
          .from('profiles')
          .update({
            name: p.name,
            color: p.color,
            timezone: p.timezone,
            welcomed_at: p.welcomed_at,
            candle_lit_at: p.candle_lit_at,
            candle_reading_id: p.candle_reading_id,
            candle_paused_at: p.candle_paused_at ?? null,
            // Until migration 0010 is there these columns don't exist, and naming one would lose the candle too.
            ...('ember_left_at' in p
              ? {
                  ember_left_at: p.ember_left_at ?? null,
                  ember_caught_at: p.ember_caught_at ?? null,
                  city: p.city ?? null,
                  anniversary: p.anniversary ?? null,
                }
              : {}),
            // The same, for migration 0011.
            ...('glass' in p ? { glass: p.glass ?? null, candle_spans: p.candle_spans ?? null } : {}),
          })
          .eq('id', p.id)
        if (error) throw failure(error, status)
        return
      }
      // A picture goes with its slip: it has no life of its own to end.
      if (table === 'photos') delete rest.deleted_at
      if (table === 'slips') {
        // Whether it was opened belongs to whoever received it.
        delete rest.seen_at
        delete rest.loved
      }
      const { error, status } = await supabase.from(table).upsert(rest, { onConflict: 'id' })
      if (error) throw failure(error, status)
    },

    async photo(id) {
      const { data, error, status } = await supabase.rpc('photo_for_me', { p_id: id })
      if (error) throw failure(error, status)
      return (data as string | null) ?? null
    },

    async openSlip(id, loved) {
      const { error, status } = await supabase.rpc('open_slip', { p_id: id, p_loved: loved })
      if (error) throw failure(error, status)
    },

    async notify(what, ref) {
      // A notice is a courtesy. Whatever goes wrong, the store decides whether it is worth another try.
      const { error } = await supabase.functions.invoke('avisar', { body: { what, ref } })
      // An HTTP error carries the response; a fetch error never got one.
      if (error) throw failure(error, error instanceof FunctionsHttpError ? (error.context as Response).status : 0)
    },

    channel(me, partner, on) {
      const topic = `pareja:${[me, partner].sort().join(':')}`
      const channel = supabase.channel(topic, { config: { private: true, broadcast: { self: false } } })
      channel
        .on('broadcast', { event: 'cambio' }, () => on('cambio'))
        .on('broadcast', { event: 'guino' }, () => on('guino'))
        .subscribe()
      return {
        send: (signal) => void channel.send({ type: 'broadcast', event: signal, payload: {} }),
        close: () => void supabase.removeChannel(channel),
      }
    },

    async claimPush(keys) {
      const { error, status } = await supabase.rpc('claim_push_subscription', {
        p_endpoint: keys.endpoint,
        p_p256dh: keys.p256dh,
        p_auth: keys.auth,
      })
      if (error) throw failure(error, status)
    },
    async dropPush(endpoint) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
    },
    async hasPush(endpoint) {
      const { data } = await supabase.from('push_subscriptions').select('id').eq('endpoint', endpoint).maybeSingle()
      return !!data
    },
  }
}
