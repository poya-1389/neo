import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode; label: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="grid h-full place-items-center p-6 text-center"><button className="btn btn-line" onClick={() => this.setState({ failed: false })}>{this.props.label}</button></div>
  }
}
