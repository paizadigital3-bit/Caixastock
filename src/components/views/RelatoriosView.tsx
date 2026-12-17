import React, { useMemo, useRef, useState } from 'react';
import {
  Lock,
  Unlock,
  KeyRound,
  Banknote,
  Smartphone,
  Archive,
  Download,
  Upload,
  FileSpreadsheet,
  Trash2,
  ReceiptText,
  Delete,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CaixaStockData } from '../../types/caixastock';
import {
  formatDatePT,
  formatKz,
  getMonthKey,
  getMonthLabelPT,
  getPreviousMonthKey,
  getTodayDateString,
} from '../../utils/formatters';
import { computeCashClosure } from '../../utils/finance';
import {
  downloadCSVReport,
  downloadJSONBackup,
  validateAndParseBackup,
} from '../../utils/storage';

interface RelatoriosViewProps {
  data: CaixaStockData;
  selectedDate: string;
  isUnlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onChangePin: (newPin: string) => void;
  onArchiveMonth: (monthKey: string) => void;
  onRestoreBackup: (newData: CaixaStockData) => void;
  onClearAllData: () => void;
  onOpenExpense: () => void;
}

export const RelatoriosView: React.FC<RelatoriosViewProps> = ({
  data,
  selectedDate,
  isUnlocked,
  onUnlock,
  onLock,
  onChangePin,
  onArchiveMonth,
  onRestoreBackup,
  onClearAllData,
  onOpenExpense,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [closureMode, setClosureMode] = useState<'day' | 'month' | 'custom'>('day');
  const [customStart, setCustomStart] = useState(selectedDate);
  const [customEnd, setCustomEnd] = useState(selectedDate);

  const [archiveMonthKey, setArchiveMonthKey] = useState(() =>
    getPreviousMonthKey(getMonthKey(getTodayDateString()))
  );

  // Alterar PIN
  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPinCheck, setCurrentPinCheck] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinChangeMsg, setPinChangeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Restore / Clear feedback
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearPinConfirm, setClearPinConfirm] = useState('');

  const handlePinDigit = (digit: string) => {
    setPinError('');
    if (pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    if (next.length === 4) {
      if (next === data.reportsPin) {
        setPinInput('');
        onUnlock();
      } else {
        setPinError('PIN incorreto. Tente novamente.');
        setTimeout(() => setPinInput(''), 350);
      }
    }
  };

  const rangeBounds = useMemo(() => {
    if (closureMode === 'day') {
      return { start: selectedDate, end: selectedDate };
    }
    if (closureMode === 'month') {
      const mk = getMonthKey(selectedDate);
      return { start: `${mk}-01`, end: `${mk}-31` };
    }
    return {
      start: customStart <= customEnd ? customStart : customEnd,
      end: customEnd >= customStart ? customEnd : customStart,
    };
  }, [closureMode, selectedDate, customStart, customEnd]);

  const closure = useMemo(
    () => computeCashClosure(data, rangeBounds.start, rangeBounds.end),
    [data, rangeBounds]
  );

  const rangeExpenses = useMemo(
    () =>
      data.expenses
        .filter((e) => e.date >= rangeBounds.start && e.date <= rangeBounds.end)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.expenses, rangeBounds]
  );

  const isSelectedArchiveAlreadyDone = data.archivedMonths.some(
    (m) => m.monthKey === archiveMonthKey
  );

  const handlePinSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPinCheck !== data.reportsPin) {
      setPinChangeMsg({ type: 'err', text: 'O PIN atual está incorreto.' });
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinChangeMsg({ type: 'err', text: 'O novo PIN deve ter exatamente 4 números.' });
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinChangeMsg({ type: 'err', text: 'A confirmação do novo PIN não coincide.' });
      return;
    }
    onChangePin(newPin);
    setPinChangeMsg({ type: 'ok', text: 'PIN alterado com sucesso.' });
    setCurrentPinCheck('');
    setNewPin('');
    setConfirmNewPin('');
    setTimeout(() => {
      setShowPinForm(false);
      setPinChangeMsg(null);
    }, 1200);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = validateAndParseBackup(String(reader.result || ''));
        onRestoreBackup(parsed);
        setBackupMsg({
          type: 'ok',
          text: `Cópia de segurança restaurada (${parsed.products.length} produtos, ${parsed.sales.length} vendas).`,
        });
      } catch (err) {
        setBackupMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao ler o ficheiro JSON.',
        });
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  // Tela de Bloqueio por PIN
  if (!isUnlocked) {
    return (
      <div className="max-w-sm mx-auto py-6 sm:py-10">
        <div className="rounded-3xl bg-[#111C17] border border-emerald-900/60 p-6 shadow-2xl text-center space-y-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0E6B47]/25 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
            <Lock className="w-7 h-7" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-white">Relatórios Protegidos por PIN</h2>
            <p className="mt-1 text-xs text-[#9CB3A7]">
              Introduza o PIN de 4 dígitos para aceder ao fecho de caixa e cópias de segurança
            </p>
            {data.reportsPin === '0000' && (
              <p className="mt-2 text-xs text-[#D4AF37] font-medium">
                PIN inicial padrão: 0000
              </p>
            )}
          </div>

          {/* Indicador de 4 dígitos */}
          <div className="flex items-center justify-center gap-4">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pinInput.length;
              return (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-all ${
                    filled
                      ? 'bg-[#D4AF37] border-[#D4AF37] scale-110'
                      : 'border-emerald-800 bg-[#0A110E]'
                  }`}
                />
              );
            })}
          </div>

          {pinError && (
            <p className="text-xs font-semibold text-red-400">{pinError}</p>
          )}

          {/* Teclado Numérico Tátil */}
          <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handlePinDigit(d)}
                className="min-h-[54px] rounded-2xl bg-[#0A110E] border border-emerald-900/60 text-xl font-bold text-white hover:bg-[#16261F] hover:border-[#D4AF37]/60 active:scale-95 transition-all tabular-nums cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setPinError('');
              }}
              className="min-h-[54px] rounded-2xl bg-[#0A110E] border border-emerald-900/40 text-xs font-semibold text-[#9CB3A7] hover:text-white cursor-pointer"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => handlePinDigit('0')}
              className="min-h-[54px] rounded-2xl bg-[#0A110E] border border-emerald-900/60 text-xl font-bold text-white hover:bg-[#16261F] hover:border-[#D4AF37]/60 active:scale-95 transition-all tabular-nums cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPinInput((p) => p.slice(0, -1))}
              className="min-h-[54px] rounded-2xl bg-[#0A110E] border border-emerald-900/40 flex items-center justify-center text-[#9CB3A7] hover:text-white cursor-pointer"
              aria-label="Apagar dígito"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho Desbloqueado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F2F7F4]">
            Relatórios, Fecho de Caixa e Segurança
          </h2>
          <p className="text-xs text-[#9CB3A7]">
            Conferência Dinheiro vs Multicaixa Express, arquivo mensal e cópias de segurança locais
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPinForm((v) => !v)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-xs font-semibold text-[#DCE7E1] hover:border-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-[#D4AF37]" />
            <span>Alterar PIN</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-xs font-semibold text-[#DCE7E1] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Unlock className="w-4 h-4 text-emerald-400" />
            <span>Bloquear Aba</span>
          </button>
        </div>
      </div>

      {/* Formulário Alterar PIN */}
      {showPinForm && (
        <form
          onSubmit={handlePinSubmitForm}
          className="rounded-2xl bg-[#111C17] border border-[#D4AF37]/40 p-5 space-y-4 max-w-lg"
        >
          <h3 className="text-sm font-bold text-[#D4AF37]">Alterar PIN de 4 Dígitos</h3>
          {pinChangeMsg && (
            <div
              className={`p-3 rounded-xl text-xs ${
                pinChangeMsg.type === 'ok'
                  ? 'bg-emerald-950/60 border border-emerald-700 text-emerald-300'
                  : 'bg-red-950/60 border border-red-700 text-red-300'
              }`}
            >
              {pinChangeMsg.text}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#9CB3A7] mb-1">PIN Atual</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentPinCheck}
                onChange={(e) => setCurrentPinCheck(e.target.value.replace(/\D/g, ''))}
                placeholder="0000"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CB3A7] mb-1">Novo PIN (4 díg.)</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="1234"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CB3A7] mb-1">Confirmar Novo</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="1234"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-bold cursor-pointer"
            >
              Guardar Novo PIN
            </button>
            <button
              type="button"
              onClick={() => setShowPinForm(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#182821] text-xs font-semibold text-white cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Fecho de Caixa */}
      <section className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Fecho de Caixa</h3>
            <p className="text-xs text-[#9CB3A7]">
              Período: {formatDatePT(rangeBounds.start)}
              {rangeBounds.start !== rangeBounds.end ? ` até ${formatDatePT(rangeBounds.end)}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-xl bg-[#0A110E] border border-emerald-900/50">
              <button
                type="button"
                onClick={() => setClosureMode('day')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  closureMode === 'day' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7]'
                }`}
              >
                Dia ({formatDatePT(selectedDate)})
              </button>
              <button
                type="button"
                onClick={() => setClosureMode('month')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  closureMode === 'month' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7]'
                }`}
              >
                Mês ({getMonthLabelPT(getMonthKey(selectedDate))})
              </button>
              <button
                type="button"
                onClick={() => setClosureMode('custom')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  closureMode === 'custom' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7]'
                }`}
              >
                Intervalo
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenExpense}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#16261F] border border-emerald-800/60 text-xs font-semibold text-white hover:border-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ReceiptText className="w-3.5 h-3.5 text-amber-400" />
              <span>+ Despesa</span>
            </button>
          </div>
        </div>

        {closureMode === 'custom' && (
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-[#9CB3A7]">
              <span>De:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0A110E] border border-emerald-900/60 text-white tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-[#9CB3A7]">
              <span>Até:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0A110E] border border-emerald-900/60 text-white tabular-nums"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Caixa Dinheiro */}
          <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#9CB3A7]">Dinheiro Físico</span>
              <Banknote className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xl font-bold text-white tabular-nums">
              {formatKz(closure.cashNetBalance)}
            </p>
            <div className="pt-2 border-t border-emerald-900/40 space-y-1 text-xs text-[#9CB3A7] tabular-nums">
              <div className="flex justify-between">
                <span>Vendas Dinheiro:</span>
                <span className="text-[#DCE7E1]">+{formatKz(closure.cashSales)}</span>
              </div>
              <div className="flex justify-between">
                <span>Fiados Recebidos:</span>
                <span className="text-[#DCE7E1]">+{formatKz(closure.cashFiadosReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span>Despesas em Dinheiro:</span>
                <span className="text-amber-400">-{formatKz(closure.cashExpenses)}</span>
              </div>
              {closure.cashAbsorbedByMonthly > 0 && (
                <div className="flex justify-between text-[#D4AF37]">
                  <span>Coberto pelo Saldo Mensal:</span>
                  <span>+{formatKz(closure.cashAbsorbedByMonthly)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Multicaixa Express */}
          <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#9CB3A7]">Multicaixa Express</span>
              <Smartphone className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <p className="text-xl font-bold text-white tabular-nums">
              {formatKz(closure.mcxNetBalance)}
            </p>
            <div className="pt-2 border-t border-emerald-900/40 space-y-1 text-xs text-[#9CB3A7] tabular-nums">
              <div className="flex justify-between">
                <span>Vendas MCX:</span>
                <span className="text-[#DCE7E1]">+{formatKz(closure.mcxSales)}</span>
              </div>
              <div className="flex justify-between">
                <span>Fiados Recebidos MCX:</span>
                <span className="text-[#DCE7E1]">+{formatKz(closure.mcxFiadosReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span>Despesas MCX:</span>
                <span className="text-amber-400">-{formatKz(closure.mcxExpenses)}</span>
              </div>
              {closure.mcxAbsorbedByMonthly > 0 && (
                <div className="flex justify-between text-[#D4AF37]">
                  <span>Coberto pelo Saldo Mensal:</span>
                  <span>+{formatKz(closure.mcxAbsorbedByMonthly)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Resumo Despesas & Lucro */}
          <div className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#9CB3A7]">Resultado do Período</span>
              <ReceiptText className="w-4 h-4 text-amber-400" />
            </div>
            <p
              className={`text-xl font-bold tabular-nums ${
                closure.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatKz(closure.netProfit)}
            </p>
            <div className="pt-2 border-t border-emerald-900/40 space-y-1 text-xs text-[#9CB3A7] tabular-nums">
              <div className="flex justify-between">
                <span>Lucro Bruto Realizado:</span>
                <span className="text-[#DCE7E1]">{formatKz(closure.grossProfit)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Despesas:</span>
                <span className="text-amber-400">-{formatKz(closure.totalExpenses)}</span>
              </div>
              {closure.profitAbsorbedByMonthly > 0 && (
                <div className="flex justify-between text-[#D4AF37]">
                  <span>Descontado no Lucro Mensal:</span>
                  <span>+{formatKz(closure.profitAbsorbedByMonthly)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Compras de Stock:</span>
                <span className="text-[#DCE7E1]">{formatKz(closure.totalStockPurchases)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Lista de Despesas no Período */}
        {rangeExpenses.length > 0 && (
          <div className="pt-2">
            <p className="text-xs font-semibold text-[#9CB3A7] mb-2">
              Despesas registadas no período ({rangeExpenses.length})
            </p>
            <div className="divide-y divide-emerald-900/40 rounded-xl bg-[#0A110E] border border-emerald-900/40 px-4">
              {rangeExpenses.map((exp) => (
                <div key={exp.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-white">{exp.description}</span>
                    <span className="text-[#9CB3A7] ml-2">
                      · {exp.category} · {formatDatePT(exp.date)} ·{' '}
                      {exp.paymentMethod === 'mcx' ? 'MCX' : 'Dinheiro'}
                    </span>
                  </div>
                  <span className="font-bold text-amber-400 tabular-nums shrink-0">
                    -{formatKz(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Arquivamento Mensal */}
      <section className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#D4AF37]" />
              <span>Arquivamento Mensal</span>
            </h3>
            <p className="text-xs text-[#9CB3A7]">
              Guarde um registo definitivo dos meses encerrados. Ao mudar de mês, os lucros anteriores passam automaticamente para a área separada Lucros de Meses Passados.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="month"
              value={archiveMonthKey}
              onChange={(e) => e.target.value && setArchiveMonthKey(e.target.value)}
              className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums"
            />
            <button
              type="button"
              disabled={isSelectedArchiveAlreadyDone}
              onClick={() => onArchiveMonth(archiveMonthKey)}
              className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs sm:text-sm font-bold hover:bg-[#E0BE4C] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              {isSelectedArchiveAlreadyDone ? 'Já Arquivado' : 'Arquivar Mês'}
            </button>
          </div>
        </div>

        {data.archivedMonths.length === 0 ? (
          <p className="text-xs text-[#9CB3A7] py-2">
            Nenhum mês arquivado ainda. Os lucros de meses passados permanecem separados do mês atual.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.archivedMonths.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#D4AF37]">{m.monthLabel}</span>
                  <span className="text-[#9CB3A7]">Arquivado em {formatDatePT(m.archivedAt.slice(0, 10))}</span>
                </div>
                <div className="flex justify-between text-[#9CB3A7] tabular-nums">
                  <span>Entradas (Dinheiro + MCX):</span>
                  <span className="text-white font-semibold">
                    {formatKz(m.totalCashIn + m.totalMcxIn)}
                  </span>
                </div>
                <div className="flex justify-between text-[#9CB3A7] tabular-nums">
                  <span>Despesas Operacionais:</span>
                  <span className="text-amber-400">-{formatKz(m.totalExpenses)}</span>
                </div>
                <div className="flex justify-between text-[#9CB3A7] tabular-nums">
                  <span>Lucro Líquido Arquivado:</span>
                  <span className="text-emerald-400 font-bold">{formatKz(m.netProfit)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Exportação & Cópias de Segurança (.json / .csv) */}
      <section className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-white">
            Cópias de Segurança e Exportação (100% Local)
          </h3>
          <p className="text-xs text-[#9CB3A7]">
            Exporte todos os seus dados em JSON para guardar no telemóvel ou transferir para outro aparelho, ou exporte relatórios em CSV.
          </p>
        </div>

        {backupMsg && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              backupMsg.type === 'ok'
                ? 'bg-emerald-950/60 border border-emerald-700 text-emerald-300'
                : 'bg-red-950/60 border border-red-700 text-red-300'
            }`}
          >
            {backupMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{backupMsg.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              downloadJSONBackup(data, getTodayDateString());
              setBackupMsg({ type: 'ok', text: 'Cópia de segurança (.json) descarregada.' });
            }}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0E6B47] text-white text-xs sm:text-sm font-semibold hover:bg-[#138559] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Exportar Cópia de Segurança (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#16261F] border border-[#D4AF37]/50 text-[#D4AF37] text-xs sm:text-sm font-semibold hover:bg-[#1E3329] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Restaurar Cópia de Segurança (.json)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJSON}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => downloadCSVReport(data, getTodayDateString())}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#16261F] border border-emerald-900/60 text-[#DCE7E1] text-xs sm:text-sm font-semibold hover:bg-[#1E3329] flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Exportar Relatório (.csv)</span>
          </button>
        </div>

        {/* Limpeza de Dados */}
        <div className="pt-4 border-t border-emerald-900/40">
          {!showClearConfirm ? (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-red-950/40 border border-red-800/50 text-xs font-semibold text-red-300 hover:bg-red-900/50 inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Limpar Todos os Dados</span>
            </button>
          ) : (
            <div className="p-4 rounded-xl bg-red-950/40 border border-red-700/60 space-y-3 max-w-md">
              <p className="text-xs font-semibold text-red-200">
                Atenção: Esta ação apaga todos os produtos, vendas, fiados e histórico deste aparelho (e ao sincronizar apaga também os dados antigos da nuvem para manter apenas os novos). Confirme o seu PIN atual para continuar:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={clearPinConfirm}
                  onChange={(e) => setClearPinConfirm(e.target.value.replace(/\D/g, ''))}
                  placeholder="PIN"
                  className="w-28 min-h-[42px] px-3 rounded-xl bg-[#0A110E] border border-red-700/60 text-sm text-white text-center tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (clearPinConfirm === data.reportsPin) {
                      onClearAllData();
                      setShowClearConfirm(false);
                      setClearPinConfirm('');
                      setBackupMsg({
                        type: 'ok',
                        text: 'Dados antigos limpos. Os novos registos substituirão a nuvem ao sincronizar.',
                      });
                    } else {
                      setBackupMsg({ type: 'err', text: 'PIN incorreto para limpeza de dados.' });
                    }
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-500 cursor-pointer"
                >
                  Confirmar Limpeza
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowClearConfirm(false);
                    setClearPinConfirm('');
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#182821] text-xs font-semibold text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
