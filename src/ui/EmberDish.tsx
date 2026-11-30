import { useId } from 'react'

/** A few embers on a brass dish, left by the other for tonight. */
export function EmberDish({ size = 58 }: { size?: number }) {
  const id = useId()
  return (
    <svg viewBox="0 0 60 44" width={size} height={size * 0.733} fill="none" aria-hidden className="overflow-visible">
      <defs>
        <radialGradient id={id}>
          <stop stopColor="#ffb04d" stopOpacity=".75" />
          <stop offset="1" stopColor="#f07a2c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="ember-rest" cx="30" cy="24" rx="30" ry="20" fill={`url(#${id})`} />
      <path d="M10 32C12 42 48 42 50 32Z" fill="var(--brass)" />
      <ellipse cx="30" cy="32" rx="20" ry="4.6" fill="color-mix(in srgb, var(--brass), #46371e 45%)" />
      <path d="M19 31Q18 24 25 24T31 31ZM29 32Q29 23 36 24T42 31Z" fill="#4a2519" />
      <path d="M24 32Q24 20 31 20T37 31Z" fill="#b8431d" />
      <path className="ember-rest" d="M27 30Q27 23 31 23T34 30ZM21 30Q21 27 24 27M35 29Q36 26 39 27" fill="#ff9a3d" stroke="#ffc46b" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}
