import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  HandCoins,
  BarChart3,
  Lock,
  CheckCircle2,
  HelpCircle,
  ShieldCheck,
  LogIn,
  LogOut,
  Crown,
  UserCircle2,
  Bell,
  BellRing,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';
import {
  ActivationKey,
  ActivationRequest,
  AppTab,
  CaixaStockData,
  Fiado,
  PaidMethod,
  PendingSyncOp,
  Product,
  Sale,
  StockPurchase,
  SubscriptionConfig,
  SubscriptionEarning,
  SyncState,
  UserAccount,
} from './types/caixastock';
import {
  clearAccountLocalState,
  clearSyncQueue,
  createInitialData,
  enqueueSyncOp,
  isStoreDataEmpty,
  loadCachedSubConfig,
  loadCachedUserSession,
  loadFromIndexedDB,
  loadLocalSync,
  loadSyncQueue,
  mergeCaixaStockData,
  persistState,
  saveCachedUserSession,
  setLastCloudSyncedAt,
  setStoredOwnerUid,
} from './utils/storage';
import {
  formatKz,
  formatStockBreakdown,
  generateId,
  getMonthLabelPT,
  getTodayDateString,
} from './utils/formatters';
import {
  computeCashClosure,
  computePastMonthsProfitMetrics,
  computePeriodMetrics,
  resolveFiadoStatus,
} from './utils/finance';
import {
  CREATOR_EMAIL,
  ensureUserAccountDoc,
  fetchCloudStore,
  isCreatorEmail,
  isOfflineError,
  isSubscriptionActive,
  isSubscriptionExpired,
  loadNotifiedRequestIds,
  playNotificationChime,
  pushCloudStore,
  saveNotifiedRequestIds,
  signInWithGooglePopup,
  signOutAccount,
  subscribeAllActivationKeys,
  subscribeAllActivationRequests,
  subscribeAllSubscriptionEarnings,
  subscribeAllUsers,
  subscribeAppSubscriptionConfig,
  subscribeCustomerRequests,
  subscribeUserAccount,
  triggerDeviceNotification,
} from './services/cloudService';
import { PWAInstallButton } from './components/PWAInstallButton';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { PainelView } from './components/views/PainelView';
import { StockView } from './components/views/StockView';
import { FiadosView } from './components/views/FiadosView';
import { RelatoriosView } from './components/views/RelatoriosView';
import { CreatorPanelView } from './components/views/CreatorPanelView';
import { ProductModal, ProductSaveResult } from './components/modals/ProductModal';
import { RestockModal, RestockSaveResult } from './components/modals/RestockModal';
import { SaleModal, SaleSaveResult } from './components/modals/SaleModal';
import { ConfirmFiadoModal } from './components/modals/ConfirmFiadoModal';
import { ExpenseModal } from './components/modals/ExpenseModal';
import { AdjustCapitalModal } from './components/modals/AdjustCapitalModal';
import { InstructionsModal } from './components/modals/InstructionsModal';
import { SubscriptionModal } from './components/modals/SubscriptionModal';
import { AccountModal } from './components/modals/AccountModal';
import { PastMonthsProfitModal } from './components/modals/PastMonthsProfitModal';

