import React, { useState } from 'react';
import { X, HandCoins, Banknote, Smartphone } from 'lucide-react';
import { Fiado, PaidMethod } from '../../types/caixastock';
import { formatDatePT, formatKz } from '../../utils/formatters';

interface ConfirmFiadoModalProps {
  isOpen: boolean;
  fiado: Fiado | null;
  onClose: () => void;
  onConfirm: (fiadoId: string, method: PaidMethod) => void;
}

export const ConfirmFiadoModal: React.FC<ConfirmFiadoModalProps> = ({
  isOpen,
  fiado,
  onClose,
  onConfirm,
}) => {
  const [method, setMethod] = useState<PaidMethod>('cash');

  if (!isOpen || !fiado) return null;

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
              <HandCoins className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                Confirmar Pagamento de Fiado
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                O capital retorna ao Capital Líquido e o lucro é realizado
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

        <div className="mt-4 space-y-4">
          <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-4 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div>
                <p className="text-sm font-bold text-white">{fiado.customerName}</p>
                <p className="text-xs text-[#9CB3A7]">
                  {fiado.productNameSummary} · Venda de {formatDatePT(fiado.date)}
                </p>
              </div>
              <p className="text-lg font-bold text-[#D4AF37] tabular-nums shrink-0">
                {formatKz(fiado.totalAmount)}
              </p>
            </div>
            <div className="h-px bg-emerald-900/40" />
            <div className="flex justify-between text-xs text-[#9CB3A7]">
              <span>Retorno ao Capital Líquido:</span>
              <span className="font-semibold text-white tabular-nums">
                +{formatKz(fiado.capitalPortion)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-[#9CB3A7]">
              <span>Lucro a realizar:</span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                +{formatKz(fiado.profitPortion)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-2">
              Como o cliente pagou?
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMethod('cash')}
                className={`min-h-[52px] px-3 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  method === 'cash'
                    ? 'bg-[#0E6B47] border-[#D4AF37] text-white'
                    : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Dinheiro</span>
              </button>
              <button
                type="button"
                onClick={() => setMethod('mcx')}
                className={`min-h-[52px] px-3 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  method === 'mcx'
                    ? 'bg-[#0E6B47] border-[#D4AF37] text-white'
                    : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>Multicaixa Express</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onConfirm(fiado.id, method)}
              className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] transition-colors cursor-pointer"
            >
              Confirmar Recebimento
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
