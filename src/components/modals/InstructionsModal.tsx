import React from 'react';
import {
  X,
  BookOpen,
  Landmark,
  Truck,
  HandCoins,
  CalendarRange,
  ShieldCheck,
} from 'lucide-react';

interface InstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: Landmark,
    title: 'Capital Líquido vs. Lucro Real',
    points: [
      'Em cada venda paga (Dinheiro ou Multicaixa Express), o valor é dividido em duas partes: o custo real das unidades vendidas volta para o Capital Líquido (para repor mercadoria) e apenas a diferença entra como Lucro.',
      'Se começou com mercadoria já paga ou precisa corrigir o saldo em caixa para compras, use "Ajustar" no cartão do Capital Líquido.',
    ],
  },
  {
    icon: Truck,
    title: 'Custos Adicionais e Custo Médio na Reposição',
    points: [
      'Tanto em "Adicionar Novo Produto" como em "Repor / Comprar Stock", pode escolher entre "1 Produto" ou "Vários Produtos".',
      'Em "Vários Produtos", coloque o custo adicional total (transporte, frete, etc.) uma única vez no final: o app faz o rateio automático proporcional entre todos os produtos desse registo.',
      'Ao repor um produto que já tinha stock com preço diferente, o app calcula automaticamente a média ponderada entre as unidades antigas e as novas.',
    ],
  },
  {
    icon: HandCoins,
    title: 'Como funcionam os Fiados',
    points: [
      'Ao registar uma venda em Fiado, o produto sai logo do stock, mas o valor ainda não entra no Capital Líquido nem no Lucro.',
      'Quando o cliente pagar, abra a aba Fiados e toque em "Confirmar Recebimento": o capital e o lucro são contabilizados na data do pagamento.',
    ],
  },
  {
    icon: CalendarRange,
    title: 'Lucro Diário, Semanal, Mensal e Meses Passados',
    points: [
      'Lucro Diário e Semanal (Domingo a Sábado) já descontam as despesas registadas. Quando não há lucro diário suficiente para uma despesa, a diferença desconta automaticamente no Lucro Mensal.',
      'O Lucro Mensal pertence apenas ao mês atual e já não passa para o mês seguinte: na virada de mês, o saldo positivo do mês anterior vai para a área isolada "Lucros de Meses Passados", onde só pode gastar ou retirar se houver saldo disponível lá, sem afetar o mês atual.',
      'Para evitar saldos negativos, o app não permite despesas acima do lucro disponível nem reposições acima do Capital Líquido.',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Armazenamento Offline-First, Nuvem e Relatórios',
    points: [
      'O CaixaStock guarda primeiro os seus registos no aparelho (Offline-First) para continuar a trabalhar mesmo sem internet e sincroniza automaticamente com a sua conta Google assim que houver ligação, mantendo os dados separados por conta.',
      'O PIN padrão inicial da aba Relatórios é 0000 e pode ser alterado dentro dos próprios Relatórios, onde também pode exportar uma Cópia de Segurança (.json) adicional quando desejar.',
    ],
  },
];

export const InstructionsModal: React.FC<InstructionsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/30 border border-emerald-700/50 flex items-center justify-center text-[#D4AF37]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="instructions-modal-title"
                className="text-base sm:text-lg font-bold text-[#F2F7F4]"
              >
                Instruções Essenciais
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                Regras importantes de cálculo e controlo no CaixaStock
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CB3A7] hover:text-white hover:bg-white/5 cursor-pointer"
            aria-label="Fechar instruções"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 overflow-y-auto">
          {GUIDE_ITEMS.map((section) => {
            const Icon = section.icon;
            return (
              <section
                key={section.title}
                className="rounded-xl bg-[#0A110E] border border-emerald-900/50 p-4 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <h3 className="text-sm font-bold text-[#F2F7F4]">{section.title}</h3>
                </div>
                <ul className="space-y-1.5 text-xs text-[#9CB3A7] leading-relaxed">
                  {section.points.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0E6B47] shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <div className="px-5 py-3.5 border-t border-emerald-900/50 bg-[#0D1712] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-xl bg-[#0E6B47] text-white text-sm font-semibold hover:bg-[#138559] transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
