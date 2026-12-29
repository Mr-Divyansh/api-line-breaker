import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ViewErrorBoundaryProps {
  children: ReactNode;
  onResetHome?: () => void;
  resetKey?: string;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    const msg = String(error?.message || '');
    const isChunkError =
      /chunk|dynamically imported module|failed to fetch|loading css/i.test(msg);
    return { hasError: true, isChunkError };
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, isChunkError: false });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error handled via accessible fallback UI without exposing internal stack traces.
  }

  private handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="max-w-lg mx-auto my-16 px-4"
      >
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#131F33] p-6 sm:p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#123B66] dark:text-[#F3F6FC]">
            {this.state.isChunkError ? 'Page update available' : 'Unable to display this view'}
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#B7C4D8]">
            {this.state.isChunkError
              ? 'This screen failed to load over the current connection. Reloading will fetch the latest version.'
              : 'Something interrupted rendering this section. You can retry or return to the home page.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1769E0] hover:bg-[#123B66] px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {this.state.isChunkError ? 'Reload Page' : 'Try Again'}
            </button>
            {this.props.onResetHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, isChunkError: false });
                  this.props.onResetHome?.();
                }}
                className="inline-flex items-center rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-slate-50 dark:bg-[#1B2B45] px-5 py-2.5 text-sm font-semibold text-[#123B66] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#243652] transition-colors cursor-pointer"
              >
                Back to Home
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export function RouteLoadingFallback({ label = 'Loading view…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-16 gap-3 text-[#475569] dark:text-[#B7C4D8]"
    >
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full border-2 border-[#123B66]/20 dark:border-white/20 border-t-[#1677F2] dark:border-t-[#55D6E8] animate-spin"
      />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
