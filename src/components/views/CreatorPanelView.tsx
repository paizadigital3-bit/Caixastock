import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Bell,
  BellRing,
  KeyRound,
  Mail,
  Trash2,
  Eye,
  Save,
  Copy,
  Check,
  Users,
  FileText,
  Settings,
  X,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  ActivationKey,
  ActivationRequest,
  SubscriptionConfig,
  SubscriptionEarning,
  UserAccount,
} from '../../types/caixastock';
import { formatDatePT, formatKz, getMonthKey, getTodayDateString } from '../../utils/formatters';
import {
  CREATOR_EMAIL,
  adminApproveRequestDirect,
  buildActivationEmailContent,
  buildRenewalReminderEmailContent,
  createActivationKey,
  deleteActivationKey,
  deleteActivationRequest,
  getSubscriptionDaysRemaining,
  revokeActivationKey,
  saveAppSubscriptionConfig,
  syncHistoricalEarningsForRequests,
} from '../../services/cloudService';

interface CreatorPanelViewProps {
  creatorEmail: string;
  subConfig: SubscriptionConfig;
  requests: ActivationRequest[];
  keys: ActivationKey[];
  accounts: UserAccount[];
  earnings: SubscriptionEarning[];
  notifPerm: NotificationPermission;
  onRequestNotifications: () => Promise<void>;
  onNotifyToast: (msg: string) => void;
}

