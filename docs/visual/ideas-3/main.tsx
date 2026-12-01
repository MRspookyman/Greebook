import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource/caveat/latin-500.css'
import '../../../src/styles/theme.css'
import '../../../src/styles/room.css'
import '../../../src/styles/library.css'
import '../../../src/styles/alive.css'
import '../ideas/mockup.css'
import '../ideas-2/mockup.css'
import './mockup.css'
import { ADA, EndScreen, LEFT_AT, NotesScreen, recallShown, RecallScreen, START, type Demo, type ScreenProps } from './screens'

interface Choice {
  id: string
  ask: string
  /** The first one is what I would do, unless it is only a matter of taste. */
  options: Array<[value: string, label: string]>
  taste?: boolean
  why: string
}
interface Idea {
  id: string
  name: string
  short: string
  what: string
  Screen: ComponentType<ScreenProps>
  tryIt: (demo: Demo, set: (changes: Partial<Demo>) => void, pick: Record<string, string>) => ReactNode
  choices: Choice[]
  /** What each choice needs to be seen. */
  show: Record<string, Partial<Demo>>
}

function Buttons<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (value: T) => void }) {
  return (
    <div className="rv-control" role="group" aria-label={label}>
      <span>{label}</span>
      <div>{options.map(([v, text]) => <button key={v} type="button" className="chip" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div>
    </div>
  )
}

const IDEAS: Idea[] = [
  {
    id: 'pagina', name: 'El libro se abre casi por donde vas', short: 'Tu página', Screen: EndScreen,
    what: 'Al apagar la vela, el libro aparece abierto por donde calcula que vas, según tu ritmo y el rato que has leído. Pasas las hojas hasta tu página. El cálculo no se guarda hasta que tú lo confirmas.',
    tryIt: (demo, set) => (
      <>
        <label className="rv-range"><span>Has leído: {demo.minutes} min</span><input id="rato" type="range" min="5" max="120" step="5" value={demo.minutes} onChange={(e) => set({ minutes: Number(e.currentTarget.value), saved: false })} /></label>
        <Buttons label="Cómo cuentas este libro" value={demo.unit} options={[['paginas', 'En papel'], ['kindle', 'En Kindle']]} onPick={(unit) => set({ unit, position: null, saved: false })} />
        <Buttons label="Veladas con este libro" value={demo.known ? 'varias' : 'primera'} options={[['varias', 'Ya llevas varias'], ['primera', 'Es de las primeras']]} onPick={(v) => set({ known: v === 'varias', position: null, saved: false })} />
        <button type="button" className="btn btn-soft self-start" onClick={() => set({ position: null, saved: false })}>Empezar de nuevo</button>
        <p>Arrastra despacio para pasar las hojas de una en una, o rápido para pasar muchas. Después, toca la página izquierda o la derecha. Si cambias los minutos antes de mover el libro, se vuelve a calcular. Esta pantalla siempre se ve de noche.</p>
      </>
    ),
    choices: [
      { id: 'gesto', ask: '¿Cómo buscas tu página?', options: [['hojas', 'Pasando hojas'], ['canto', 'Deslizando por el canto']], why: 'Como el libro se abre cerca de tu página, suelen bastar unas pocas hojas. El canto sirve para ir lejos, pero es menos preciso. Siempre puedes escribir el número.' },
      { id: 'abre', ask: '¿Por dónde se abre?', options: [['calculo', 'Por donde calcula que vas'], ['ultima', 'Por donde lo dejaste']], why: 'Lo normal es acabar a pocas hojas. Si aún no conoce tu ritmo, se abre por donde lo dejaste.' },
      { id: 'cinta', ask: '¿Se marca dónde lo dejaste?', options: [['si', 'Con una cinta'], ['no', 'Sin marca']], why: 'La cinta se queda en la última página que guardaste y, si estás en otra, asoma por debajo del libro. En el Kindle no hay cinta.' },
    ],
    show: { gesto: { saved: false }, abre: { saved: false, position: null, known: true }, cinta: { saved: false, unit: 'paginas' } },
  },
  {
    id: 'hojear', name: 'Hojear lo que dejasteis', short: 'Hojear', Screen: NotesScreen,
    what: 'Abres un libro y pasas solo por las páginas donde dejasteis algo, con las notas y los objetos juntos. Si hay algo tuyo por descubrir, también enciende el punto de «Notas».',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Ir a" value={demo.open ? 'libro' : (demo.view ?? '')} options={[['libros', 'Los libros'], ['lista', 'La lista'], ['libro', 'Un libro abierto']]} onPick={(v) => set(v === 'libro' ? { open: 'maqueta-rayuela-7', stop: 2, whose: 'todas' } : { open: null, view: v as 'libros' | 'lista' })} />
        <button type="button" className="btn btn-soft self-start" onClick={() => set({ seen: [], loved: {}, whose: 'todas', stop: 0 })}>Empezar de nuevo</button>
        <p>Abre «Rayuela» y pasa las páginas con el dedo. También puedes tocar la línea de abajo o usar las flechas. En la 75 asoma algo y en la 96 hay una nota larga por abrir: cuando descubres las dos, se apaga el punto. En la app, las cosas se sacarían tirando de ellas, como ahora, y podrías seguir cambiando las tuyas.</p>
      </>
    ),
    choices: [
      { id: 'entrada', ask: '¿Qué ves al entrar en «Notas»?', options: [['libros', 'Los libros, con lo que asoma'], ['lista', 'La lista, con un botón para hojear']], why: 'Con los libros, de un vistazo ves dónde hay algo. Los papelitos llevan el color de quien los dejó y los que te faltan por descubrir asoman más. Siempre puedes pasar de una vista a otra.' },
      { id: 'escondido', ask: '¿Qué pasa con lo que sigue escondido?', options: [['cerrado', 'Su página sale, pero cerrada'], ['nada', 'No sale hasta que llegas']], why: 'Ahora también ves que hay algo esperándote y en qué página, pero no qué es. Para verlo, abre «Rayuela» por la 310.' },
      { id: 'pagina', ask: '¿Cómo son las páginas?', taste: true, options: [['impresa', 'Con renglones de fondo'], ['blanca', 'En blanco']], why: 'Los renglones son un dibujo, no el texto del libro. En blanco, lo que dejasteis destaca más.' },
    ],
    show: { entrada: { open: null, view: null }, escondido: { open: 'maqueta-rayuela-7', stop: 8, whose: 'todas' }, pagina: { open: 'maqueta-rayuela-7', stop: 2, whose: 'todas' } },
  },
  {
    id: 'iba', name: '¿Por dónde iba?', short: '¿Por dónde iba?', Screen: RecallScreen,
    what: 'Si llevas tiempo sin leer un libro, un papelito te recuerda cuándo lo leíste, dónde y hasta qué página. También enseña tu última nota de lo que ya has leído. Se quita con un toque.',
    tryIt: (demo, set, pick) => (
      <>
        <Buttons label="Momento" value={demo.lit ? 'encendida' : 'antes'} options={[['antes', 'Antes de encender'], ['encendida', 'Vela encendida']]} onPick={(v) => set({ lit: v === 'encendida', putAway: false })} />
        <label className="rv-range"><span>{demo.days === 1 ? 'Un día' : `${demo.days} días`} sin leerlo</span><input id="dias" type="range" min="1" max="40" value={demo.days} onChange={(e) => set({ days: Number(e.currentTarget.value), putAway: false })} /></label>
        <Buttons label="¿Tienes alguna nota en lo que ya has leído?" value={demo.hasNote ? 'si' : 'no'} options={[['si', 'Sí'], ['no', 'No']]} onPick={(v) => set({ hasNote: v === 'si', putAway: false })} />
        <Buttons label="¿Dijiste dónde leías?" value={demo.hasPlace ? 'si' : 'no'} options={[['si', 'Sí'], ['no', 'No']]} onPick={(v) => set({ hasPlace: v === 'si', putAway: false })} />
        <p role="status">{!recallShown(demo, pick) ? 'Con tan pocos días, no aparece.' : demo.putAway ? 'Lo has quitado. Cambia algo arriba para verlo otra vez.' : `Toca el papelito para quitarlo. En este ejemplo, vas por la ${LEFT_AT}. La pantalla con la vela encendida siempre se ve de noche.`}</p>
      </>
    ),
    choices: [
      { id: 'donde', ask: '¿Cuándo aparece?', options: [['encender', 'Al encender la vela'], ['antes', 'Antes de encenderla']], why: 'Al encenderla es cuando vas a abrir el libro. Antes, ocuparía sitio en la pantalla de las velas.' },
      { id: 'cuando', ask: '¿A partir de cuánto tiempo sin leerlo?', options: [['semana', 'Una semana'], ['tres', 'Tres días'], ['siempre', 'Un día']], why: 'Si lo leíste hace poco, seguramente te acuerdas. Mueve los días para ver cuándo aparece.' },
      { id: 'ensena', ask: '¿Qué enseña?', options: [['nota', 'La página y tu última nota'], ['ambas', `También la última nota de ${ADA}`], ['pagina', 'Solo la página']], why: 'Con tu propia nota recuerdas en qué pensabas. Nunca enseña notas que no hayas leído ni de páginas a las que no hayas llegado. Si no hay notas, sale solo la página.' },
    ],
    show: { donde: { days: 12, putAway: false }, cuando: { putAway: false }, ensena: { days: 12, hasNote: true, putAway: false } },
  },
]

const VERDICTS: Array<[string, string]> = [['si', 'Me gusta'], ['cambiar', 'Cambiaría algo'], ['no', 'No la quiero']]

interface Review {
  picks: Record<string, Record<string, string>>
  verdicts: Record<string, string>
  notes: Record<string, string>
}
const KEY = 'gb.maquetas.3'

function load(): Review {
  const review: Review = { picks: Object.fromEntries(IDEAS.map((idea) => [idea.id, Object.fromEntries(idea.choices.map((c) => [c.id, c.options[0][0]]))])), verdicts: {}, notes: {} }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Review | null
    if (saved) {
      for (const idea of IDEAS) Object.assign(review.picks[idea.id], saved.picks?.[idea.id])
      review.verdicts = saved.verdicts ?? {}
      review.notes = saved.notes ?? {}
    }
  } catch {
    // Without storage it starts from what I would do.
  }
  return review
}

