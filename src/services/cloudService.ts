import {
  User,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  ActivationKey,
  ActivationRequest,
  CaixaStockData,
  SubscriptionConfig,
  SubscriptionEarning,
  UserAccount,
} from '../types/caixastock';
import {
  DEFAULT_SUBSCRIPTION_CONFIG,
  sanitizeData,
  saveCachedSubConfig,
} from '../utils/storage';

export const CREATOR_EMAIL = 'paizadigital3@gmail.com';

export function isCreatorEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === CREATOR_EMAIL;
}

export function isSubscriptionActive(account: UserAccount | null): boolean {
  if (!account) return false;
  if (isCreatorEmail(account.email)) return true;
  if (account.subscriptionStatus !== 'active') return false;
  if (!account.expiresAt) return true;
  const expiresMs = new Date(account.expiresAt).getTime();
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > Date.now();
}

export function isSubscriptionExpired(account: UserAccount | null): boolean {
  if (!account) return false;
  if (isCreatorEmail(account.email)) return false;
  if (account.subscriptionStatus === 'expired') return true;
  if (account.subscriptionStatus === 'active' && account.expiresAt) {
    const expiresMs = new Date(account.expiresAt).getTime();
    if (!Number.isNaN(expiresMs) && expiresMs <= Date.now()) {
      return true;
    }
  }
  return false;
}

export function getSubscriptionDaysRemaining(expiresAt?: string): number | null {
  if (!expiresAt) return null;
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return null;
  const diffMs = expMs - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === 'permission-denied' ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission_denied')
  );
}

export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === 'unavailable' ||
    err.code === 'failed-precondition' ||
    msg.includes('offline') ||
    msg.includes('network')
  );
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function timestampToIso(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

function addMonthsIso(fromDate: Date, months: number): string {
  const dt = new Date(fromDate.getTime());
  dt.setMonth(dt.getMonth() + months);
  return dt.toISOString();
}

export function generateActivationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  };
  return `CX-${segment(4)}-${segment(4)}`;
}

// ---------- Google Auth ----------

export async function signInWithGooglePopup(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(
        `Domínio "${host}" não autorizado no Firebase Authentication.`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Início de sessão cancelado.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Sem ligação à internet para autenticar com o Google.');
    }
    throw error;
  }
}

export async function signOutAccount(): Promise<void> {
  await firebaseSignOut(auth);
}

// ---------- User Account Profile ----------

function mapUserDoc(uid: string, raw: Record<string, unknown>): UserAccount {
  const expiresAt = typeof raw.expiresAt === 'string' ? raw.expiresAt : '';
  let status = (raw.subscriptionStatus as UserAccount['subscriptionStatus']) || 'none';
  if (status === 'active' && expiresAt) {
    const expMs = new Date(expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= Date.now()) {
      status = 'expired';
    }
  }
  return {
    uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : 'Comerciante',
    subscriptionStatus: status,
    planMonths:
      raw.planMonths === 6 || raw.planMonths === 12 ? raw.planMonths : 0,
    activatedAt: typeof raw.activatedAt === 'string' ? raw.activatedAt : '',
    expiresAt,
    activeKeyCode: typeof raw.activeKeyCode === 'string' ? raw.activeKeyCode : '',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function ensureUserAccountDoc(user: User): Promise<UserAccount> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const mapped = mapUserDoc(user.uid, snap.data() as Record<string, unknown>);
      const nextEmail = user.email || mapped.email;
      const nextName = user.displayName || mapped.displayName;
      if (nextEmail !== mapped.email || nextName !== mapped.displayName) {
        await updateDoc(ref, {
          email: nextEmail,
          displayName: nextName,
          updatedAt: serverTimestamp(),
        });
        return { ...mapped, email: nextEmail, displayName: nextName };
      }
      return mapped;
    }

    const newPayload = {
      uid: user.uid,
      email: (user.email || '').slice(0, 160),
      displayName: (user.displayName || 'Comerciante').slice(0, 120),
      subscriptionStatus: 'none' as const,
      planMonths: 0 as const,
      activatedAt: '',
      expiresAt: '',
      activeKeyCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newPayload);
    return {
      uid: user.uid,
      email: newPayload.email,
      displayName: newPayload.displayName,
      subscriptionStatus: 'none',
      planMonths: 0,
      activatedAt: '',
      expiresAt: '',
      activeKeyCode: '',
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccount | null) => void,
  onOfflineFallback?: () => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapUserDoc(uid, snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.GET, path);
      }
      onOfflineFallback?.();
    }
  );
}

