import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-zinc-200 p-8">
            <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-3">
              Royal Beauty Salon
            </p>
            <h1 className="font-display text-3xl text-zinc-900 mb-3">
              Unable to complete request
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed mb-6">
              A connection or permission error interrupted this action. Please reload the page and sign in with your Google account to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
