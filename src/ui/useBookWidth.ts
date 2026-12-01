import { useSyncExternalStore } from 'react'

const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}

/**
 * How wide an open book can be: as much as fits between what is above and below it (`taken`, in px), and never
 * too small to read, even if the screen has to scroll.
 */
export function useBookWidth(taken: number): number {
  return useSyncExternalStore(onResize, () => Math.round(Math.max(230, Math.min(window.innerWidth * 0.82, 370, (window.innerHeight - taken) / 1.5))))
}
