import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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

/** Where each part that scrolls by itself had got to. */
const tops = new Map<string, number>()

/** For a part of the screen that scrolls by itself: on coming back, it is where it was. */
export function useKeptScroll(name: string) {
  const { key } = useLocation()
  const id = `${name} ${key}`
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = tops.get(id) ?? 0
  }, [id])
  return { ref, onScroll: () => void tops.set(id, ref.current?.scrollTop ?? 0) }
}
