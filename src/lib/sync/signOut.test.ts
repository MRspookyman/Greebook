import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { create } from './supabaseRemote'

const KEY = 'sb-prueba-auth-token'
const stored = new Map<string, string>()
const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')

/** Signed in, with the real client and a server that answers as `answer` says. */
function signedIn(answer: (url: string) => Promise<Response>) {
  const asked: string[] = []
  vi.stubGlobal('fetch', (input: string | URL) => {
    asked.push(String(input))
    return answer(String(input))
  })
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'u1', exp: expires })}.x`
  stored.set(KEY, JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: expires, user: { id: 'u1' } }))
  return { remote: create(), asked }
}

// Supabase only keeps the session in a browser, and there it listens to these.
const events = { addEventListener() {}, removeEventListener() {} }

beforeEach(() => {
  vi.stubGlobal('window', events)
  vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
  vi.stubEnv('VITE_SUPABASE_URL', 'https://prueba.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publica')
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  })
})
afterEach(() => {
  stored.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('cerrar sesión', () => {
  it('sin red, este móvil la olvida igual y al volver a abrir ya no entra', async () => {
    const { remote } = signedIn(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await remote.userId()).toBe('u1')
    await remote.signOut()
    expect([stored.has(KEY), await remote.userId()]).toEqual([false, null])
  })

  it('también si el servidor falla', async () => {
    const { remote } = signedIn(async () => new Response('{}', { status: 500 }))
    await remote.signOut()
    expect(stored.has(KEY)).toBe(false)
  })

  it('con red, se cierra como siempre, también en los demás móviles', async () => {
    const { remote, asked } = signedIn(async () => new Response(null, { status: 204 }))
    await remote.signOut()
    expect([stored.has(KEY), asked.length]).toEqual([false, 1])
    expect(asked[0]).toContain('scope=global')
  })

  it('si el móvil no consigue olvidarla, lo dice', async () => {
    const { remote } = signedIn(() => Promise.reject(new TypeError('Failed to fetch')))
    const kept = stored.get(KEY)!
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === KEY ? kept : null), setItem() {}, removeItem() {} })
    await expect(remote.signOut()).rejects.toThrow()
  })
})
