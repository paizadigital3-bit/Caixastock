import { CaixaStockData, Fiado, FiadoStatus, Product } from '../types/caixastock';
import { getMonthKey, getWeekBounds } from './formatters';

export interface StockSummary {
  remainingStockCost: number;
  potentialRevenue: number;
  potentialProfit: number;
  totalUnits: number;
  lowStockProducts: Product[];
  outOfStockCount: number;
}

export function computeStockMetrics(products: Product[]): StockSummary {
  let remainingStockCost = 0;
  let potentialRevenue = 0;
  let potentialProfit = 0;
  let totalUnits = 0;
  let outOfStockCount = 0;
  const lowStockProducts: Product[] = [];

  for (const p of products) {
    const units = Math.max(0, p.stockUnits);
    totalUnits += units;
    const costVal = units * p.unitCostReal;
    const effectiveUnitSalePrice =
      p.unitPrice > 0
        ? p.unitPrice
        : p.boxPrice > 0 && p.unitsPerBox > 0
          ? p.boxPrice / p.unitsPerBox
          : 0;
    const revVal = units * effectiveUnitSalePrice;
    remainingStockCost += costVal;
    potentialRevenue += revVal;
    potentialProfit += revVal - costVal;

    if (units === 0) {
      outOfStockCount++;
    }
    if (units <= p.lowStockThreshold) {
      lowStockProducts.push(p);
    }
  }

  return {
    remainingStockCost,
    potentialRevenue,
    potentialProfit,
    totalUnits,
    lowStockProducts,
    outOfStockCount,
  };
}

export function resolveFiadoStatus(fiado: Fiado, referenceDateStr: string): FiadoStatus {
  if (fiado.status === 'paid') return 'paid';
  if (fiado.dueDate < referenceDateStr) return 'overdue';
  return 'pending';
}

function sumRealizedProfitInRange(
  data: CaixaStockData,
  startDate: string,
  endDate: string
): { grossProfit: number; cashIn: number; mcxIn: number; salesCount: number } {
  let grossProfit = 0;
  let cashIn = 0;
  let mcxIn = 0;
  let salesCount = 0;

  for (const sale of data.sales) {
    const saleDate = (sale.date || '').slice(0, 10);
    if (saleDate >= startDate && saleDate <= endDate) {
      salesCount++;
      if (sale.paymentMethod === 'cash') {
        grossProfit += sale.profitAmount;
        cashIn += sale.totalAmount;
      } else if (sale.paymentMethod === 'mcx') {
        grossProfit += sale.profitAmount;
        mcxIn += sale.totalAmount;
      }
    }
  }

  for (const fiado of data.fiados) {
    const paidDate = (fiado.paidDate || '').slice(0, 10);
    if (fiado.status === 'paid' && paidDate && paidDate >= startDate && paidDate <= endDate) {
      grossProfit += fiado.profitPortion;
      if (fiado.paymentMethodPaid === 'cash') {
        cashIn += fiado.totalAmount;
      } else if (fiado.paymentMethodPaid === 'mcx') {
        mcxIn += fiado.totalAmount;
      }
    }
  }

  return { grossProfit, cashIn, mcxIn, salesCount };
}

function sumExpensesInRange(
  data: CaixaStockData,
  startDate: string,
  endDate: string
): { totalExpenses: number; cashExpenses: number; mcxExpenses: number } {
  let totalExpenses = 0;
  let cashExpenses = 0;
  let mcxExpenses = 0;

  for (const exp of data.expenses) {
    const expDate = (exp.date || '').slice(0, 10);
    if (expDate >= startDate && expDate <= endDate) {
      totalExpenses += exp.amount;
      if (exp.paymentMethod === 'cash') {
        cashExpenses += exp.amount;
      } else {
        mcxExpenses += exp.amount;
      }
    }
  }

  return { totalExpenses, cashExpenses, mcxExpenses };
}

interface ChronologicalSummary {
  runningProfit: number;
  profitAbsorbedByMonthly: number;
  runningCash: number;
  cashAbsorbedByMonthly: number;
  runningMcx: number;
  mcxAbsorbedByMonthly: number;
}