const summary = (review: Review) =>
  IDEAS.map((idea) => {
    const verdict = review.verdicts[idea.id]
    const note = review.notes[idea.id]?.trim()
    return [
      `${idea.name}: ${VERDICTS.find(([v]) => v === verdict)?.[1] ?? 'Sin decidir'}`,
      ...(verdict === 'no' ? [] : idea.choices.map((c) => `- ${c.ask} ${c.options.find(([v]) => v === review.picks[idea.id][c.id])?.[1]}`)),
      ...(note ? [`- Comentario: ${note}`] : []),
    ].join('\n')
  }).join('\n\n')

const fromHash = () => Math.max(0, IDEAS.findIndex((idea) => `#${idea.id}` === location.hash))

function App() {
  const [at, setAt] = useState(fromHash)
  const [night, setNight] = useState(() => document.documentElement.classList.contains('noche'))
  const [demo, setDemo] = useState<Demo>(START)
  const [review, setReview] = useState(load)
  const [copied, setCopied] = useState<'' | 'si' | 'mano'>('')
  const text = useRef<HTMLTextAreaElement>(null)
  const idea = IDEAS[at]
  const pick = review.picks[idea.id]
  const set = (changes: Partial<Demo>) => setDemo((now) => ({ ...now, ...changes }))

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(review)) } catch { /* Only the draft is lost. */ } }, [review])
  useEffect(() => {
    const onHash = () => { if (location.hash) { setAt(fromHash()); setCopied('') } }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const light = (dark: boolean) => { setNight(dark); applyNight(dark) }
  const put = (key: 'verdicts' | 'notes', value: string) => { setCopied(''); setReview((now) => ({ ...now, [key]: { ...now[key], [idea.id]: value } })) }
  const choose = (choice: string, value: string) => {
    setCopied('')
    setReview((now) => ({ ...now, picks: { ...now.picks, [idea.id]: { ...now.picks[idea.id], [choice]: value } } }))
    // Go where the change can be seen.
    set({ ...idea.show[choice], ...(choice === 'donde' ? { lit: value === 'encender' } : {}) })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary(review))
      setCopied('si')
    } catch {
      text.current?.select()
      setCopied('mano')
    }
  }

  return (
    <div className="rv">
      <header className="rv-head">
        <div>
          <h1>Tres mejoras para lo que ya tenéis</h1>
          <p>Pruébalas en el móvil, elige cómo las quieres y copia tus decisiones al final. Nada de esto está todavía en la app. Los nombres y los datos son inventados.</p>
        </div>
        <div className="rv-light" role="group" aria-label="Luz">
          <button type="button" className="chip" aria-pressed={!night} onClick={() => light(false)}>Día</button>
          <button type="button" className="chip" aria-pressed={night} onClick={() => light(true)}>Noche</button>
        </div>
      </header>
      <nav className="rv-tabs" aria-label="Ideas">
        {IDEAS.map((item, i) => (
          <a key={item.id} href={`#${item.id}`} aria-current={i === at ? 'page' : undefined}>
            {item.short}{review.verdicts[item.id] && <><span className="sr-only">, decidida</span><i aria-hidden /></>}
          </a>
        ))}
      </nav>
      <main className="rv-main">
        <div className="rv-phone"><idea.Screen key={idea.id} demo={demo} set={set} pick={pick} /></div>
        <div className="rv-panel">
          <section><h2>{idea.name}</h2><p className="rv-what">{idea.what}</p></section>
          <section className="rv-try" aria-label="Probar">{idea.tryIt(demo, set, pick)}</section>
          <section className="rv-choices" aria-label="Decidir">
            {idea.choices.map((choice) => (
              <fieldset key={choice.id}>
                <legend>{choice.ask}</legend>
                <div>
                  {choice.options.map(([value, label], i) => (
                    <label key={value}>
                      <input id={`${idea.id}-${choice.id}-${value}`} type="radio" name={`${idea.id}-${choice.id}`} checked={pick[choice.id] === value} onChange={() => choose(choice.id, value)} />
                      <span>{label}{i === 0 && !choice.taste && <small> recomendada</small>}</span>
                    </label>
                  ))}
                </div>
                <p>{choice.why}</p>
              </fieldset>
            ))}
          </section>
          <section className="rv-verdict">
            <Buttons label="¿Qué te parece?" value={review.verdicts[idea.id] ?? ''} options={VERDICTS} onPick={(v) => put('verdicts', v)} />
            <label><span className="label">¿Cambiarías algo?</span><textarea id={`nota-${idea.id}`} className="field" rows={2} value={review.notes[idea.id] ?? ''} onChange={(event) => put('notes', event.currentTarget.value)} /></label>
            {at < IDEAS.length - 1 && <a className="btn btn-soft" href={`#${IDEAS[at + 1].id}`}>Siguiente: {IDEAS[at + 1].name}</a>}
          </section>
        </div>
      </main>
      <section className="rv-summary">
        <div><h2>Tus decisiones</h2><p>Copia este texto y pégalo en nuestra conversación. Se guarda solo en este navegador.</p></div>
        <textarea ref={text} id="resumen" className="field" readOnly rows={9} aria-label="Resumen de tus decisiones" value={summary(review)} />
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>Copiar mis decisiones</button>
        <p role="status">{copied === 'si' ? 'Copiado.' : copied === 'mano' ? 'No se ha podido copiar solo. El texto está seleccionado: cópialo a mano.' : ''}</p>
      </section>
    </div>
  )
}

// The app's window asks the system whether it is night. Here «Día» and «Noche» answer instead.
const root = document.documentElement
const system = window.matchMedia.bind(window)
const listening = new Set<() => void>()
const asksForNight = /prefers-color-scheme:\s*dark/
const theme = root.getAttribute('data-theme')
root.classList.toggle('noche', theme ? theme === 'dark' : system('(prefers-color-scheme: dark)').matches)
window.matchMedia = (query: string) =>
  asksForNight.test(query)
    ? ({
        get matches() { return root.classList.contains('noche') },
        media: query,
        addEventListener: (_: string, listener: () => void) => void listening.add(listener),
        removeEventListener: (_: string, listener: () => void) => void listening.delete(listener),
      } as unknown as MediaQueryList)
    : system(query)
function applyNight(dark: boolean) {
  root.classList.toggle('noche', dark)
  listening.forEach((listener) => listener())
}

createRoot(document.getElementById('root')!).render(<App />)
