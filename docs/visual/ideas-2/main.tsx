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
import './mockup.css'
import { FULL } from './drawings'
import { ADA, CandleScreen, CatScreen, clock, DrawerScreen, FogScreen, MeteorScreen, OPEN, RandomScreen, START, type Demo, type Phone, type ScreenProps } from './screens'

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
const PHONES: Array<[Phone, string]> = [['yo', 'El tuyo'], ['ada', `El de ${ADA}`]]

const IDEAS: Idea[] = [
  {
    id: 'vaho', name: 'Vaho en el cristal', short: 'Vaho', Screen: FogScreen,
    what: 'Cuando llueve o hace frío, la ventana se empaña. Escribes con el dedo y tu pareja lo encuentra en la suya. A las cuatro, cuando cambia la noche, ya no queda nada.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Móvil" value={demo.phone} options={PHONES} onPick={(phone) => set({ phone })} />
        <Buttons label="Fuera" value={demo.outside} options={[['lluvia', 'Llueve'], ['frio', 'Hace frío'], ['templado', 'Buen tiempo']]} onPick={(outside) => set({ outside })} />
        <label className="rv-range"><span>Hora: {clock(demo.hours)}</span><input id="hora" type="range" min="0" max="8" value={demo.hours} onChange={(e) => set({ hours: Number(e.currentTarget.value) })} /></label>
        <p>{ADA} ya ha dejado un corazón. Escribe algo y luego cambia de móvil. En este ejemplo, tú eres Leo.</p>
      </>
    ),
    choices: [
      { id: 'modo', ask: '¿Dónde se escribe?', options: [['cerca', 'Acercándote al cristal'], ['directo', 'En la ventana pequeña']], why: 'De cerca hay sitio para escribir y las velas no estorban. Desde ahí también se abre el cielo.' },
      { id: 'borrar', ask: '¿Cómo desaparece?', options: [['poco', 'Poco a poco'], ['golpe', 'De golpe, a las cuatro']], why: 'El vaho de verdad también vuelve a cerrarse. Mueve la hora para verlo.' },
      { id: 'cuando', ask: '¿Cuándo se empaña?', options: [['tiempo', 'Con lluvia o frío'], ['siempre', 'Todos los días']], why: 'Si no se puede siempre, apetece más. Hace falta haber elegido una ciudad. Si vuestro tiempo es distinto, lo escrito también empañaría el cristal de quien lo recibe.' },
    ],
    show: { modo: { outside: 'lluvia', near: true, hours: 0 }, borrar: { outside: 'lluvia', hours: 5 }, cuando: { outside: 'templado', near: false, hours: 0 } },
  },
  {
    id: 'gato', name: 'El gato de la habitación', short: 'Gato', Screen: CatScreen,
    what: 'Hay un solo gato para los dos. Se va con quien está leyendo y, si leéis los dos, duerme entre las velas. Cuando nadie lee, se queda donde estaba. No hay que cuidarlo ni se pone triste.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="¿Quién está leyendo?" value={demo.readers} options={[['yo', 'Tú'], ['ada', ADA], ['dos', 'Los dos'], ['nadie', 'Nadie']]} onPick={(readers) => set({ readers, ...(readers === 'yo' || readers === 'ada' ? { lastWith: readers } : {}) })} />
        <Buttons label="Móvil" value={demo.phone} options={PHONES} onPick={(phone) => set({ phone })} />
        <Buttons label="Postura" value={demo.pose} options={[['auto', 'Según el momento'], ['sentado', 'Sentado'], ['dormido', 'Dormido'], ['mirando', 'Mirando fuera']]} onPick={(pose) => set({ pose })} />
        <p>Tócalo para acariciarlo.</p>
      </>
    ),
    choices: [
      { id: 'pelo', ask: '¿Cómo es?', taste: true, options: [['negro', 'Negro'], ['naranja', 'Naranja'], ['gris', 'Gris']], why: 'Si tenéis gato o queréis otro pelaje, escríbelo abajo. También podéis darle un nombre.' },
      { id: 'hueco', ask: 'Cuando está con tu pareja, ¿qué ves?', options: [['cojin', 'Su cojín vacío'], ['nada', 'Solo la frase']], why: 'Con el cojín, sabes de un vistazo dónde está.' },
    ],
    show: { pelo: { readers: 'yo', phone: 'yo' }, hueco: { readers: 'ada', phone: 'yo', lastWith: 'ada' } },
  },
  {
    id: 'vela', name: 'La vela de los dos', short: 'Vela', Screen: CandleScreen,
    what: 'Cada rato con las dos velas encendidas añade una veta a la vela del año, con cera de los dos colores. Se enciende en vuestro aniversario y después se guarda con las de otros años.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Momento" value={demo.candle} options={[['juntos', 'Leyendo a la vez'], ['ano', 'La vela del año'], ['aniversario', 'Vuestro aniversario'], ['balda', 'Las de otros años']]} onPick={(candle) => set({ candle })} />
        <label className="rv-range"><span>Ratos a la vez este año: {demo.times}</span><input id="ratos" type="range" min="0" max={FULL} value={demo.times} onChange={(e) => set({ times: Number(e.currentTarget.value), ...(demo.candle === 'aniversario' ? { candle: 'ano' as const } : {}) })} /></label>
        <p>En la maqueta, la vela está completa con {FULL} ratos. En la app, las vetas serían más finas si coincidís más veces, para que quepa todo el año.</p>
      </>
    ),
    choices: [
      { id: 'mezcla', ask: '¿Cómo se juntan los colores?', options: [['vetas', 'En vetas'], ['trenza', 'En trenza']], why: 'En las vetas se distingue mejor cada rato. La trenza es más regular.' },
      { id: 'sitio', ask: '¿Dónde vive la vela del año?', options: [['estanteria', 'En la estantería'], ['entre', 'Entre vuestras velas']], why: 'Así queda sitio en la repisa para el gato y la lumbre. Mientras leéis a la vez, abajo solo se ve caer la cera.' },
      { id: 'tocar', ask: '¿Se puede tocar una veta?', options: [['si', 'Sí, y te dice qué noche fue'], ['no', 'No, solo se mira']], why: 'Cada veta se convierte en un recuerdo. En las noches antiguas, los minutos serían aproximados.' },
    ],
    show: { mezcla: { candle: 'ano' }, sitio: { candle: 'juntos' }, tocar: { candle: 'ano' } },
  },
  {
    id: 'fugaces', name: 'Estrellas fugaces de verdad', short: 'Fugaces', Screen: MeteorScreen,
    what: 'En las noches de las grandes lluvias de estrellas, también cruzan vuestra ventana. Si está nublado, no se ven. En la app saldrían solo después de anochecer.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Noche" value={demo.shower} options={[['geminidas', 'Gemínidas'], ['perseidas', 'Perseidas'], ['normal', 'Una cualquiera']]} onPick={(shower) => set({ shower })} />
        <Buttons label="Cielo" value={demo.cloudy ? 'nubes' : 'despejado'} options={[['despejado', 'Despejado'], ['nubes', 'Nublado']]} onPick={(v) => set({ cloudy: v === 'nubes' })} />
        <p>Mira la ventana unos segundos. Como más se parece a la app es con «Noche».</p>
      </>
    ),
    choices: [
      { id: 'cuantas', ask: '¿Cuántas caen?', options: [['pocas', 'Alguna, de vez en cuando'], ['muchas', 'Muchas']], why: 'Ver una por casualidad tiene más gracia. Aquí caen más a menudo que en la app para que no tengas que esperar.' },
      { id: 'decir', ask: '¿Se avisa en la pantalla?', options: [['si', 'Con una frase bajo las velas'], ['no', 'No, que sea una sorpresa']], why: 'Así también podéis salir a ver las de verdad. No se envía ningún aviso al móvil.' },
    ],
    show: { cuantas: { shower: 'geminidas', cloudy: false }, decir: { shower: 'geminidas', cloudy: false } },
  },
  {
    id: 'azar', name: 'Abrir por cualquier página', short: 'Al azar', Screen: RandomScreen,
    what: 'Un libro se abre al azar por una nota, un objeto o una noche. Solo sale lo que ya podías ver y habías descubierto, nunca algo que siga escondido.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Vista" value={demo.opened ? 'abierto' : 'cerrado'} options={[['cerrado', 'Antes de abrir'], ['abierto', 'Libro abierto']]} onPick={(v) => set({ opened: v === 'abierto' ? Math.max(1, demo.opened) : 0 })} />
        <p>Hay cinco recuerdos de ejemplo. Los botones que llevan al libro no hacen nada en la maqueta.</p>
      </>
    ),
    choices: [
      { id: 'desde', ask: '¿Desde dónde se abre?', options: [['mesita', 'El libro dibujado en la mesita'], ['estanteria', 'Un botón en la estantería']], why: 'Da una función a un dibujo que ya está ahí, sin añadir otro botón.' },
      { id: 'veces', ask: '¿Cuántas veces se puede abrir?', options: [['todas', 'Las que quieras'], ['una', 'Una al día']], why: 'A veces apetece quedarse un rato mirando recuerdos.' },
    ],
    show: { desde: { opened: 0 }, veces: { opened: 1 } },
  },
  {
    id: 'cajon', name: 'El cajón de la mesita', short: 'Cajón', Screen: DrawerScreen,
    what: 'Dentro está todo lo que os habéis dejado entre páginas y ya habéis encontrado, de todos los libros. Al tocar algo, lo ves de cerca y puedes ir a su página.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Cajón" value={demo.drawer ? 'abierto' : 'cerrado'} options={[['cerrado', 'Cerrado'], ['abierto', 'Abierto']]} onPick={(v) => set({ drawer: v === 'abierto' ? OPEN : 0, picked: null })} />
        <p>Abre el cajón desde el móvil. Si las cosas están revueltas, también puedes moverlas con el dedo.</p>
      </>
    ),
    choices: [
      { id: 'abrir', ask: '¿Cómo se abre?', options: [['tirar', 'Tirando de él'], ['tocar', 'Con un toque']], why: 'Sigue el mismo gesto que sacar algo de un libro.' },
      { id: 'orden', ask: '¿Cómo están las cosas?', options: [['revueltas', 'Revueltas'], ['libro', 'Ordenadas por libro']], why: 'Parece un cajón de verdad. Cuando haya muchas, el cajón necesitaría varias capas o desplazarse para que se vean todas.' },
    ],
    show: { abrir: { drawer: 0, picked: null }, orden: { drawer: OPEN, picked: null } },
  },
]

