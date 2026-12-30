import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Route error boundary caught an error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      return (
        <section className="fest-card fest-card-pad empty-state stack-md" role="alert">
          <h1 className="m-0 font-display">{offline ? 'Page unavailable offline' : 'Something went wrong'}</h1>
          <p className="muted-text m-0">
            {offline
              ? 'This page has not been saved for offline use yet. Reconnect and reload to open it.'
              : 'This page ran into an unexpected problem. Reload the app to try again.'}
          </p>
          <div className="row-wrap">
            <button type="button" className="btn btn-primary" onClick={this.handleReload}>
              Reload
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
