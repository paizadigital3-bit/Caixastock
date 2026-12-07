import React, { useEffect, useState } from 'react';
import { X, Landmark } from 'lucide-react';
import { formatKz } from '../../utils/formatters';

interface AdjustCapitalModalProps {
  isOpen: boolean;
  currentCapital: number;
  onClose: () => void;
  onSave: (newAmount: number, reason: string) => void;
}

export const AdjustCapitalModal: React.FC<AdjustCapitalModalProps> = ({
  isOpen,
  currentCapital,
  onClose,
  onSave,
}) => {
  const [mode, setMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [amountInput, setAmountInput] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMode(currentCapital === 0 ? 'set' : 'add');
    setAmountInput('');
    setReason('');
    setError('');
  }, [isOpen, currentCapital]);

  if (!isOpen) return null;

  const numVal = Number(amountInput) || 0;
  const previewCapital =
    mode === 'set'
      ? Math.max(0, numVal)
      : mode === 'add'
        ? currentCapital + Math.max(0, numVal)
        : Math.max(0, currentCapital - Math.max(0, numVal));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amountInput || numVal < 0) {
      setError('Indique um valor válido em Kwanzas.');
      return;
    }
    onSave(
      previewCapital,
      reason.trim() ||
        (mode === 'add'
          ? 'Reforço de capital'
          : mode === 'subtract'
            ? 'Retirada de capital'
            : 'Ajuste direto de capital')
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-emerald-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                Ajustar Capital Líquido
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Fundo disponível para reposição de mercadoria
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CB3A7] hover:text-white hover:bg-white/5 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0A110E] border border-emerald-900/50">
            <button
              type="button"
              onClick={() => setMode('add')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'add' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
              }`}
            >
              Adicionar (+)
            </button>
            <button
              type="button"
              onClick={() => setMode('subtract')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'subtract' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
              }`}
            >
              Retirar (-)
            </button>
            <button
              type="button"
              onClick={() => setMode('set')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'set' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
              }`}
            >
              Definir Total
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
              {mode === 'set'
                ? 'Novo Capital Líquido (Kz)'
                : mode === 'add'
                  ? 'Valor a Adicionar (Kz)'
                  : 'Valor a Retirar (Kz)'}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Ex: 50000"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-base font-bold text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
              Motivo (opcional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Capital inicial do negócio"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#9CB3A7]">
              <span>Capital Atual:</span>
              <span className="tabular-nums">{formatKz(currentCapital)}</span>
            </div>
            <div className="flex justify-between text-[#9CB3A7]">
              <span>Novo Capital Líquido:</span>
              <span className="font-bold text-[#D4AF37] tabular-nums">
                {formatKz(previewCapital)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] cursor-pointer"
            >
              Guardar Ajuste
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