// ---------- Cloud Store Sync (Offline-First) ----------

export async function fetchCloudStore(uid: string): Promise<CaixaStockData | null> {
  const path = `stores/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'stores', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    return sanitizeData({
      version: raw.version,
      capitalLiquid: raw.capitalLiquid,
      reportsPin: raw.reportsPin,
      products: raw.products,
      sales: raw.sales,
      fiados: raw.fiados,
      expenses: raw.expenses,
      stockPurchases: raw.stockPurchases,
      capitalAdjustments: raw.capitalAdjustments,
      archivedMonths: raw.archivedMonths,
      pastMonthsOperations: raw.pastMonthsOperations,
      resetAt: typeof raw.resetAt === 'string' ? raw.resetAt : '',
      lastUpdated:
        typeof raw.clientUpdatedAt === 'string'
          ? raw.clientUpdatedAt
          : timestampToIso(raw.updatedAt) || new Date().toISOString(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function pushCloudStore(uid: string, data: CaixaStockData): Promise<void> {
  const path = `stores/${uid}`;
  const cleanPin = /^\d{4}$/.test(data.reportsPin) ? data.reportsPin : '0000';
  const payload = stripUndefined({
    ownerUid: uid,
    version: Math.min(100, Math.max(1, data.version || 1)),
    capitalLiquid: Math.max(0, Number.isFinite(data.capitalLiquid) ? data.capitalLiquid : 0),
    reportsPin: cleanPin,
    products: (data.products || []).slice(0, 1500),
    sales: (data.sales || []).slice(0, 5000),
    fiados: (data.fiados || []).slice(0, 2000),
    expenses: (data.expenses || []).slice(0, 3000),
    stockPurchases: (data.stockPurchases || []).slice(0, 3000),
    capitalAdjustments: (data.capitalAdjustments || []).slice(0, 1000),
    archivedMonths: (data.archivedMonths || []).slice(0, 240),
    pastMonthsOperations: (data.pastMonthsOperations || []).slice(0, 3000),
    resetAt: (data.resetAt || '').slice(0, 40),
    clientUpdatedAt: (data.lastUpdated || new Date().toISOString()).slice(0, 40),
  });

  try {
    await setDoc(doc(db, 'stores', uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

// ---------- Subscription Config (Prices + IBAN) ----------

function mapSubConfig(raw: Record<string, unknown>): SubscriptionConfig {
  return {
    price6MonthsKz:
      typeof raw.price6MonthsKz === 'number'
        ? raw.price6MonthsKz
        : DEFAULT_SUBSCRIPTION_CONFIG.price6MonthsKz,
    price12MonthsKz:
      typeof raw.price12MonthsKz === 'number'
        ? raw.price12MonthsKz
        : DEFAULT_SUBSCRIPTION_CONFIG.price12MonthsKz,
    iban: typeof raw.iban === 'string' ? raw.iban : '',
    bankName:
      typeof raw.bankName === 'string'
        ? raw.bankName
        : DEFAULT_SUBSCRIPTION_CONFIG.bankName,
    bankHolderName:
      typeof raw.bankHolderName === 'string'
        ? raw.bankHolderName
        : DEFAULT_SUBSCRIPTION_CONFIG.bankHolderName,
    supportWhatsapp: typeof raw.supportWhatsapp === 'string' ? raw.supportWhatsapp : '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : CREATOR_EMAIL,
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeAppSubscriptionConfig(
  onData: (cfg: SubscriptionConfig) => void
): () => void {
  const path = 'app_config/subscription';
  return onSnapshot(
    doc(db, 'app_config', 'subscription'),
    (snap) => {
      if (!snap.exists()) return;
      const mapped = mapSubConfig(snap.data() as Record<string, unknown>);
      saveCachedSubConfig(mapped);
      onData(mapped);
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function saveAppSubscriptionConfig(
  cfg: Omit<SubscriptionConfig, 'updatedAt' | 'updatedBy'>,
  adminEmail: string
): Promise<void> {
  const path = 'app_config/subscription';
  try {
    await setDoc(doc(db, 'app_config', 'subscription'), {
      price6MonthsKz: Math.max(0, Number(cfg.price6MonthsKz) || 0),
      price12MonthsKz: Math.max(0, Number(cfg.price12MonthsKz) || 0),
      iban: cfg.iban.trim().slice(0, 64),
      bankName: cfg.bankName.trim().slice(0, 80),
      bankHolderName: cfg.bankHolderName.trim().slice(0, 100),
      supportWhatsapp: cfg.supportWhatsapp.trim().slice(0, 40),
      updatedBy: adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
    saveCachedSubConfig({
      ...cfg,
      updatedBy: adminEmail,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

// ---------- Receipt Compression ----------

export async function compressReceiptFile(
  file: File
): Promise<{ dataUrl: string; fileName: string; mimeType: string }> {
  const MAX_LEN = 580000;
  const safeName = (file.name || 'comprovativo').slice(0, 160);

  if (file.type === 'application/pdf') {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Falha ao ler o ficheiro PDF.'));
      reader.readAsDataURL(file);
    });
    if (dataUrl.length > MAX_LEN) {
      throw new Error(
        'Este PDF é muito pesado. Tire uma captura de ecrã (imagem) do comprovativo e carregue aqui.'
      );
    }
    return { dataUrl, fileName: safeName, mimeType: 'application/pdf' };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Carregue uma imagem (JPG/PNG) ou PDF leve do comprovativo.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Erro ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Formato de imagem inválido.'));
    image.src = rawDataUrl;
  });

  const maxSide = 1280;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxSide || height > maxSide) {
    const ratio = Math.min(maxSide / width, maxSide / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (rawDataUrl.length <= MAX_LEN) {
      return { dataUrl: rawDataUrl, fileName: safeName, mimeType: file.type || 'image/jpeg' };
    }
    throw new Error('Não foi possível comprimir a imagem.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const qualities = [0.78, 0.62, 0.48, 0.34];
  for (const q of qualities) {
    const candidate = canvas.toDataURL('image/jpeg', q);
    if (candidate.length <= MAX_LEN) {
      return { dataUrl: candidate, fileName: safeName, mimeType: 'image/jpeg' };
    }
  }

  throw new Error('A imagem continua muito grande. Escolha uma captura mais nítida e menor.');
}

// ---------- Activation Requests (Comprovativos) ----------

function mapActivationRequest(raw: Record<string, unknown>): ActivationRequest {
  return {
    id: String(raw.id || ''),
    uid: String(raw.uid || ''),
    customerName: String(raw.customerName || ''),
    customerEmail: String(raw.customerEmail || ''),
    customerPhone: String(raw.customerPhone || ''),
    planMonths: raw.planMonths === 12 ? 12 : 6,
    amountKz: Number(raw.amountKz) || 0,
    receiptDataUrl: String(raw.receiptDataUrl || ''),
    receiptFileName: String(raw.receiptFileName || 'comprovativo'),
    receiptMimeType: String(raw.receiptMimeType || 'image/jpeg'),
    status:
      raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending',
    issuedKeyCode: String(raw.issuedKeyCode || ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function submitActivationRequest(params: {
  uid: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  planMonths: 6 | 12;
  amountKz: number;
  receiptDataUrl: string;
  receiptFileName: string;
  receiptMimeType: string;
  currentStatus?: UserAccount['subscriptionStatus'];
}): Promise<string> {
  const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const reqPath = `activation_requests/${requestId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'activation_requests', requestId), {
      id: requestId,
      uid: params.uid,
      customerName: params.customerName.trim().slice(0, 120),
      customerEmail: params.customerEmail.trim().slice(0, 160),
      customerPhone: params.customerPhone.trim().slice(0, 40),
      planMonths: params.planMonths,
      amountKz: Math.max(0, Number(params.amountKz) || 0),
      receiptDataUrl: params.receiptDataUrl,
      receiptFileName: params.receiptFileName.slice(0, 160),
      receiptMimeType: params.receiptMimeType.slice(0, 80),
      status: 'pending',
      issuedKeyCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.currentStatus !== 'active') {
      batch.update(doc(db, 'users', params.uid), {
        subscriptionStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return requestId;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, reqPath);
    }
    throw error;
  }
}