function simulateChronologicalRange(
  data: CaixaStockData,
  startDate: string,
  endDate: string,
  initialProfit = 0
): ChronologicalSummary {
  type ChronEvent =
    | {
        date: string;
        ts: string;
        order: 0;
        kind: 'inflow';
        profitDelta: number;
        cashDelta: number;
        mcxDelta: number;
      }
    | {
        date: string;
        ts: string;
        order: 1;
        kind: 'expense';
        amount: number;
        method: 'cash' | 'mcx';
      };

  const events: ChronEvent[] = [];

  for (const sale of data.sales) {
    const saleDate = (sale.date || '').slice(0, 10);
    if (saleDate >= startDate && saleDate <= endDate) {
      if (sale.paymentMethod === 'cash' || sale.paymentMethod === 'mcx') {
        events.push({
          date: saleDate,
          ts: sale.createdAt || '',
          order: 0,
          kind: 'inflow',
          profitDelta: sale.profitAmount,
          cashDelta: sale.paymentMethod === 'cash' ? sale.totalAmount : 0,
          mcxDelta: sale.paymentMethod === 'mcx' ? sale.totalAmount : 0,
        });
      }
    }
  }

  for (const fiado of data.fiados) {
    const paidDate = (fiado.paidDate || '').slice(0, 10);
    if (fiado.status === 'paid' && paidDate && paidDate >= startDate && paidDate <= endDate) {
      events.push({
        date: paidDate,
        ts: fiado.paidAt || fiado.createdAt || '',
        order: 0,
        kind: 'inflow',
        profitDelta: fiado.profitPortion,
        cashDelta: fiado.paymentMethodPaid === 'cash' ? fiado.totalAmount : 0,
        mcxDelta: fiado.paymentMethodPaid === 'mcx' ? fiado.totalAmount : 0,
      });
    }
  }

  for (const exp of data.expenses) {
    const expDate = (exp.date || '').slice(0, 10);
    if (expDate >= startDate && expDate <= endDate) {
      events.push({
        date: expDate,
        ts: exp.createdAt || '',
        order: 1,
        kind: 'expense',
        amount: exp.amount,
        method: exp.paymentMethod,
      });
    }
  }

  events.sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    const t = a.ts.localeCompare(b.ts);
    if (t !== 0) return t;
    return a.order - b.order;
  });

  let runningProfit = Math.max(0, initialProfit);
  let profitAbsorbedByMonthly = 0;
  let runningCash = 0;
  let cashAbsorbedByMonthly = 0;
  let runningMcx = 0;
  let mcxAbsorbedByMonthly = 0;

  for (const ev of events) {
    if (ev.kind === 'inflow') {
      runningProfit += ev.profitDelta;
      runningCash += ev.cashDelta;
      runningMcx += ev.mcxDelta;
    } else {
      if (runningProfit >= ev.amount) {
        runningProfit -= ev.amount;
      } else {
        profitAbsorbedByMonthly += ev.amount - Math.max(0, runningProfit);
        runningProfit = 0;
      }

      if (ev.method === 'cash') {
        if (runningCash >= ev.amount) {
          runningCash -= ev.amount;
        } else {
          cashAbsorbedByMonthly += ev.amount - Math.max(0, runningCash);
          runningCash = 0;
        }
      } else {
        if (runningMcx >= ev.amount) {
          runningMcx -= ev.amount;
        } else {
          mcxAbsorbedByMonthly += ev.amount - Math.max(0, runningMcx);
          runningMcx = 0;
        }
      }
    }
  }

  return {
    runningProfit: Math.max(0, runningProfit),
    profitAbsorbedByMonthly,
    runningCash: Math.max(0, runningCash),
    cashAbsorbedByMonthly,
    runningMcx: Math.max(0, runningMcx),
    mcxAbsorbedByMonthly,
  };
}

export const PAST_MONTHS_CUTOFF_KEY = '2026-12';

export interface PeriodMetrics {
  dailyGrossProfit: number;
  dailyExpenses: number;
  dailyProfit: number;
  dailyAbsorbedByMonthly: number;
  weeklyStartDate: string;
  weeklyEndDate: string;
  weeklyGrossProfit: number;
  weeklyExpenses: number;
  weeklyProfit: number;
  currentMonthKey: string;
  monthlyGrossProfitBase: number;
  monthlyExpensesBase: number;
  monthlyNetBase: number;
  monthlyProfitTotal: number;
}

