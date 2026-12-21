import { warn } from './status'

const key = 'dinogarten.players.v1'
// A different tab or a newer build may have changed the saved players. Never
// replace an unreadable or newer save with this window's stale copy.
let lastRead: string | null | undefined
window.saves = {
  async read() {
    try {
      const value = localStorage.getItem(key)
      const saved = value === null ? null : JSON.parse(value)
      if (value !== null && !Array.isArray(saved?.players)) throw new Error('Invalid players')
      lastRead = value
      return saved
    } catch {
      warn('saves', 'Saved players are unavailable. Progress won’t be saved in this session.')
      return null
    }
  },
  async write(data) {
    if (lastRead === undefined) return
    try {
      if (lastRead !== localStorage.getItem(key)) {
        warn('saves', 'Players changed in another window. Reopen the game to save progress.')
        return
      }
      const value = JSON.stringify(data)
      localStorage.setItem(key, value)
      lastRead = value
      warn('saves', '')
    } catch {
      warn('saves', 'Progress could not be saved. Check your browser’s storage settings.')
    }
  }
}
