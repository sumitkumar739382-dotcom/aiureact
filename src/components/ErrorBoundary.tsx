import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  clearChunkReloadGuard,
  isChunkLoadError,
  tryRecoverFromStaleChunk,
} from '../utils/chunkRecovery';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error) && tryRecoverFromStaleChunk()) {
      return;
    }
    console.error('Route error boundary caught an error:', error, info);
  }

  private handleReload = () => {
    clearChunkReloadGuard();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      const title = offline
        ? 'Page unavailable offline'
        : this.state.isChunkError
          ? 'New version available'
          : 'Something went wrong';
      const body = offline
        ? 'This page has not been saved for offline use yet. Reconnect and reload to open it.'
        : this.state.isChunkError
          ? 'The app was updated after this tab opened. Reload to load the latest version.'
          : 'This page ran into an unexpected problem. Reload the app to try again.';
      return (
        <section className="fest-card fest-card-pad empty-state stack-md" role="alert">
          <h1 className="m-0 font-display">{title}</h1>
          <p className="muted-text m-0">{body}</p>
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