function getTransitionBaselineCarryForDec2026(
  data: CaixaStockData,
  monthKey: string
): number {
  if (monthKey !== PAST_MONTHS_CUTOFF_KEY) return 0;
  const prevMonthKey = '2026-11';
  if (data.archivedMonths.some((m) => m.monthKey === prevMonthKey)) return 0;
  const prevSales = sumRealizedProfitInRange(data, `${prevMonthKey}-01`, `${prevMonthKey}-31`);
  const prevExp = sumExpensesInRange(data, `${prevMonthKey}-01`, `${prevMonthKey}-31`);
  return Math.max(0, prevSales.grossProfit - prevExp.totalExpenses);
}

export function computePeriodMetrics(data: CaixaStockData, selectedDate: string): PeriodMetrics {
  const dailySales = sumRealizedProfitInRange(data, selectedDate, selectedDate);
  const dailyExp = sumExpensesInRange(data, selectedDate, selectedDate);
  const dailyChron = simulateChronologicalRange(data, selectedDate, selectedDate);

  const week = getWeekBounds(selectedDate);
  const weeklySales = sumRealizedProfitInRange(data, week.start, week.end);
  const weeklyExp = sumExpensesInRange(data, week.start, week.end);
  const weeklyChron = simulateChronologicalRange(data, week.start, week.end);

  const currentMonthKey = getMonthKey(selectedDate);
  const monthStart = `${currentMonthKey}-01`;
  const monthEnd = `${currentMonthKey}-31`;

  const monthlySales = sumRealizedProfitInRange(data, monthStart, monthEnd);
  const monthlyExp = sumExpensesInRange(data, monthStart, monthEnd);
  const monthlyNetBase = monthlySales.grossProfit - monthlyExp.totalExpenses;

  const transitionCarry = getTransitionBaselineCarryForDec2026(data, currentMonthKey);
  const monthlyChron = simulateChronologicalRange(
    data,
    monthStart,
    monthEnd,
    transitionCarry
  );

  return {
    dailyGrossProfit: dailySales.grossProfit,
    dailyExpenses: dailyExp.totalExpenses,
    dailyProfit: dailyChron.runningProfit,
    dailyAbsorbedByMonthly: dailyChron.profitAbsorbedByMonthly,
    weeklyStartDate: week.start,
    weeklyEndDate: week.end,
    weeklyGrossProfit: weeklySales.grossProfit,
    weeklyExpenses: weeklyExp.totalExpenses,
    weeklyProfit: weeklyChron.runningProfit,
    currentMonthKey,
    monthlyGrossProfitBase: monthlySales.grossProfit,
    monthlyExpensesBase: monthlyExp.totalExpenses,
    monthlyNetBase,
    monthlyProfitTotal: monthlyChron.runningProfit,
  };
}

export interface PastMonthsProfitBreakdownItem {
  monthKey: string;
  grossProfit: number;
  expenses: number;
  netProfit: number;
}

export interface PastMonthsProfitMetrics {
  currentMonthKey: string;
  totalAccumulated: number;
  totalUsed: number;
  availableBalance: number;
  monthsBreakdown: PastMonthsProfitBreakdownItem[];
}

export function computePastMonthsProfitMetrics(
  data: CaixaStockData,
  referenceDate: string
): PastMonthsProfitMetrics {
  const currentMonthKey = getMonthKey(referenceDate);
  const monthSet = new Set<string>();

  for (const s of data.sales) {
    const mk = (s.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mk) && mk >= PAST_MONTHS_CUTOFF_KEY && mk < currentMonthKey) {
      monthSet.add(mk);
    }
  }
  for (const f of data.fiados) {
    if (f.status === 'paid' && f.paidDate) {
      const mk = f.paidDate.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(mk) && mk >= PAST_MONTHS_CUTOFF_KEY && mk < currentMonthKey) {
        monthSet.add(mk);
      }
    }
  }
  for (const e of data.expenses) {
    const mk = (e.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mk) && mk >= PAST_MONTHS_CUTOFF_KEY && mk < currentMonthKey) {
      monthSet.add(mk);
    }
  }

  const pastMonthsSorted = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  const monthsBreakdown: PastMonthsProfitBreakdownItem[] = [];
  let totalAccumulated = 0;

  for (const mk of pastMonthsSorted) {
    const prevSales = sumRealizedProfitInRange(data, `${mk}-01`, `${mk}-31`);
    const prevExp = sumExpensesInRange(data, `${mk}-01`, `${mk}-31`);
    const transitionCarry = getTransitionBaselineCarryForDec2026(data, mk);
    const monthChron = simulateChronologicalRange(
      data,
      `${mk}-01`,
      `${mk}-31`,
      transitionCarry
    );
    const netProfit = monthChron.runningProfit;
    if (prevSales.grossProfit > 0 || prevExp.totalExpenses > 0 || netProfit > 0) {
      monthsBreakdown.push({
        monthKey: mk,
        grossProfit: prevSales.grossProfit,
        expenses: prevExp.totalExpenses,
        netProfit,
      });
      totalAccumulated += netProfit;
    }
  }

  const totalUsed = (data.pastMonthsOperations || []).reduce(
    (acc, op) => acc + Math.max(0, Number(op.amount) || 0),
    0
  );

  return {
    currentMonthKey,
    totalAccumulated,
    totalUsed,
    availableBalance: Math.max(0, totalAccumulated - totalUsed),
    monthsBreakdown,
  };
}

