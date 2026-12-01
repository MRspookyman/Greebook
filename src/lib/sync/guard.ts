/** A server that has not answered by now is not going to. */
const PATIENCE = 30_000

/**
 * How the app talks to Supabase. Every request ends: one left waiting would hold up everything after it.
 *
 * And nothing is asked for in nobody's name. When a session can't be renewed, the client goes on with the public
 * key alone: the server would answer that there is nothing, and the copy on this phone would be emptied. Without
 * a session those requests don't leave, as if there were no network. Signing in is the only one that needs none.
 */
export function guardedFetch(publicKey: string, send: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    const name = headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    if (!new URL(url).pathname.startsWith('/auth/') && (!name || name === publicKey)) throw new TypeError('Sin sesión')

    const ending = new AbortController()
    const timer = setTimeout(() => ending.abort(), PATIENCE)
    const stop = () => ending.abort()
    if (init?.signal?.aborted) stop()
    init?.signal?.addEventListener('abort', stop, { once: true })
    try {
      return await send(input, { ...init, signal: ending.signal })
    } finally {
      clearTimeout(timer)
      init?.signal?.removeEventListener('abort', stop)
    }
  }
}

/** Where Supabase keeps the session on this phone. */
export const sessionKey = (url: string) => `sb-${new URL(url).hostname.split('.')[0]}-auth-token`

/**
 * Whose session is kept on this phone, even while it waits to be renewed. Supabase takes it away when it is no
 * longer good or on signing out, and only then has that person left.
 */
export function keptUser(key: string): string | null {
  try {
    const id = (JSON.parse(localStorage.getItem(key) ?? 'null') as { user?: { id?: unknown } } | null)?.user?.id
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}
