import { useSyncExternalStore } from 'react'

/** A choice about how something is looked at, remembered on this phone. The first option is the one to begin with. */
export function remembered<T extends string>(key: string, options: readonly [T, ...T[]]) {
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  // Without storage it is at least kept while the app is open.
  let chosen: T | null = null
  const read = (): T => {
    if (chosen) return chosen
    try {
      const kept = localStorage.getItem(key)
      return options.find((option) => option === kept) ?? options[0]
    } catch {
      return options[0]
    }
  }
  const set = (choice: T) => {
    chosen = choice
    try {
      localStorage.setItem(key, choice)
    } catch {
      // It just won't be there next time.
    }
    listeners.forEach((listener) => listener())
  }
  const useChoice = (): T => useSyncExternalStore(subscribe, read, () => options[0])
  return [useChoice, set] as const
}
