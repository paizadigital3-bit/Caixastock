import React, { useMemo, useState } from 'react';
import { Clock, AlertTriangle, CheckCircle2, Phone, HandCoins } from 'lucide-react';
import { Fiado } from '../../types/caixastock';
import { daysBetween, formatDatePT, formatKz, getTodayDateString } from '../../utils/formatters';
import { resolveFiadoStatus } from '../../utils/finance';

interface FiadosViewProps {
  fiados: Fiado[];
  onConfirmFiado: (fiado: Fiado) => void;
}

type FiadoFilter = 'pending' | 'overdue' | 'paid';

export const FiadosView: React.FC<FiadosViewProps> = ({ fiados, onConfirmFiado }) => {
  const [filter, setFilter] = useState<FiadoFilter>('pending');
  const todayStr = getTodayDateString();

  const categorized = useMemo(() => {
    const pending: Fiado[] = [];
    const overdue: Fiado[] = [];
    const paid: Fiado[] = [];

    for (const f of fiados) {
      const st = resolveFiadoStatus(f, todayStr);
      if (st === 'paid') {
        paid.push(f);
      } else if (st === 'overdue') {
        overdue.push(f);
        pending.push(f); // Pendentes inclui os ainda a decorrer; mas vamos separar ou incluir?
      } else {
        pending.push(f);
      }
    }

    // Sort pending/overdue by dueDate ascending, paid by paidAt descending
    pending.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    paid.sort((a, b) => (b.paidAt || b.createdAt).localeCompare(a.paidAt || a.createdAt));

    return { pending, overdue, paid };
  }, [fiados, todayStr]);

  const activeList =
    filter === 'pending'
      ? categorized.pending
      : filter === 'overdue'
        ? categorized.overdue
        : categorized.paid;

  const totalPendingAmount = categorized.pending.reduce((acc, f) => acc + f.totalAmount, 0);
  const totalOverdueAmount = categorized.overdue.reduce((acc, f) => acc + f.totalAmount, 0);
  const totalPaidAmount = categorized.paid.reduce((acc, f) => acc + f.totalAmount, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#F2F7F4]">Controlo de Fiados</h2>
        <p className="text-xs text-[#9CB3A7]">
          Acompanhe dívidas de clientes, prazos vencidos e confirme pagamentos em Dinheiro ou Multicaixa Express
        </p>
      </div>

      {/* Resumo Financeiro de Fiados */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4">
          <p className="text-xs text-[#9CB3A7]">Total Pendente a Receber</p>
          <p className="mt-1 text-xl font-bold text-[#D4AF37] tabular-nums">
            {formatKz(totalPendingAmount)}
          </p>
          <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
            {categorized.pending.length} {categorized.pending.length === 1 ? 'cliente' : 'clientes'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4">
          <p className="text-xs text-[#9CB3A7]">Em Atraso (Prazo Vencido)</p>
          <p className="mt-1 text-xl font-bold text-red-400 tabular-nums">
            {formatKz(totalOverdueAmount)}
          </p>
          <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
            {categorized.overdue.length} em atraso
          </p>
        </div>

        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4">
          <p className="text-xs text-[#9CB3A7]">Total Já Recebido</p>
          <p className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">
            {formatKz(totalPaidAmount)}
          </p>
          <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
            {categorized.paid.length} liquidados
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111C17] border border-emerald-900/50">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            filter === 'pending' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
          }`}
        >
          Pendentes ({categorized.pending.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('overdue')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            filter === 'overdue' ? 'bg-red-700 text-white' : 'text-[#9CB3A7] hover:text-white'
          }`}
        >
          Em Atraso ({categorized.overdue.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('paid')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            filter === 'paid' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
          }`}
        >
          Recebidos ({categorized.paid.length})
        </button>
      </div>

      {/* Lista de Fiados */}
      {activeList.length === 0 ? (
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-white">
            {filter === 'pending'
              ? 'Não existem fiados pendentes no momento.'
              : filter === 'overdue'
                ? 'Nenhum fiado em atraso.'
                : 'Ainda nenhum fiado foi liquidado.'}
          </p>
          <p className="text-xs text-[#9CB3A7]">
            Quando registar uma venda com o método &ldquo;Fiado&rdquo;, ela aparecerá aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeList.map((fiado) => {
            const status = resolveFiadoStatus(fiado, todayStr);
            const diffDays = daysBetween(fiado.dueDate, todayStr);

            return (
              <div
                key={fiado.id}
                className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">
                      {fiado.customerName}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#9CB3A7]">
                      {fiado.productNameSummary} · {fiado.quantityUnits} un · Venda de{' '}
                      {formatDatePT(fiado.date)}
                    </p>
                    {fiado.customerPhone && (
                      <p className="mt-1 text-xs text-[#DCE7E1] inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>{fiado.customerPhone}</span>
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-lg font-extrabold text-[#D4AF37] tabular-nums">
                      {formatKz(fiado.totalAmount)}
                    </p>
                    <p className="text-[11px] text-[#9CB3A7] tabular-nums">
                      Cap. {formatKz(fiado.capitalPortion)} · Lucro {formatKz(fiado.profitPortion)}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-emerald-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {status === 'paid' ? (
                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Recebido via{' '}
                        {fiado.paymentMethodPaid === 'mcx' ? 'Multicaixa Express' : 'Dinheiro'} em{' '}
                        {formatDatePT(fiado.paidDate || '')}
                      </span>
                    </div>
                  ) : status === 'overdue' ? (
                    <div className="flex items-center gap-2 text-xs text-red-400 font-semibold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Atrasado há {diffDays} {diffDays === 1 ? 'dia' : 'dias'} (Prazo:{' '}
                        {formatDatePT(fiado.dueDate)})
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#DCE7E1]">
                      <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <span>
                        {diffDays === 0
                          ? 'Vence hoje'
                          : `Prazo: ${formatDatePT(fiado.dueDate)} (faltam ${Math.abs(diffDays)} dias)`}
                      </span>
                    </div>
                  )}

                  {status !== 'paid' && (
                    <button
                      type="button"
                      onClick={() => onConfirmFiado(fiado)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs sm:text-sm font-bold hover:bg-[#E0BE4C] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                    >
                      <HandCoins className="w-4 h-4" />
                      <span>Confirmar Pagamento</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
