import React, { useState } from 'react';
import { Download, Share, PlusSquare, CheckCircle2, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Esconde automaticamente quando já estiver instalado em modo standalone
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable && !isIOS) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] font-semibold text-sm hover:bg-[#E0BE4C] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] font-semibold text-xs sm:text-sm hover:bg-[#E0BE4C] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
        }
        aria-label="Instalar App CaixaStock"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Instalar App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0E6B47]/30 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="pwa-guide-title" className="text-lg font-bold text-[#F2F7F4]">
                    Instalar CaixaStock no Telemóvel
                  </h3>
                  <p className="text-xs text-[#9CB3A7]">Funciona 100% offline em ecrã cheio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CB3A7] hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="Fechar guia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#DCE7E1]">
              {isIOS ? (
                <div className="space-y-3 bg-[#0A110E] border border-emerald-900/50 rounded-xl p-4">
                  <p className="font-semibold text-[#D4AF37]">Guia para iPhone / iPad (Safari)</p>
                  <ol className="space-y-3 text-sm">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        Toque no botão <strong className="text-white inline-flex items-center gap-1"><Share className="w-4 h-4 text-[#D4AF37]" /> Partilhar</strong> na barra inferior ou superior do Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        Desça e toque em <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-4 h-4 text-[#D4AF37]" /> Adicionar ao ecrã principal</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        Toque em <strong className="text-white">Adicionar</strong> no canto superior direito para abrir sem barras do navegador.
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3 bg-[#0A110E] border border-emerald-900/50 rounded-xl p-4">
                  <p className="font-semibold text-[#D4AF37]">Instalação no Android ou Computador</p>
                  <ol className="space-y-3 text-sm">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        No Google Chrome ou Edge, abra o menu do navegador (<strong className="text-white">⋮</strong>) ou o ícone de instalação na barra de endereços.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        Selecione <strong className="text-white">Instalar aplicação</strong> ou <strong className="text-white">Adicionar ao ecrã inicial</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#0E6B47] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        Se estiver no iPhone, abra esta página no <strong className="text-white">Safari</strong> e escolha <strong className="text-white">Adicionar ao ecrã principal</strong>.
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#9CB3A7]">
                <CheckCircle2 className="w-4 h-4 text-[#0E6B47] shrink-0" />
                <span>Os seus dados permanecem guardados localmente no aparelho mesmo sem internet.</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[46px] rounded-xl bg-[#0E6B47] text-white font-semibold text-sm hover:bg-[#138559] transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