export interface CashClosureMetrics {
  cashSales: number;
  cashFiadosReceived: number;
  cashGrossIn: number;
  cashExpenses: number;
  cashAbsorbedByMonthly: number;
  cashNetBalance: number;
  mcxSales: number;
  mcxFiadosReceived: number;
  mcxGrossIn: number;
  mcxExpenses: number;
  mcxAbsorbedByMonthly: number;
  mcxNetBalance: number;
  fiadosCreatedTotal: number;
  totalExpenses: number;
  totalStockPurchases: number;
  grossProfit: number;
  profitAbsorbedByMonthly: number;
  netProfit: number;
}

export function computeCashClosure(
  data: CaixaStockData,
  startDate: string,
  endDate: string
): CashClosureMetrics {
  let cashSales = 0;
  let mcxSales = 0;
  let fiadosCreatedTotal = 0;
  let grossProfit = 0;

  for (const sale of data.sales) {
    const saleDate = (sale.date || '').slice(0, 10);
    if (saleDate >= startDate && saleDate <= endDate) {
      if (sale.paymentMethod === 'cash') {
        cashSales += sale.totalAmount;
        grossProfit += sale.profitAmount;
      } else if (sale.paymentMethod === 'mcx') {
        mcxSales += sale.totalAmount;
        grossProfit += sale.profitAmount;
      } else {
        fiadosCreatedTotal += sale.totalAmount;
      }
    }
  }

  let cashFiadosReceived = 0;
  let mcxFiadosReceived = 0;
  for (const fiado of data.fiados) {
    const paidDate = (fiado.paidDate || '').slice(0, 10);
    if (fiado.status === 'paid' && paidDate && paidDate >= startDate && paidDate <= endDate) {
      grossProfit += fiado.profitPortion;
      if (fiado.paymentMethodPaid === 'cash') {
        cashFiadosReceived += fiado.totalAmount;
      } else if (fiado.paymentMethodPaid === 'mcx') {
        mcxFiadosReceived += fiado.totalAmount;
      }
    }
  }

  const exp = sumExpensesInRange(data, startDate, endDate);

  let totalStockPurchases = 0;
  for (const sp of data.stockPurchases) {
    const spDate = (sp.date || '').slice(0, 10);
    if (spDate >= startDate && spDate <= endDate) {
      totalStockPurchases += sp.totalCost;
    }
  }

  const cashGrossIn = cashSales + cashFiadosReceived;
  const mcxGrossIn = mcxSales + mcxFiadosReceived;
  const chron = simulateChronologicalRange(data, startDate, endDate);

  return {
    cashSales,
    cashFiadosReceived,
    cashGrossIn,
    cashExpenses: exp.cashExpenses,
    cashAbsorbedByMonthly: chron.cashAbsorbedByMonthly,
    cashNetBalance: chron.runningCash,
    mcxSales,
    mcxFiadosReceived,
    mcxGrossIn,
    mcxExpenses: exp.mcxExpenses,
    mcxAbsorbedByMonthly: chron.mcxAbsorbedByMonthly,
    mcxNetBalance: chron.runningMcx,
    fiadosCreatedTotal,
    totalExpenses: exp.totalExpenses,
    totalStockPurchases,
    grossProfit,
    profitAbsorbedByMonthly: chron.profitAbsorbedByMonthly,
    netProfit: chron.runningProfit,
  };
}
