import {
  CaixaStockData,
  PendingSyncOp,
  SubscriptionConfig,
  UserAccount,
} from '../types/caixastock';

const LEGACY_LS_KEY = 'caixastock_state_v1';
const LEGACY_SYNC_QUEUE_KEY = 'caixastock_sync_queue_v1';
const LEGACY_LAST_SYNCED_AT_KEY = 'caixastock_last_synced_at_v1';

const LS_STATE_PREFIX = 'caixastock_state_v1__';
const LS_QUEUE_PREFIX = 'caixastock_sync_queue_v1__';
const LS_LAST_SYNC_PREFIX = 'caixastock_last_synced_at_v1__';

const LS_SESSION_CACHE_KEY = 'caixastock_session_cache_v1';
const LS_SUB_CONFIG_KEY = 'caixastock_sub_config_v1';
const LS_OWNER_UID_KEY = 'caixastock_owner_uid_v1';

const DB_NAME = 'CaixaStockDB';
const DB_VERSION = 1;
const STORE_NAME = 'appState';
const LEGACY_IDB_KEY = 'main';
const IDB_RECORD_PREFIX = 'state__';

function scopeKey(uid?: string | null): string {
  const clean = typeof uid === 'string' ? uid.trim() : '';
  return clean || 'guest';
}

function getStateLsKey(uid?: string | null): string {
  return `${LS_STATE_PREFIX}${scopeKey(uid)}`;
}

function getQueueLsKey(uid?: string | null): string {
  return `${LS_QUEUE_PREFIX}${scopeKey(uid)}`;
}

function getLastSyncLsKey(uid?: string | null): string {
  return `${LS_LAST_SYNC_PREFIX}${scopeKey(uid)}`;
}

function getIdbRecordKey(uid?: string | null): string {
  return `${IDB_RECORD_PREFIX}${scopeKey(uid)}`;
}

let legacyMigrated = false;

/**
 * Migra dados antigos (sem prefixo de conta) exatamente uma vez para o dono original
 * (ou 'guest' caso não houvesse conta vinculada) e remove as chaves legadas para impedir
 * que outra conta herde dados no mesmo dispositivo.
 */