const VERDICTS: Array<[string, string]> = [['si', 'Me gusta'], ['cambiar', 'Cambiaría algo'], ['no', 'No la quiero']]

interface Review {
  picks: Record<string, Record<string, string>>
  verdicts: Record<string, string>
  notes: Record<string, string>
}
const KEY = 'gb.maquetas.2'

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
    // Each idea starts from your own phone.
    const onHash = () => { if (location.hash) { setAt(fromHash()); setCopied(''); setDemo((now) => ({ ...now, phone: 'yo', near: false, picked: null })) } }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const light = (dark: boolean) => { setNight(dark); applyNight(dark) }
  const put = (key: 'verdicts' | 'notes', value: string) => { setCopied(''); setReview((now) => ({ ...now, [key]: { ...now[key], [idea.id]: value } })) }
  const choose = (choice: string, value: string) => {
    setCopied('')
    setReview((now) => ({ ...now, picks: { ...now.picks, [idea.id]: { ...now.picks[idea.id], [choice]: value } } }))
    // Go where the change can be seen.
    set(idea.show[choice] ?? {})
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
          <h1>Vaho, un gato y otras cuatro ideas</h1>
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
        <div className="rv-phone"><idea.Screen key={idea.id} night={night} demo={demo} set={set} pick={pick} /></div>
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
