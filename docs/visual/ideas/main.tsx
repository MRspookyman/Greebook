import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource/caveat/latin-500.css'
import '../../../src/styles/theme.css'
import '../../../src/styles/room.css'
import '../../../src/styles/library.css'
import './mockup.css'
import { ADA } from './data'
import { EmberScreen, LastPageScreen, PagesScreen, ShelfScreen, SkyScreen, START, WEATHER, WindowScreen, type Demo, type ScreenProps } from './screens'
import type { Season, Weather } from './scene'

interface Choice {
  id: string
  ask: string
  /** The first one is what I would do. */
  options: Array<[value: string, label: string]>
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
}

function Buttons<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (value: T) => void }) {
  return (
    <div className="rv-control" role="group" aria-label={label}>
      <span>{label}</span>
      <div>{options.map(([v, text]) => <button key={v} type="button" className="chip" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div>
    </div>
  )
}

const SEASONS: Array<[Season, string]> = [['primavera', 'Primavera'], ['verano', 'Verano'], ['otono', 'Otoño'], ['invierno', 'Invierno']]
const WEATHERS = (Object.keys(WEATHER) as Weather[]).map((w): [Weather, string] => [w, WEATHER[w].name])

const IDEAS: Idea[] = [
  {
    id: 'paginas', name: 'Cosas entre páginas', short: 'Páginas', Screen: PagesScreen,
    what: 'Dejas una foto, una entrada, una flor o un dibujo en una página. Tu pareja lo encuentra al llegar. Lo que prepares en «Dejarlo» aparecerá después en «Encontrarlo».',
    tryIt: (demo, set) => (
      <Buttons label="Momento" value={demo.pages} options={[['encontrar', 'Encontrarlo'], ['dejar', 'Dejarlo'], ['libro', 'En el libro']]} onPick={(pages) => set({ pages, out: false })} />
    ),
    choices: [
      { id: 'tirar', ask: '¿Cómo sale del libro?', options: [['tirar', 'Tirando con el dedo'], ['tocar', 'Con un toque']], why: 'Tirar se parece más a sacarlo de un libro de verdad.' },
      { id: 'lugar', ask: '¿Dónde queda después?', options: [['collage', 'Collage aparte'], ['mezclado', 'Mezclado con las notas']], why: 'En el collage se ve de un vistazo todo lo que guarda el libro. Míralo en «En el libro».' },
    ],
  },
  {
    id: 'cielo', name: 'El cielo de vuestras noches', short: 'Cielo', Screen: SkyScreen,
    what: 'Cada noche que leéis los dos enciende una estrella. Si una noche leéis el mismo libro y lo termináis los dos, su estrella forma parte de una constelación. La luna muestra su fase real.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Esta noche" value={demo.tonight ? 'si' : 'no'} options={[['no', 'Solo lees tú'], ['si', `${ADA} también lee`]]} onPick={(v) => set({ tonight: v === 'si', skyOpen: false })} />
        <Buttons label="Vista" value={demo.skyOpen ? 'cielo' : 'velas'} options={[['velas', 'Las velas'], ['cielo', 'El cielo entero']]} onPick={(v) => set({ skyOpen: v === 'cielo' })} />
        <p>También puedes tocar la ventana. Dentro, toca cualquier estrella.</p>
      </>
    ),
    choices: [
      { id: 'orden', ask: '¿Cómo se colocan las estrellas?', options: [['libre', 'Cielo libre'], ['rueda', 'Rueda del año']], why: 'El cielo libre parece un cielo de verdad. En la rueda se ve mejor cuándo fue cada noche.' },
      { id: 'lineas', ask: '¿Cuándo se ven las constelaciones?', options: [['siempre', 'Siempre'], ['tocar', 'Al tocar una estrella suya']], why: 'Así reconocéis vuestros libros nada más entrar.' },
      { id: 'dia', ask: '¿Y en la ventana, de día?', options: [['grabadas', 'Estrellas grabadas en dorado'], ['noche', 'Solo se ven de noche']], why: 'Siguen el estilo de las estrellas que ya tiene la ventana. Compruébalo con el botón «Día».' },
    ],
  },
  {
    id: 'libros', name: 'Libros que envejecen', short: 'Libros', Screen: ShelfScreen,
    what: 'Las veladas y las relecturas van gastando los lomos. Las notas asoman por arriba, y quien da cinco estrellas deja una gota de su cera.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Comparar" value={demo.aged ? 'si' : 'no'} options={[['si', 'Con el tiempo'], ['no', 'Como ahora']]} onPick={(v) => set({ aged: v === 'si' })} />
        <label className="rv-range"><span>Veladas del libro de cerca: {demo.evenings}</span><input id="veladas" type="range" min="1" max="30" value={demo.evenings} onChange={(e) => set({ evenings: Number(e.currentTarget.value) })} /></label>
        <label className="rv-range"><span>Relecturas: {demo.rereads}</span><input id="relecturas" type="range" min="0" max="3" value={demo.rereads} onChange={(e) => set({ rereads: Number(e.currentTarget.value) })} /></label>
      </>
    ),
    choices: [
      { id: 'desgaste', ask: '¿Cuánto se gastan?', options: [['visible', 'Se nota'], ['sutil', 'Poco'], ['mucho', 'Muy vividos']], why: 'Se distingue en un móvil y el título sigue leyéndose bien.' },
      { id: 'cera', ask: '¿Cómo se marcan los cinco estrellas?', options: [['ambas', 'Gota y «5★»'], ['sola', 'Solo la gota'], ['sin', 'Solo «5★»']], why: 'La gota da calidez y el número sigue dejando clara la nota.' },
      { id: 'asoman', ask: '¿Asoman las notas?', options: [['si', 'Sí'], ['no', 'No']], why: 'Se ve qué libros comentasteis más.' },
    ],
  },
  {
    id: 'lumbre', name: 'Dejar la lumbre', short: 'Lumbre', Screen: EmberScreen,
    what: 'Al apagar tu vela, puedes dejarle una brasa a tu pareja. Si esa noche enciende la suya, prende con tu lumbre. Si no, la brasa desaparece a las cuatro de la mañana, cuando la app cambia de noche.',
    tryIt: (demo, set) => (
      <>
        <Buttons label="Momento" value={demo.ember} options={[['leyendo', 'Leyendo'], ['apagada', 'Al apagar'], ['dejada', 'Brasa dejada'], ['suya', `Móvil de ${ADA}`], ['prendida', 'Prendida']]} onPick={(ember) => set({ ember })} />
        <p>En el móvil de {ADA}, mantén pulsada su vela. En este ejemplo, tú eres Leo.</p>
      </>
    ),
    choices: [
      { id: 'gesto', ask: '¿Cómo se deja?', options: [['boton', 'Con un botón'], ['arrastrar', 'Arrastrando la brasa']], why: 'El botón se entiende a la primera y es fácil de usar con una mano. Arrastrar es más especial; pruébalo en «Al apagar».' },
      { id: 'aviso', ask: '¿Le llega un aviso?', options: [['no', 'No, lo descubre'], ['si', 'Sí, uno discreto']], why: 'Sin aviso es una sorpresa y no presiona para leer.' },
    ],
  },
  {
    id: 'ventana', name: 'Lo que se ve por la ventana', short: 'Ventana', Screen: WindowScreen,
    what: 'La ventana muestra el tiempo real. La estación cambia las ramas, y en invierno hay escarcha en el cristal. El tiempo de cada noche queda guardado en su estrella. En vuestro aniversario salen dos luciérnagas.',
    tryIt: (demo, set, pick) => (
      <>
        <Buttons label="Estación" value={demo.season} options={SEASONS} onPick={(season) => set({ season, skyOpen: false })} />
        {pick.quien !== 'suya' && <Buttons label="Tu tiempo" value={demo.weather} options={WEATHERS} onPick={(weather) => set({ weather, skyOpen: false })} />}
        {pick.quien !== 'mia' && <Buttons label={`El tiempo de ${ADA}`} value={demo.theirs} options={WEATHERS} onPick={(theirs) => set({ theirs, skyOpen: false })} />}
        <Buttons label="Vuestro aniversario" value={demo.anniversary ? 'si' : 'no'} options={[['no', 'Hoy no'], ['si', 'Es hoy']]} onPick={(v) => set({ anniversary: v === 'si', skyOpen: false })} />
        <p>En la maqueta, el tiempo se elige a mano. En la app se actualizaría según la ciudad elegida, sin usar el GPS.</p>
      </>
    ),
    choices: [
      { id: 'quien', ask: '¿De quién es el tiempo?', options: [['mia', 'El de mi ciudad'], ['suya', 'El de mi pareja'], ['mitad', 'Mitad y mitad']], why: 'Es lo más natural si estáis en la misma ciudad. Si vivís lejos, elegiría «Mitad y mitad»: cada vela tendría detrás su propio cielo.' },
      { id: 'texto', ask: '¿Dónde se leen el tiempo y los grados?', options: [['cielo', 'Al abrir el cielo'], ['linea', 'También bajo las velas']], why: 'La pantalla principal queda más tranquila. Toca la ventana para verlo.' },
    ],
  },
  {
    id: 'ultima', name: 'La última página', short: 'Última página', Screen: LastPageScreen,
    what: 'Al terminar un libro, escribes una frase y la sellas con tu cera. La app la guarda cerrada hasta su aniversario, también para ti.',
    tryIt: (demo, set) => (
      <Buttons label="Momento" value={demo.last} options={[['escribir', 'Escribirla'], ['sellada', 'Sellada'], ['cumple', 'Llega el día'], ['abierta', 'Abierta']]} onPick={(last) => set({ last })} />
    ),
    choices: [
      { id: 'fecha', ask: '¿Desde cuándo se cuenta?', options: [['juntos', 'Cuando terminéis los dos'], ['cada', 'Cuando termine cada uno']], why: 'Así abrís las dos frases el mismo día. Si solo termina uno, cuenta desde su final.' },
      { id: 'plazo', ask: '¿Cuánto se espera?', options: [['ano', 'Siempre un año'], ['elegir', 'Lo elige quien escribe']], why: 'Encaja con los recuerdos anuales que ya tiene la app.' },
      { id: 'ver', ask: 'Si se abren juntas, ¿qué lees?', options: [['ambas', 'Las dos frases'], ['otro', 'Solo la de tu pareja']], why: 'También hace ilusión reencontrarte con lo que escribiste. Solo se aplica si contáis desde que termináis los dos.' },
    ],
  },
]