function ensureLegacyMigratedSync(): void {
  if (legacyMigrated || typeof window === 'undefined') return;
  legacyMigrated = true;

  try {
    const legacyOwner = window.localStorage.getItem(LS_OWNER_UID_KEY);
    const targetScope = legacyOwner && legacyOwner.trim() ? legacyOwner.trim() : 'guest';

    const legacyRaw = window.localStorage.getItem(LEGACY_LS_KEY);
    if (legacyRaw) {
      const targetStateKey = getStateLsKey(targetScope);
      if (!window.localStorage.getItem(targetStateKey)) {
        window.localStorage.setItem(targetStateKey, legacyRaw);
      }
      window.localStorage.removeItem(LEGACY_LS_KEY);
    }

    const legacyQueue = window.localStorage.getItem(LEGACY_SYNC_QUEUE_KEY);
    if (legacyQueue) {
      const targetQueueKey = getQueueLsKey(targetScope);
      if (!window.localStorage.getItem(targetQueueKey)) {
        window.localStorage.setItem(targetQueueKey, legacyQueue);
      }
      window.localStorage.removeItem(LEGACY_SYNC_QUEUE_KEY);
    }

    const legacyLastSync = window.localStorage.getItem(LEGACY_LAST_SYNCED_AT_KEY);
    if (legacyLastSync) {
      const targetSyncKey = getLastSyncLsKey(targetScope);
      if (!window.localStorage.getItem(targetSyncKey)) {
        window.localStorage.setItem(targetSyncKey, legacyLastSync);
      }
      window.localStorage.removeItem(LEGACY_LAST_SYNCED_AT_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export function createInitialData(resetAt = ''): CaixaStockData {
  const now = new Date().toISOString();
  return {
    version: 1,
    products: [],
    sales: [],
    fiados: [],
    expenses: [],
    stockPurchases: [],
    capitalLiquid: 0,
    capitalAdjustments: [],
    reportsPin: '0000',
    archivedMonths: [],
    pastMonthsOperations: [],
    resetAt,
    lastUpdated: resetAt || now,
  };
}

export function sanitizeData(raw: unknown): CaixaStockData {
  const base = createInitialData();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<CaixaStockData>;
  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    products: Array.isArray(obj.products) ? obj.products : [],
    sales: Array.isArray(obj.sales) ? obj.sales : [],
    fiados: Array.isArray(obj.fiados) ? obj.fiados : [],
    expenses: Array.isArray(obj.expenses) ? obj.expenses : [],
    stockPurchases: Array.isArray(obj.stockPurchases) ? obj.stockPurchases : [],
    capitalLiquid:
      typeof obj.capitalLiquid === 'number' && Number.isFinite(obj.capitalLiquid)
        ? obj.capitalLiquid
        : 0,
    capitalAdjustments: Array.isArray(obj.capitalAdjustments) ? obj.capitalAdjustments : [],
    reportsPin:
      typeof obj.reportsPin === 'string' && /^\d{4}$/.test(obj.reportsPin)
        ? obj.reportsPin
        : '0000',
    archivedMonths: Array.isArray(obj.archivedMonths) ? obj.archivedMonths : [],
    pastMonthsOperations: Array.isArray(obj.pastMonthsOperations)
      ? obj.pastMonthsOperations
      : [],
    resetAt: typeof obj.resetAt === 'string' ? obj.resetAt : '',
    lastUpdated:
      typeof obj.lastUpdated === 'string' ? obj.lastUpdated : new Date().toISOString(),
  };
}

export function isStoreDataEmpty(data: CaixaStockData): boolean {
  return (
    data.products.length === 0 &&
    data.sales.length === 0 &&
    data.fiados.length === 0 &&
    data.expenses.length === 0 &&
    data.stockPurchases.length === 0 &&
    data.capitalAdjustments.length === 0 &&
    data.archivedMonths.length === 0 &&
    (data.pastMonthsOperations || []).length === 0 &&
    data.capitalLiquid === 0
  );
}

function mergeById<T extends { id: string }>(
  localArr: T[],
  remoteArr: T[],
  pickWinner?: (a: T, b: T) => T,
  sortDescKey?: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of remoteArr) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }
  for (const item of localArr) {
    if (!item || !item.id) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (pickWinner) {
      map.set(item.id, pickWinner(item, existing));
    } else {
      map.set(item.id, item);
    }
  }
  const merged = Array.from(map.values());
  if (sortDescKey) {
    merged.sort((a, b) => sortDescKey(b).localeCompare(sortDescKey(a)));
  }
  return merged;
}

/**
 * Mescla registos locais e da nuvem DA MESMA CONTA respeitando limpezas/reinícios (resetAt).
 * Se um dos lados tiver sido limpo mais recentemente (resetAt maior), descarta os dados antigos
 * do outro lado em vez de juntar lucros/vendas antigas com os novos dados.
 */
export function mergeCaixaStockData(
  local: CaixaStockData,
  remote: CaixaStockData
): CaixaStockData {
  const localReset = local.resetAt || '';
  const remoteReset = remote.resetAt || '';

  if (localReset > remoteReset) {
    return {
      ...local,
      resetAt: localReset,
    };
  }
  if (remoteReset > localReset) {
    return {
      ...remote,
      resetAt: remoteReset,
    };
  }

  if (isStoreDataEmpty(remote)) {
    return local;
  }
  if (isStoreDataEmpty(local)) {
    return remote;
  }

  const localIsNewer = (local.lastUpdated || '') >= (remote.lastUpdated || '');

  const products = mergeById(
    local.products,
    remote.products,
    (l, r) => ((l.updatedAt || '') >= (r.updatedAt || '') ? l : r),
    (item) => item.updatedAt || item.createdAt || ''
  );

  const sales = mergeById(
    local.sales,
    remote.sales,
    (l, r) => ((l.createdAt || '') >= (r.createdAt || '') ? l : r),
    (item) => item.createdAt || item.date || ''
  );

  const fiados = mergeById(
    local.fiados,
    remote.fiados,
    (l, r) => {
      if (l.status === 'paid' && r.status !== 'paid') return l;
      if (r.status === 'paid' && l.status !== 'paid') return r;
      return (l.createdAt || '') >= (r.createdAt || '') ? l : r;
    },
    (item) => item.createdAt || item.date || ''
  );

  const expenses = mergeById(
    local.expenses,
    remote.expenses,
    (l, r) => ((l.createdAt || '') >= (r.createdAt || '') ? l : r),
    (item) => item.createdAt || item.date || ''
  );

  const stockPurchases = mergeById(
    local.stockPurchases,
    remote.stockPurchases,
    (l, r) => ((l.createdAt || '') >= (r.createdAt || '') ? l : r),
    (item) => item.createdAt || item.date || ''
  );

  const capitalAdjustments = mergeById(
    local.capitalAdjustments,
    remote.capitalAdjustments,
    (l, r) => ((l.createdAt || '') >= (r.createdAt || '') ? l : r),
    (item) => item.createdAt || item.date || ''
  );

  const archivedMonths = mergeById(
    local.archivedMonths,
    remote.archivedMonths,
    (l, r) => ((l.archivedAt || '') >= (r.archivedAt || '') ? l : r),
    (item) => item.archivedAt || item.monthKey || ''
  );

  const pastMonthsOperations = mergeById(
    local.pastMonthsOperations || [],
    remote.pastMonthsOperations || [],
    (l, r) => ((l.createdAt || '') >= (r.createdAt || '') ? l : r),
    (item) => item.createdAt || item.date || ''
  );

  const chosenCapital = localIsNewer ? local.capitalLiquid : remote.capitalLiquid;
  const chosenPin =
    local.reportsPin !== '0000'
      ? local.reportsPin
      : remote.reportsPin !== '0000'
        ? remote.reportsPin
        : '0000';

  return {
    version: Math.max(local.version || 1, remote.version || 1),
    products,
    sales,
    fiados,
    expenses,
    stockPurchases,
    capitalLiquid: chosenCapital,
    capitalAdjustments,
    reportsPin: chosenPin,
    archivedMonths,
    pastMonthsOperations,
    resetAt: localReset >= remoteReset ? localReset : remoteReset,
    lastUpdated:
      localIsNewer ? local.lastUpdated : remote.lastUpdated || new Date().toISOString(),
  };
}

export function loadLocalSync(uid?: string | null): CaixaStockData {
  ensureLegacyMigratedSync();
  try {
    const raw = window.localStorage.getItem(getStateLsKey(uid));
    if (!raw) return createInitialData();
    return sanitizeData(JSON.parse(raw));
  } catch {
    return createInitialData();
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let legacyIdbMigrated = false;

async function ensureLegacyIdbMigrated(db: IDBDatabase): Promise<void> {
  if (legacyIdbMigrated) return;
  legacyIdbMigrated = true;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(LEGACY_IDB_KEY);
      getReq.onsuccess = () => {
        if (getReq.result) {
          const legacyOwner = getStoredOwnerUid();
          const targetIdbKey = getIdbRecordKey(legacyOwner);
          const checkTarget = store.get(targetIdbKey);
          checkTarget.onsuccess = () => {
            if (!checkTarget.result) {
              store.put(getReq.result, targetIdbKey);
            }
            store.delete(LEGACY_IDB_KEY);
          };
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function loadFromIndexedDB(uid?: string | null): Promise<CaixaStockData | null> {
  ensureLegacyMigratedSync();
  try {
    const db = await openDB();
    await ensureLegacyIdbMigrated(db);
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(getIdbRecordKey(uid));
      req.onsuccess = () => {
        if (req.result) {
          resolve(sanitizeData(req.result));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function persistState(
  data: CaixaStockData,
  uid?: string | null
): Promise<void> {
  ensureLegacyMigratedSync();
  const withTimestamp: CaixaStockData = {
    ...data,
    lastUpdated: data.lastUpdated || new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(getStateLsKey(uid), JSON.stringify(withTimestamp));
  } catch {
    // Ignore storage quota issues on localStorage fallback
  }
  try {
    const db = await openDB();
    await ensureLegacyIdbMigrated(db);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(withTimestamp, getIdbRecordKey(uid));
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // localStorage remains active as backup
  }
}

export async function clearAccountLocalState(uid?: string | null): Promise<void> {
  ensureLegacyMigratedSync();
  try {
    window.localStorage.removeItem(getStateLsKey(uid));
    window.localStorage.removeItem(getQueueLsKey(uid));
    window.localStorage.removeItem(getLastSyncLsKey(uid));
  } catch {
    // ignore
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(getIdbRecordKey(uid));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

// ---------- Pending Sync Queue (Per Account) ----------

export function loadSyncQueue(uid?: string | null): PendingSyncOp[] {
  ensureLegacyMigratedSync();
  try {
    const raw = window.localStorage.getItem(getQueueLsKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSyncQueue(queue: PendingSyncOp[], uid?: string | null): void {
  ensureLegacyMigratedSync();
  try {
    window.localStorage.setItem(getQueueLsKey(uid), JSON.stringify(queue));
  } catch {
    // Ignore quota error
  }
}

export function enqueueSyncOp(type: string, uid?: string | null): PendingSyncOp[] {
  const queue = loadSyncQueue(uid);
  const next: PendingSyncOp = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    createdAt: new Date().toISOString(),
  };
  const updated = [...queue.slice(-49), next];
  saveSyncQueue(updated, uid);
  return updated;
}

export function clearSyncQueue(uid?: string | null): void {
  saveSyncQueue([], uid);
}

export function getStoredOwnerUid(): string | null {
  try {
    return window.localStorage.getItem(LS_OWNER_UID_KEY);
  } catch {
    return null;
  }
}

export function setStoredOwnerUid(uid: string | null): void {
  try {
    if (uid) {
      window.localStorage.setItem(LS_OWNER_UID_KEY, uid);
    } else {
      window.localStorage.removeItem(LS_OWNER_UID_KEY);
    }
  } catch {
    // ignore
  }
}

export function getLastCloudSyncedAt(uid?: string | null): string | null {
  ensureLegacyMigratedSync();
  try {
    return window.localStorage.getItem(getLastSyncLsKey(uid));
  } catch {
    return null;
  }
}

export function setLastCloudSyncedAt(iso: string, uid?: string | null): void {
  ensureLegacyMigratedSync();
  try {
    window.localStorage.setItem(getLastSyncLsKey(uid), iso);
  } catch {
    // ignore
  }
}

// ---------- Offline Auth & Subscription Cache ----------

export function loadCachedUserSession(): UserAccount | null {
  try {
    const raw = window.localStorage.getItem(LS_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserAccount;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedUserSession(account: UserAccount | null): void {
  try {
    if (account) {
      window.localStorage.setItem(LS_SESSION_CACHE_KEY, JSON.stringify(account));
    } else {
      window.localStorage.removeItem(LS_SESSION_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

export const DEFAULT_SUBSCRIPTION_CONFIG: SubscriptionConfig = {
  price6MonthsKz: 15000,
  price12MonthsKz: 25000,
  iban: '',
  bankName: '',
  bankHolderName: 'CaixaStock',
  supportWhatsapp: '',
  updatedBy: 'paizadigital3@gmail.com',
};

export function loadCachedSubConfig(): SubscriptionConfig {
  try {
    const raw = window.localStorage.getItem(LS_SUB_CONFIG_KEY);
    if (!raw) return DEFAULT_SUBSCRIPTION_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SubscriptionConfig>;
    return {
      ...DEFAULT_SUBSCRIPTION_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_SUBSCRIPTION_CONFIG;
  }
}

export function saveCachedSubConfig(config: SubscriptionConfig): void {
  try {
    window.localStorage.setItem(LS_SUB_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

// ---------- JSON / CSV Backup Helpers ----------

export function validateAndParseBackup(jsonText: string): CaixaStockData {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato JSON inválido.');
  }
  if (!Array.isArray(parsed.products) || !Array.isArray(parsed.sales) || !Array.isArray(parsed.fiados)) {
    throw new Error('O ficheiro não corresponde a uma cópia de segurança válida do CaixaStock.');
  }
  return sanitizeData(parsed);
}

export function downloadJSONBackup(data: CaixaStockData, dateStr: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `caixastock-copia-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadCSVReport(data: CaixaStockData, dateStr: string): void {
  const escapeCSV = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];
  lines.push('TIPO;DATA;DESCRICAO;METODO;QUANTIDADE;TOTAL_KZ;CAPITAL_KZ;LUCRO_KZ;ESTADO');

  for (const s of data.sales) {
    const methodLabel =
      s.paymentMethod === 'cash'
        ? 'Dinheiro'
        : s.paymentMethod === 'mcx'
        ? 'Multicaixa Express'
        : 'Fiado';
    lines.push(
      [
        'VENDA',
        s.date,
        s.productName,
        methodLabel,
        `${s.quantityUnits} un`,
        s.totalAmount.toFixed(2),
        s.capitalReturn.toFixed(2),
        s.profitAmount.toFixed(2),
        s.paymentMethod === 'fiado' ? 'A Prazo' : 'Pago',
      ]
        .map(escapeCSV)
        .join(';')
    );
  }

  for (const f of data.fiados) {
    lines.push(
      [
        'FIADO',
        f.date,
        `${f.customerName} (${f.productNameSummary})`,
        f.paymentMethodPaid === 'cash'
          ? 'Dinheiro'
          : f.paymentMethodPaid === 'mcx'
          ? 'Multicaixa Express'
          : 'Pendente',
        `${f.quantityUnits} un`,
        f.totalAmount.toFixed(2),
        f.capitalPortion.toFixed(2),
        f.profitPortion.toFixed(2),
        f.status === 'paid' ? `Recebido em ${f.paidDate || ''}` : `Vence ${f.dueDate}`,
      ]
        .map(escapeCSV)
        .join(';')
    );
  }

  for (const e of data.expenses) {
    lines.push(
      [
        'DESPESA',
        e.date,
        `${e.category}: ${e.description}`,
        e.paymentMethod === 'cash' ? 'Dinheiro' : 'Multicaixa Express',
        '1',
        (-e.amount).toFixed(2),
        '0.00',
        (-e.amount).toFixed(2),
        'Pago',
      ]
        .map(escapeCSV)
        .join(';')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `caixastock-relatorio-${dateStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
