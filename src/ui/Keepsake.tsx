import type { Flower, Thing } from '@/lib/types'

/** How each petal, leaf and frond varies from the next: fixed, so a flower is always the same one. */
const VARY = [0.3, 0.8, 0.1, 0.6, 0.95, 0.45, 0.2, 0.7, 0.55, 0.05, 0.85, 0.35]

/** A pressed flower: thin, a little transparent, and browned at the edges, as they come out of a book. */
export function Pressed({ flower, size = 170 }: { flower: Flower; size?: number }) {
  return (
    <svg viewBox="0 0 120 170" width={size * 0.706} height={size} fill="none" aria-hidden className="pressed-flower">
      {flower === 'helecho' ? (
        <g>
          <path d="M60 166C57 128 59 72 68 10" stroke="#5f6b3d" strokeWidth="1.6" strokeLinecap="round" />
          {Array.from({ length: 17 }, (_, i) => {
            const t = i / 16
            const length = 43 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) + 4
            return [-1, 1].map((side) => (
              <g key={`${i}${side}`} transform={`translate(${59 + t * t * 8} ${146 - t * 132}) rotate(${side * (62 - t * 22) + VARY[(i * 2 + side + 1) % 12] * 6})`}>
                <path d={`M0 0Q-4.6 ${-length * 0.45} 0 ${-length}Q4.6 ${-length * 0.45} 0 0Z`} fill={i % 3 ? '#77834b' : '#8b8d50'} fillOpacity=".82" />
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
                <g key={angle} transform={`rotate(${angle}) scale(${0.94 + VARY[i] * 0.12})`}>
                  <path d="M0 3C-25 -4 -35 -27 -21 -39Q-10 -45 -2 -39Q9 -46 22 -37C34 -25 25 -4 0 3Z" fill={['#b5432f', '#c4533a', '#aa3b2c', '#bd4b35'][i]} fillOpacity=".8" stroke="#7f2c22" strokeOpacity=".45" strokeWidth=".6" />
                  <path d="M0 0Q-8 -18 -15 -33M0 0Q-2 -20 -4 -36M0 0Q5 -18 9 -37M0 0Q10 -16 19 -31" stroke="#7a2a20" strokeWidth=".4" opacity=".65" />
                </g>
              ))}
              <circle r="6.5" fill="#39321f" />
              {Array.from({ length: 16 }, (_, i) => (
                <path key={i} d="M0 -6V-11" stroke="#39321f" strokeWidth=".9" strokeLinecap="round" transform={`rotate(${i * 22.5})`} />
              ))}
            </g>
          ) : (
            <g transform="translate(60 46)">
              {[-38, 38, -104, 104, 180].map((angle, i) => (
                <g key={angle} transform={`rotate(${angle})`}>
                  <path
                    d={i === 4 ? 'M0 2C-16 -4 -21 -25 -9 -34Q0 -39 9 -34C21 -25 16 -4 0 2Z' : 'M0 2C-14 -6 -17 -25 -7 -34Q0 -38 7 -34C17 -25 14 -6 0 2Z'}
                    fill={i < 2 ? '#6c5590' : '#8169a5'} fillOpacity=".82" stroke="#473766" strokeOpacity=".5" strokeWidth=".6"
                  />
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

interface Props {
  thing: Thing
  words: string
  /** Its picture, once this phone has it. */
  picture?: string | null
  scale?: number
}

/** One thing left between two pages. */
export function Keepsake({ thing, words, picture, scale = 1 }: Props) {
  const zoom = { zoom: scale }
  const said = words ? <span className="hand">{words}</span> : null
  // While its picture is still on the way, the paper is there, blank.
  const image = picture ? <img src={picture} alt="" draggable={false} /> : <span className="keepsake-coming">Está llegando…</span>
  if (thing.type === 'foto') {
    return (
      <span className="keepsake keepsake-photo" style={zoom}>
        <span className="keepsake-picture">{image}</span>
        {said}
      </span>
    )
  }
  if (thing.type === 'dibujo') {
    return (
      <span className="keepsake keepsake-drawing" style={zoom}>
        <span className="keepsake-picture">{image}</span>
        {said}
      </span>
    )
  }
  if (thing.type === 'entrada') {
    return (
      <span className="keepsake keepsake-ticket" style={zoom}>
        <span className="keepsake-ticket-text">
          <strong>{thing.title}</strong>
          {thing.detail && <span>{thing.detail}</span>}
          {said}
        </span>
        <i aria-hidden>Entrada</i>
      </span>
    )
  }
  return (
    <span className="keepsake keepsake-flower" style={zoom}>
      <Pressed flower={thing.flower} />
      {said}
    </span>
  )
}
