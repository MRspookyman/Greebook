import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

/** What each screen of the history had, while the app is open. */
const kept = new Map<string, unknown>()

/** State that is still the same on coming back to this screen; entering it anew begins from the start. */
export function useKept<T>(name: string, initial: T) {
  const { key } = useLocation()
  const id = `${name} ${key}`
  const [value, setValue] = useState<T>(() => (kept.has(id) ? (kept.get(id) as T) : initial))
  useEffect(() => {
    kept.set(id, value)
  }, [id, value])
  return [value, setValue] as const
}
