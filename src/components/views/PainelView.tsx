import React from 'react';
import {
  Calendar,
  Landmark,
  TrendingUp,
  Package,
  Coins,
  ShoppingBag,
  PlusCircle,
  ReceiptText,
  AlertTriangle,
  Clock,
  SlidersHorizontal,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Crown,
  LogIn,
  Clock as ClockIcon,
  Bell,
  BellRing,
  Wallet,
} from 'lucide-react';
import { AppTab, CaixaStockData, Product, UserAccount } from '../../types/caixastock';
import {
  formatDatePT,
  formatKz,
  formatStockBreakdown,
  formatTimePT,
  getTodayDateString,
} from '../../utils/formatters';
import {
  computePastMonthsProfitMetrics,
  computePeriodMetrics,
  computeStockMetrics,
  resolveFiadoStatus,
} from '../../utils/finance';

interface PainelViewProps {
  data: CaixaStockData;
  selectedDate: string;
  userAccount: UserAccount | null;
  hasActiveSubscription: boolean;
  isCreator: boolean;
  isOnline: boolean;
  onChangeDate: (date: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenSale: (product?: Product | null) => void;
  onOpenRestock: (product?: Product | null) => void;
  onOpenNewProduct: () => void;
  onOpenExpense: () => void;
  onOpenAdjustCapital: () => void;
  onOpenPastMonthsModal: () => void;
  onRequestLowStockNotifications: () => void;
  lowStockNotifPermission: NotificationPermission;
  onOpenSubscription: () => void;
  onGoogleLogin: () => void;
}

export const PainelView: React.FC<PainelViewProps> = ({
  data,
  selectedDate,
  userAccount,
  hasActiveSubscription,
  isCreator,
  isOnline,
  onChangeDate,
  onNavigateTab,
  onOpenSale,
  onOpenRestock,
  onOpenNewProduct,
  onOpenExpense,
  onOpenAdjustCapital,
  onOpenPastMonthsModal,
  onRequestLowStockNotifications,
  lowStockNotifPermission,
  onOpenSubscription,
  onGoogleLogin,
}) => {
  const todayStr = getTodayDateString();
  const stockSummary = computeStockMetrics(data.products);
  const periodMetrics = computePeriodMetrics(data, selectedDate);
  const pastMonthsMetrics = computePastMonthsProfitMetrics(data, selectedDate);

  const pendingFiados = data.fiados.filter((f) => f.status !== 'paid');
  const pendingFiadosTotal = pendingFiados.reduce((acc, f) => acc + f.totalAmount, 0);
  const overdueFiadosCount = pendingFiados.filter(
    (f) => resolveFiadoStatus(f, todayStr) === 'overdue'
  ).length;

  // Timeline of operations on selectedDate
  const daySales = data.sales.filter((s) => s.date === selectedDate);
  const dayFiadoPayments = data.fiados.filter(
    (f) => f.status === 'paid' && f.paidDate === selectedDate
  );
  const dayExpenses = data.expenses.filter((e) => e.date === selectedDate);
  const dayPurchases = data.stockPurchases.filter((sp) => sp.date === selectedDate);

  type ActivityItem = {
    id: string;
    time: string;
    title: string;
    subtitle: string;
    amount: number;
    kind: 'sale' | 'fiado_in' | 'expense' | 'purchase';
  };

  const activities: ActivityItem[] = [
    ...daySales.map((s) => ({
      id: `sale-${s.id}`,
      time: s.createdAt,
      title: `Venda · ${s.productName}`,
      subtitle: `${s.quantityUnits} un · ${
        s.paymentMethod === 'cash'
          ? 'Dinheiro'
          : s.paymentMethod === 'mcx'
            ? 'Multicaixa Express'
            : 'Fiado'
      } · Lucro ${formatKz(s.profitAmount)}`,
      amount: s.totalAmount,
      kind: 'sale' as const,
    })),
    ...dayFiadoPayments.map((f) => ({
      id: `fiado-${f.id}`,
      time: f.paidAt || f.createdAt,
      title: `Fiado Recebido · ${f.customerName}`,
      subtitle: `${
        f.paymentMethodPaid === 'mcx' ? 'Multicaixa Express' : 'Dinheiro'
      } · Capital +${formatKz(f.capitalPortion)}`,
      amount: f.totalAmount,
      kind: 'fiado_in' as const,
    })),
    ...dayExpenses.map((e) => ({
      id: `exp-${e.id}`,
      time: e.createdAt,
      title: `Despesa · ${e.description}`,
      subtitle: `${e.category} · ${
        e.paymentMethod === 'mcx' ? 'Multicaixa Express' : 'Dinheiro'
      }`,
      amount: -e.amount,
      kind: 'expense' as const,
    })),
    ...dayPurchases.map((sp) => ({
      id: `sp-${sp.id}`,
      time: sp.createdAt,
      title: `Reposição · ${sp.productName}`,
      subtitle: `+${sp.quantityUnits} un · Custo real ${formatKz(sp.unitCostCalculated, true)}/un`,
      amount: -sp.totalCost,
      kind: 'purchase' as const,
    })),
  ].sort((a, b) => b.time.localeCompare(a.time));

  return (
    <div className="space-y-6">
      {/* Chamada Principal para Login Google / Assinatura */}
      {!userAccount ? (
        <div className="rounded-2xl bg-gradient-to-r from-[#11241B] via-[#111C17] to-[#1C1A10] border border-[#D4AF37]/50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                Entre com o Google para proteger os seus dados na nuvem
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Os seus dados atuais do aparelho serão preservados e sincronizados automaticamente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isOnline}
              onClick={onGoogleLogin}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs sm:text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>{isOnline ? 'Entrar com Google' : 'Sem Rede (Local)'}</span>
            </button>
          </div>
        </div>
      ) : !isCreator && !hasActiveSubscription ? (
        <div className="rounded-2xl bg-gradient-to-r from-[#13221A] via-[#111C17] to-[#231C0D] border border-[#D4AF37]/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] shrink-0">
              {userAccount.subscriptionStatus === 'pending' ? (
                <ClockIcon className="w-5 h-5" />
              ) : (
                <Crown className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                {userAccount.subscriptionStatus === 'pending'
                  ? 'Assinatura em Análise (até 12h)'
                  : userAccount.subscriptionStatus === 'expired'
                    ? 'A sua assinatura expirou · Renove para continuar a registar'
                    : 'Ative a sua assinatura CaixaStock (6 ou 12 meses)'}
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                {userAccount.subscriptionStatus === 'pending'
                  ? 'Recebemos o seu comprovativo. Se já recebeu o código de ativação por e-mail, toque ao lado para inserir.'
                  : 'Explore todas as ferramentas agora e ative o plano de 6 ou 12 meses para registar produtos, vendas e despesas.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSubscription}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs sm:text-sm font-extrabold hover:bg-[#E0BE4C] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Crown className="w-4 h-4" />
            <span>
              {userAccount.subscriptionStatus === 'pending'
                ? 'Inserir Código / Estado'
                : 'Ativar Assinatura'}
            </span>
          </button>
        </div>
      ) : null}

      {/* Barra de Data & Ações Rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111C17] border border-emerald-900/50 rounded-2xl p-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/25 border border-emerald-800/60 flex items-center justify-center text-[#D4AF37] shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-[#9CB3A7]">Data de Referência</p>
            <div className="flex items-center gap-2 mt-0.5">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onChangeDate(e.target.value)}
                className="bg-[#0A110E] border border-emerald-900/60 rounded-lg px-2.5 py-1 text-sm font-semibold text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                aria-label="Selecionar data"
              />
              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => onChangeDate(todayStr)}
                  className="px-2.5 py-1 rounded-lg bg-[#0E6B47]/40 text-xs font-semibold text-[#D4AF37] hover:bg-[#0E6B47]/60 cursor-pointer"
                >
                  Hoje
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenSale(null)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] font-bold text-sm hover:bg-[#E0BE4C] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Nova Venda</span>
          </button>
          <button
            type="button"
            onClick={() => (data.products.length > 0 ? onOpenRestock(null) : onOpenNewProduct())}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0E6B47] text-white font-semibold text-sm hover:bg-[#138559] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{data.products.length > 0 ? 'Repor Stock' : 'Novo Produto'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenExpense}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-[#DCE7E1] font-semibold text-sm hover:bg-[#1D3128] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ReceiptText className="w-4 h-4 text-amber-400" />
            <span>Despesa</span>
          </button>
        </div>
      </div>

      {/* Bloco Principal de Indicadores Financeiros */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Capital Líquido */}
        <div className="rounded-2xl bg-[#111C17] border border-[#D4AF37]/40 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9CB3A7]">Capital Líquido Disponível</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#D4AF37] tabular-nums tracking-tight">
                {formatKz(data.capitalLiquid)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center text-[#D4AF37] shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-emerald-900/40 flex items-center justify-between gap-2">
            <span className="text-xs text-[#9CB3A7]">Fundo de reinvestimento</span>
            <button
              type="button"
              onClick={onOpenAdjustCapital}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#1A2D24] border border-emerald-800/60 text-xs font-semibold text-[#F2F7F4] hover:border-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Ajustar</span>
            </button>
          </div>
        </div>

        {/* Lucro Diário */}
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9CB3A7]">
                Lucro Diário · {formatDatePT(selectedDate)}
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${
                  periodMetrics.dailyProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatKz(periodMetrics.dailyProfit)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/25 flex items-center justify-center text-emerald-400 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-emerald-900/40 text-xs text-[#9CB3A7] tabular-nums">
            <span>
              Bruto {formatKz(periodMetrics.dailyGrossProfit)} · Despesas{' '}
              {formatKz(periodMetrics.dailyExpenses)}
            </span>
            {periodMetrics.dailyAbsorbedByMonthly > 0 && (
              <span className="block mt-0.5 text-[#D4AF37]">
                {formatKz(periodMetrics.dailyAbsorbedByMonthly)} descontado no Lucro Mensal
              </span>
            )}
          </div>
        </div>

        {/* Lucro Semanal */}
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9CB3A7]">
                Lucro Semanal · Dom a Sáb
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${
                  periodMetrics.weeklyProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatKz(periodMetrics.weeklyProfit)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/25 flex items-center justify-center text-emerald-400 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-4 pt-3 border-t border-emerald-900/40 text-xs text-[#9CB3A7] tabular-nums">
            Bruto {formatKz(periodMetrics.weeklyGrossProfit)} · Despesas{' '}
            {formatKz(periodMetrics.weeklyExpenses)}
          </p>
        </div>

        {/* Lucro Mensal */}
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#9CB3A7]">Lucro Mensal</p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${
                  periodMetrics.monthlyProfitTotal >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatKz(periodMetrics.monthlyProfitTotal)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/25 flex items-center justify-center text-emerald-400 shrink-0">
              <Coins className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-4 pt-3 border-t border-emerald-900/40 text-xs text-[#9CB3A7] tabular-nums">
            Bruto {formatKz(periodMetrics.monthlyGrossProfitBase)} · Despesas{' '}
            {formatKz(periodMetrics.monthlyExpensesBase)}
          </p>
        </div>
      </div>

      {/* Área Separada: Lucros de Meses Passados (Visual Amarelo do Aplicativo, abaixo do Lucro Mensal) */}
      <div className="rounded-2xl bg-gradient-to-r from-[#2D2407] via-[#1E1807] to-[#151A12] border-2 border-[#D4AF37] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#D4AF37] flex items-center justify-center text-[#0A110E] shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs sm:text-sm font-bold text-[#FFE169]">
                Lucros de Meses Passados
              </p>
              <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[10px] font-bold text-[#FFE169] uppercase tracking-wide">
                Conta Separada
              </span>
            </div>
            <p className="mt-1 text-2xl sm:text-3xl font-black text-[#FFE169] tabular-nums tracking-tight">
              {formatKz(pastMonthsMetrics.availableBalance)}
            </p>
            <p className="mt-0.5 text-xs text-[#E8DBA8] tabular-nums">
              Acumulado anterior: {formatKz(pastMonthsMetrics.totalAccumulated)} · Retirado/Despesas:{' '}
              {formatKz(pastMonthsMetrics.totalUsed)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPastMonthsModal}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs sm:text-sm font-extrabold hover:bg-[#FFE169] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <Wallet className="w-4 h-4" />
          <span>Gerir / Retirar Saldo</span>
        </button>
      </div>

      {/* Segunda Linha: Património de Stock & Fiados */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#9CB3A7]">Stock Restante (em Custo)</p>
            <p className="mt-1 text-xl font-bold text-white tabular-nums">
              {formatKz(stockSummary.remainingStockCost)}
            </p>
            <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
              {stockSummary.totalUnits} unidades em {data.products.length} produtos
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#16261F] flex items-center justify-center text-[#9CB3A7] shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#9CB3A7]">Lucro Potencial do Stock</p>
            <p className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">
              {formatKz(stockSummary.potentialProfit)}
            </p>
            <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
              Valor de venda: {formatKz(stockSummary.potentialRevenue)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/20 flex items-center justify-center text-emerald-400 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('fiados')}
          className="text-left rounded-2xl bg-[#111C17] border border-emerald-900/50 hover:border-[#D4AF37]/60 p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div>
            <p className="text-xs text-[#9CB3A7]">Fiados a Receber</p>
            <p className="mt-1 text-xl font-bold text-[#D4AF37] tabular-nums">
              {formatKz(pendingFiadosTotal)}
            </p>
            <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
              {pendingFiados.length} pendentes
              {overdueFiadosCount > 0 && (
                <span className="text-red-400 font-semibold">
                  {' '}
                  · {overdueFiadosCount} em atraso
                </span>
              )}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center text-[#D4AF37] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Alertas de Stock Baixo & Movimentos do Dia */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Alertas de Stock Baixo */}
        <section
          className={`rounded-2xl p-5 border ${
            stockSummary.lowStockProducts.length > 0
              ? 'bg-gradient-to-b from-red-950/35 to-[#111C17] border-red-500/70'
              : 'bg-[#111C17] border-emerald-900/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <h3
              className={`text-base font-extrabold flex items-center gap-2 ${
                stockSummary.lowStockProducts.length > 0 ? 'text-red-400' : 'text-[#F2F7F4]'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                  stockSummary.lowStockProducts.length > 0
                    ? 'bg-red-600 text-white'
                    : 'bg-red-950/60 text-red-500'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </span>
              <span>Alertas de Stock Baixo</span>
              {stockSummary.lowStockProducts.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-xs font-extrabold tabular-nums">
                  {stockSummary.lowStockProducts.length}
                </span>
              )}
            </h3>

            <div className="flex items-center gap-2">
              {typeof window !== 'undefined' && 'Notification' in window && (
                <button
                  type="button"
                  onClick={onRequestLowStockNotifications}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    lowStockNotifPermission === 'granted'
                      ? 'bg-red-950/60 border border-red-500/50 text-red-300'
                      : 'bg-red-600 text-white hover:bg-red-500'
                  }`}
                >
                  {lowStockNotifPermission === 'granted' ? (
                    <>
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Alertas no Telemóvel Ativos</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-3.5 h-3.5" />
                      <span>Ativar Alertas Telemóvel</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('stock')}
                className="text-xs font-semibold text-[#D4AF37] hover:underline cursor-pointer"
              >
                Ver todo o stock
              </button>
            </div>
          </div>

          {data.products.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-[#9CB3A7]">
                Ainda não existem produtos registados no CaixaStock.
              </p>
              <button
                type="button"
                onClick={onOpenNewProduct}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0E6B47] text-white text-sm font-semibold hover:bg-[#138559] cursor-pointer"
              >
                Registar Primeiro Produto
              </button>
            </div>
          ) : stockSummary.lowStockProducts.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#9CB3A7]">
              Todos os produtos têm stock acima do limite mínimo.
            </div>
          ) : (
            <div className="space-y-2.5">
              {stockSummary.lowStockProducts.slice(0, 6).map((product) => (
                <div
                  key={product.id}
                  className="p-3 rounded-xl bg-red-950/30 border border-red-500/50 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-red-600/25 border border-red-500/60 flex items-center justify-center text-red-400 shrink-0">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-red-300 truncate">
                        {product.name}
                      </p>
                      <p className="text-xs font-bold text-red-400 tabular-nums">
                        {product.stockUnits === 0
                          ? `SEM STOCK (${formatStockBreakdown(0, product.unitsPerBox)})`
                          : `STOCK BAIXO: ${formatStockBreakdown(
                              product.stockUnits,
                              product.unitsPerBox
                            )} · Limite ≤ ${product.lowStockThreshold}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenRestock(product)}
                      className="min-h-[40px] min-w-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-500 inline-flex items-center gap-1 cursor-pointer"
                      aria-label={`Repor ${product.name}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Repor</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Movimentos do Dia */}
        <section className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#F2F7F4]">
              Movimentos de {formatDatePT(selectedDate)}
            </h3>
            <span className="text-xs text-[#9CB3A7] tabular-nums">
              {activities.length} {activities.length === 1 ? 'registo' : 'registos'}
            </span>
          </div>

          {activities.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#9CB3A7]">
              Sem vendas, recebimentos ou despesas registados para esta data.
            </div>
          ) : (
            <div className="divide-y divide-emerald-900/40 max-h-[340px] overflow-y-auto pr-1">
              {activities.map((item) => {
                const isPositive = item.amount >= 0;
                return (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isPositive
                            ? 'bg-[#0E6B47]/25 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                        <p className="text-xs text-[#9CB3A7] truncate">
                          {formatTimePT(item.time)} · {item.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        isPositive ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {isPositive ? `+${formatKz(item.amount)}` : formatKz(item.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
