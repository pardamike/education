import { useLayoutEffect, useRef } from 'react'
import './AnswerFlight.css'

/** Starts the answer at the clicked tile and lets it settle into its new place. */
export function useAnswerFlight<Element extends HTMLElement>() {
  const origin = useRef<DOMRect | null>(null)
  const destination = useRef<Element>(null)

  useLayoutEffect(() => {
    const start = origin.current
    const answer = destination.current
    if (!start || !answer) return
    origin.current = null

    const end = answer.getBoundingClientRect()
    if (!end.width || !end.height) return
    answer.style.setProperty('--flight-x', `${start.left + start.width / 2 - end.left - end.width / 2}px`)
    answer.style.setProperty('--flight-y', `${start.top + start.height / 2 - end.top - end.height / 2}px`)
    answer.style.setProperty('--flight-scale-x', String(start.width / end.width))
    answer.style.setProperty('--flight-scale-y', String(start.height / end.height))
    answer.classList.add('answer-flying')
  })

  return {
    destination,
    from(source: HTMLElement | SVGElement): void {
      origin.current = source.getBoundingClientRect()
    }
  }
}
