import { createRoot } from 'react-dom/client'
// First, so the shared rules (the values, the card) come before the screens' own, which then override them.
import './styles.css'
import { App } from './App'
import { checkLessons } from './animals'

checkLessons()
createRoot(document.getElementById('root')!).render(<App />)
