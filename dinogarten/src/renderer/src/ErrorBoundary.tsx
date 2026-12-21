import { Component, type ReactNode } from 'react'

/**
 * Keeps a crash inside its children from blanking the whole game. When anything below it throws while
 * drawing, it shows nothing in its place and tells `onError`, so the screen can carry on without it.
 * A lesson is the likely thing to throw: its levels are typed by hand in a dino.json.
 */
export class ErrorBoundary extends Component<{ onError: (error: unknown) => void; fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    this.props.onError(error)
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback ?? null : this.props.children
  }
}
