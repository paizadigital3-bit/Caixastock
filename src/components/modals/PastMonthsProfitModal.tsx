import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Coins,
  AlertTriangle,
  ArrowDownRight,
  Wallet,
  ReceiptText,
  Calendar,
} from 'lucide-react';
import { CaixaStockData, PastMonthsOperation } from '../../types/caixastock';
import { computePastMonthsProfitMetrics } from '../../utils/finance';
import { formatDatePT, formatKz, getMonthLabelPT } from '../../utils/formatters';

interface PastMonthsProfitModalProps {
  isOpen: boolean;
  data: CaixaStockData;
  referenceDate: string;
  onClose: () => void;
  onSaveOperation: (payload: {
    type: 'expense' | 'withdrawal';
    description: string;
    category: string;
    amount: number;
    date: string;
  }) => void;
}

const PAST_CATEGORIES = [
  'Retirada do Proprietário',
  'Reserva / Investimento Externo',
  'Despesa Geral',
  'Energia / Água',
  'Renda / Espaço',
  'Outras Despesas',
];

export const PastMonthsProfitModal: React.FC<PastMonthsProfitModalProps> = ({
  isOpen,
  data,
  referenceDate,
  onClose,
  onSaveOperation,
}) => {
  const [opType, setOpType] = useState<'withdrawal' | 'expense'>('withdrawal');
  const [category, setCategory] = useState(PAST_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(referenceDate);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setOpType('withdrawal');
    setCategory(PAST_CATEGORIES[0]);
    setDescription('');
    setAmount('');
    setDate(referenceDate);
    setError('');
  }, [isOpen, referenceDate]);

  const pastMetrics = useMemo(
    () => computePastMonthsProfitMetrics(data, referenceDate),
    [data, referenceDate]
  );

  const operations = useMemo<PastMonthsOperation[]>(
    () =>
      [...(data.pastMonthsOperations || [])].sort((a, b) =>
        (b.createdAt || b.date).localeCompare(a.createdAt || a.date)
      ),
    [data.pastMonthsOperations]
  );

  if (!isOpen) return null;

  const available = pastMetrics.availableBalance;
  const numAmount = Number(amount);
  const hasEntered = amount.trim() !== '' && Number.isFinite(numAmount) && numAmount > 0;
  const exceedsBalance = hasEntered && numAmount > available + 0.001;
  const hasNoBalance = available <= 0.001;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (hasNoBalance) {
      setError(
        'Não há saldo disponível em Lucros de Meses Passados para retirar ou fazer despesas.'
      );
      return;
    }
    if (!description.trim()) {
      setError('Indique a descrição da operação.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Indique um valor válido em Kwanzas.');
      return;
    }
    if (numAmount > available + 0.001) {
      setError(
        `O valor (${formatKz(numAmount)}) ultrapassa o saldo disponível (${formatKz(available)}).`
      );
      return;
    }

    onSaveOperation({
      type: opType,
      description: description.trim(),
      category,
      amount: numAmount,
      date: date || referenceDate,
    });
    setDescription('');
    setAmount('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-lg max-h-[93vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-[#D4AF37]/70 shadow-2xl overflow-hidden">
        {/* Cabeçalho Amarelo/Dourado */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/30 bg-gradient-to-r from-[#2A2108] to-[#111C17] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/25 border border-[#D4AF37] flex items-center justify-center text-[#FFE169]">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#FFE169]">
                Lucros de Meses Passados
              </h2>
              <p className="text-xs text-[#DCE7E1]">
                Conta separada · Não afeta Capital nem Lucro do mês atual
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

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Cartão Saldo Disponível */}
          <div className="rounded-2xl bg-[#1C1606] border border-[#D4AF37]/60 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#FFE169]/90">
                Saldo Disponível de Meses Anteriores
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#FFE169]">
                Conta Isolada
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#FFE169] tabular-nums">
              {formatKz(available)}
            </p>
            <div className="pt-2 border-t border-[#D4AF37]/25 flex items-center justify-between text-xs text-[#DCE7E1] tabular-nums">
              <span>Acumulado histórico: {formatKz(pastMetrics.totalAccumulated)}</span>
              <span>Já utilizado: {formatKz(pastMetrics.totalUsed)}</span>
            </div>
          </div>

          {/* Origem por mês */}
          {pastMetrics.monthsBreakdown.length > 0 && (
            <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-3 space-y-2">
              <p className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>Lucro líquido transitado por mês anterior</span>
              </p>
              <div className="divide-y divide-emerald-900/40 max-h-32 overflow-y-auto">
                {pastMetrics.monthsBreakdown.map((item) => (
                  <div
                    key={item.monthKey}
                    className="py-1.5 flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="font-semibold text-white">
                      {getMonthLabelPT(item.monthKey)}
                    </span>
                    <span className="text-[#9CB3A7]">
                      Bruto {formatKz(item.grossProfit)} · Desp {formatKz(item.expenses)} →{' '}
                      <strong className="text-[#FFE169]">{formatKz(item.netProfit)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Formulário de Retirada / Despesa */}
          <form onSubmit={handleSubmit} className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase tracking-wide">
                Registar Movimento nesta Conta
              </h3>
            </div>

            {hasNoBalance && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-600/70 text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                <span>
                  {pastMetrics.totalAccumulated === 0
                    ? 'Sem saldo em Lucros de Meses Passados. Esta área começa a receber lucros automaticamente na próxima transição de mês.'
                    : 'Sem saldo disponível em Lucros de Meses Passados. Não é possível registar despesas ou retiradas nesta área.'}
                </span>
              </div>
            )}

            {exceedsBalance && !hasNoBalance && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-600/70 text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                <span>
                  O valor ({formatKz(numAmount)}) excede o saldo disponível ({formatKz(available)}).
                </span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-600/70 text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setOpType('withdrawal')}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  opType === 'withdrawal'
                    ? 'bg-[#D4AF37] border-[#FFE169] text-[#0A110E]'
                    : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7]'
                }`}
              >
                <Wallet className="w-4 h-4" />
                <span>Retirada</span>
              </button>
              <button
                type="button"
                onClick={() => setOpType('expense')}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  opType === 'expense'
                    ? 'bg-[#D4AF37] border-[#FFE169] text-[#0A110E]'
                    : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7]'
                }`}
              >
                <ReceiptText className="w-4 h-4" />
                <span>Despesa</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CB3A7] mb-1">Categoria</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                >
                  {PAST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9CB3A7] mb-1">Data</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-xs sm:text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CB3A7] mb-1">Descrição *</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => {
                    setError('');
                    setDescription(e.target.value);
                  }}
                  placeholder={
                    opType === 'withdrawal'
                      ? 'Ex: Levantamento do mês anterior'
                      : 'Ex: Pagamento extra'
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CB3A7] mb-1">Valor (Kz) *</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(e) => {
                    setError('');
                    setAmount(e.target.value);
                  }}
                  placeholder="5000"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={hasNoBalance || exceedsBalance}
              className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {opType === 'withdrawal'
                ? 'Registar Retirada de Meses Passados'
                : 'Registar Despesa em Meses Passados'}
            </button>
          </form>

          {/* Histórico desta Conta Separada */}
          {operations.length > 0 && (
            <div className="pt-2 border-t border-emerald-900/40 space-y-2">
              <p className="text-xs font-bold text-[#9CB3A7]">
                Histórico de Lucros de Meses Passados ({operations.length})
              </p>
              <div className="divide-y divide-emerald-900/40 rounded-xl bg-[#0A110E] border border-emerald-900/50 px-3.5 max-h-48 overflow-y-auto">
                {operations.map((op) => (
                  <div
                    key={op.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ArrowDownRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{op.description}</p>
                        <p className="text-[11px] text-[#9CB3A7] truncate">
                          {formatDatePT(op.date)} ·{' '}
                          {op.type === 'withdrawal' ? 'Retirada' : 'Despesa'} · {op.category}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-[#FFE169] tabular-nums shrink-0">
                      -{formatKz(op.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
