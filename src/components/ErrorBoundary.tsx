import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { isChunkLoadError } from '../utils/lazyWithRetry';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  errorMessage: string;
  errorDetail: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      isChunkError: false,
      errorMessage: '',
      errorDetail: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const chunkErr = isChunkLoadError(error);
    let friendly = chunkErr
      ? 'A module failed to load after a recent update.'
      : error.message || 'An unexpected application error occurred.';
    let detail = chunkErr
      ? 'Reload the application to fetch the latest module bundle.'
      : '';
    if (!chunkErr) {
      try {
        const parsed = JSON.parse(error.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed && typeof parsed === 'object' && parsed.error) {
          friendly = `Cloud Data Permission Error (${parsed.operationType ?? 'operation'})`;
          detail = `${parsed.error}${parsed.path ? ` · Path: ${parsed.path}` : ''}`;
        }
      } catch {
        detail = error.stack?.split('\n')[1]?.trim() || '';
      }
    }
    return {
      hasError: true,
      isChunkError: chunkErr,
      errorMessage: friendly,
      errorDetail: detail,
    };
  }

  componentDidCatch(error: Error) {
    console.error('ERP ErrorBoundary caught:', error);
  }

  handleReset = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({
      hasError: false,
      isChunkError: false,
      errorMessage: '',
      errorDetail: '',
    });
  };

  handleHardReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {this.state.errorMessage}
                </h2>
                {this.state.errorDetail && (
                  <p className="text-xs font-mono text-slate-600 break-words">
                    {this.state.errorDetail}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {!this.state.isChunkError && (
                <button
                  type="button"
                  onClick={this.handleHardReload}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload App
                </button>
              )}
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
              >
                {this.state.isChunkError ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reload ERP
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Return to ERP
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
