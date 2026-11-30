import { chance } from './data'

export type Flower = 'amapola' | 'violeta' | 'helecho'
export type Thing =
  | { kind: 'foto'; src?: string; text: string }
  | { kind: 'entrada'; text: string }
  | { kind: 'flor'; flower: Flower; text: string }
  | { kind: 'dibujo'; src?: string; text: string }

/** A pressed flower: thin, a little transparent, and browned at the edges, as they come out of a book. */
export function Pressed({ flower, size = 170 }: { flower: Flower; size?: number }) {
  const next = chance(flower.length * 31)
  return (
    <svg viewBox="0 0 120 170" width={size * 0.706} height={size} fill="none" aria-hidden className="gb-pressed">
      {flower === 'helecho' ? (
        <g>
          <path d="M60 166C57 128 59 72 68 10" stroke="#5f6b3d" strokeWidth="1.6" strokeLinecap="round" />
          {Array.from({ length: 17 }, (_, i) => {
            const t = i / 16
            const y = 146 - t * 132
            const x = 59 + t * t * 8
            const length = 43 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) + 4
            return [-1, 1].map((side) => (
              <g key={`${i}${side}`} transform={`translate(${x} ${y}) rotate(${side * (62 - t * 22) + next() * 6}) `}>
                <path d={`M0 0Q${-4.6} ${-length * 0.45} 0 ${-length}Q4.6 ${-length * 0.45} 0 0Z`} fill={i % 3 ? '#77834b' : '#8b8d50'} fillOpacity=".82" />
                <path d={`M0 0V${-length * 0.88}`} stroke="#545f35" strokeWidth=".45" />
              </g>
            ))
          })}
        </g>
      ) : (
        <g>
          <path d={flower === 'amapola' ? 'M61 60C66 96 52 124 58 166' : 'M60 52C54 88 68 124 62 166'} stroke="#66713f" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M60 128C42 124 31 111 29 96C46 98 58 110 60 128Z" fill="#7d8850" fillOpacity=".8" />
          <path d="M59 127Q45 115 31 98" stroke="#59643a" strokeWidth=".6" />
          <path d="M60 140C76 137 87 126 91 113C75 114 63 124 60 140Z" fill="#87894d" fillOpacity=".75" />
          <path d="M61 139Q76 128 89 115" stroke="#59643a" strokeWidth=".6" />
          {flower === 'amapola' ? (
            <g transform="translate(61 48)">
              {[-70, 78, 178, 4].map((angle, i) => (
                <g key={angle} transform={`rotate(${angle}) scale(${0.94 + next() * 0.12})`}>
                  <path d="M0 3C-25 -4 -35 -27 -21 -39Q-10 -45 -2 -39Q9 -46 22 -37C34 -25 25 -4 0 3Z" fill={['#b5432f', '#c4533a', '#aa3b2c', '#bd4b35'][i]} fillOpacity=".8" stroke="#7f2c22" strokeOpacity=".45" strokeWidth=".6" />
                  <path d="M0 0Q-8 -18 -15 -33M0 0Q-2 -20 -4 -36M0 0Q5 -18 9 -37M0 0Q10 -16 19 -31" stroke="#7a2a20" strokeWidth=".4" opacity=".65" />
                </g>
              ))}
              <circle r="6.5" fill="#39321f" />
              {Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 -6V-11" stroke="#39321f" strokeWidth=".9" strokeLinecap="round" transform={`rotate(${i * 22.5})`} />)}
            </g>
          ) : (
            <g transform="translate(60 46)">
              {[-38, 38, -104, 104, 180].map((angle, i) => (
                <g key={angle} transform={`rotate(${angle})`}>
                  <path d={i === 4 ? 'M0 2C-16 -4 -21 -25 -9 -34Q0 -39 9 -34C21 -25 16 -4 0 2Z' : 'M0 2C-14 -6 -17 -25 -7 -34Q0 -38 7 -34C17 -25 14 -6 0 2Z'} fill={i < 2 ? '#6c5590' : '#8169a5'} fillOpacity=".82" stroke="#473766" strokeOpacity=".5" strokeWidth=".6" />
                  <path d="M0 0Q-4 -14 -5 -27M0 0V-29M0 0Q4 -14 5 -27" stroke="#402f60" strokeWidth=".45" opacity=".7" />
                </g>
              ))}
              <path d="M-3 -1Q0 6 3 -1Q0 -5 -3 -1Z" fill="#d9a441" />
            </g>
          )}
        </g>
      )}
    </svg>
  )
}

