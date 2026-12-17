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

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function scoreSingleTerm(term: string, targetWords: string[]): number {
  let best = 0;
  for (const w of targetWords) {
    if (w === term) return 95;
    if (w.startsWith(term)) {
      best = Math.max(best, 85);
      continue;
    }
    const subIdx = w.indexOf(term);
    if (subIdx !== -1) {
      best = Math.max(best, 72 - Math.min(subIdx, 15));
      continue;
    }
    if (term.length >= 3) {
      const maxEdits = term.length >= 7 ? 2 : 1;
      const prefixTarget = w.length > term.length ? w.slice(0, term.length + 1) : w;
      const dist = Math.min(editDistance(term, w), editDistance(term, prefixTarget));
      if (dist <= maxEdits) {
        best = Math.max(best, dist === 1 ? 58 : 44);
      }
    }
  }
  return best;
}

export function fuzzyMatchScore(query: string, target: string): number {
  const q = normalizeText(query);
  const t = normalizeText(target);
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 92;

  const words = t.split(/\s+/).filter(Boolean);
  for (const w of words) {
    if (w.startsWith(q)) return 84;
  }

  const idx = t.indexOf(q);
  if (idx !== -1) return 74 - Math.min(idx, 20);

  // Multi-word out-of-order smart match (e.g. "1.5 agua" -> "Água Pura 1.5L")
  const qTerms = q.split(/\s+/).filter(Boolean);
  if (qTerms.length > 1) {
    let termScoreSum = 0;
    let allMatched = true;
    for (const qt of qTerms) {
      const sc = scoreSingleTerm(qt, words);
      if (sc <= 0) {
        allMatched = false;
        break;
      }
      termScoreSum += sc;
    }
    if (allMatched) {
      return Math.round(termScoreSum / qTerms.length);
    }
  }

  // Typo-tolerant single term match (e.g. "aroz" -> "Arroz", "saboa" -> "Sabão")
  if (qTerms.length === 1) {
    const singleScore = scoreSingleTerm(qTerms[0], words);
    if (singleScore > 0) return singleScore;
  }

  // Subsequence match (allows skipped characters, e.g. "ag15" -> "Agua 1.5L")
  const compactQ = q.replace(/\s+/g, '');
  const compactT = t.replace(/\s+/g, '');
  if (compactQ.length >= 2) {
    let qi = 0;
    for (let ti = 0; ti < compactT.length && qi < compactQ.length; ti++) {
      if (compactT[ti] === compactQ[qi]) qi++;
    }
    if (qi === compactQ.length && compactT[0] === compactQ[0]) {
      return 45;
    }
    if (qi === compactQ.length) {
      return 30;
    }
  }

  return 0;
}

export function formatBoxCountDecimal(units: number, unitsPerBox: number): string {
  if (unitsPerBox <= 1) return '';
  const ratio = units / unitsPerBox;
  const rounded = Number(ratio.toFixed(2));
  return String(rounded).replace('.', ',');
}

export function formatStockBreakdown(stockUnits: number, unitsPerBox: number): string {
  if (unitsPerBox <= 1) {
    return `${stockUnits} un`;
  }
  if (stockUnits <= 0) {
    return '0 un (0 cx)';
  }
  const boxes = Math.floor(stockUnits / unitsPerBox);
  const loose = stockUnits % unitsPerBox;
  const equivBoxes = formatBoxCountDecimal(stockUnits, unitsPerBox);

  if (boxes === 0) {
    return `${loose} un (equiv. ${equivBoxes} cx)`;
  }
  if (loose === 0) {
    return `${boxes} cx (${stockUnits} un)`;
  }
  return `${boxes} cx + ${loose} un (${stockUnits} un · equiv. ${equivBoxes} cx)`;
}

export function daysBetween(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}
