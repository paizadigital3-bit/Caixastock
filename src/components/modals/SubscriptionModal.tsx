import React, { useEffect, useState } from 'react';
import {
  X,
  Crown,
  Copy,
  Check,
  Upload,
  KeyRound,
  AlertCircle,
  Clock,
  CheckCircle2,
  LogIn,
  WifiOff,
  FileImage,
} from 'lucide-react';
import {
  ActivationRequest,
  SubscriptionConfig,
  UserAccount,
} from '../../types/caixastock';
import { formatKz } from '../../utils/formatters';
import {
  compressReceiptFile,
  redeemActivationKey,
  submitActivationRequest,
} from '../../services/cloudService';

interface SubscriptionModalProps {
  isOpen: boolean;
  userAccount: UserAccount | null;
  subConfig: SubscriptionConfig;
  customerRequests: ActivationRequest[];
  isOnline: boolean;
  reasonPrompt?: string;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onActivated: (updatedAccount: UserAccount) => void;
  onSubmittedPending: () => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  userAccount,
  subConfig,
  customerRequests,
  isOnline,
  reasonPrompt,
  onClose,
  onGoogleLogin,
  onActivated,
  onSubmittedPending,
}) => {
  const [tab, setTab] = useState<'pay' | 'code'>('pay');
  const [selectedPlan, setSelectedPlan] = useState<6 | 12>(6);
  const [copiedIban, setCopiedIban] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptMimeType, setReceiptMimeType] = useState('');

  const [activationCode, setActivationCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSubmittedNotice(false);
    setCustomerName(userAccount?.displayName || '');
    setReceiptDataUrl('');
    setReceiptFileName('');
    setReceiptMimeType('');
    setActivationCode('');
  }, [isOpen, userAccount?.uid, userAccount?.displayName]);

  if (!isOpen) return null;

  const latestPending = customerRequests.find((r) => r.status === 'pending');
  const latestApproved = customerRequests.find(
    (r) => r.status === 'approved' && r.issuedKeyCode
  );
  const planPrice =
    selectedPlan === 12 ? subConfig.price12MonthsKz : subConfig.price6MonthsKz;

  const handleCopyIban = async () => {
    if (!subConfig.iban) return;
    try {
      await navigator.clipboard.writeText(subConfig.iban);
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione e copie o IBAN.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      setBusy(true);
      const compressed = await compressReceiptFile(file);
      setReceiptDataUrl(compressed.dataUrl);
      setReceiptFileName(compressed.fileName);
      setReceiptMimeType(compressed.mimeType);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao processar o comprovativo.'
      );
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userAccount) {
      setError('Inicie sessão com o Google primeiro para vincular a sua assinatura.');
      return;
    }
    if (!isOnline) {
      setError('É necessária ligação à internet para enviar o comprovativo.');
      return;
    }
    if (!customerName.trim()) {
      setError('Indique o seu nome completo.');
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 4) {
      setError('Indique o seu número de telefone ou WhatsApp para receber suporte.');
      return;
    }
    if (!receiptDataUrl) {
      setError('Carregue a foto ou ficheiro do comprovativo de transferência.');
      return;
    }

    try {
      setBusy(true);
      await submitActivationRequest({
        uid: userAccount.uid,
        customerName: customerName.trim(),
        customerEmail: userAccount.email,
        customerPhone: customerPhone.trim(),
        planMonths: selectedPlan,
        amountKz: planPrice,
        receiptDataUrl,
        receiptFileName,
        receiptMimeType,
        currentStatus: userAccount.subscriptionStatus,
      });
      setSubmittedNotice(true);
      onSubmittedPending();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o comprovativo. Tente novamente.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userAccount) {
      setError('Inicie sessão com a sua conta Google para ativar o código.');
      return;
    }
    if (!isOnline) {
      setError('Ligue a internet por instantes para validar o código de ativação.');
      return;
    }
    if (!activationCode.trim()) {
      setError('Insira o código de ativação recebido por e-mail.');
      return;
    }

    try {
      setBusy(true);
      const updated = await redeemActivationKey({
        uid: userAccount.uid,
        email: userAccount.email,
        rawCode: activationCode,
        currentExpiresAt: userAccount.expiresAt,
      });
      onActivated(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao validar código de ativação.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-xl max-h-[93vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-[#D4AF37]/50 shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37]">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Assinatura CaixaStock
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Ative o registo de produtos e sincronização completa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CB3A7] hover:text-white hover:bg-white/5 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {reasonPrompt && (
            <div className="p-3.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-xs text-[#FFE169] font-medium leading-relaxed">
              {reasonPrompt}
            </div>
          )}

          {!isOnline && (
            <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Está sem internet. Os seus dados locais continuam seguros, mas precisa de ligação para enviar comprovativo ou validar um código.
              </span>
            </div>
          )}

          {!userAccount ? (
            <div className="p-5 rounded-2xl bg-[#0A110E] border border-emerald-900/60 text-center space-y-3">
              <p className="text-sm font-bold text-white">
                Primeiro, entre com a sua conta Google
              </p>
              <p className="text-xs text-[#9CB3A7]">
                A assinatura e o histórico da sua loja ficam ligados de forma segura ao seu e-mail Google.
              </p>
              <button
                type="button"
                disabled={authBusy || !isOnline}
                onClick={async () => {
                  setError('');
                  try {
                    setAuthBusy(true);
                    await onGoogleLogin();
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Erro ao iniciar sessão com Google.'
                    );
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="min-h-[46px] w-full px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] font-bold text-sm hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'A autenticar...' : 'Entrar com Google'}</span>
              </button>
              {error && (
                <p className="text-xs text-red-400 font-medium">{error}</p>
              )}
            </div>
          ) : (
            <>
              {/* Aviso de chave aprovada pronta a usar */}
              {latestApproved && userAccount.subscriptionStatus !== 'active' && (
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-600/60 space-y-2">
                  <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>O seu pagamento foi aprovado!</span>
                  </p>
                  <p className="text-xs text-[#DCE7E1]">
                    Código emitido:{' '}
                    <strong className="text-[#FFE169] font-mono text-sm">
                      {latestApproved.issuedKeyCode}
                    </strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActivationCode(latestApproved.issuedKeyCode);
                      setTab('code');
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-[#0E6B47] text-white text-xs font-bold hover:bg-[#138559] cursor-pointer"
                  >
                    Usar este código agora
                  </button>
                </div>
              )}

              {/* Tabs Pagar vs Já tenho código */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0A110E] border border-emerald-900/50">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setTab('pay');
                  }}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    tab === 'pay'
                      ? 'bg-[#0E6B47] text-white'
                      : 'text-[#9CB3A7] hover:text-white'
                  }`}
                >
                  Pagar e Enviar Comprovativo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setTab('code');
                  }}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    tab === 'code'
                      ? 'bg-[#D4AF37] text-[#0A110E]'
                      : 'text-[#9CB3A7] hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Já tenho código</span>
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/70 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              {tab === 'pay' ? (
                submittedNotice || (latestPending && !receiptDataUrl && userAccount.subscriptionStatus === 'pending') ? (
                  <div className="p-6 rounded-2xl bg-[#0A110E] border border-[#D4AF37]/50 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]">
                      <Clock className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-bold text-white">
                      Comprovativo Enviado
                    </h3>
                    <p className="text-sm text-[#DCE7E1] leading-relaxed">
                      O seu comprovativo está em análise, se for aprovado receberá um código de ativação, isso leva até 12h.
                    </p>
                    <p className="text-xs text-[#9CB3A7]">
                      Conta: <strong className="text-white">{userAccount.email}</strong>
                    </p>
                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('code')}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#0E6B47] text-white text-xs font-bold hover:bg-[#138559] cursor-pointer"
                      >
                        Já recebi o código
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubmittedNotice(false)}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#182821] text-[#DCE7E1] text-xs font-semibold hover:bg-[#21352C] cursor-pointer"
                      >
                        Enviar outro comprovativo
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitProof} className="space-y-4">
                    {/* Seleção do Plano: 6 ou 12 meses */}
                    <div>
                      <p className="text-xs font-semibold text-[#9CB3A7] mb-2">
                        1. Escolha o plano de assinatura
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedPlan(6)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            selectedPlan === 6
                              ? 'bg-[#0E6B47]/30 border-[#D4AF37]'
                              : 'bg-[#0A110E] border-emerald-900/50 hover:border-emerald-700'
                          }`}
                        >
                          <span className="block text-xs font-semibold text-[#9CB3A7]">
                            Plano Semestral
                          </span>
                          <span className="block text-base font-extrabold text-white mt-0.5">
                            6 Meses
                          </span>
                          <span className="block text-sm font-black text-[#D4AF37] tabular-nums mt-1">
                            {formatKz(subConfig.price6MonthsKz)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedPlan(12)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            selectedPlan === 12
                              ? 'bg-[#0E6B47]/30 border-[#D4AF37]'
                              : 'bg-[#0A110E] border-emerald-900/50 hover:border-emerald-700'
                          }`}
                        >
                          <span className="block text-xs font-semibold text-[#D4AF37]">
                            Mais Vantajoso
                          </span>
                          <span className="block text-base font-extrabold text-white mt-0.5">
                            12 Meses
                          </span>
                          <span className="block text-sm font-black text-[#D4AF37] tabular-nums mt-1">
                            {formatKz(subConfig.price12MonthsKz)}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Dados bancários e Copiar IBAN */}
                    <div className="p-4 rounded-xl bg-[#0A110E] border border-[#D4AF37]/40 space-y-2.5">
                      <p className="text-xs font-bold text-[#D4AF37]">
                        2. Faça transferência bancária ({formatKz(planPrice)})
                      </p>
                      <div className="px-3 py-2 rounded-lg bg-[#111C17] border border-emerald-900/40 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#9CB3A7]">Titular da Conta:</span>
                        <strong className="text-xs sm:text-sm font-bold text-white text-right">
                          {subConfig.bankHolderName || 'A configurar pelo criador'}
                        </strong>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 px-3 py-2.5 rounded-lg bg-[#111C17] border border-emerald-900/60 font-mono text-xs sm:text-sm font-bold text-[#FFE169] tracking-wide break-all select-all">
                          {subConfig.iban || 'IBAN ainda não configurado pelo criador'}
                        </div>
                        <button
                          type="button"
                          disabled={!subConfig.iban}
                          onClick={handleCopyIban}
                          className="min-h-[42px] px-3.5 rounded-lg bg-[#D4AF37] text-[#0A110E] text-xs font-bold hover:bg-[#E0BE4C] disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copiedIban ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span>Copiar IBAN</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Formulário + Comprovativo */}
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[#9CB3A7]">
                        3. Preencha os dados e carregue o comprovativo
                      </p>

                      <div>
                        <label className="block text-xs text-[#9CB3A7] mb-1">
                          Nome completo *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Seu nome"
                          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-[#9CB3A7] mb-1">
                            Email da conta (automático)
                          </label>
                          <input
                            type="email"
                            readOnly
                            value={userAccount.email}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0D1712] border border-emerald-900/40 text-xs sm:text-sm text-[#9CB3A7] cursor-not-allowed"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#9CB3A7] mb-1">
                            Número ou WhatsApp *
                          </label>
                          <input
                            type="tel"
                            required
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="Ex: 923 000 000"
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-[#9CB3A7] mb-1.5">
                          Comprovativo da transferência *
                        </label>
                        <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-[#D4AF37]/60 bg-[#0A110E] hover:bg-[#13221B] cursor-pointer text-center">
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                          {receiptDataUrl ? (
                            <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                              <FileImage className="w-5 h-5" />
                              <span className="truncate max-w-[240px]">
                                {receiptFileName} (Carregado)
                              </span>
                            </div>
                          ) : (
                            <>
                              <Upload className="w-5 h-5 text-[#D4AF37]" />
                              <span className="text-xs font-semibold text-[#DCE7E1]">
                                Toque para carregar foto ou PDF do comprovativo
                              </span>
                            </>
                          )}
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy || !isOnline}
                      className="min-h-[46px] w-full rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? 'A enviar comprovativo...' : 'Enviar Comprovativo'}
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleRedeemCode} className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#0A110E] border border-emerald-900/60 space-y-2">
                    <p className="text-xs text-[#9CB3A7]">
                      Insira o código de ativação enviado para o seu e-mail (
                      <strong className="text-white">{userAccount.email}</strong>).
                    </p>
                    <input
                      type="text"
                      value={activationCode}
                      onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                      placeholder="Ex: CX-ABCD-1234"
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#111C17] border border-[#D4AF37]/60 text-base font-mono font-bold text-[#FFE169] tracking-wider uppercase text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !isOnline}
                    className="min-h-[46px] w-full rounded-xl bg-[#0E6B47] text-white text-sm font-bold hover:bg-[#138559] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'A validar código...' : 'Ativar Assinatura Agora'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
