import { Component, type ErrorInfo, type ReactNode } from 'react'
import { openAgain } from '@/lib/openAgain'

interface State {
  failed: boolean
}

/**
 * If a screen breaks while it is being drawn, the room is not left blank: a few words and a way back in.
 * Everything you wrote is in this phone's own copy (and on its way to the server); reloading loses nothing.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 bg-bg px-7">
        <h1 className="display">Algo se ha torcido al abrir esta página</h1>
        <p className="quiet">Lo vuestro está a salvo: libros, veladas y notas siguen guardados en este móvil. Vuelve a cargar y seguimos donde lo dejaste.</p>
        <button className="btn btn-primary self-start" onClick={() => void openAgain()}>
          Volver a cargar
        </button>
      </main>
    )
  }
}
