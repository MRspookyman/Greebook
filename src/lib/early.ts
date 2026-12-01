import { useMemo, useSyncExternalStore } from 'react'

/** What has been looked at before reaching its page, on this phone (see `reread.ts`). */
const KEY = 'gb.releer.antes'
const listeners = new Set<() => void>()
// Without storage it is at least kept while the app is open.
let here = '[]'

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? here
  } catch {
    return here
  }
}

const parse = (stored: string): string[] => {
  try {
    return JSON.parse(stored) as string[]
  } catch {
    return []
  }
}

export function lookEarly(key: string) {
  here = JSON.stringify([...new Set([...parse(read()), key])].slice(-500))
  try {
    localStorage.setItem(KEY, here)
  } catch {
    // It just closes again the next time.
  }
  listeners.forEach((listener) => listener())
}

export function useEarly(): ReadonlySet<string> {
  const stored = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read,
    () => '[]',
  )
  return useMemo(() => new Set(parse(stored)), [stored])
}
