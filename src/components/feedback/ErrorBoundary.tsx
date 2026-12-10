'use client';

import { AlertTriangle } from 'lucide-react';
import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch() {
    // Intentionally avoid logging sensitive user/evaluation state to browser console.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg text-center flex flex-col items-center gap-3">
            <AlertTriangle className="w-8 h-8 text-danger" />
            <h1 className="font-headline text-headline-md text-on-surface">Something went wrong</h1>
            <p className="font-body text-body-sm text-text-secondary">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
