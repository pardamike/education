import { useLayoutEffect, type RefObject } from 'react'

// Lets a screen fade out instead of vanishing. React takes a component's elements off the page in one
// frame, so just before that happens this puts a picture-only copy where they stood and fades the copy.
// The real component is gone at once, so nothing it was doing (a spoken line, a click handler, a timer)
// is held up, and the copy is inert: it takes no click and no key, and no query for the page's own
// classes finds it, because it lives in a closed shadow tree.
//
// A screen uses it as: const root = useRef<HTMLDivElement>(null); useLeave(root); <div ref={root}>

/** How long a copy takes to fade away, in milliseconds. */
export const LEAVE_MS = 200

/** The page's own style sheets as one sheet for the copies, made the first time and kept. */
let pageStyles: CSSStyleSheet | null = null

function stylesForCopies(): CSSStyleSheet {
  if (pageStyles) return pageStyles
  const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n')
  pageStyles = new CSSStyleSheet()
  // A button does not inherit its font unless told to, and the page does that with `.meeting button`,
  // a rule that cannot reach into the copy from outside.
  pageStyles.replaceSync(`${css}\nbutton, input { font-family: inherit; }`)
  return pageStyles
}

/** Whether the player has asked the system for less movement. Then things simply disappear. */
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Fades `thing` out as a copy. `shrink` is how small it ends up (1 for none). It is put in the same place
 * in the page, so whatever was drawn above it is still above it.
 */
function leave(thing: HTMLElement, shrink: number): void {
  if (reducedMotion()) return
  const host = document.createElement('div')
  host.className = 'leaving'
  host.style.cssText = 'position: fixed; inset: 0; pointer-events: none;'
  host.inert = true
  const shadow = host.attachShadow({ mode: 'closed' })
  shadow.adoptedStyleSheets = [stylesForCopies()]
  const copy = thing.cloneNode(true) as HTMLElement

  // What was typed is not in the markup.
  const typed = thing.querySelectorAll('input')
  copy.querySelectorAll('input').forEach((input, i) => (input.value = typed[i]!.value))

  // Something that sat in the flow of the page is pinned to where it was, so it does not move.
  if (getComputedStyle(thing).position !== 'fixed') {
    const { left, top, width, height } = thing.getBoundingClientRect()
    Object.assign(copy.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, margin: '0' })
  }
  shadow.append(copy)
  thing.before(host)

  // The copy carries on from where each animation of the real thing had got to, so nothing jumps.
  const running = (animations: Animation[]): CSSAnimation[] => animations.filter((animation): animation is CSSAnimation => animation instanceof CSSAnimation)
  const was = running(thing.getAnimations({ subtree: true }))
  const now = running(document.getAnimations()).filter((animation) => animation.effect instanceof KeyframeEffect && shadow.contains(animation.effect.target))
  now.forEach((animation, i) => {
    if (was[i]?.animationName === animation.animationName) animation.currentTime = was[i]!.currentTime
  })

  const fade = host.animate({ opacity: [1, 0] }, { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' })
  if (shrink !== 1) copy.animate({ scale: [1, shrink] }, { duration: LEAVE_MS, easing: 'ease-in', fill: 'forwards' })
  fade.onfinish = () => host.remove()
}

/**
 * Call it in the component whose root element `root` is. When the component goes away, its root fades out as
 * a copy. React runs the cleanup of a layout effect before it takes the elements off the page.
 */
export function useLeave(root: RefObject<HTMLElement | null>, shrink = 1): void {
  useLayoutEffect(
    () => () => {
      if (!root.current) return
      // A fade is only a nicety: if anything about it fails, the thing just goes, as it did before.
      try {
        leave(root.current, shrink)
      } catch (error) {
        console.warn('Could not fade a screen out:', error)
      }
    },
    []
  )
}