export default function App() {
  const [initialSession] = useState<UserAccount | null>(() => loadCachedUserSession());
  const activeUidRef = useRef<string | null>(initialSession?.uid || null);

  const [data, setData] = useState<CaixaStockData>(() =>
    loadLocalSync(initialSession?.uid || null)
  );
  const dataRef = useRef<CaixaStockData>(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const [activeTab, setActiveTab] = useState<AppTab>('painel');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [reportsUnlocked, setReportsUnlocked] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);

  // Auth, Offline Sync & Subscription states
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(initialSession);
  const [subConfig, setSubConfig] = useState<SubscriptionConfig>(() =>
    loadCachedSubConfig()
  );
  const [customerRequests, setCustomerRequests] = useState<ActivationRequest[]>([]);
  const [pendingQueue, setPendingQueue] = useState<PendingSyncOp[]>(() =>
    loadSyncQueue(initialSession?.uid || null)
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const syncInFlightRef = useRef(false);

  // Creator panel data
  const [allRequests, setAllRequests] = useState<ActivationRequest[]>([]);
  const [allKeys, setAllKeys] = useState<ActivationKey[]>([]);
  const [allAccounts, setAllAccounts] = useState<UserAccount[]>([]);
  const [allEarnings, setAllEarnings] = useState<SubscriptionEarning[]>([]);

  // Modal states
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const pendingProductSaveRef = useRef<ProductSaveResult | null>(null);

  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);

  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [saleTarget, setSaleTarget] = useState<Product | null>(null);
  const [returnPainelOnSale, setReturnPainelOnSale] = useState(false);

  const [confirmFiadoTarget, setConfirmFiadoTarget] = useState<Fiado | null>(null);
  const [returnPainelOnFiado, setReturnPainelOnFiado] = useState(false);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [adjustCapitalOpen, setAdjustCapitalOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [subscriptionReason, setSubscriptionReason] = useState<string | undefined>(
    undefined
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [pastMonthsModalOpen, setPastMonthsModalOpen] = useState(false);

  const [lowStockNotifPerm, setLowStockNotifPerm] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default'
  );
  const notifiedLowStockRef = useRef<Set<string>>(new Set());

  const isCreator = isCreatorEmail(userAccount?.email || firebaseUser?.email);
  const hasActiveSubscription = isSubscriptionActive(userAccount);
  const hasExpiredSubscription = !isCreator && isSubscriptionExpired(userAccount);
  const canWriteOperations = isCreator || hasActiveSubscription;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Monitor low stock products & send mobile device notifications when newly low
  useEffect(() => {
    const lowProducts = data.products.filter((p) => p.stockUnits <= p.lowStockThreshold);
    const lowIds = new Set(lowProducts.map((p) => p.id));

    for (const prevId of Array.from(notifiedLowStockRef.current)) {
      if (!lowIds.has(prevId)) {
        notifiedLowStockRef.current.delete(prevId);
      }
    }

    const newlyLow = lowProducts.filter((p) => !notifiedLowStockRef.current.has(p.id));
    if (newlyLow.length === 0) return;

    for (const p of newlyLow) {
      notifiedLowStockRef.current.add(p.id);
    }

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      const summary =
        newlyLow.length === 1
          ? `${newlyLow[0].name} está com stock baixo (${formatStockBreakdown(
              newlyLow[0].stockUnits,
              newlyLow[0].unitsPerBox
            )}).`
          : `${newlyLow.length} produtos com stock baixo (ex: ${newlyLow[0].name}).`;
      triggerDeviceNotification('Alerta de Stock Baixo · CaixaStock', summary);
    }
  }, [data.products]);

  const handleRequestLowStockNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Este aparelho/navegador não suporta notificações.');
      return;
    }
    const perm = await Notification.requestPermission();
    setLowStockNotifPerm(perm);
    if (perm === 'granted') {
      const lowNow = dataRef.current.products.filter(
        (p) => p.stockUnits <= p.lowStockThreshold
      );
      const body =
        lowNow.length > 0
          ? `${lowNow.length} produto(s) com stock baixo neste momento: ${lowNow[0].name}.`
          : 'Alertas de stock baixo ativados no seu aparelho.';
      await triggerDeviceNotification('CaixaStock · Alertas de Stock', body);
      showToast('Alertas de stock baixo no telemóvel ativados!');
    } else {
      showToast('Permissão de notificações não concedida.');
    }
  }, [showToast]);

  const handleRequestCreatorNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Este aparelho/navegador não suporta notificações.');
      return;
    }
    const perm = await Notification.requestPermission();
    setLowStockNotifPerm(perm);
    if (perm === 'granted') {
      const pendingNow = allRequests.filter((r) => r.status === 'pending');
      playNotificationChime();
      const body =
        pendingNow.length > 0
          ? `${pendingNow.length} comprovativo(s) pendente(s) a aguardar aprovação (ex: ${pendingNow[0].customerName}).`
          : 'Notificações ativas! Será avisado assim que receber novos comprovativos.';
      const sent = await triggerDeviceNotification(
        pendingNow.length > 0
          ? 'Comprovativos Pendentes · CaixaStock'
          : 'Notificações Ativas · CaixaStock',
        body
      );
      if (sent) {
        showToast('Notificações de comprovativos ativas no seu aparelho!');
      } else {
        showToast('Permissão concedida! Os alertas aparecerão aqui e no aparelho.');
      }
    } else if (perm === 'denied') {
      showToast(
        'Notificações bloqueadas nas definições do navegador. Ative-as nas definições do site.'
      );
    } else {
      showToast('Permissão de notificações não concedida.');
    }
  }, [allRequests, showToast]);

  // Load IndexedDB fallback on mount ONLY for the matching active account scope
  useEffect(() => {
    let mounted = true;
    const bootUid = activeUidRef.current;
    loadFromIndexedDB(bootUid).then((idbData) => {
      if (!mounted || activeUidRef.current !== bootUid) return;
      if (idbData) {
        setData((current) => {
          const currentReset = current.resetAt || '';
          const idbReset = idbData.resetAt || '';
          if (currentReset > idbReset) {
            persistState(current, bootUid);
            return current;
          }
          if (idbReset > currentReset) {
            dataRef.current = idbData;
            persistState(idbData, bootUid);
            return idbData;
          }
          if (isStoreDataEmpty(current) && !isStoreDataEmpty(idbData)) {
            dataRef.current = idbData;
            persistState(idbData, bootUid);
            return idbData;
          }
          if (idbData.lastUpdated > current.lastUpdated && !isStoreDataEmpty(idbData)) {
            const merged = mergeCaixaStockData(current, idbData);
            dataRef.current = merged;
            persistState(merged, bootUid);
            return merged;
          }
          persistState(current, bootUid);
          return current;
        });
      } else {
        persistState(dataRef.current, bootUid);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Midnight rollover date monitor
  const lastTodayRef = useRef<string>(getTodayDateString());
  useEffect(() => {
    const syncRolloverDate = () => {
      const currentToday = getTodayDateString();
      if (currentToday !== lastTodayRef.current) {
        const previousToday = lastTodayRef.current;
        lastTodayRef.current = currentToday;
        setSelectedDate((prev) => (prev === previousToday ? currentToday : prev));
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncRolloverDate();
      }
    };
    window.addEventListener('focus', syncRolloverDate);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', syncRolloverDate);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Flush pending local queue to Firestore for the exact signed-in user only
  const flushSyncQueue = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !navigator.onLine || syncInFlightRef.current) return;
    const uid = user.uid;
    if (activeUidRef.current !== uid) return;
    const currentQueue = loadSyncQueue(uid);
    if (currentQueue.length === 0) return;

    syncInFlightRef.current = true;
    setIsSyncing(true);
    try {
      await pushCloudStore(uid, dataRef.current);
      setStoredOwnerUid(uid);
      clearSyncQueue(uid);
      if (activeUidRef.current === uid) {
        setPendingQueue([]);
      }
      setLastCloudSyncedAt(new Date().toISOString(), uid);
    } catch (err) {
      if (!isOfflineError(err)) {
        console.error('Erro na sincronização automática:', err);
      }
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushSyncQueue();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushSyncQueue]);

  // Firebase Auth & Strictly Isolated Per-Account Sync
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;
    let unsubSubConfig: (() => void) | null = null;
    let unsubCustomerReqs: (() => void) | null = null;

    const cleanupSubs = () => {
      unsubUserDoc?.();
      unsubUserDoc = null;
      unsubSubConfig?.();
      unsubSubConfig = null;
      unsubCustomerReqs?.();
      unsubCustomerReqs = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      cleanupSubs();
      setFirebaseUser(fbUser);

      if (!fbUser) {
        if (navigator.onLine) {
          saveCachedUserSession(null);
          setUserAccount(null);
          setCustomerRequests([]);
          activeUidRef.current = null;
          setStoredOwnerUid(null);
          const guestData = loadLocalSync(null);
          dataRef.current = guestData;
          setData(guestData);
          setPendingQueue(loadSyncQueue(null));
          setReportsUnlocked(false);
        }
        return;
      }

      const uid = fbUser.uid;
      activeUidRef.current = uid;
      setStoredOwnerUid(uid);

      // Hydrate strictly THIS account's offline storage (and IndexedDB), never another account's!
      let accountLocal = loadLocalSync(uid);
      const accountIdb = await loadFromIndexedDB(uid);
      if (activeUidRef.current !== uid) return;
      if (accountIdb) {
        const accReset = accountLocal.resetAt || '';
        const idbReset = accountIdb.resetAt || '';
        if (idbReset > accReset) {
          accountLocal = accountIdb;
        } else if (idbReset === accReset && !isStoreDataEmpty(accountIdb)) {
          if (isStoreDataEmpty(accountLocal)) {
            accountLocal = accountIdb;
          } else if (accountIdb.lastUpdated > accountLocal.lastUpdated) {
            accountLocal = mergeCaixaStockData(accountLocal, accountIdb);
          }
        }
      }

      // Adopt offline guest work (including an explicit PIN reset done offline) before signing in
      const guestLocal = loadLocalSync(null);
      const guestQueue = loadSyncQueue(null);
      const guestHasExplicitReset =
        guestQueue.some((op) => op.type === 'clear_all' || op.type === 'restore_backup') ||
        (Boolean(guestLocal.resetAt) &&
          (guestLocal.resetAt || '') > (accountLocal.resetAt || ''));

      if (guestHasExplicitReset) {
        accountLocal = {
          ...guestLocal,
          resetAt: guestLocal.resetAt || new Date().toISOString(),
        };
        await clearAccountLocalState(null);
        enqueueSyncOp('clear_all', uid);
      } else if (!isStoreDataEmpty(guestLocal) && isStoreDataEmpty(accountLocal)) {
        accountLocal = guestLocal;
        await clearAccountLocalState(null);
        enqueueSyncOp('adopt_guest_offline', uid);
      } else if (!isStoreDataEmpty(guestLocal) || guestLocal.resetAt) {
        // Never allow leftover guest cache to leak later
        await clearAccountLocalState(null);
      }

      if (activeUidRef.current !== uid) return;
      dataRef.current = accountLocal;
      setData(accountLocal);
      await persistState(accountLocal, uid);
      setPendingQueue(loadSyncQueue(uid));

      // Immediately hydrate cached or minimal user account so UI never blocks
      const existingCached = loadCachedUserSession();
      const provisional: UserAccount =
        existingCached && existingCached.uid === uid
          ? existingCached
          : {
              uid,
              email: fbUser.email || '',
              displayName: fbUser.displayName || 'Comerciante',
              subscriptionStatus: 'none',
              planMonths: 0,
              activatedAt: '',
              expiresAt: '',
              activeKeyCode: '',
            };
      setUserAccount(provisional);
      saveCachedUserSession(provisional);

      unsubSubConfig = subscribeAppSubscriptionConfig((cfg) => {
        setSubConfig(cfg);
      });

      unsubUserDoc = subscribeUserAccount(uid, (acc) => {
        if (acc && activeUidRef.current === uid) {
          setUserAccount(acc);
          saveCachedUserSession(acc);
        }
      });

      unsubCustomerReqs = subscribeCustomerRequests(uid, (reqs) => {
        if (activeUidRef.current === uid) {
          setCustomerRequests(reqs);
        }
      });

      if (!navigator.onLine) return;

      try {
        const ensured = await ensureUserAccountDoc(fbUser);
        if (activeUidRef.current !== uid) return;
        setUserAccount(ensured);
        saveCachedUserSession(ensured);

        // Merge strictly THIS account's local store with THIS account's cloud store
        syncInFlightRef.current = true;
        setIsSyncing(true);
        const remote = await fetchCloudStore(uid);
        if (activeUidRef.current !== uid) return;

        const localNow = dataRef.current;
        const currentQueue = loadSyncQueue(uid);
        const hadPending = currentQueue.length > 0;
        const localReset = localNow.resetAt || '';
        const remoteReset = remote?.resetAt || '';
        const hadLocalReset =
          currentQueue.some((op) => op.type === 'clear_all' || op.type === 'restore_backup') ||
          localReset > remoteReset;

        if (hadLocalReset) {
          // Apagar os dados antigos na nuvem primeiro, substituindo pelos novos dados / estado limpo local
          const stampedLocal: CaixaStockData = {
            ...localNow,
            resetAt: localReset || new Date().toISOString(),
          };
          dataRef.current = stampedLocal;
          setData(stampedLocal);
          await persistState(stampedLocal, uid);
          await pushCloudStore(uid, stampedLocal);
          clearSyncQueue(uid);
          setPendingQueue([]);
          setLastCloudSyncedAt(new Date().toISOString(), uid);
        } else if (remote && (remoteReset > localReset || !isStoreDataEmpty(remote))) {
          if (remoteReset > localReset || isStoreDataEmpty(localNow)) {
            dataRef.current = remote;
            setData(remote);
            await persistState(remote, uid);
          } else if (
            hadPending ||
            (remote.lastUpdated || '') !== (localNow.lastUpdated || '')
          ) {
            const merged = mergeCaixaStockData(localNow, remote);
            dataRef.current = merged;
            setData(merged);
            await persistState(merged, uid);
            await pushCloudStore(uid, merged);
          }
          clearSyncQueue(uid);
          setPendingQueue([]);
          setLastCloudSyncedAt(new Date().toISOString(), uid);
        } else if (!isStoreDataEmpty(localNow)) {
          // Never overwrite valid local data of THIS account with empty cloud
          await pushCloudStore(uid, localNow);
          clearSyncQueue(uid);
          setPendingQueue([]);
          setLastCloudSyncedAt(new Date().toISOString(), uid);
        }
      } catch (err) {
        if (!isOfflineError(err)) {
          console.error('Erro ao vincular conta na nuvem:', err);
        }
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    });

    return () => {
      cleanupSubs();
      unsubAuth();
    };
  }, []);

  // Creator realtime subscriptions & reliable device/in-app notification on pending requests
  useEffect(() => {
    if (!firebaseUser || !isCreatorEmail(firebaseUser.email)) {
      setAllRequests([]);
      setAllKeys([]);
      setAllAccounts([]);
      setAllEarnings([]);
      return;
    }

    const unsubReqs = subscribeAllActivationRequests((reqs) => {
      setAllRequests(reqs);

      const notifiedIds = loadNotifiedRequestIds();
      const unnotifiedPending = reqs.filter(
        (r) => r.status === 'pending' && !notifiedIds.has(r.id)
      );

      if (unnotifiedPending.length > 0) {
        for (const r of unnotifiedPending) {
          notifiedIds.add(r.id);
        }
        saveNotifiedRequestIds(notifiedIds);
        playNotificationChime();

        if (unnotifiedPending.length === 1) {
          const r = unnotifiedPending[0];
          showToast(`Novo comprovativo enviado por ${r.customerName} (${r.planMonths}M)!`);
          triggerDeviceNotification(
            'Novo comprovativo recebido · CaixaStock',
            `${r.customerName} (${r.planMonths} meses · ${formatKz(r.amountKz)}) aguarda ativação.`
          );
        } else {
          showToast(`${unnotifiedPending.length} novos comprovativos recebidos!`);
          triggerDeviceNotification(
            `${unnotifiedPending.length} novos comprovativos · CaixaStock`,
            `Último envio: ${unnotifiedPending[0].customerName} (${unnotifiedPending[0].planMonths} meses).`
          );
        }
      }
    });

    const unsubKeys = subscribeAllActivationKeys((keys) => {
      setAllKeys(keys);
    });

    const unsubUsers = subscribeAllUsers((users) => {
      setAllAccounts(users);
    });

    const unsubEarnings = subscribeAllSubscriptionEarnings((earningsList) => {
      setAllEarnings(earningsList);
    });

    return () => {
      unsubReqs();
      unsubKeys();
      unsubUsers();
      unsubEarnings();
    };
  }, [firebaseUser, showToast]);

  // Core Offline-First state mutator scoped strictly to active account
  const updateData = useCallback(
    (updater: (prev: CaixaStockData) => CaixaStockData, opType = 'store_mutation') => {
      const uid = activeUidRef.current;
      const next: CaixaStockData = {
        ...updater(dataRef.current),
        lastUpdated: new Date().toISOString(),
      };
      dataRef.current = next;
      setData(next);
      persistState(next, uid);

      const nextQueue = enqueueSyncOp(opType, uid);
      setPendingQueue(nextQueue);

      if (navigator.onLine && auth.currentUser && auth.currentUser.uid === uid) {
        flushSyncQueue();
      }
    },
    [flushSyncQueue]
  );

  const handleGoogleLogin = async () => {
    try {
      await signInWithGooglePopup();
      showToast('Sessão iniciada com o Google! Dados desta conta carregados.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao entrar com Google.');
      throw err;
    }
  };

  const handleLogout = async (clearLocal = false) => {
    const prevUid = activeUidRef.current;
    if (navigator.onLine && auth.currentUser && prevUid === auth.currentUser.uid) {
      await flushSyncQueue();
    }
    await signOutAccount();
    saveCachedUserSession(null);
    setUserAccount(null);
    setCustomerRequests([]);
    if (clearLocal && prevUid) {
      await clearAccountLocalState(prevUid);
    }
    activeUidRef.current = null;
    setStoredOwnerUid(null);
    const freshGuest = loadLocalSync(null);
    dataRef.current = freshGuest;
    setData(freshGuest);
    setPendingQueue(loadSyncQueue(null));
    setReportsUnlocked(false);
    if (activeTab === 'criador') setActiveTab('painel');
    showToast(
      clearLocal
        ? 'Sessão terminada e cópia offline desta conta apagada deste aparelho.'
        : 'Sessão terminada. Os dados desta conta continuam isolados e protegidos.'
    );
  };

  const handleSwitchAccount = async () => {
    const prevUid = activeUidRef.current;
    if (navigator.onLine && auth.currentUser && prevUid === auth.currentUser.uid) {
      await flushSyncQueue();
    }
    await signOutAccount();
    saveCachedUserSession(null);
    setUserAccount(null);
    setCustomerRequests([]);
    activeUidRef.current = null;
    setStoredOwnerUid(null);
    const freshGuest = loadLocalSync(null);
    dataRef.current = freshGuest;
    setData(freshGuest);
    setPendingQueue(loadSyncQueue(null));
    setReportsUnlocked(false);
    if (activeTab === 'criador') setActiveTab('painel');
    await handleGoogleLogin();
  };

  // Product save commit logic
  const commitProductSave = useCallback(
    (result: ProductSaveResult) => {
      const nowIso = new Date().toISOString();
      const todayStr = getTodayDateString();
      const { items, deductFromCapital } = result;

      if (items.length === 1 && items[0].id) {
        const payload = items[0];
        updateData(
          (prev) => ({
            ...prev,
            products: prev.products.map((p) =>
              p.id === payload.id
                ? {
                    ...p,
                    name: payload.name,
                    saleMethod: payload.saleMethod,
                    unitsPerBox: payload.unitsPerBox,
                    unitPrice: payload.unitPrice,
                    boxPrice: payload.boxPrice,
                    unitCostReal: payload.unitCostReal,
                    lowStockThreshold: payload.lowStockThreshold,
                    updatedAt: nowIso,
                  }
                : p
            ),
          }),
          'edit_product'
        );
        showToast(`Produto "${payload.name}" atualizado.`);
      } else {
        const newProducts: Product[] = [];
        const newPurchases: CaixaStockData['stockPurchases'] = [];
        let totalCapitalOutlay = 0;

        for (const payload of items) {
          const newProduct: Product = {
            id: generateId(),
            name: payload.name,
            saleMethod: payload.saleMethod,
            unitsPerBox: payload.unitsPerBox,
            unitPrice: payload.unitPrice,
            boxPrice: payload.boxPrice,
            unitCostReal: payload.unitCostReal,
            stockUnits: payload.stockUnits,
            lowStockThreshold: payload.lowStockThreshold,
            lastTransportCost: payload.allocatedAdditionalCost,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          newProducts.push(newProduct);

          if (payload.purchaseTotalCost > 0) {
            totalCapitalOutlay += payload.purchaseTotalCost;
            newPurchases.push({
              id: generateId(),
              productId: newProduct.id,
              productName: newProduct.name,
              quantityUnits: payload.stockUnits,
              boxesAdded: payload.boxesPurchased,
              extraUnitsAdded: payload.unitsPurchased,
              purchaseCost: payload.acquisitionCost,
              transportCost: payload.allocatedAdditionalCost,
              totalCost: payload.purchaseTotalCost,
              unitCostCalculated: payload.unitCostReal,
              deductFromCapital,
              date: selectedDate || todayStr,
              createdAt: nowIso,
            });
          }
        }

        updateData(
          (prev) => ({
            ...prev,
            products: [...newProducts, ...prev.products],
            stockPurchases: [...newPurchases, ...prev.stockPurchases],
            capitalLiquid: deductFromCapital
              ? Math.max(0, prev.capitalLiquid - totalCapitalOutlay)
              : prev.capitalLiquid,
          }),
          'add_products'
        );

        showToast(
          items.length === 1
            ? `Produto "${items[0].name}" registado.`
            : `${items.length} produtos registados com rateio de custos.`
        );
      }

      pendingProductSaveRef.current = null;
      setProductModalOpen(false);
      setEditingProduct(null);
    },
    [selectedDate, showToast, updateData]
  );

  const openSubscriptionRequiredPrompt = useCallback(
    (customReason?: string) => {
      if (customReason) {
        setSubscriptionReason(customReason);
      } else if (hasExpiredSubscription) {
        setSubscriptionReason(
          'A sua assinatura CaixaStock terminou. Renove o seu plano de 6 ou 12 meses para registar produtos, vendas e despesas.'
        );
      } else if (!userAccount) {
        setSubscriptionReason(
          'Entre com a sua conta Google e ative uma assinatura de 6 ou 12 meses para registar produtos, vendas e despesas.'
        );
      } else if (userAccount.subscriptionStatus === 'pending') {
        setSubscriptionReason(
          'O seu comprovativo está em análise (até 12h). Enquanto a assinatura não estiver ativa, não é possível registar produtos, vendas ou despesas.'
        );
      } else {
        setSubscriptionReason(
          'Esta conta ainda não tem assinatura ativa. Ative o plano de 6 ou 12 meses para registar produtos, vendas e despesas.'
        );
      }
      setSubscriptionModalOpen(true);
    },
    [hasExpiredSubscription, userAccount]
  );

  // Paywall gate when attempting to finish saving/editing a product without active subscription
  const handleSaveProduct = (result: ProductSaveResult) => {
    if (!canWriteOperations) {
      pendingProductSaveRef.current = result;
      openSubscriptionRequiredPrompt(
        hasExpiredSubscription
          ? 'A sua assinatura expirou. Renove para guardar alterações ou novos produtos no stock.'
          : !userAccount
            ? 'Os campos estão preenchidos! Entre com o Google e ative a assinatura de 6 ou 12 meses para guardar produtos.'
            : 'Os campos do produto estão prontos! Para concluir e guardar produtos no stock, ative a sua assinatura de 6 ou 12 meses.'
      );
      return;
    }
    commitProductSave(result);
  };

  const handleDeleteProduct = (productId: string) => {
    if (!canWriteOperations) {
      openSubscriptionRequiredPrompt();
      return;
    }
    updateData(
      (prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }),
      'delete_product'
    );
    showToast('Produto eliminado do stock.');
  };

  const handleRestock = (result: RestockSaveResult) => {
    if (!canWriteOperations) {
      setRestockModalOpen(false);
      openSubscriptionRequiredPrompt();
      return;
    }
    const totalCostRequested = result.items.reduce(
      (sum, it) => sum + it.purchaseCost + it.transportCost,
      0
    );
    if (result.deductFromCapital && totalCostRequested > data.capitalLiquid + 0.001) {
      showToast('Operação negada: valor ultrapassa o Capital Líquido disponível.');
      return;
    }

    const nowIso = new Date().toISOString();
    const targetDate = selectedDate || getTodayDateString();
    const restockedNames: string[] = [];
    let purchasesCreated = 0;

    updateData((prev) => {
      const productMap = new Map(prev.products.map((p) => [p.id, { ...p }]));
      const newPurchases: StockPurchase[] = [];
      let totalOutlay = 0;

      for (const item of result.items) {
        const target = productMap.get(item.productId);
        if (!target) continue;
        const upbUsed =
          item.unitsPerBoxUsed > 0 ? item.unitsPerBoxUsed : Math.max(1, target.unitsPerBox);
        const addedUnits = item.boxesAdded * upbUsed + item.extraUnitsAdded;
        if (addedUnits <= 0) continue;

        const itemTotalCost = item.purchaseCost + item.transportCost;
        totalOutlay += itemTotalCost;

        const existingUnits = Math.max(0, target.stockUnits);
        const newTotalUnits = existingUnits + addedUnits;
        const newUnitCostReal =
          newTotalUnits > 0
            ? (existingUnits * target.unitCostReal + itemTotalCost) / newTotalUnits
            : target.unitCostReal;

        productMap.set(target.id, {
          ...target,
          stockUnits: newTotalUnits,
          unitCostReal: newUnitCostReal,
          lastTransportCost: item.transportCost,
          updatedAt: nowIso,
        });

        restockedNames.push(target.name);
        newPurchases.push({
          id: generateId(),
          productId: target.id,
          productName: target.name,
          quantityUnits: addedUnits,
          boxesAdded: item.boxesAdded,
          extraUnitsAdded: item.extraUnitsAdded,
          purchaseCost: item.purchaseCost,
          transportCost: item.transportCost,
          totalCost: itemTotalCost,
          unitCostCalculated: addedUnits > 0 ? itemTotalCost / addedUnits : 0,
          deductFromCapital: result.deductFromCapital,
          date: targetDate,
          createdAt: nowIso,
        });
      }

      if (newPurchases.length === 0) return prev;
      if (result.deductFromCapital && totalOutlay > prev.capitalLiquid + 0.001) {
        return prev;
      }

      purchasesCreated = newPurchases.length;
      return {
        ...prev,
        products: prev.products.map((p) => productMap.get(p.id) || p),
        stockPurchases: [...newPurchases, ...prev.stockPurchases],
        capitalLiquid: result.deductFromCapital
          ? Math.max(0, prev.capitalLiquid - totalOutlay)
          : prev.capitalLiquid,
      };
    }, 'restock_product');

    setRestockModalOpen(false);
    setRestockTarget(null);
    if (purchasesCreated === 1) {
      showToast(`Stock de "${restockedNames[0]}" atualizado.`);
    } else if (purchasesCreated > 1) {
      showToast(
        `Stock de ${purchasesCreated} produtos atualizado com rateio de custos.`
      );
    }
  };

  const handleCompleteSale = (result: SaleSaveResult) => {
    if (!canWriteOperations) {
      setSaleModalOpen(false);
      openSubscriptionRequiredPrompt();
      return;
    }

    const nowIso = new Date().toISOString();
    const saleDate = selectedDate || getTodayDateString();
    const soldNames: string[] = [];
    const lowAlerts: { name: string; remaining: number }[] = [];
    let grandTotalAmount = 0;
    let abortedStock = false;

    updateData((prev) => {
      const productMap = new Map(prev.products.map((p) => [p.id, { ...p }]));
      const newSales: Sale[] = [];
      const newFiados: Fiado[] = [];
      let totalCapitalReturn = 0;

      for (const item of result.items) {
        const product = productMap.get(item.productId);
        if (!product || item.quantityUnits <= 0 || item.quantityUnits > product.stockUnits) {
          abortedStock = true;
          return prev;
        }

        const remainingAfterSale = Math.max(0, product.stockUnits - item.quantityUnits);
        const capitalReturn = item.quantityUnits * product.unitCostReal;
        const profitAmount = item.totalAmount - capitalReturn;
        const saleId = generateId();
        const fiadoId = result.paymentMethod === 'fiado' ? generateId() : undefined;

        productMap.set(product.id, {
          ...product,
          stockUnits: remainingAfterSale,
          updatedAt: nowIso,
        });

        newSales.push({
          id: saleId,
          productId: product.id,
          productName: product.name,
          quantityUnits: item.quantityUnits,
          saleMode: item.saleMode,
          boxesSold: item.boxesSold,
          extraUnitsSold: item.extraUnitsSold,
          totalAmount: item.totalAmount,
          capitalReturn,
          profitAmount,
          paymentMethod: result.paymentMethod,
          fiadoId,
          date: saleDate,
          createdAt: nowIso,
        });

        if (result.paymentMethod === 'fiado' && fiadoId) {
          newFiados.push({
            id: fiadoId,
            saleId,
            customerName: result.customerName || 'Cliente',
            customerPhone: result.customerPhone,
            productNameSummary: product.name,
            quantityUnits: item.quantityUnits,
            totalAmount: item.totalAmount,
            capitalPortion: capitalReturn,
            profitPortion: profitAmount,
            dueDate: result.dueDate || saleDate,
            status: 'pending',
            date: saleDate,
            createdAt: nowIso,
          });
        }

        soldNames.push(product.name);
        grandTotalAmount += item.totalAmount;
        totalCapitalReturn += capitalReturn;
        if (remainingAfterSale <= product.lowStockThreshold) {
          lowAlerts.push({ name: product.name, remaining: remainingAfterSale });
        }
      }

      if (newSales.length === 0) return prev;

      return {
        ...prev,
        products: prev.products.map((p) => productMap.get(p.id) || p),
        sales: [...newSales, ...prev.sales],
        fiados: newFiados.length > 0 ? [...newFiados, ...prev.fiados] : prev.fiados,
        capitalLiquid:
          result.paymentMethod === 'fiado'
            ? prev.capitalLiquid
            : prev.capitalLiquid + totalCapitalReturn,
      };
    }, 'complete_sale');

    if (abortedStock) {
      showToast('Stock insuficiente para concluir a venda.');
      return;
    }

    setSaleModalOpen(false);
    setSaleTarget(null);
    if (returnPainelOnSale) {
      setActiveTab('painel');
      setReturnPainelOnSale(false);
    }

    if (lowAlerts.length === 1 && soldNames.length === 1) {
      const alert = lowAlerts[0];
      showToast(
        alert.remaining === 0
          ? `Venda registada · ${alert.name} ficou SEM STOCK!`
          : `Venda registada · Alerta: ${alert.name} com stock baixo (${alert.remaining} un)!`
      );
    } else if (soldNames.length > 1) {
      const lowSuffix =
        lowAlerts.length > 0
          ? ` · Alerta de stock baixo em ${lowAlerts.length} produto(s)!`
          : '';
      showToast(
        result.paymentMethod === 'fiado'
          ? `${soldNames.length} produtos registados em Fiado separadamente.${lowSuffix}`
          : `Venda de ${soldNames.length} produtos (${formatKz(grandTotalAmount)}) registada separadamente.${lowSuffix}`
      );
    } else if (soldNames.length === 1) {
      showToast(
        result.paymentMethod === 'fiado'
          ? `Fiado de "${soldNames[0]}" registado.`
          : `Venda de "${soldNames[0]}" (${formatKz(grandTotalAmount)}) registada.`
      );
    }
  };

  const handleConfirmFiado = (fiadoId: string, method: PaidMethod) => {
    if (!canWriteOperations) {
      setConfirmFiadoTarget(null);
      openSubscriptionRequiredPrompt();
      return;
    }

    const nowIso = new Date().toISOString();
    const paidDate = selectedDate || getTodayDateString();
    let clientName = '';

    updateData((prev) => {
      const target = prev.fiados.find((f) => f.id === fiadoId);
      if (!target || target.status === 'paid') return prev;
      clientName = target.customerName;

      return {
        ...prev,
        fiados: prev.fiados.map((f) =>
          f.id === fiadoId
            ? {
                ...f,
                status: 'paid',
                paymentMethodPaid: method,
                paidDate,
                paidAt: nowIso,
              }
            : f
        ),
        capitalLiquid: prev.capitalLiquid + target.capitalPortion,
      };
    }, 'confirm_fiado');

    setConfirmFiadoTarget(null);
    if (returnPainelOnFiado) {
      setActiveTab('painel');
      setReturnPainelOnFiado(false);
    }
    showToast(`Pagamento de ${clientName} confirmado.`);
  };

  const handleSaveExpense = (payload: {
    description: string;
    category: string;
    amount: number;
    paymentMethod: PaidMethod;
    date: string;
  }) => {
    if (!canWriteOperations) {
      setExpenseModalOpen(false);
      openSubscriptionRequiredPrompt();
      return;
    }

    const periodCheck = computePeriodMetrics(data, payload.date);
    const maxAvailable = Math.max(
      0,
      periodCheck.dailyProfit,
      periodCheck.monthlyProfitTotal
    );
    if (payload.amount > maxAvailable + 0.001) {
      showToast('Operação negada: lucro disponível insuficiente para esta despesa.');
      return;
    }

    const newExpense = {
      id: generateId(),
      description: payload.description,
      category: payload.category,
      amount: payload.amount,
      paymentMethod: payload.paymentMethod,
      date: payload.date,
      createdAt: new Date().toISOString(),
    };

    updateData(
      (prev) => ({
        ...prev,
        expenses: [newExpense, ...prev.expenses],
      }),
      'add_expense'
    );

    setExpenseModalOpen(false);
    showToast(`Despesa de ${formatKz(payload.amount)} registada.`);
  };

  const handleSavePastMonthsOperation = (payload: {
    type: 'expense' | 'withdrawal';
    description: string;
    category: string;
    amount: number;
    date: string;
  }) => {
    if (!canWriteOperations) {
      setPastMonthsModalOpen(false);
      openSubscriptionRequiredPrompt();
      return;
    }

    const metrics = computePastMonthsProfitMetrics(dataRef.current, selectedDate);
    if (metrics.availableBalance <= 0 || payload.amount > metrics.availableBalance + 0.001) {
      showToast('Saldo insuficiente em Lucros de Meses Passados.');
      return;
    }

    const newOp = {
      id: generateId(),
      type: payload.type,
      description: payload.description,
      category: payload.category,
      amount: payload.amount,
      date: payload.date,
      createdAt: new Date().toISOString(),
    };

    updateData(
      (prev) => ({
        ...prev,
        pastMonthsOperations: [newOp, ...(prev.pastMonthsOperations || [])],
      }),
      'past_months_operation'
    );

    showToast(
      `${payload.type === 'withdrawal' ? 'Retirada' : 'Despesa'} de ${formatKz(
        payload.amount
      )} registada em Lucros de Meses Passados.`
    );
  };

  const handleAdjustCapital = (newAmount: number, reason: string) => {
    if (!canWriteOperations) {
      setAdjustCapitalOpen(false);
      openSubscriptionRequiredPrompt();
      return;
    }

    const nowIso = new Date().toISOString();
    const todayStr = getTodayDateString();

    updateData(
      (prev) => ({
        ...prev,
        capitalLiquid: newAmount,
        capitalAdjustments: [
          {
            id: generateId(),
            previousAmount: prev.capitalLiquid,
            newAmount,
            delta: newAmount - prev.capitalLiquid,
            reason,
            date: todayStr,
            createdAt: nowIso,
          },
          ...prev.capitalAdjustments,
        ],
      }),
      'adjust_capital'
    );

    setAdjustCapitalOpen(false);
    showToast(`Capital Líquido ajustado para ${formatKz(newAmount)}.`);
  };

  const handleArchiveMonth = (monthKey: string) => {
    if (!canWriteOperations) {
      openSubscriptionRequiredPrompt();
      return;
    }

    updateData((prev) => {
      if (prev.archivedMonths.some((m) => m.monthKey === monthKey)) return prev;
      const closure = computeCashClosure(prev, `${monthKey}-01`, `${monthKey}-31`);
      const archived = {
        id: generateId(),
        monthKey,
        monthLabel: getMonthLabelPT(monthKey),
        totalSales: closure.cashSales + closure.mcxSales + closure.fiadosCreatedTotal,
        totalCashIn: closure.cashGrossIn,
        totalMcxIn: closure.mcxGrossIn,
        totalExpenses: closure.totalExpenses,
        totalStockPurchases: closure.totalStockPurchases,
        grossProfit: closure.grossProfit,
        netProfit: closure.netProfit,
        archivedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        archivedMonths: [archived, ...prev.archivedMonths],
      };
    }, 'archive_month');
    showToast(`Mês ${getMonthLabelPT(monthKey)} arquivado.`);
  };

  const syncState: SyncState = !isOnline
    ? 'offline'
    : isSyncing
      ? 'syncing'
      : pendingQueue.length > 0
        ? 'pending'
        : userAccount
          ? 'synced'
          : 'local';

  const todayStr = getTodayDateString();
  const pendingFiadosCount = data.fiados.filter((f) => f.status !== 'paid').length;
  const overdueFiadosCount = data.fiados.filter(
    (f) => resolveFiadoStatus(f, todayStr) === 'overdue'
  ).length;
  const pendingRequestsCount = allRequests.filter((r) => r.status === 'pending').length;

  const navItems: {
    id: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    meta?: string;
  }[] = [
    { id: 'painel', label: 'Painel', icon: LayoutDashboard },
    { id: 'stock', label: 'Stock', icon: Package, meta: `${data.products.length}` },
    {
      id: 'fiados',
      label: 'Fiados',
      icon: HandCoins,
      meta: pendingFiadosCount > 0 ? `${pendingFiadosCount}` : undefined,
    },
    { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
    ...(isCreator
      ? [
          {
            id: 'criador' as AppTab,
            label: 'Criador',
            icon: ShieldCheck,
            meta: pendingRequestsCount > 0 ? `${pendingRequestsCount}` : undefined,
          },
        ]
      : []),
  ];

  const handleSyncBadgeClick = () => {
    if (!isOnline) {
      showToast('Sem internet: os dados ficam salvos no aparelho e sincronizam ao ligar.');
      return;
    }
    if (!firebaseUser) {
      handleGoogleLogin().catch(() => {});
      return;
    }
    if (pendingQueue.length > 0) {
      flushSyncQueue();
    } else {
      showToast('Tudo guardado localmente e sincronizado com a nuvem.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A110E] text-[#F2F7F4] flex flex-col lg:flex-row">
      {/* Barra Lateral Desktop (lg+) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#0D1712] border-r border-emerald-900/50 p-5 justify-between z-30">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="CaixaStock"
              className="w-10 h-10 rounded-xl shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-white">CaixaStock</h1>
              <p className="text-[11px] text-[#9CB3A7]">Gestão em Kwanzas (Kz)</p>
            </div>
          </div>

          <SyncStatusBadge
            syncState={syncState}
            pendingCount={pendingQueue.length}
            isSignedIn={!!userAccount}
            onAction={handleSyncBadgeClick}
          />

          <nav className="space-y-1.5" aria-label="Navegação principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0E6B47] text-white'
                      : 'text-[#9CB3A7] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 ${isActive ? 'text-[#D4AF37]' : ''}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'relatorios' && !reportsUnlocked && (
                    <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  )}
                  {item.meta && item.id !== 'relatorios' && (
                    <span
                      className={`text-xs tabular-nums ${
                        (item.id === 'fiados' && overdueFiadosCount > 0) ||
                        (item.id === 'criador' && pendingRequestsCount > 0)
                          ? 'text-[#FFE169] font-bold'
                          : isActive
                            ? 'text-white/90'
                            : 'text-[#7B9486]'
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-emerald-900/40">
          {userAccount ? (
            <div className="p-2.5 rounded-xl bg-[#111C17] border border-emerald-900/50 space-y-2">
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                className="w-full text-left min-w-0 hover:opacity-90 cursor-pointer"
              >
                <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                  <UserCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span className="truncate">{userAccount.displayName}</span>
                </p>
                <p className="text-[11px] text-[#9CB3A7] truncate pl-5">
                  {userAccount.email}
                </p>
              </button>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="flex-1 min-h-[32px] px-2 rounded-lg bg-[#16261F] text-[11px] font-semibold text-[#DCE7E1] hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <UserCircle2 className="w-3 h-3 text-[#D4AF37]" />
                  <span>Conta</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout(false)}
                  className="min-h-[32px] px-2.5 rounded-lg bg-red-950/50 text-[11px] font-semibold text-red-300 hover:bg-red-900/50 inline-flex items-center gap-1 cursor-pointer"
                  title="Terminar sessão Google"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sair</span>
                </button>
              </div>
              {!isCreator && (
                <button
                  type="button"
                  onClick={() => {
                    setSubscriptionReason(undefined);
                    setSubscriptionModalOpen(true);
                  }}
                  className={`w-full min-h-[32px] px-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    hasActiveSubscription
                      ? 'bg-emerald-950 text-emerald-300'
                      : 'bg-[#D4AF37] text-[#0A110E]'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  <span>{hasActiveSubscription ? 'Plano Ativo' : 'Assinar'}</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => handleGoogleLogin().catch(() => {})}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar com Google</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setInstructionsOpen(true)}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-xs font-semibold text-[#DCE7E1] hover:border-[#D4AF37]/60 hover:text-white transition-colors inline-flex items-center gap-2.5 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Instruções</span>
          </button>
          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Cabeçalho Móvel Compacto (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 h-12 pt-safe bg-[#0D1712]/95 backdrop-blur-md border-b border-emerald-900/50 px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <img
            src="/icon.svg"
            alt="CaixaStock"
            className="w-7 h-7 rounded-lg"
            referrerPolicy="no-referrer"
          />
          <span className="text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap">
            CaixaStock
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SyncStatusBadge
            syncState={syncState}
            pendingCount={pendingQueue.length}
            isSignedIn={!!userAccount}
            onAction={handleSyncBadgeClick}
            compact
          />
          {userAccount ? (
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#16261F] border border-[#D4AF37]/50 text-[11px] font-bold text-white hover:border-[#D4AF37] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label="Configuração de Conta"
            >
              <UserCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Conta</span>
            </button>
          ) : (
            isOnline && (
              <button
                type="button"
                onClick={() => handleGoogleLogin().catch(() => {})}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#0A110E] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Entrar</span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setInstructionsOpen(true)}
            className="min-h-[34px] px-2 py-1 rounded-lg bg-[#16261F] border border-emerald-900/60 text-[11px] font-semibold text-[#DCE7E1] hover:border-[#D4AF37]/60 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            aria-label="Instruções"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="hidden sm:inline">Instruções</span>
          </button>
          <PWAInstallButton variant="compact" />
        </div>
      </header>

      {/* Área Principal */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
          {isCreator &&
            (pendingRequestsCount > 0 ||
              (typeof window !== 'undefined' &&
                'Notification' in window &&
                lowStockNotifPerm === 'default')) && (
            <div className="rounded-2xl bg-[#1C180B] border border-[#D4AF37]/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/60 flex items-center justify-center text-[#FFE169] shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-[#FFE169]">
                    {pendingRequestsCount > 0
                      ? `${pendingRequestsCount} comprovativo${pendingRequestsCount === 1 ? '' : 's'} pendente${pendingRequestsCount === 1 ? '' : 's'} para analisar`
                      : 'Ative as notificações de novos comprovativos'}
                  </p>
                  <p className="text-[11px] text-[#DCE7E1]">
                    {lowStockNotifPerm !== 'granted'
                      ? 'Permita notificações no telemóvel para ser avisado assim que um cliente enviar um comprovativo.'
                      : 'Abra a aba Criador para aprovar, gerar chave ou ativar diretamente.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {typeof window !== 'undefined' &&
                  'Notification' in window &&
                  lowStockNotifPerm !== 'granted' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleRequestCreatorNotifications().catch(() => {});
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold hover:bg-[#E0BE4C] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Ativar Notificações</span>
                  </button>
                )}
                {pendingRequestsCount > 0 && activeTab !== 'criador' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('criador')}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0E6B47] text-white text-xs font-bold hover:bg-[#138559] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FFE169]" />
                    <span>Ver Comprovativos ({pendingRequestsCount})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab !== 'criador' && (
            <GlobalSearchBar
              products={data.products}
              fiados={data.fiados}
              referenceDate={todayStr}
              onSellProduct={(prod, fromSearch) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setSaleTarget(prod);
                setReturnPainelOnSale(fromSearch);
                setSaleModalOpen(true);
              }}
              onConfirmFiado={(fiado, fromSearch) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setConfirmFiadoTarget(fiado);
                setReturnPainelOnFiado(fromSearch);
              }}
            />
          )}

          {activeTab === 'painel' && (
            <PainelView
              data={data}
              selectedDate={selectedDate}
              userAccount={userAccount}
              hasActiveSubscription={hasActiveSubscription}
              isCreator={isCreator}
              isOnline={isOnline}
              onChangeDate={setSelectedDate}
              onNavigateTab={setActiveTab}
              onOpenSale={(prod) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setSaleTarget(prod || null);
                setReturnPainelOnSale(false);
                setSaleModalOpen(true);
              }}
              onOpenRestock={(prod) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setRestockTarget(prod || null);
                setRestockModalOpen(true);
              }}
              onOpenNewProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onOpenExpense={() => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setExpenseModalOpen(true);
              }}
              onOpenAdjustCapital={() => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setAdjustCapitalOpen(true);
              }}
              onOpenPastMonthsModal={() => setPastMonthsModalOpen(true)}
              onRequestLowStockNotifications={handleRequestLowStockNotifications}
              lowStockNotifPermission={lowStockNotifPerm}
              onOpenSubscription={() => {
                setSubscriptionReason(undefined);
                setSubscriptionModalOpen(true);
              }}
              onGoogleLogin={() => {
                handleGoogleLogin().catch(() => {});
              }}
            />
          )}

          {activeTab === 'stock' && (
            <StockView
              products={data.products}
              onOpenNewProduct={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              onEditProduct={(prod) => {
                setEditingProduct(prod);
                setProductModalOpen(true);
              }}
              onDeleteProduct={handleDeleteProduct}
              onOpenRestock={(prod) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setRestockTarget(prod);
                setRestockModalOpen(true);
              }}
              onOpenSale={(prod) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setSaleTarget(prod);
                setReturnPainelOnSale(false);
                setSaleModalOpen(true);
              }}
              onOpenExpense={() => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setExpenseModalOpen(true);
              }}
            />
          )}

          {activeTab === 'fiados' && (
            <FiadosView
              fiados={data.fiados}
              onConfirmFiado={(fiado) => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setConfirmFiadoTarget(fiado);
                setReturnPainelOnFiado(false);
              }}
            />
          )}

          {activeTab === 'relatorios' && (
            <RelatoriosView
              data={data}
              selectedDate={selectedDate}
              isUnlocked={reportsUnlocked}
              onUnlock={() => setReportsUnlocked(true)}
              onLock={() => setReportsUnlocked(false)}
              onChangePin={(pin) => {
                updateData((prev) => ({ ...prev, reportsPin: pin }), 'change_pin');
                showToast('PIN dos Relatórios atualizado.');
              }}
              onArchiveMonth={handleArchiveMonth}
              onRestoreBackup={(restored) => {
                const uid = activeUidRef.current;
                const resetIso = new Date().toISOString();
                const stamped: CaixaStockData = {
                  ...restored,
                  resetAt: resetIso,
                  lastUpdated: resetIso,
                };
                dataRef.current = stamped;
                setData(stamped);
                persistState(stamped, uid);
                const nextQueue = enqueueSyncOp('restore_backup', uid);
                setPendingQueue(nextQueue);
                if (navigator.onLine && auth.currentUser && auth.currentUser.uid === uid) {
                  flushSyncQueue();
                }
                showToast('Cópia de segurança restaurada.');
              }}
              onClearAllData={() => {
                const uid = activeUidRef.current;
                const resetIso = new Date().toISOString();
                const fresh = createInitialData(resetIso);
                dataRef.current = fresh;
                setData(fresh);
                persistState(fresh, uid);
                const nextQueue = enqueueSyncOp('clear_all', uid);
                setPendingQueue(nextQueue);
                if (navigator.onLine && auth.currentUser && auth.currentUser.uid === uid) {
                  flushSyncQueue();
                  showToast('Todos os dados antigos foram apagados no aparelho e na nuvem.');
                } else {
                  showToast(
                    'Dados apagados no aparelho. Ao sincronizar, os dados antigos da nuvem serão apagados primeiro.'
                  );
                }
                setReportsUnlocked(false);
              }}
              onOpenExpense={() => {
                if (!canWriteOperations) {
                  openSubscriptionRequiredPrompt();
                  return;
                }
                setExpenseModalOpen(true);
              }}
            />
          )}

          {activeTab === 'criador' && isCreator && (
            <CreatorPanelView
              creatorEmail={userAccount?.email || firebaseUser?.email || CREATOR_EMAIL}
              subConfig={subConfig}
              requests={allRequests}
              keys={allKeys}
              accounts={allAccounts}
              earnings={allEarnings}
              notifPerm={lowStockNotifPerm}
              onRequestNotifications={handleRequestCreatorNotifications}
              onNotifyToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Barra Fixa Inferior no Telemóvel (< lg) */}
      <nav
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-[#0D1712]/95 backdrop-blur-md border-t border-emerald-900/60 grid items-center ${
          isCreator ? 'grid-cols-5' : 'grid-cols-4'
        }`}
        aria-label="Navegação inferior"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive ? 'text-[#D4AF37]' : 'text-[#9CB3A7]'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.id === 'fiados' && overdueFiadosCount > 0 && (
                  <span className="absolute -top-1 -right-2 text-[9px] font-bold text-red-400 tabular-nums">
                    {overdueFiadosCount}
                  </span>
                )}
                {item.id === 'criador' && pendingRequestsCount > 0 && (
                  <span className="absolute -top-1 -right-2 text-[9px] font-bold text-[#FFE169] tabular-nums">
                    {pendingRequestsCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Notificação Toast Discreta */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl bg-[#0E6B47] border border-[#D4AF37]/60 px-4 py-3 text-sm font-semibold text-white shadow-2xl flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Modais */}
      <ProductModal
        isOpen={productModalOpen}
        editingProduct={editingProduct}
        capitalLiquid={data.capitalLiquid}
        onClose={() => {
          pendingProductSaveRef.current = null;
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
      />

      <RestockModal
        isOpen={restockModalOpen}
        product={restockTarget}
        products={data.products}
        capitalLiquid={data.capitalLiquid}
        onClose={() => {
          setRestockModalOpen(false);
          setRestockTarget(null);
        }}
        onRestock={handleRestock}
      />

      <SaleModal
        isOpen={saleModalOpen}
        product={saleTarget}
        products={data.products}
        referenceDate={selectedDate}
        onClose={() => {
          setSaleModalOpen(false);
          setSaleTarget(null);
          setReturnPainelOnSale(false);
        }}
        onCompleteSale={handleCompleteSale}
      />

      <ConfirmFiadoModal
        isOpen={!!confirmFiadoTarget}
        fiado={confirmFiadoTarget}
        onClose={() => {
          setConfirmFiadoTarget(null);
          setReturnPainelOnFiado(false);
        }}
        onConfirm={handleConfirmFiado}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        data={data}
        defaultDate={selectedDate}
        onClose={() => setExpenseModalOpen(false)}
        onSave={handleSaveExpense}
      />

      <AdjustCapitalModal
        isOpen={adjustCapitalOpen}
        currentCapital={data.capitalLiquid}
        onClose={() => setAdjustCapitalOpen(false)}
        onSave={handleAdjustCapital}
      />

      <InstructionsModal
        isOpen={instructionsOpen}
        onClose={() => setInstructionsOpen(false)}
      />

      <SubscriptionModal
        isOpen={subscriptionModalOpen}
        userAccount={userAccount}
        subConfig={subConfig}
        customerRequests={customerRequests}
        isOnline={isOnline}
        reasonPrompt={subscriptionReason}
        onClose={() => {
          setSubscriptionModalOpen(false);
          setSubscriptionReason(undefined);
        }}
        onGoogleLogin={handleGoogleLogin}
        onActivated={(updatedAccount) => {
          setUserAccount(updatedAccount);
          saveCachedUserSession(updatedAccount);
          setSubscriptionModalOpen(false);
          setSubscriptionReason(undefined);
          if (pendingProductSaveRef.current) {
            commitProductSave(pendingProductSaveRef.current);
          } else {
            showToast(`Assinatura de ${updatedAccount.planMonths} meses ativada!`);
          }
        }}
        onSubmittedPending={() => {
          setUserAccount((prev) => {
            if (!prev || prev.subscriptionStatus === 'active') return prev;
            const next = { ...prev, subscriptionStatus: 'pending' as const };
            saveCachedUserSession(next);
            return next;
          });
          showToast('Comprovativo enviado para análise (até 12h).');
        }}
      />

      <AccountModal
        isOpen={accountModalOpen}
        userAccount={userAccount}
        hasActiveSubscription={hasActiveSubscription}
        isCreator={isCreator}
        isOnline={isOnline}
        syncState={syncState}
        pendingCount={pendingQueue.length}
        onClose={() => setAccountModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
        onSwitchAccount={handleSwitchAccount}
        onLogout={handleLogout}
        onSyncNow={handleSyncBadgeClick}
        onOpenSubscription={() => {
          setSubscriptionReason(undefined);
          setSubscriptionModalOpen(true);
        }}
        onOpenCreatorPanel={() => setActiveTab('criador')}
      />

      <PastMonthsProfitModal
        isOpen={pastMonthsModalOpen}
        data={data}
        referenceDate={selectedDate}
        onClose={() => setPastMonthsModalOpen(false)}
        onSaveOperation={handleSavePastMonthsOperation}
      />
    </div>
  );
}
