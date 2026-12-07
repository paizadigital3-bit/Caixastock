export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatKz(value: number, forceDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const hasCents = Math.abs(safe - Math.round(safe)) >= 0.005;
  const decimals = forceDecimals || hasCents ? 2 : 0;
  const fixed = safe.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decPart ? `${formattedInt},${decPart} Kz` : `${formattedInt} Kz`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDatePT(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimePT(isoStr: string): string {
  try {
    const dt = new Date(isoStr);
    return dt.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function getWeekBounds(dateStr: string): { start: string; end: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay(); // 0 = Domingo, 6 = Sábado
  return {
    start: addDaysToDateString(dateStr, -dayOfWeek),
    end: addDaysToDateString(dateStr, 6 - dayOfWeek),
  };
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 1) {
    return `${y - 1}-12`;
  }
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function getMonthLabelPT(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const name = MONTH_NAMES_PT[(m || 1) - 1] || monthKey;
  return `${name} ${y}`;
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function fuzzyMatchScore(query: string, target: string): number {
  const q = normalizeText(query);
  const t = normalizeText(target);
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;

  const words = t.split(/\s+/);
  for (const w of words) {
    if (w.startsWith(q)) return 80;
  }

  const idx = t.indexOf(q);
  if (idx !== -1) return 70 - Math.min(idx, 20);

  // Subsequence match (allows slight typos or skipped characters from 1st letter)
  if (q.length >= 2) {
    let qi = 0;
    for (let ti = 0; ti < t.length && qi < q.length; ti++) {
      if (t[ti] === q[qi]) qi++;
    }
    if (qi === q.length && t[0] === q[0]) {
      return 45;
    }
    if (qi === q.length) {
      return 30;
    }
  }

  return 0;
}

export function formatStockBreakdown(stockUnits: number, unitsPerBox: number): string {
  if (unitsPerBox <= 1) {
    return `${stockUnits} un`;
  }
  const boxes = Math.floor(stockUnits / unitsPerBox);
  const loose = stockUnits % unitsPerBox;
  if (boxes === 0) return `${loose} un`;
  if (loose === 0) return `${boxes} cx (${stockUnits} un)`;
  return `${boxes} cx + ${loose} un (${stockUnits} un)`;
}

export function daysBetween(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}
