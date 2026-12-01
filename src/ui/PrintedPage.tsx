import { memo } from 'react'
import { hash } from '@/lib/shelf'

function lines(seed: string, count: number): string {
  let indent = hash(seed) % 5 < 2
  let path = ''
  for (let i = 0; i < count; i++) {
    const n = hash(`${seed}·${i}`)
    const last = n % 6 === 0
    path += `M${indent ? 8 : 0} ${4 + i * 8}H${last ? 25 + ((n >>> 8) % 50) : 100}`
    indent = last
  }
  return path
}

/** The shape of a printed page, with no words: the same every time it is seen. */
export const PrintedPage = memo(function PrintedPage({ seed, count }: { seed: string; count: number }) {
  return (
    <svg className="printed-page" viewBox={`0 0 100 ${count * 8}`} preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d={lines(seed, count)} />
    </svg>
  )
})
