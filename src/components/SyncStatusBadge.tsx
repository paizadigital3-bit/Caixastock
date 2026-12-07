import React from 'react';
import {
  CloudCheck,
  CloudOff,
  CloudUpload,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { SyncState } from '../types/caixastock';

interface SyncStatusBadgeProps {
  syncState: SyncState;
  pendingCount: number;
  isSignedIn: boolean;
  onAction?: () => void;
  compact?: boolean;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  syncState,
  pendingCount,
  isSignedIn,
  onAction,
  compact = false,
}) => {
  if (syncState === 'offline') {
    return (
      <button
        type="button"
        onClick={onAction}
        title="Sem internet: todos os dados são guardados localmente e sincronizados ao regressar a rede."
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A251F] border border-[#D4AF37]/40 text-[11px] font-semibold text-[#D4AF37] cursor-pointer whitespace-nowrap"
      >
        <CloudOff className="w-3.5 h-3.5 shrink-0" />
        <span>
          {compact
            ? pendingCount > 0
              ? `Offline (${pendingCount})`
              : 'Offline'
            : pendingCount > 0
              ? `Offline · ${pendingCount} pendente${pendingCount > 1 ? 's' : ''}`
              : 'Offline · Salvo local'}
        </span>
      </button>
    );
  }

  if (syncState === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#11241B] border border-emerald-700/60 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>{compact ? 'Sinc...' : 'A sincronizar...'}</span>
      </span>
    );
  }

  if (syncState === 'pending') {
    return (
      <button
        type="button"
        onClick={onAction}
        title="Clique para sincronizar alterações pendentes com a nuvem"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1E2618] border border-[#D4AF37]/50 text-[11px] font-semibold text-[#FFE169] hover:border-[#D4AF37] cursor-pointer whitespace-nowrap"
      >
        <CloudUpload className="w-3.5 h-3.5 shrink-0" />
        <span>
          {compact
            ? `Pendente (${pendingCount})`
            : `${pendingCount} por sincronizar`}
        </span>
      </button>
    );
  }

  if (syncState === 'synced' && isSignedIn) {
    return (
      <button
        type="button"
        onClick={onAction}
        title="Dados guardados localmente e sincronizados com a nuvem"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E2419] border border-emerald-800/60 text-[11px] font-semibold text-emerald-400 hover:border-emerald-600 cursor-pointer whitespace-nowrap"
      >
        <CloudCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Nuvem' : 'Sincronizado'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onAction}
      title="Dados guardados localmente no aparelho. Inicie sessão com Google para sincronizar na nuvem."
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#16261F] border border-emerald-900/60 text-[11px] font-semibold text-[#9CB3A7] hover:text-white cursor-pointer whitespace-nowrap"
    >
      <HardDrive className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
      <span>{compact ? 'Local' : 'Salvo no aparelho'}</span>
    </button>
  );
};
