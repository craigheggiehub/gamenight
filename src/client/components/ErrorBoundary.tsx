import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches unexpected render errors so a bug can never leave a blank screen.
 * Session data stays safe on the server; reloading reconnects with the stored credentials.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Game Night UI error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1rem',
          padding: '2rem',
          textAlign: 'center',
          background: 'radial-gradient(70% 50% at 50% 0%, rgba(124,58,237,0.35), transparent 70%), #070B1C',
          color: '#F8FAFC',
          fontFamily: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
        }}
        role="alert"
      >
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10.3 3.8 2.6 17.2A1.8 1.8 0 0 0 4.2 20h15.6a1.8 1.8 0 0 0 1.6-2.8L13.7 3.8a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4.5" />
          <circle cx="12" cy="16.8" r=".6" fill="#fbbf24" />
        </svg>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900, margin: 0 }}>Something went wrong on this screen</h1>
        <p style={{ maxWidth: '28rem', color: 'rgba(248,250,252,0.7)', margin: 0 }}>
          Your session is safe on the server. Reload to reconnect. If the problem repeats, the technical details are in the browser console.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            minHeight: '3rem',
            padding: '0.8rem 1.6rem',
            borderRadius: '1rem',
            border: 'none',
            fontWeight: 800,
            fontSize: '1rem',
            color: '#fff',
            background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
            cursor: 'pointer',
          }}
        >
          Reload Game Night
        </button>
        <a href="/" style={{ color: '#67e8f9', fontSize: '0.9rem', fontWeight: 700 }}>
          Go to the home screen
        </a>
      </div>
    );
  }
}
