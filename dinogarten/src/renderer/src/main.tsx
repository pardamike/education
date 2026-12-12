import { createRoot } from 'react-dom/client'
import { App } from './App'
import { checkLessons } from './animals'
import './styles.css'

checkLessons()
createRoot(document.getElementById('root')!).render(<App />)
