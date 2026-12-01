import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brokenCopies, filesOf, isRight } from './shell'
import { guardedFetch, keptUser, sessionKey } from './sync/guard'

const page = (...files: string[]) =>
  new Response(`<link rel="icon" href="/icon.svg">${files.map((file) => `<script type="module" src="${file}"></script>`).join('')}`, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const code = () => new Response('export {}', { headers: { 'content-type': 'text/javascript' } })
const at = (path: string) => `https://greenbook.test${path}`

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('lo que se guarda para abrir sin conexión', () => {
  const version = new Set(['/index.html', '/assets/nuevo.js'])

  it('no se guarda la página en lugar del código, ni un error', async () => {
    expect(await isRight(at('/assets/nuevo.js'), code(), version)).toBe(true)
    expect(await isRight(at('/assets/nuevo.js'), page(), version)).toBe(false)
    expect(await isRight(at('/assets/nuevo.js'), new Response('', { status: 503 }), version)).toBe(false)
  })

  it('ni una página que pide archivos de otra versión', async () => {
    expect(filesOf(await page('/assets/a.js', '/assets/b.css').text())).toEqual(['/assets/a.js', '/assets/b.css'])
    const right = page('/assets/nuevo.js')
    expect(await isRight(at('/index.html?__WB_REVISION__=1'), right, version)).toBe(true)
    // Looking at it must not use it up: it still has to be kept.
    expect(right.bodyUsed).toBe(false)
    expect(await isRight(at('/index.html'), page('/assets/viejo.js'), version)).toBe(false)
  })

  it('reconoce las copias que ya no abren la app, y solo esas', async () => {
    const copies: Record<string, Record<string, () => Response>> = {
      'workbox-precache-v2-bien': { '/index.html?__WB_REVISION__=1': () => page('/assets/a.js'), '/assets/a.js': code, '/assets/otro.js': code },
      'workbox-precache-v2-pagina': { '/index.html': () => page('/assets/a.js'), '/assets/a.js': () => page() },
      'workbox-precache-v2-falta': { '/index.html': () => page('/assets/a.js') },
      'greenbook-precache-v2-a-medias': { '/index.html': () => page('/assets/a.js') },
      portadas: { '/portada': () => page() },
    }
    vi.stubGlobal('caches', {
      keys: async () => Object.keys(copies),
      open: async (name: string) => ({
        keys: async () => Object.keys(copies[name]).map((path) => new Request(at(path))),
        match: async (request: Request) => copies[name][request.url.replace(at(''), '')]?.(),
      }),
    })
    expect(await brokenCopies('greenbook-precache-v2-a-medias')).toEqual(['workbox-precache-v2-pagina', 'workbox-precache-v2-falta'])
  })
})

describe('hablar con el servidor', () => {
  const send = vi.fn<typeof fetch>(async () => new Response('[]'))
  const ask = guardedFetch('clave-publica', send)
  const as = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } })
  beforeEach(() => void send.mockClear())

  it('sin sesión no se pide ni se manda nada: una respuesta vacía vaciaría el móvil', async () => {
    await expect(ask(at('/rest/v1/rpc/slips_for_me'), as('clave-publica'))).rejects.toThrow('Sin sesión')
    await expect(ask(at('/rest/v1/books'), {})).rejects.toThrow('Sin sesión')
    await expect(ask(at('/functions/v1/avisar'), as('clave-publica'))).rejects.toThrow('Sin sesión')
    expect(send).not.toHaveBeenCalled()
  })

  it('con sesión sí, y para entrar no hace falta', async () => {
    await ask(at('/rest/v1/books'), as('la-de-laura'))
    await ask(at('/auth/v1/token'), as('clave-publica'))
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('lo que no contesta se deja, y también lo que se cancela', async () => {
    vi.useFakeTimers()
    send.mockImplementation((_, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('cortada')))))
    const slow = expect(ask(at('/rest/v1/books'), as('la-de-laura'))).rejects.toThrow('cortada')
    await vi.advanceTimersByTimeAsync(30_000)
    await slow
    const mine = new AbortController()
    const cancelled = expect(ask(at('/rest/v1/books'), { ...as('la-de-laura'), signal: mine.signal })).rejects.toThrow('cortada')
    mine.abort()
    await cancelled
  })

  it('el móvil sabe de quién es la sesión aunque haya que renovarla', () => {
    const key = sessionKey('https://abcd.supabase.co')
    expect(key).toBe('sb-abcd-auth-token')
    const kept: Record<string, string> = { bien: JSON.stringify({ user: { id: 'laura' }, expires_at: 1 }), rota: '{', sin: '{"user":null}' }
    vi.stubGlobal('localStorage', { getItem: (name: string) => kept[name] ?? null })
    expect(['bien', 'rota', 'sin', 'nada'].map(keptUser)).toEqual(['laura', null, null, null])
  })
})
