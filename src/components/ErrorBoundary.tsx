import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado na aplicação.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('CaixaStock ErrorBoundary:', error, info);
  }

  private getFriendlyMessage(raw: string): string {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'Permissão insuficiente para concluir esta operação na nuvem. Os seus dados locais permanecem protegidos.';
        }
        return parsed.error;
      }
    } catch {
      // Non-JSON error
    }
    return raw || 'Erro inesperado.';
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A110E] text-[#F2F7F4] flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#111C17] border border-red-700/60 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-950/60 border border-red-700/60 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-white">Algo correu mal</h1>
            <p className="text-xs text-[#9CB3A7] leading-relaxed">
              {this.getFriendlyMessage(this.state.message)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#0E6B47] text-white text-sm font-semibold hover:bg-[#138559] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar CaixaStock</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
