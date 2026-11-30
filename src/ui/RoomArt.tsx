/** A quiet still life under the books, drawn in the same ink as the room. */
export function ReadingStillLife() {
  return (
    <div className="reading-still-life" aria-hidden>
      <svg viewBox="0 0 280 120" fill="none">
        <ellipse cx="144" cy="103" rx="101" ry="7" fill="currentColor" opacity=".045" />
        <path d="m56 77 118-5 15 12-117 5Z" fill="var(--you)" fillOpacity=".19" />
        <path d="m59 91 127-5 14 11-127 5Z" fill="var(--me)" fillOpacity=".18" />
        <g stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
          <path d="m56 77 118-5 15 12-117 5Z M56 77v10l16 12 117-5V84M72 89v10m3-5 109-5m-125 2 14 11 127-5V87m-125 10 110-5" />
          <path d="m89 78 53-2m-49 5 38-1" opacity=".5" />
          <path d="M203 66h31l-3 24c-6 7-19 7-25 0Zm31 4c17-4 15 16-2 14M198 95c11 7 31 8 42 0" />
          <path className="reading-steam" d="M215 55c-10-10 9-12 0-23m10 24c-6-7 6-11 1-17" opacity=".4" />
          <path
            d="M43 96c-5-21-5-39 2-57m-3 38C26 77 24 66 25 59c11 2 16 10 17 18Zm0-13c13-2 18-12 18-19-10 3-16 9-18 19Zm2-20c-10-1-15-9-15-16 11 2 15 8 15 16Z"
            opacity=".7"
          />
        </g>
        <path d="m131 88 9-.5v18l-4-3-5 3Z" fill="var(--me)" />
      </svg>
      <p>Solo una página más…</p>
    </div>
  )
}
