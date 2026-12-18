import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Zite runtime error:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#050705',
          color: '#f4f7f4',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div style={{ maxWidth: 400 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>Something went wrong</h2>
          <p style={{ margin: '0 0 20px', color: '#9aa79d', fontSize: '0.95rem' }}>
            Zite hit an unexpected error. Reload the page to pick up right where you left off.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              background: '#00e65a',
              color: '#050705',
              border: 0,
              borderRadius: 999,
              padding: '10px 22px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Reload Zite
          </button>
        </div>
      </div>
    )
  }
}