export const CreatorPanelView: React.FC<CreatorPanelViewProps> = ({
  creatorEmail,
  subConfig,
  requests,
  keys,
  accounts,
  earnings,
  notifPerm,
  onRequestNotifications,
  onNotifyToast,
}) => {
  const [section, setSection] = useState<'requests' | 'keys' | 'accounts' | 'config'>('requests');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<ActivationRequest | null>(null);
  const [confirmDeleteReq, setConfirmDeleteReq] = useState<ActivationRequest | null>(null);

  // Config form state
  const [price6, setPrice6] = useState(String(subConfig.price6MonthsKz));
  const [price12, setPrice12] = useState(String(subConfig.price12MonthsKz));
  const [iban, setIban] = useState(subConfig.iban);
  const [bankHolder, setBankHolder] = useState(subConfig.bankHolderName);
  const [supportWhatsapp, setSupportWhatsapp] = useState(subConfig.supportWhatsapp);
  const [savingConfig, setSavingConfig] = useState(false);

  const [accountQuery, setAccountQuery] = useState('');

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  useEffect(() => {
    const approved = requests.filter((r) => r.status === 'approved');
    if (approved.length > 0) {
      syncHistoricalEarningsForRequests(approved, earnings, creatorEmail).catch(() => {});
    }
  }, [requests, earnings, creatorEmail]);

  const earningsMetrics = useMemo(() => {
    const byReqId = new Map<
      string,
      { amountKz: number; activationType: 'key' | 'direct'; createdAt: string }
    >();

    for (const e of earnings) {
      const id = e.requestId || e.id;
      if (!id) continue;
      byReqId.set(id, {
        amountKz: Math.max(0, Number(e.amountKz) || 0),
        activationType: e.activationType,
        createdAt: e.createdAt || '',
      });
    }

    for (const r of requests) {
      if (r.status === 'approved' && r.id && !byReqId.has(r.id)) {
        byReqId.set(r.id, {
          amountKz: Math.max(0, Number(r.amountKz) || 0),
          activationType: r.issuedKeyCode === 'ATIVACAO-DIRETA' ? 'direct' : 'key',
          createdAt: r.updatedAt || r.createdAt || '',
        });
      }
    }

    const currentMonthKey = getMonthKey(getTodayDateString());
    let totalKz = 0;
    let monthKz = 0;
    let keyCount = 0;
    let directCount = 0;

    for (const entry of byReqId.values()) {
      totalKz += entry.amountKz;
      if (entry.activationType === 'direct') {
        directCount++;
      } else {
        keyCount++;
      }
      const entryMonth = (entry.createdAt || '').slice(0, 7);
      if (entryMonth === currentMonthKey) {
        monthKz += entry.amountKz;
      }
    }

    return {
      totalKz,
      monthKz,
      totalCount: byReqId.size,
      keyCount,
      directCount,
    };
  }, [earnings, requests]);

  const sortedAndFilteredAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    const list = !q
      ? accounts
      : accounts.filter(
          (a) =>
            a.email.toLowerCase().includes(q) ||
            a.displayName.toLowerCase().includes(q) ||
            a.activeKeyCode.toLowerCase().includes(q)
        );

    const getPriority = (acc: UserAccount): { group: number; sortMs: number } => {
      if (acc.email.toLowerCase() === CREATOR_EMAIL) {
        return { group: 4, sortMs: Number.MAX_SAFE_INTEGER };
      }
      const expMs = acc.expiresAt ? new Date(acc.expiresAt).getTime() : NaN;
      const hasValidExp = !Number.isNaN(expMs);
      const isCurrentlyActive =
        acc.subscriptionStatus === 'active' && (!hasValidExp || expMs > Date.now());

      if (isCurrentlyActive && hasValidExp) {
        // Active expiring soonest appear FIRST
        return { group: 0, sortMs: expMs };
      }
      if (isCurrentlyActive) {
        return { group: 1, sortMs: Number.MAX_SAFE_INTEGER };
      }
      if (acc.subscriptionStatus === 'expired' || (hasValidExp && expMs <= Date.now())) {
        // Recently expired next
        return { group: 2, sortMs: hasValidExp ? -expMs : 0 };
      }
      return { group: 3, sortMs: 0 };
    };

    return [...list].sort((a, b) => {
      const pa = getPriority(a);
      const pb = getPriority(b);
      if (pa.group !== pb.group) return pa.group - pb.group;
      if (pa.sortMs !== pb.sortMs) return pa.sortMs - pb.sortMs;
      return a.email.localeCompare(b.email);
    });
  }, [accounts, accountQuery]);

  const handleRequestNotifications = () => {
    onRequestNotifications();
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      await saveAppSubscriptionConfig(
        {
          price6MonthsKz: Math.max(0, Number(price6) || 0),
          price12MonthsKz: Math.max(0, Number(price12) || 0),
          iban,
          bankName: '',
          bankHolderName: bankHolder,
          supportWhatsapp,
        },
        creatorEmail
      );
      onNotifyToast('Preços e IBAN atualizados para todos os clientes.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Erro ao guardar configurações.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateKeyForRequest = async (req: ActivationRequest) => {
    if (req.status !== 'pending' || req.issuedKeyCode) {
      onNotifyToast('Este comprovativo já possui código ou já foi ativado.');
      return;
    }
    try {
      setBusyId(req.id);
      const code = await createActivationKey({
        planMonths: req.planMonths,
        assignedEmail: req.customerEmail,
        requestId: req.id,
        createdByEmail: creatorEmail,
      });
      onNotifyToast(`Chave ${code} (${req.planMonths}M) criada para ${req.customerName}.`);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Erro ao criar chave.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirectActivateRequest = async (req: ActivationRequest) => {
    if (req.status !== 'pending' || req.issuedKeyCode) {
      onNotifyToast('Este comprovativo já foi processado anteriormente.');
      return;
    }
    try {
      setBusyId(`direct-${req.id}`);
      const res = await adminApproveRequestDirect({ requestId: req.id });
      onNotifyToast(
        `Acesso de ${res.planMonths} meses ativado diretamente para ${res.customerName}.`
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Erro na ativação direta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteReceipt = async () => {
    if (!confirmDeleteReq) return;
    try {
      setBusyId(confirmDeleteReq.id);
      await deleteActivationRequest(confirmDeleteReq.id);
      setConfirmDeleteReq(null);
      onNotifyToast('Comprovativo eliminado.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Erro ao apagar comprovativo.');
    } finally {
      setBusyId(null);
    }
  };

  const copyText = async (text: string, label = 'Copiado!') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(text);
      onNotifyToast(label);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      onNotifyToast('Copie manualmente o código.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Painel do Criador */}
      <div className="rounded-2xl bg-[#111C17] border border-[#D4AF37]/50 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37] shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white">
              Painel do Criador · CaixaStock
            </h2>
            <p className="text-xs text-[#9CB3A7]">
              Conta mestre: <strong className="text-[#D4AF37]">{CREATOR_EMAIL}</strong> ·{' '}
              {pendingCount} pedido{pendingCount === 1 ? '' : 's'} pendente{pendingCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRequestNotifications}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            notifPerm === 'granted'
              ? 'bg-[#0E6B47] text-white border border-emerald-600/60'
              : 'bg-[#D4AF37] text-[#0A110E] hover:bg-[#E0BE4C]'
          }`}
        >
          {notifPerm === 'granted' ? (
            <>
              <BellRing className="w-4 h-4" />
              <span>Notificações Ativas (Testar)</span>
            </>
          ) : (
            <>
              <Bell className="w-4 h-4" />
              <span>Ativar Notificações no Aparelho</span>
            </>
          )}
        </button>
      </div>

      {/* Contagem de Ganhos com Assinaturas */}
      <div className="rounded-2xl bg-gradient-to-br from-[#16281F] via-[#111C17] to-[#231D0F] border border-[#D4AF37]/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#FFE169] shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FFE169]">
              Ganhos com Assinaturas
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums mt-0.5">
              {formatKz(earningsMetrics.totalKz)}
            </p>
            <p className="text-xs text-[#9CB3A7] mt-0.5">
              Neste mês: <strong className="text-[#FFE169] tabular-nums">{formatKz(earningsMetrics.monthKz)}</strong>{' '}
              · Soma automática pelo valor de cada comprovativo aprovado
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-center">
            <p className="text-[11px] text-[#9CB3A7]">Ativações Pagas</p>
            <p className="text-sm font-extrabold text-white tabular-nums">
              {earningsMetrics.totalCount}
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-center">
            <p className="text-[11px] text-[#9CB3A7]">Chaves / Diretas</p>
            <p className="text-sm font-extrabold text-[#FFE169] tabular-nums">
              {earningsMetrics.keyCount} / {earningsMetrics.directCount}
            </p>
          </div>
        </div>
      </div>

      {/* Sub-navegação */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setSection('requests')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border ${
            section === 'requests'
              ? 'bg-[#0E6B47] text-white border-[#D4AF37]'
              : 'bg-[#111C17] text-[#9CB3A7] border-emerald-900/50 hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Comprovativos ({requests.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('keys')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border ${
            section === 'keys'
              ? 'bg-[#0E6B47] text-white border-[#D4AF37]'
              : 'bg-[#111C17] text-[#9CB3A7] border-emerald-900/50 hover:text-white'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>Chaves ({keys.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('accounts')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border ${
            section === 'accounts'
              ? 'bg-[#0E6B47] text-white border-[#D4AF37]'
              : 'bg-[#111C17] text-[#9CB3A7] border-emerald-900/50 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Contas ({accounts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setPrice6(String(subConfig.price6MonthsKz));
            setPrice12(String(subConfig.price12MonthsKz));
            setIban(subConfig.iban);
            setBankHolder(subConfig.bankHolderName);
            setSupportWhatsapp(subConfig.supportWhatsapp);
            setSection('config');
          }}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border ${
            section === 'config'
              ? 'bg-[#0E6B47] text-white border-[#D4AF37]'
              : 'bg-[#111C17] text-[#9CB3A7] border-emerald-900/50 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Preços & IBAN</span>
        </button>
      </div>

      {/* SECÇÃO 1: COMPROVATIVOS E PEDIDOS */}
      {section === 'requests' && (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-10 text-center text-sm text-[#9CB3A7]">
              Nenhum comprovativo enviado até ao momento.
            </div>
          ) : (
            requests.map((req) => {
              const isPending = req.status === 'pending' && !req.issuedKeyCode;
              const isDirect = req.issuedKeyCode === 'ATIVACAO-DIRETA';
              const emailData = req.issuedKeyCode
                ? buildActivationEmailContent({
                    customerName: req.customerName,
                    customerEmail: req.customerEmail,
                    planMonths: req.planMonths,
                    keyCode: req.issuedKeyCode,
                  })
                : null;

              return (
                <div
                  key={req.id}
                  className={`rounded-2xl bg-[#111C17] border p-4 sm:p-5 space-y-4 ${
                    isPending
                      ? 'border-[#D4AF37]/60'
                      : 'border-emerald-900/50'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          {req.customerName}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            req.status === 'approved'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-700/50'
                              : 'bg-[#D4AF37]/20 text-[#FFE169] border border-[#D4AF37]/50'
                          }`}
                        >
                          {req.status === 'approved' ? 'Aprovado' : 'Em Análise'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#0A110E] text-xs font-bold text-[#D4AF37]">
                          Plano Escolhido: {req.planMonths} Meses · {formatKz(req.amountKz)}
                        </span>
                      </div>
                      <p className="text-xs text-[#DCE7E1]">
                        E-mail: <strong className="text-white">{req.customerEmail}</strong> · WhatsApp/Tel:{' '}
                        <strong className="text-white tabular-nums">{req.customerPhone}</strong>
                      </p>
                      <p className="text-[11px] text-[#9CB3A7]">
                        Enviado: {req.createdAt ? formatDatePT(req.createdAt.slice(0, 10)) : 'Agora'} · Ficheiro: {req.receiptFileName}
                      </p>
                      {req.issuedKeyCode && (
                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          {isDirect ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-600/50 text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Conta ativada diretamente ({req.planMonths} Meses)</span>
                            </span>
                          ) : (
                            <>
                              <span className="text-xs text-[#9CB3A7]">Chave gerada:</span>
                              <span className="px-2.5 py-1 rounded-lg bg-[#0A110E] border border-[#D4AF37]/50 font-mono text-xs font-bold text-[#FFE169]">
                                {req.issuedKeyCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText(req.issuedKeyCode, 'Código copiado!')}
                                className="p-1.5 rounded-lg bg-[#16261F] text-[#DCE7E1] hover:text-white cursor-pointer"
                                title="Copiar código"
                              >
                                {copiedCode === req.issuedKeyCode ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Botões de Ação ao lado */}
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(req)}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-xs font-semibold text-white hover:border-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-[#D4AF37]" />
                        <span>Ver Comprovativo</span>
                      </button>

                      {isPending && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === req.id || busyId === `direct-${req.id}`}
                            onClick={() => handleDirectActivateRequest(req)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0E6B47] text-white text-xs font-extrabold hover:bg-[#138559] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Zap className="w-4 h-4 text-[#FFE169]" />
                            <span>
                              {busyId === `direct-${req.id}`
                                ? 'A ativar...'
                                : `Ativar Direto (${req.planMonths}M)`}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={busyId === req.id || busyId === `direct-${req.id}`}
                            onClick={() => handleCreateKeyForRequest(req)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4" />
                            <span>
                              {busyId === req.id
                                ? 'A criar...'
                                : `Criar Chave (${req.planMonths}M)`}
                            </span>
                          </button>
                        </>
                      )}

                      {emailData && (
                        <>
                          <a
                            href={emailData.mailtoUrl}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0E6B47] text-white text-xs font-bold hover:bg-[#138559] inline-flex items-center gap-1.5"
                          >
                            <Mail className="w-4 h-4" />
                            <span>{isDirect ? 'Avisar Cliente' : 'Enviar Chave'}</span>
                          </a>
                          {!isDirect && (
                            <button
                              type="button"
                              onClick={() => copyText(emailData.body, 'Mensagem pronta copiada!')}
                              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#16261F] border border-emerald-800/60 text-xs font-semibold text-[#DCE7E1] hover:text-white cursor-pointer"
                              title="Copiar texto da mensagem"
                            >
                              Copiar Texto
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReq(req)}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-red-950/50 border border-red-800/60 text-xs font-semibold text-red-300 hover:bg-red-900/60 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Apagar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SECÇÃO 2: CHAVES DE ATIVAÇÃO GERADAS POR COMPROVATIVOS */}
      {section === 'keys' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#111C17] border border-[#D4AF37]/40 px-4 py-3 text-xs text-[#DCE7E1]">
            As chaves de acesso são geradas exclusivamente a partir dos comprovativos pendentes na aba{' '}
            <strong className="text-[#FFE169]">Comprovativos</strong> (cada comprovativo gera no máximo 1 código ou ativação).
          </div>

          {keys.length === 0 ? (
            <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-10 text-center text-sm text-[#9CB3A7]">
              Nenhuma chave gerada até ao momento.
            </div>
          ) : (
            <div className="space-y-2.5">
              {keys.map((k) => {
                const emailInfo =
                  k.assignedEmail && k.status === 'unused'
                    ? buildActivationEmailContent({
                        customerName: k.assignedEmail.split('@')[0],
                        customerEmail: k.assignedEmail,
                        planMonths: k.planMonths,
                        keyCode: k.code,
                      })
                    : null;
                return (
                  <div
                    key={k.code}
                    className="rounded-xl bg-[#111C17] border border-emerald-900/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-[#FFE169]">
                          {k.code}
                        </span>
                        <span className="text-xs font-semibold text-white">
                          {k.planMonths} Meses
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            k.status === 'unused'
                              ? 'bg-emerald-950 text-emerald-400'
                              : k.status === 'used'
                                ? 'bg-[#16261F] text-[#9CB3A7]'
                                : 'bg-red-950 text-red-400'
                          }`}
                        >
                          {k.status === 'unused'
                            ? 'Disponível'
                            : k.status === 'used'
                              ? 'Utilizada'
                              : 'Revogada'}
                        </span>
                      </div>
                      <p className="text-xs text-[#9CB3A7]">
                        {k.assignedEmail
                          ? `Destinatário: ${k.assignedEmail}`
                          : 'Livre para qualquer conta'}
                        {k.usedByEmail ? ` · Usada por ${k.usedByEmail}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => copyText(k.code, 'Chave copiada!')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#16261F] text-xs font-semibold text-white hover:bg-[#1E352B] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Copiar</span>
                      </button>
                      {emailInfo && (
                        <a
                          href={emailInfo.mailtoUrl}
                          className="min-h-[38px] px-3 rounded-lg bg-[#0E6B47] text-xs font-bold text-white hover:bg-[#138559] inline-flex items-center gap-1"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Enviar</span>
                        </a>
                      )}
                      {k.status === 'unused' && (
                        <button
                          type="button"
                          onClick={() => revokeActivationKey(k.code)}
                          className="min-h-[38px] px-3 rounded-lg bg-red-950/60 text-xs font-semibold text-red-300 hover:bg-red-900/60 cursor-pointer"
                        >
                          Revogar
                        </button>
                      )}
                      {k.status !== 'used' && (
                        <button
                          type="button"
                          onClick={() => deleteActivationKey(k.code)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#16261F] text-red-400 hover:bg-red-950/50 cursor-pointer"
                          title="Eliminar chave"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECÇÃO 3: CONTAS REGISTADAS (ORDENADAS POR PROXIMIDADE DO VENCIMENTO + LEMBRETE GMAIL) */}
      {section === 'accounts' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <input
              type="search"
              value={accountQuery}
              onChange={(e) => setAccountQuery(e.target.value)}
              placeholder="Procurar conta por nome, e-mail ou código..."
              className="w-full sm:w-80 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
            <span className="text-[11px] text-[#9CB3A7]">
              Ordenado pelas contas mais próximas de terminar assinatura
            </span>
          </div>

          <div className="space-y-2.5">
            {sortedAndFilteredAccounts.map((acc) => {
              const isCreatorAcc = acc.email.toLowerCase() === CREATOR_EMAIL;
              const daysRemaining = getSubscriptionDaysRemaining(acc.expiresAt);
              const isActive =
                acc.subscriptionStatus === 'active' &&
                (daysRemaining === null || daysRemaining > 0);
              const isExpiringSoon = isActive && daysRemaining !== null && daysRemaining <= 15;
              const isExpired =
                acc.subscriptionStatus === 'expired' ||
                (daysRemaining !== null && daysRemaining <= 0);

              const reminderEmail = buildRenewalReminderEmailContent({
                customerName: acc.displayName,
                customerEmail: acc.email,
                planMonths: acc.planMonths,
                daysRemaining,
                subscriptionStatus: acc.subscriptionStatus,
              });

              const countdownLabel = isCreatorAcc
                ? 'Acesso Permanente'
                : isActive
                  ? daysRemaining !== null
                    ? daysRemaining === 1
                      ? 'Falta 1 dia para terminar'
                      : `Faltam ${daysRemaining} dias para terminar`
                    : 'Ativa'
                  : isExpired
                    ? daysRemaining !== null && daysRemaining < 0
                      ? `Terminou há ${Math.abs(daysRemaining)} dia${Math.abs(daysRemaining) === 1 ? '' : 's'}`
                      : 'Assinatura terminada'
                    : acc.subscriptionStatus === 'pending'
                      ? 'Comprovativo em análise'
                      : 'Ainda não assinou';

              const planTypeLabel = isCreatorAcc
                ? 'Criador Mestre'
                : acc.planMonths === 12
                  ? 'Plano 12 Meses'
                  : acc.planMonths === 6
                    ? 'Plano 6 Meses'
                    : 'Sem Plano';

              return (
                <div
                  key={acc.uid}
                  className={`rounded-xl bg-[#111C17] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isExpiringSoon || isExpired
                      ? 'border-[#D4AF37]/60'
                      : 'border-emerald-900/50'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-white truncate">
                        {acc.displayName}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          isCreatorAcc
                            ? 'bg-[#D4AF37]/20 text-[#FFE169]'
                            : isActive
                              ? 'bg-emerald-950 text-emerald-400'
                              : acc.subscriptionStatus === 'pending'
                                ? 'bg-[#D4AF37]/20 text-[#FFE169]'
                                : 'bg-red-950/70 text-red-300'
                        }`}
                      >
                        {planTypeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#DCE7E1] truncate">{acc.email}</p>
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          isExpiringSoon
                            ? 'text-[#FFE169]'
                            : isExpired
                              ? 'text-red-400'
                              : isActive
                                ? 'text-emerald-400'
                                : 'text-[#9CB3A7]'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{countdownLabel}</span>
                      </span>
                      {acc.expiresAt && !isCreatorAcc && (
                        <span className="text-[11px] text-[#9CB3A7]">
                          · Fim: {formatDatePT(acc.expiresAt.slice(0, 10))}
                        </span>
                      )}
                    </div>
                  </div>

                  {!isCreatorAcc && acc.email && (
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={reminderEmail.mailtoUrl}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold hover:bg-[#E0BE4C] inline-flex items-center gap-1.5"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Enviar Lembrete</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECÇÃO 4: EDITAR PREÇOS E IBAN */}
      {section === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-5 space-y-4 max-w-2xl"
        >
          <h3 className="text-base font-bold text-white">
            Configurar Preços e Conta Bancária (IBAN)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                Preço Plano 6 Meses (Kz)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={price6}
                onChange={(e) => setPrice6(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                Preço Plano 12 Meses (Kz)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={price12}
                onChange={(e) => setPrice12(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0A110E] border border-[#D4AF37]/40 space-y-3">
            <p className="text-xs font-bold text-[#D4AF37]">
              Dados da Conta (aparecem juntos para o cliente copiar)
            </p>
            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                Nome do Titular da Conta *
              </label>
              <input
                type="text"
                required
                value={bankHolder}
                onChange={(e) => setBankHolder(e.target.value)}
                placeholder="Nome completo do titular"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                Número do IBAN *
              </label>
              <input
                type="text"
                required
                value={iban}
                onChange={(e) => setIban(e.target.value)}
                placeholder="Ex: AO06 0040 0000 ..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm font-mono text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
              WhatsApp de Suporte (opcional)
            </label>
            <input
              type="text"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              placeholder="Ex: +244 923 000 000"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <button
            type="submit"
            disabled={savingConfig}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingConfig ? 'A guardar...' : 'Guardar Preços e IBAN'}</span>
          </button>
        </form>
      )}

      {/* Modal de Pré-visualização do Comprovativo */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-[#111C17] border border-[#D4AF37]/50 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-emerald-900/50">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Comprovativo · {previewReceipt.customerName}
                </h3>
                <p className="text-xs text-[#9CB3A7]">
                  {previewReceipt.customerEmail} · {previewReceipt.customerPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9CB3A7] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-[#0A110E]">
              {previewReceipt.receiptMimeType === 'application/pdf' ? (
                <iframe
                  src={previewReceipt.receiptDataUrl}
                  title="Comprovativo PDF"
                  className="w-full h-[65vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={previewReceipt.receiptDataUrl}
                  alt={`Comprovativo de ${previewReceipt.customerName}`}
                  className="max-w-full max-h-[68vh] object-contain rounded-lg"
                />
              )}
            </div>
            <div className="px-5 py-3 border-t border-emerald-900/50 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs text-[#D4AF37] font-bold">
                Plano {previewReceipt.planMonths} Meses ({formatKz(previewReceipt.amountKz)})
              </span>
              {previewReceipt.status === 'pending' && !previewReceipt.issuedKeyCode ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={async () => {
                      await handleDirectActivateRequest(previewReceipt);
                      setPreviewReceipt(null);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#0E6B47] text-white text-xs font-extrabold hover:bg-[#138559] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-[#FFE169]" />
                    <span>Ativar Direto ({previewReceipt.planMonths}M)</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await handleCreateKeyForRequest(previewReceipt);
                      setPreviewReceipt(null);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold hover:bg-[#E0BE4C] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Criar Chave ({previewReceipt.planMonths}M)</span>
                  </button>
                </div>
              ) : (
                <a
                  href={
                    buildActivationEmailContent({
                      customerName: previewReceipt.customerName,
                      customerEmail: previewReceipt.customerEmail,
                      planMonths: previewReceipt.planMonths,
                      keyCode: previewReceipt.issuedKeyCode,
                    }).mailtoUrl
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-[#0E6B47] text-white text-xs font-bold hover:bg-[#138559] inline-flex items-center gap-1.5"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {previewReceipt.issuedKeyCode === 'ATIVACAO-DIRETA'
                      ? 'Avisar Cliente'
                      : 'Enviar Chave'}
                  </span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação antes de Apagar Comprovativo */}
      {confirmDeleteReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#111C17] border border-red-700/60 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-950/60 border border-red-700/60 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Apagar Comprovativo?</h3>
                <p className="text-xs text-[#9CB3A7]">
                  Tem a certeza que pretende apagar este comprovativo de{' '}
                  <strong className="text-white">{confirmDeleteReq.customerName}</strong>?
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteReq(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#182821] text-xs font-semibold text-[#DCE7E1] hover:bg-[#21352C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteReq.id}
                onClick={handleConfirmDeleteReceipt}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {busyId === confirmDeleteReq.id ? 'A apagar...' : 'Sim, Apagar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