export function subscribeCustomerRequests(
  uid: string,
  onData: (requests: ActivationRequest[]) => void
): () => void {
  const path = 'activation_requests';
  const q = query(
    collection(db, 'activation_requests'),
    where('uid', '==', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapActivationRequest(d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list);
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAllActivationRequests(
  onData: (requests: ActivationRequest[]) => void
): () => void {
  const path = 'activation_requests';
  const q = query(collection(db, 'activation_requests'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapActivationRequest(d.data() as Record<string, unknown>)));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function deleteActivationRequest(requestId: string): Promise<void> {
  const path = `activation_requests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'activation_requests', requestId));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

// ---------- Activation Keys & Redemption ----------

function mapActivationKey(raw: Record<string, unknown>): ActivationKey {
  return {
    code: String(raw.code || ''),
    planMonths: raw.planMonths === 12 ? 12 : 6,
    assignedEmail: String(raw.assignedEmail || ''),
    requestId: String(raw.requestId || ''),
    status:
      raw.status === 'used' || raw.status === 'revoked' ? raw.status : 'unused',
    usedByUid: String(raw.usedByUid || ''),
    usedByEmail: String(raw.usedByEmail || ''),
    usedAt: String(raw.usedAt || ''),
    createdByEmail: String(raw.createdByEmail || ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function createActivationKey(params: {
  planMonths: 6 | 12;
  assignedEmail?: string;
  requestId: string;
  createdByEmail: string;
}): Promise<string> {
  if (!params.requestId) {
    throw new Error('Os códigos só podem ser gerados a partir de um comprovativo pendente.');
  }

  const reqRef = doc(db, 'activation_requests', params.requestId);
  const reqSnap = await getDoc(reqRef);
  if (!reqSnap.exists()) {
    throw new Error('Comprovativo não encontrado.');
  }
  const reqData = mapActivationRequest(reqSnap.data() as Record<string, unknown>);
  if (reqData.status !== 'pending' || reqData.issuedKeyCode) {
    throw new Error('Este comprovativo já foi aprovado ou já gerou um código de acesso.');
  }

  const code = generateActivationCode();
  const path = `activation_keys/${code}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'activation_keys', code), {
      code,
      planMonths: reqData.planMonths,
      assignedEmail: (params.assignedEmail || reqData.customerEmail || '').trim().slice(0, 160),
      requestId: params.requestId.trim().slice(0, 128),
      status: 'unused',
      usedByUid: '',
      usedByEmail: '',
      usedAt: '',
      createdByEmail: params.createdByEmail.slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(reqRef, {
      status: 'approved',
      issuedKeyCode: code,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'subscription_earnings', reqData.id), {
      id: reqData.id,
      requestId: reqData.id,
      uid: reqData.uid,
      customerName: (reqData.customerName || 'Cliente').slice(0, 120),
      customerEmail: (reqData.customerEmail || 'sem-email@caixastock.app').slice(0, 160),
      planMonths: reqData.planMonths,
      amountKz: Math.max(0, Number(reqData.amountKz) || 0),
      activationType: 'key',
      keyCode: code,
      createdByEmail: params.createdByEmail.slice(0, 160),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return code;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

export async function adminApproveRequestDirect(params: {
  requestId: string;
}): Promise<{ planMonths: 6 | 12; customerName: string }> {
  const reqPath = `activation_requests/${params.requestId}`;
  try {
    const reqRef = doc(db, 'activation_requests', params.requestId);
    const reqSnap = await getDoc(reqRef);
    if (!reqSnap.exists()) {
      throw new Error('Comprovativo não encontrado.');
    }
    const reqData = mapActivationRequest(reqSnap.data() as Record<string, unknown>);
    if (reqData.status !== 'pending' || reqData.issuedKeyCode) {
      throw new Error('Este comprovativo já foi processado anteriormente.');
    }

    const userRef = doc(db, 'users', reqData.uid);
    const userSnap = await getDoc(userRef);
    let baseDate = new Date();
    const nowIso = baseDate.toISOString();
    if (userSnap.exists()) {
      const existingAcc = mapUserDoc(reqData.uid, userSnap.data() as Record<string, unknown>);
      if (existingAcc.expiresAt) {
        const exp = new Date(existingAcc.expiresAt);
        if (!Number.isNaN(exp.getTime()) && exp.getTime() > baseDate.getTime()) {
          baseDate = exp;
        }
      }
    }
    const expiresAt = addMonthsIso(baseDate, reqData.planMonths);

    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: 'approved',
      issuedKeyCode: 'ATIVACAO-DIRETA',
      updatedAt: serverTimestamp(),
    });
    if (userSnap.exists()) {
      batch.update(userRef, {
        subscriptionStatus: 'active',
        planMonths: reqData.planMonths,
        activatedAt: nowIso,
        expiresAt,
        activeKeyCode: 'ATIVACAO-DIRETA',
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'subscription_earnings', reqData.id), {
      id: reqData.id,
      requestId: reqData.id,
      uid: reqData.uid,
      customerName: (reqData.customerName || 'Cliente').slice(0, 120),
      customerEmail: (reqData.customerEmail || 'sem-email@caixastock.app').slice(0, 160),
      planMonths: reqData.planMonths,
      amountKz: Math.max(0, Number(reqData.amountKz) || 0),
      activationType: 'direct',
      keyCode: 'ATIVACAO-DIRETA',
      createdByEmail: CREATOR_EMAIL,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      planMonths: reqData.planMonths,
      customerName: reqData.customerName,
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, reqPath);
    }
    throw error;
  }
}

export async function revokeActivationKey(code: string): Promise<void> {
  const path = `activation_keys/${code}`;
  try {
    await updateDoc(doc(db, 'activation_keys', code), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function deleteActivationKey(code: string): Promise<void> {
  const path = `activation_keys/${code}`;
  try {
    await deleteDoc(doc(db, 'activation_keys', code));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function redeemActivationKey(params: {
  uid: string;
  email: string;
  rawCode: string;
  currentExpiresAt?: string;
}): Promise<UserAccount> {
  const code = params.rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{6,40}$/.test(code)) {
    throw new Error('Código de ativação inválido. Verifique o formato enviado.');
  }

  const keyPath = `activation_keys/${code}`;
  try {
    const keySnap = await getDoc(doc(db, 'activation_keys', code));
    if (!keySnap.exists()) {
      throw new Error('Código não encontrado. Confirme se digitou corretamente.');
    }
    const keyData = mapActivationKey(keySnap.data() as Record<string, unknown>);
    if (keyData.status === 'used') {
      throw new Error('Este código já foi utilizado.');
    }
    if (keyData.status === 'revoked') {
      throw new Error('Este código foi revogado pelo administrador.');
    }
    if (
      keyData.assignedEmail &&
      keyData.assignedEmail.toLowerCase() !== params.email.trim().toLowerCase()
    ) {
      throw new Error(
        `Este código pertence exclusivamente à conta ${keyData.assignedEmail}.`
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let baseDate = now;
    if (params.currentExpiresAt) {
      const existingExp = new Date(params.currentExpiresAt);
      if (!Number.isNaN(existingExp.getTime()) && existingExp.getTime() > now.getTime()) {
        baseDate = existingExp;
      }
    }
    const expiresAt = addMonthsIso(baseDate, keyData.planMonths);

    const batch = writeBatch(db);
    batch.update(doc(db, 'activation_keys', code), {
      status: 'used',
      usedByUid: params.uid,
      usedByEmail: params.email.slice(0, 160),
      usedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', params.uid), {
      subscriptionStatus: 'active',
      planMonths: keyData.planMonths,
      activatedAt: nowIso,
      expiresAt,
      activeKeyCode: code,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      uid: params.uid,
      email: params.email,
      displayName: auth.currentUser?.displayName || 'Comerciante',
      subscriptionStatus: 'active',
      planMonths: keyData.planMonths,
      activatedAt: nowIso,
      expiresAt,
      activeKeyCode: code,
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, keyPath);
    }
    throw error;
  }
}

// ---------- Creator Admin Lists & Direct Account Management ----------

export function subscribeAllActivationKeys(
  onData: (keys: ActivationKey[]) => void
): () => void {
  const path = 'activation_keys';
  const q = query(collection(db, 'activation_keys'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapActivationKey(d.data() as Record<string, unknown>)));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAllUsers(
  onData: (users: UserAccount[]) => void
): () => void {
  const path = 'users';
  const q = query(collection(db, 'users'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function adminGrantUserAccess(
  targetUid: string,
  planMonths: 6 | 12,
  keyCode = 'ADMIN-GRANT'
): Promise<void> {
  const path = `users/${targetUid}`;
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = addMonthsIso(now, planMonths);
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      subscriptionStatus: 'active',
      planMonths,
      activatedAt: nowIso,
      expiresAt,
      activeKeyCode: keyCode.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function adminRevokeUserAccess(targetUid: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      subscriptionStatus: 'expired',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function fetchAllRequestsOnce(): Promise<ActivationRequest[]> {
  const path = 'activation_requests';
  try {
    const snap = await getDocs(
      query(collection(db, 'activation_requests'), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map((d) => mapActivationRequest(d.data() as Record<string, unknown>));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

function mapSubscriptionEarning(raw: Record<string, unknown>): SubscriptionEarning {
  return {
    id: String(raw.id || ''),
    requestId: String(raw.requestId || ''),
    uid: String(raw.uid || ''),
    customerName: String(raw.customerName || ''),
    customerEmail: String(raw.customerEmail || ''),
    planMonths: raw.planMonths === 12 ? 12 : 6,
    amountKz: Number(raw.amountKz) || 0,
    activationType: raw.activationType === 'direct' ? 'direct' : 'key',
    keyCode: String(raw.keyCode || ''),
    createdByEmail: String(raw.createdByEmail || CREATOR_EMAIL),
    createdAt: timestampToIso(raw.createdAt),
  };
}

export function subscribeAllSubscriptionEarnings(
  onData: (earnings: SubscriptionEarning[]) => void
): () => void {
  const path = 'subscription_earnings';
  const q = query(collection(db, 'subscription_earnings'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapSubscriptionEarning(d.data() as Record<string, unknown>)));
    },
    (error) => {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function syncHistoricalEarningsForRequests(
  approvedRequests: ActivationRequest[],
  existingEarnings: SubscriptionEarning[],
  creatorEmail: string
): Promise<void> {
  const existingIds = new Set(existingEarnings.map((e) => e.requestId || e.id));
  const missing = approvedRequests.filter(
    (r) => r.status === 'approved' && r.id && !existingIds.has(r.id)
  );
  if (missing.length === 0) return;

  for (const req of missing.slice(0, 20)) {
    const keyCode =
      req.issuedKeyCode && req.issuedKeyCode.length >= 6
        ? req.issuedKeyCode.slice(0, 40)
        : 'ATIVACAO-DIRETA';
    try {
      await setDoc(doc(db, 'subscription_earnings', req.id), {
        id: req.id,
        requestId: req.id,
        uid: req.uid,
        customerName: (req.customerName || 'Cliente').slice(0, 120),
        customerEmail: (req.customerEmail || 'sem-email@caixastock.app').slice(0, 160),
        planMonths: req.planMonths,
        amountKz: Math.max(0, Number(req.amountKz) || 0),
        activationType: keyCode === 'ATIVACAO-DIRETA' ? 'direct' : 'key',
        keyCode,
        createdByEmail: creatorEmail.slice(0, 160),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore duplicates or offline errors
    }
  }
}

// ---------- Phone Email App Helper (mailto:) ----------

export function buildActivationEmailContent(params: {
  customerName: string;
  customerEmail: string;
  planMonths: 6 | 12;
  keyCode: string;
}): { subject: string; body: string; mailtoUrl: string } {
  const name = (params.customerName || 'Cliente').trim();
  const isDirect = params.keyCode === 'ATIVACAO-DIRETA';
  const subject = isDirect
    ? 'Assinatura CaixaStock Ativada'
    : 'Código de Ativação CaixaStock';
  const body = isDirect
    ? `Olá, ${name}.\n\n` +
      `Confirmamos a aprovação do seu comprovativo no CaixaStock.\n` +
      `A sua assinatura de ${params.planMonths} meses já foi ativada diretamente na sua conta (${params.customerEmail}).\n\n` +
      `Já pode continuar a gerir o seu stock, vendas e lucros normalmente.\n\n` +
      `Atenciosamente,\n` +
      `Equipa CaixaStock`
    : `Olá, ${name}.\n\n` +
      `Confirmamos a aprovação do seu comprovativo no CaixaStock.\n` +
      `Segue o seu código de ativação para ${params.planMonths} meses:\n\n` +
      `Código: ${params.keyCode}\n\n` +
      `Para ativar, abra o CaixaStock, toque em "Assinar" > "Já tenho código" e insira este código.\n\n` +
      `Atenciosamente,\n` +
      `Equipa CaixaStock`;

  const recipient = encodeURIComponent(params.customerEmail.trim());
  const mailtoUrl =
    `mailto:${recipient}` +
    `?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(body)}`;

  return { subject, body, mailtoUrl };
}

export function buildRenewalReminderEmailContent(params: {
  customerName: string;
  customerEmail: string;
  planMonths: 0 | 6 | 12;
  daysRemaining: number | null;
  subscriptionStatus: UserAccount['subscriptionStatus'];
}): { subject: string; body: string; mailtoUrl: string } {
  const name = (params.customerName || 'Cliente').trim();
  const isExpired =
    params.subscriptionStatus === 'expired' ||
    (params.daysRemaining !== null && params.daysRemaining <= 0);

  const statusLine = isExpired
    ? 'A sua assinatura do CaixaStock já terminou.'
    : params.daysRemaining !== null
      ? params.daysRemaining === 1
        ? `Falta apenas 1 dia para terminar a sua assinatura de ${params.planMonths || 6} meses no CaixaStock.`
        : `Faltam ${params.daysRemaining} dias para terminar a sua assinatura de ${params.planMonths || 6} meses no CaixaStock.`
      : 'A sua conta no CaixaStock encontra-se sem assinatura ativa.';

  const subject = isExpired
    ? 'Renove a sua assinatura CaixaStock para voltar a registar vendas'
    : 'Lembrete de Renovação · Assinatura CaixaStock';

  const body =
    `Olá, ${name}.\n\n` +
    `${statusLine}\n\n` +
    `Lembramos que, quando a assinatura termina, o CaixaStock bloqueia o registo de novas vendas e despesas até à renovação do plano.\n\n` +
    `Renove antecipadamente o seu plano de 6 ou 12 meses dentro do aplicativo (em Conta > Assinar) para manter o controlo diário do seu caixa sem interrupções.\n\n` +
    `Atenciosamente,\n` +
    `Equipa CaixaStock`;

  const recipient = encodeURIComponent(params.customerEmail.trim());
  const mailtoUrl =
    `mailto:${recipient}` +
    `?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(body)}`;

  return { subject, body, mailtoUrl };
}

const LS_NOTIFIED_REQUESTS_KEY = 'caixastock_notified_req_ids_v1';

export function loadNotifiedRequestIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(LS_NOTIFIED_REQUESTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveNotifiedRequestIds(ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-250);
    window.localStorage.setItem(LS_NOTIFIED_REQUESTS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.setValueAtTime(1174.66, now + 0.12);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.36);
  } catch {
    // Ignore autoplay restrictions
  }
}

export async function triggerDeviceNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
        ]);
      }
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `caixastock-${Date.now()}`,
          vibrate: [200, 100, 200],
          renotify: true,
        } as NotificationOptions);
        return true;
      }
    }
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
      });
      return true;
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}
