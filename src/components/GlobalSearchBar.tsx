import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ShoppingBag, HandCoins, AlertTriangle } from 'lucide-react';
import { Fiado, Product } from '../types/caixastock';
import { formatDatePT, formatKz, formatStockBreakdown, fuzzyMatchScore } from '../utils/formatters';
import { resolveFiadoStatus } from '../utils/finance';

interface GlobalSearchBarProps {
  products: Product[];
  fiados: Fiado[];
  referenceDate: string;
  onSellProduct: (product: Product, fromSearch: boolean) => void;
  onConfirmFiado: (fiado: Fiado, fromSearch: boolean) => void;
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  products,
  fiados,
  referenceDate,
  onSellProduct,
  onConfirmFiado,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const results = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return { matchedProducts: [] as Product[], matchedFiados: [] as Fiado[] };
    }

    const matchedProducts = products
      .map((p) => ({ item: p, score: fuzzyMatchScore(trimmed, p.name) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((r) => r.item);

    const matchedFiados = fiados
      .filter((f) => f.status !== 'paid')
      .map((f) => ({
        item: f,
        score: Math.max(
          fuzzyMatchScore(trimmed, f.customerName),
          fuzzyMatchScore(trimmed, f.productNameSummary),
          f.customerPhone ? fuzzyMatchScore(trimmed, f.customerPhone) : 0
        ),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((r) => r.item);

    return { matchedProducts, matchedFiados };
  }, [query, products, fiados]);

  const hasResults = results.matchedProducts.length > 0 || results.matchedFiados.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      inputRef.current?.focus();
    } else {
      setIsOpen(true);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length > 0) setIsOpen(true);
            }}
            placeholder="Pesquisar produto ou cliente fiado..."
            className="w-full min-h-[44px] pl-4 pr-10 py-2.5 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-[#F2F7F4] placeholder-[#7B9486] focus:outline-none focus:border-[#D4AF37] transition-colors"
            aria-label="Pesquisar produto ou fiado"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setIsOpen(false);
                inputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#9CB3A7] hover:text-white cursor-pointer"
              aria-label="Limpar pesquisa"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="min-h-[44px] min-w-[44px] px-3.5 flex items-center justify-center gap-1.5 rounded-xl bg-[#0E6B47] text-white hover:bg-[#138559] active:scale-[0.98] transition-all cursor-pointer shrink-0"
          aria-label="Pesquisar"
        >
          <Search className="w-4 h-4" />
          <span className="hidden sm:inline text-sm font-medium">Pesquisar</span>
        </button>
      </form>

      {isOpen && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 rounded-2xl bg-[#111C17] border border-emerald-800/70 shadow-2xl overflow-hidden max-h-[70vh] overflow-y-auto">
          {!hasResults ? (
            <div className="p-5 text-center text-sm text-[#9CB3A7]">
              Nenhum produto ou fiado pendente encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-emerald-900/40">
              {results.matchedProducts.length > 0 && (
                <div className="p-2">
                  <div className="px-3 py-1.5 text-xs font-semibold text-[#D4AF37]">
                    Produtos ({results.matchedProducts.length})
                  </div>
                  <div className="space-y-1">
                    {results.matchedProducts.map((product) => {
                      const outOfStock = product.stockUnits <= 0;
                      const lowStock = product.stockUnits > 0 && product.stockUnits <= product.lowStockThreshold;
                      return (
                        <div
                          key={product.id}
                          className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                            lowStock || outOfStock
                              ? 'bg-red-950/20 hover:bg-red-950/35'
                              : 'hover:bg-[#16261F]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-bold truncate ${
                                lowStock || outOfStock ? 'text-red-300' : 'text-[#F2F7F4]'
                              }`}
                            >
                              {product.name}
                            </p>
                            <p className="text-xs text-[#9CB3A7] tabular-nums flex items-center gap-1.5 flex-wrap">
                              <span>
                                {product.unitPrice > 0
                                  ? `${formatKz(product.unitPrice)} / un`
                                  : `${formatKz(product.boxPrice)} / cx`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  lowStock || outOfStock ? 'text-red-400 font-bold' : ''
                                }
                              >
                                {formatStockBreakdown(product.stockUnits, product.unitsPerBox)}
                              </span>
                              {lowStock && (
                                <span className="inline-flex items-center gap-1 text-red-400 font-extrabold">
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" /> Stock baixo
                                </span>
                              )}
                              {outOfStock && (
                                <span className="inline-flex items-center gap-1 text-red-400 font-extrabold">
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" /> Sem stock
                                </span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => {
                              setIsOpen(false);
                              setQuery('');
                              onSellProduct(product, true);
                            }}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0E6B47] text-white text-xs font-semibold hover:bg-[#138559] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Vender</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {results.matchedFiados.length > 0 && (
                <div className="p-2">
                  <div className="px-3 py-1.5 text-xs font-semibold text-[#D4AF37]">
                    Fiados Pendentes ({results.matchedFiados.length})
                  </div>
                  <div className="space-y-1">
                    {results.matchedFiados.map((fiado) => {
                      const status = resolveFiadoStatus(fiado, referenceDate);
                      return (
                        <div
                          key={fiado.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#16261F] transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#F2F7F4] truncate">
                              {fiado.customerName}
                            </p>
                            <p className="text-xs text-[#9CB3A7] tabular-nums flex items-center gap-1.5 flex-wrap">
                              <span className="text-[#D4AF37] font-semibold">
                                {formatKz(fiado.totalAmount)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{fiado.productNameSummary}</span>
                              <span aria-hidden="true">·</span>
                              <span className={status === 'overdue' ? 'text-red-400 font-medium' : ''}>
                                {status === 'overdue' ? 'Em atraso' : `Prazo ${formatDatePT(fiado.dueDate)}`}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              setQuery('');
                              onConfirmFiado(fiado, true);
                            }}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#D4AF37] text-[#0A110E] text-xs font-bold hover:bg-[#E0BE4C] flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <HandCoins className="w-3.5 h-3.5" />
                            <span>Confirmar Fiado</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
