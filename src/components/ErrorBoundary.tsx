import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('folio_lms_session_v1');
    } catch {
      // Ignore storage access errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6 text-[#1E293B]">
          <div className="w-full max-w-md rounded-[12px] border border-rose-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base font-bold text-[#1E293B]">
                  Something went wrong
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#1E293B]/70">
                  Pundra University Central Library encountered an unexpected browser error.
                  You can reload the page or clear your active login session.
                </p>
                {this.state.errorMessage && (
                  <p className="mt-2 rounded-[8px] bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-800 break-words">
                    {this.state.errorMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear Session</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90"
              >
                <span>Reload Application</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