const VERDICTS: Array<[string, string]> = [['si', 'Me gusta'], ['cambiar', 'Cambiaría algo'], ['no', 'No la quiero']]

interface Review {
  picks: Record<string, Record<string, string>>
  verdicts: Record<string, string>
  notes: Record<string, string>
}
const KEY = 'gb.maquetas.1'
const defaults = () => Object.fromEntries(IDEAS.map((idea) => [idea.id, Object.fromEntries(idea.choices.map((c) => [c.id, c.options[0][0]]))]))

function load(): Review {
  const empty: Review = { picks: defaults(), verdicts: {}, notes: {} }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Review | null
    if (!saved) return empty
    for (const idea of IDEAS) Object.assign(empty.picks[idea.id], saved.picks?.[idea.id])
    return { picks: empty.picks, verdicts: saved.verdicts ?? {}, notes: saved.notes ?? {} }
  } catch {
    return empty
  }
}

const summary = (review: Review) =>
  IDEAS.map((idea) => {
    const verdict = VERDICTS.find(([v]) => v === review.verdicts[idea.id])?.[1] ?? 'Sin decidir'
    const picks = idea.choices.map((c) => `- ${c.ask} ${c.options.find(([v]) => v === review.picks[idea.id][c.id])?.[1]}`)
    const note = review.notes[idea.id]?.trim()
    return [`${idea.name}: ${verdict}`, ...(review.verdicts[idea.id] === 'no' ? [] : picks), ...(note ? [`- Comentario: ${note}`] : [])].join('\n')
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

  useEffect(() => { document.documentElement.classList.toggle('noche', night) }, [night])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(review)) } catch { /* Nothing is lost but the draft. */ } }, [review])
  useEffect(() => {
    const onHash = () => { if (location.hash) { setAt(fromHash()); setDemo((now) => ({ ...now, skyOpen: false })) } }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const put = (key: 'verdicts' | 'notes', value: string) => setReview((now) => ({ ...now, [key]: { ...now[key], [idea.id]: value } }))
  const choose = (choice: string, value: string) => {
    setReview((now) => ({ ...now, picks: { ...now.picks, [idea.id]: { ...now.picks[idea.id], [choice]: value } } }))
    // Go where the change can be seen.
    if (choice === 'tirar') set({ pages: 'encontrar', out: false })
    if (choice === 'lugar') set({ pages: 'libro' })
    if (choice === 'orden' || choice === 'lineas') set({ skyOpen: true })
    if (choice === 'dia') { set({ skyOpen: false }); setNight(false) }
    if (['desgaste', 'cera', 'asoman'].includes(choice)) set({ aged: true })
    if (choice === 'gesto') set({ ember: 'apagada' })
    if (choice === 'aviso') set({ ember: 'suya' })
    if (choice === 'quien' || choice === 'texto') set({ skyOpen: false })
    if (choice === 'fecha') set({ last: 'sellada' })
    if (choice === 'plazo') set({ last: 'escribir' })
    if (choice === 'ver') set({ last: 'abierta' })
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
          <h1>Seis ideas para la habitación</h1>
          <p>Pruébalas en el móvil, elige cómo las quieres y copia tus decisiones al final. Nada de esto está todavía en la app; los nombres y los datos son inventados.</p>
        </div>
        <div className="rv-light" role="group" aria-label="Luz">
          <button type="button" className="chip" aria-pressed={!night} onClick={() => setNight(false)}>Día</button>
          <button type="button" className="chip" aria-pressed={night} onClick={() => setNight(true)}>Noche</button>
        </div>
      </header>
      <nav className="rv-tabs" aria-label="Ideas">
        {IDEAS.map((item, i) => (
          <a key={item.id} href={`#${item.id}`} aria-current={i === at ? 'page' : undefined}>
            {item.short}{review.verdicts[item.id] && <span className="sr-only">, decidida</span>}
            {review.verdicts[item.id] && <i aria-hidden />}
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
                      <span>{label}{i === 0 && <small> recomendada</small>}</span>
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

const root = document.documentElement
const theme = root.getAttribute('data-theme')
root.classList.toggle('noche', theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
createRoot(document.getElementById('root')!).render(<App />)