/** Stands in for a real photo until one is chosen. */
function SamplePhoto() {
  return (
    <svg viewBox="0 0 160 150" aria-hidden className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="gb-dusk" x2="0" y2="1">
          <stop stopColor="#667f8d" /><stop offset=".55" stopColor="#dfa777" /><stop offset="1" stopColor="#f0cf92" />
        </linearGradient>
        <linearGradient id="gb-sea" x2="0" y2="1"><stop stopColor="#8f9a8c" /><stop offset="1" stopColor="#3e6067" /></linearGradient>
      </defs>
      <rect width="160" height="82" fill="url(#gb-dusk)" />
      <circle cx="106" cy="74" r="13" fill="#fbe7b0" />
      <rect y="80" width="160" height="46" fill="url(#gb-sea)" />
      <path d="M96 84h22M91 90h30M98 96h17M94 103h25M101 110h12" stroke="#f8dda2" strokeWidth="1.6" strokeLinecap="round" opacity=".75" />
      <path d="M0 121Q40 110 88 122T160 117V150H0Z" fill="#bd9d71" />
      <path d="M0 121Q40 110 88 122T160 117" stroke="#f1e8d1" strokeWidth="2" fill="none" opacity=".8" />
      <path d="M35 143l4-19 18-3 5 20Z" fill="#8fae93" /><path d="M45 141l4-18 18-2 2 20Z" fill="#e0ad55" />
    </svg>
  )
}

/** One thing left between pages, at its own scale. */
export function Keepsake({ thing, scale = 1 }: { thing: Thing; scale?: number }) {
  const zoom = { zoom: scale }
  if (thing.kind === 'foto')
    return (
      <div className="gb-polaroid" style={zoom}>
        <div className="gb-polaroid-photo">{thing.src ? <img src={thing.src} alt="Tu foto" /> : <SamplePhoto />}</div>
        <p className="hand">{thing.text}</p>
      </div>
    )
  if (thing.kind === 'entrada')
    return (
      <div className="gb-ticket" style={zoom}>
        <div>
          <small>Cine de verano</small>
          <strong>Sesión de las 22:00</strong>
          <span>14 de agosto · Fila 7 · 11 y 12</span>
          <p className="hand">{thing.text}</p>
        </div>
        <i aria-hidden>N.º 0417</i>
      </div>
    )
  if (thing.kind === 'dibujo')
    return (
      <div className="gb-drawing" style={zoom}>
        {thing.src ? <img src={thing.src} alt="Tu dibujo" /> : (
          <svg viewBox="0 0 160 120" fill="none" stroke="#3c4a3e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M34 95c-6-22 1-40 22-43 10-2 20-1 29 1 17 3 25 18 22 42M57 52l-2-17 13 10c6-1 12-1 18 1l12-11 1 19M107 92c19 3 27-13 19-27-4-7-12-4-10 3M63 60v4M85 60v4M72 69q3 3 6 0M50 67l-15-3M50 71l-15 3M98 67l15-3M98 71l14 3M30 96h98" />
          </svg>
        )}
        <p className="hand">{thing.text}</p>
      </div>
    )
  return (
    <div className="gb-flower" style={zoom}>
      <Pressed flower={thing.flower} />
      <p className="hand">{thing.text}</p>
    </div>
  )
}
