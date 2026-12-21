import { createRoot } from 'react-dom/client'
// First, so the shared rules (the values, the card) come before the screens' own, which then override them.
import './styles.css'
import { App } from './App'
import { checkLessons } from './animals'
import { ErrorBoundary } from './ErrorBoundary'

function LoadFailure() {
  return (
    <main className="load-failure" role="alert">
      <h1>Dinogarten couldn’t open</h1>
      <p>Reconnect to the internet and try again. If the game still won’t open, check that your browser supports WebGL 2.</p>
      <button type="button" onClick={() => location.reload()}>Try again</button>
    </main>
  )
}

checkLessons()
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary onError={(error) => console.error('Could not open Dinogarten', error)} fallback={<LoadFailure />}>
    <App />
  </ErrorBoundary>
)
