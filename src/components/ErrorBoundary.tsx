import React from 'react';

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
      errorMessage: error?.message || 'Unexpected application error.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('ARCADEHUB ErrorBoundary caught:', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetCacheAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cleanup errors and proceed with reload
    }
    window.location.reload();
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#FFFDF5] text-[#171717] flex items-center justify-center p-4">
        <div className="nb-card bg-white max-w-md w-full p-6 space-y-4">
          <div className="inline-block bg-[#FFE14D] border-[3px] border-[#171717] px-3 py-1 font-mono text-xs font-bold">
            ARCADEHUB RECOVERY
          </div>
          <h1 className="font-display text-2xl">Something went wrong</h1>
          <p className="text-sm text-neutral-700 leading-relaxed">
            The app hit a snag loading this view. Reloading or clearing cached offline assets usually fixes it right away.
          </p>
          {this.state.errorMessage && (
            <p className="font-mono text-xs bg-[#FFFDF5] border-[2px] border-[#171717] p-2.5 break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="nb-btn bg-[#FFE14D] text-[#171717] px-4 py-2 text-sm font-bold flex-1 cursor-pointer"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={this.handleResetCacheAndReload}
              className="nb-btn bg-[#171717] text-white px-4 py-2 text-sm font-bold flex-1 cursor-pointer"
            >
              Reset Cache &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
