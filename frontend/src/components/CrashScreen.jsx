import { Component } from 'react'

// If any part of the page breaks, show a way back instead of a blank white screen.
// "Start again" clears only this tab's unsaved draft; saved reviews and the inbox stay.
export default class CrashScreen extends Component {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  componentDidCatch(error) {
    console.error('BriefReady stopped:', error)
  }

  startAgain = () => {
    try {
      Object.keys(sessionStorage).filter((key) => key.startsWith('briefready-draft-')).forEach((key) => sessionStorage.removeItem(key))
    } catch {
      // Nothing to clear.
    }
    window.location.reload()
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="crash-screen" role="alert">
        <h1>Something went wrong on this page.</h1>
        <p>Your saved reviews and inbox are safe. Start again to reload the page.</p>
        <button type="button" onClick={this.startAgain}>Start again</button>
      </main>
    )
  }
}
