import React, { useState } from 'react';
import {
  X,
  UserCircle2,
  LogOut,
  RefreshCw,
  Crown,
  ShieldCheck,
  CloudCheck,
  CloudOff,
  CloudUpload,
  LogIn,
  ArrowLeftRight,
} from 'lucide-react';
import { SyncState, UserAccount } from '../../types/caixastock';
import { formatDatePT } from '../../utils/formatters';
import { getLastCloudSyncedAt } from '../../utils/storage';

interface AccountModalProps {
  isOpen: boolean;
  userAccount: UserAccount | null;
  hasActiveSubscription: boolean;
  isCreator: boolean;
  isOnline: boolean;
  syncState: SyncState;
  pendingCount: number;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onLogout: (clearLocalData: boolean) => Promise<void>;
  onSyncNow: () => void;
  onOpenSubscription: () => void;
  onOpenCreatorPanel: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  userAccount,
  hasActiveSubscription,
  isCreator,
  isOnline,
  syncState,
  pendingCount,
  onClose,
  onGoogleLogin,
  onSwitchAccount,
  onLogout,
  onSyncNow,
  onOpenSubscription,
  onOpenCreatorPanel,
}) => {
  const [busy, setBusy] = useState(false);
  const [clearLocalOnLogout, setClearLocalOnLogout] = useState(false);

  if (!isOpen) return null;

  const lastSynced = getLastCloudSyncedAt(userAccount?.uid || null);

  const handleLogoutClick = async () => {
    try {
      setBusy(true);
      await onLogout(clearLocalOnLogout);
      setClearLocalOnLogout(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchClick = async () => {
    if (!isOnline) return;
    try {
      setBusy(true);
      await onSwitchAccount();
      onClose();
    } catch {
      // handled by caller toast
    } finally {
      setBusy(false);
    }
  };

  const handleLoginClick = async () => {
    if (!isOnline) return;
    try {
      setBusy(true);
      await onGoogleLogin();
      onClose();
    } catch {
      // handled by caller toast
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
      <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/30 border border-[#D4AF37]/50 flex items-center justify-center text-[#D4AF37]">
              <UserCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Configuração de Conta
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Sessão Google, assinatura e sincronização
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
          {!userAccount ? (
            <div className="p-5 rounded-2xl bg-[#0A110E] border border-emerald-900/60 text-center space-y-3">
              <p className="text-sm font-bold text-white">
                Nenhuma conta Google conectada
              </p>
              <p className="text-xs text-[#9CB3A7]">
                Os seus dados estão guardados localmente neste aparelho. Entre com o Google para sincronizar na nuvem.
              </p>
              <button
                type="button"
                disabled={!isOnline || busy}
                onClick={handleLoginClick}
                className="min-h-[46px] w-full px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? 'A autenticar...' : 'Entrar com Google'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Dados da Conta Ativa */}
              <div className="p-4 rounded-2xl bg-[#0A110E] border border-[#D4AF37]/40 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#0E6B47] text-white font-extrabold text-base flex items-center justify-center shrink-0">
                    {(userAccount.displayName || userAccount.email || 'C')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-white truncate">
                        {userAccount.displayName}
                      </p>
                      {isCreator && (
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#FFE169] text-[10px] font-bold">
                          Criador
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#9CB3A7] truncate">{userAccount.email}</p>
                  </div>
                </div>

                {/* Estado da Assinatura */}
                <div className="pt-3 border-t border-emerald-900/40 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="text-[#9CB3A7] block">Assinatura:</span>
                    <span
                      className={`font-bold ${
                        isCreator || hasActiveSubscription
                          ? 'text-emerald-400'
                          : userAccount.subscriptionStatus === 'pending'
                            ? 'text-[#FFE169]'
                            : 'text-red-400'
                      }`}
                    >
                      {isCreator
                        ? 'Acesso Total (Criador)'
                        : hasActiveSubscription
                          ? `Ativa · ${userAccount.planMonths} Meses${
                              userAccount.expiresAt
                                ? ` (até ${formatDatePT(userAccount.expiresAt.slice(0, 10))})`
                                : ''
                            }`
                          : userAccount.subscriptionStatus === 'pending'
                            ? 'Comprovativo em análise (até 12h)'
                            : userAccount.subscriptionStatus === 'expired'
                              ? 'Expirada'
                              : 'Sem assinatura ativa'}
                    </span>
                  </div>
                  {isCreator ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreatorPanel();
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Painel Criador</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSubscription();
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#0A110E] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>{hasActiveSubscription ? 'Renovar / Código' : 'Ativar'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Estado da Sincronização */}
              <div className="p-4 rounded-2xl bg-[#0A110E] border border-emerald-900/50 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    {syncState === 'offline' ? (
                      <CloudOff className="w-4 h-4 text-[#D4AF37]" />
                    ) : syncState === 'pending' ? (
                      <CloudUpload className="w-4 h-4 text-[#FFE169]" />
                    ) : (
                      <CloudCheck className="w-4 h-4 text-emerald-400" />
                    )}
                    <span>
                      {syncState === 'offline'
                        ? 'Sem ligação à internet'
                        : syncState === 'syncing'
                          ? 'A sincronizar...'
                          : pendingCount > 0
                            ? `${pendingCount} alterações por sincronizar`
                            : 'Dados sincronizados na nuvem'}
                    </span>
                  </div>
                  {lastSynced && (
                    <p className="text-[11px] text-[#9CB3A7]">
                      Última sincronização: {formatDatePT(lastSynced.slice(0, 10))}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!isOnline || syncState === 'syncing'}
                  onClick={onSyncNow}
                  className="min-h-[38px] px-3 rounded-xl bg-[#16261F] border border-emerald-800/60 text-xs font-semibold text-white hover:border-[#D4AF37] disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>Sincronizar</span>
                </button>
              </div>

              {/* Opção de Trocar ou Sair da Conta */}
              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0A110E] border border-emerald-900/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clearLocalOnLogout}
                    onChange={(e) => setClearLocalOnLogout(e.target.checked)}
                    className="w-4 h-4 accent-[#0E6B47] rounded"
                  />
                  <span className="text-xs text-[#9CB3A7]">
                    Apagar também a cópia offline desta conta neste aparelho ao sair (os dados de outras contas ficam sempre separados)
                  </span>
                </label>

                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={handleSwitchClick}
                  className="min-h-[44px] w-full px-4 rounded-xl bg-[#0E6B47] text-white text-sm font-bold hover:bg-[#138559] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Trocar de Conta Google</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLogoutClick}
                  className="min-h-[44px] w-full px-4 rounded-xl bg-red-950/60 border border-red-800/60 text-red-200 text-sm font-bold hover:bg-red-900/60 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Terminar Sessão (Sair)</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
