import React, { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F5F2] dark:bg-[#0B0B0C] p-6">
          <div className="max-w-md w-full border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] p-8 rounded-2xl">
            <h2 className="font-display text-2xl text-[#141413] dark:text-[#F4F4F5] mb-3">
              Something went quiet
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#A1A1AA] mb-6 leading-relaxed">
              Stillhouse ran into an issue loading this view. Your saved items remain intact.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity"
            >
              Reload Board
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
