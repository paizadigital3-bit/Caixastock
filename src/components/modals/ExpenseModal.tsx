import React, { useEffect, useMemo, useState } from 'react';
import { X, ReceiptText, Banknote, Smartphone, AlertTriangle, Info } from 'lucide-react';
import { CaixaStockData, PaidMethod } from '../../types/caixastock';
import { computePeriodMetrics } from '../../utils/finance';
import { formatDatePT, formatKz } from '../../utils/formatters';

interface ExpenseModalProps {
  isOpen: boolean;
  data: CaixaStockData;
  defaultDate: string;
  onClose: () => void;
  onSave: (payload: {
    description: string;
    category: string;
    amount: number;
    paymentMethod: PaidMethod;
    date: string;
  }) => void;
}

const EXPENSE_CATEGORIES = [
  'Energia / Água',
  'Renda / Espaço',
  'Transporte / Táxi',
  'Alimentação',
  'Sacos / Embalagens',
  'Salários / Ajudante',
  'Outras Despesas',
];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  data,
  defaultDate,
  onClose,
  onSave,
}) => {
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaidMethod>('cash');
  const [date, setDate] = useState(defaultDate);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDescription('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setPaymentMethod('cash');
    setDate(defaultDate);
    setError('');
  }, [isOpen, defaultDate]);

  const metrics = useMemo(() => computePeriodMetrics(data, date || defaultDate), [
    data,
    date,
    defaultDate,
  ]);

  if (!isOpen) return null;

  const dailyAvailable = Math.max(0, metrics.dailyProfit);
  const monthlyAvailable = Math.max(0, metrics.monthlyProfitTotal);
  const maxAvailableProfit = Math.max(dailyAvailable, monthlyAvailable);
  const numAmount = Number(amount);
  const hasEnteredAmount = amount.trim() !== '' && Number.isFinite(numAmount) && numAmount > 0;
  const exceedsMonthly = hasEnteredAmount && numAmount > maxAvailableProfit + 0.001;
  const usesMonthlyFallback =
    hasEnteredAmount && !exceedsMonthly && numAmount > dailyAvailable + 0.001;
  const hasNoProfitAtAll = maxAvailableProfit <= 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Descreva a despesa operacional.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Indique um valor válido em Kwanzas.');
      return;
    }
    if (maxAvailableProfit <= 0) {
      setError(
        'Não há saldo de lucro diário nem mensal disponível. Operação negada para evitar saldo negativo.'
      );
      return;
    }
    if (numAmount > maxAvailableProfit + 0.001) {
      setError(
        `O valor (${formatKz(numAmount)}) ultrapassa o lucro disponível (${formatKz(
          maxAvailableProfit
        )}). Operação negada para evitar saldo negativo.`
      );
      return;
    }
    onSave({
      description: description.trim(),
      category,
      amount: numAmount,
      paymentMethod,
      date,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                Registar Despesa Operacional
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Desconta no lucro diário ou no lucro mensal disponível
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Saldos de Lucro Disponíveis */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/50 p-3 text-xs tabular-nums">
            <div>
              <span className="text-[#9CB3A7] block">
                Lucro Diário ({formatDatePT(date)})
              </span>
              <span className="font-bold text-emerald-400 text-sm">
                {formatKz(dailyAvailable)}
              </span>
            </div>
            <div>
              <span className="text-[#9CB3A7] block">Lucro Mensal Disponível</span>
              <span
                className={`font-bold text-sm ${
                  monthlyAvailable > 0 ? 'text-[#D4AF37]' : 'text-red-400'
                }`}
              >
                {formatKz(monthlyAvailable)}
              </span>
            </div>
          </div>

          {hasNoProfitAtAll && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <span>
                Não existe lucro diário nem lucro mensal disponível para descontar despesas. Não é
                possível deixar saldo negativo.
              </span>
            </div>
          )}

          {exceedsMonthly && !hasNoProfitAtAll && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <span>
                Valor demasiado alto: {formatKz(numAmount)} ultrapassa o lucro mensal disponível (
                {formatKz(monthlyAvailable)}). Operação não permitida para evitar saldo negativo.
              </span>
            </div>
          )}

          {usesMonthlyFallback && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-600/50 text-xs text-amber-200 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 text-[#D4AF37] mt-0.5" />
              <span>
                {dailyAvailable <= 0
                  ? `Sem lucro diário neste dia. O valor de ${formatKz(
                      numAmount
                    )} será descontado diretamente do Lucro Mensal (${formatKz(monthlyAvailable)}).`
                  : `Lucro diário (${formatKz(
                      dailyAvailable
                    )}) insuficiente. A diferença de ${formatKz(
                      numAmount - dailyAvailable
                    )} será descontada do Lucro Mensal.`}
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">Categoria</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">Descrição</label>
            <input
              type="text"
              value={description}
              onChange={(e) => {
                setError('');
                setDescription(e.target.value);
              }}
              placeholder="Ex: Recarga de energia pré-paga"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] focus:outline-none focus:border-[#D4AF37]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">Valor (Kz)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={amount}
                onChange={(e) => {
                  setError('');
                  setAmount(e.target.value);
                }}
                placeholder="2500"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setError('');
                  setDate(e.target.value);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">Pago com</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'bg-[#0E6B47] border-[#D4AF37] text-white'
                    : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Dinheiro</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('mcx')}
                className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                  paymentMethod === 'mcx'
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
              className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={hasNoProfitAtAll || exceedsMonthly}
              className={`flex-1 min-h-[46px] rounded-xl text-sm font-semibold transition-colors ${
                hasNoProfitAtAll || exceedsMonthly
                  ? 'bg-[#182821] text-[#6D8579] cursor-not-allowed opacity-70'
                  : 'bg-[#0E6B47] text-white hover:bg-[#138559] cursor-pointer'
              }`}
            >
              Guardar Despesa
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
