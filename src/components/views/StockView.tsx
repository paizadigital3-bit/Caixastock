import React, { useMemo, useState } from 'react';
import {
  Plus,
  ShoppingBag,
  Pencil,
  Trash2,
  AlertTriangle,
  Package,
  ReceiptText,
  PackagePlus,
} from 'lucide-react';
import { Product } from '../../types/caixastock';
import { formatKz, formatStockBreakdown, fuzzyMatchScore } from '../../utils/formatters';

interface StockViewProps {
  products: Product[];
  onOpenNewProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenRestock: (product: Product) => void;
  onOpenSale: (product: Product) => void;
  onOpenExpense: () => void;
}

type StockFilter = 'all' | 'low' | 'out';

export const StockView: React.FC<StockViewProps> = ({
  products,
  onOpenNewProduct,
  onEditProduct,
  onDeleteProduct,
  onOpenRestock,
  onOpenSale,
  onOpenExpense,
}) => {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [localQuery, setLocalQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    let list = products;
    if (filter === 'low') {
      list = list.filter((p) => p.stockUnits > 0 && p.stockUnits <= p.lowStockThreshold);
    } else if (filter === 'out') {
      list = list.filter((p) => p.stockUnits <= 0);
    }
    const q = localQuery.trim();
    if (q) {
      list = list
        .map((p) => ({ p, score: fuzzyMatchScore(q, p.name) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.p);
    }
    return list;
  }, [products, filter, localQuery]);

  const lowCount = products.filter(
    (p) => p.stockUnits > 0 && p.stockUnits <= p.lowStockThreshold
  ).length;
  const outCount = products.filter((p) => p.stockUnits <= 0).length;

  return (
    <div className="space-y-5">
      {/* Cabeçalho da Aba Stock */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F2F7F4]">Gestão de Stock e Produtos</h2>
          <p className="text-xs text-[#9CB3A7] tabular-nums">
            {products.length} produtos registados · Use o botão + para repor unidades rapidamente
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenExpense}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#16261F] border border-emerald-900/60 text-sm font-semibold text-[#DCE7E1] hover:bg-[#1E3329] inline-flex items-center gap-2 cursor-pointer"
          >
            <ReceiptText className="w-4 h-4 text-amber-400" />
            <span>Registar Despesa</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewProduct}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] inline-flex items-center gap-2 cursor-pointer"
          >
            <PackagePlus className="w-4 h-4" />
            <span>Adicionar Novo Produto</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111C17] border border-emerald-900/50 self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'all' ? 'bg-[#0E6B47] text-white' : 'text-[#9CB3A7] hover:text-white'
            }`}
          >
            Todos ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('low')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'low'
                ? 'bg-red-700 text-white'
                : lowCount > 0
                  ? 'text-red-400 hover:text-red-300'
                  : 'text-[#9CB3A7] hover:text-white'
            }`}
          >
            Stock Baixo ({lowCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('out')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'out' ? 'bg-red-700 text-white' : 'text-[#9CB3A7] hover:text-white'
            }`}
          >
            Esgotados ({outCount})
          </button>
        </div>

        <input
          type="search"
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder="Filtrar lista de stock..."
          className="w-full sm:w-64 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111C17] border border-emerald-900/50 text-sm text-white placeholder-[#7B9486] focus:outline-none focus:border-[#D4AF37]"
        />
      </div>

      {/* Lista / Grelha de Produtos */}
      {products.length === 0 ? (
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0E6B47]/20 flex items-center justify-center text-[#D4AF37]">
            <Package className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">O seu inventário está vazio</h3>
            <p className="mt-1 text-sm text-[#9CB3A7] max-w-md mx-auto">
              Registe os produtos da sua loja com preço por unidade, preço por caixa e custos adicionais para calcular o lucro real automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewProduct}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A110E] font-bold text-sm hover:bg-[#E0BE4C] cursor-pointer"
          >
            Adicionar Novo Produto
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-[#111C17] border border-emerald-900/50 p-8 text-center text-sm text-[#9CB3A7]">
          Nenhum produto corresponde ao filtro selecionado.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProducts.map((product) => {
            const isOut = product.stockUnits <= 0;
            const isLow = !isOut && product.stockUnits <= product.lowStockThreshold;
            const boxCostReal = product.unitCostReal * product.unitsPerBox;
            const unitMargin =
              product.unitPrice > 0
                ? product.unitPrice - product.unitCostReal
                : product.boxPrice > 0 && product.unitsPerBox > 0
                  ? product.boxPrice / product.unitsPerBox - product.unitCostReal
                  : 0;
            const isDeleting = confirmDeleteId === product.id;

            return (
              <div
                key={product.id}
                className={`rounded-2xl bg-[#111C17] border p-4 flex flex-col justify-between gap-4 ${
                  isLow || isOut ? 'border-red-500/75' : 'border-emerald-900/50'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3
                        className={`text-base font-bold truncate ${
                          isLow || isOut ? 'text-red-300' : 'text-[#F2F7F4]'
                        }`}
                      >
                        {product.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#9CB3A7] tabular-nums">
                        {product.unitsPerBox} un/cx · Alerta ≤ {product.lowStockThreshold} un
                      </p>
                    </div>

                    {/* Botão + direto para repor stock rapidamente */}
                    <button
                      type="button"
                      onClick={() => onOpenRestock(product)}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0E6B47] text-white hover:bg-[#138559] active:scale-[0.96] flex items-center justify-center shrink-0 transition-all cursor-pointer"
                      title="Repor / aumentar stock"
                      aria-label={`Repor stock de ${product.name}`}
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Estado do Stock */}
                  <div
                    className={`mt-3 flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl border ${
                      isLow || isOut
                        ? 'bg-red-950/35 border-red-500/60'
                        : 'bg-[#0A110E] border-emerald-900/40'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isLow || isOut ? 'text-red-300' : 'text-[#9CB3A7]'
                      }`}
                    >
                      Em Stock:
                    </span>
                    <div className="text-right">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          isOut || isLow ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatStockBreakdown(product.stockUnits, product.unitsPerBox)}
                      </span>
                      {(isLow || isOut) && (
                        <div className="mt-0.5 text-[11px] font-extrabold flex items-center justify-end gap-1 text-red-400 uppercase tracking-wide">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                          <span>{isOut ? 'Sem stock' : 'Stock baixo'}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tabela compacta de preços e custo único */}
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#9CB3A7]">Venda Un.:</span>
                      <span className="font-semibold text-white tabular-nums">
                        {product.unitPrice > 0 ? formatKz(product.unitPrice) : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9CB3A7]">Venda Cx.:</span>
                      <span className="font-semibold text-white tabular-nums">
                        {product.boxPrice > 0 ? formatKz(product.boxPrice) : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9CB3A7]">Custo/un:</span>
                      <span className="font-medium text-[#DCE7E1] tabular-nums">
                        {formatKz(product.unitCostReal, true)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9CB3A7]">
                        {product.unitsPerBox > 1 ? 'Custo/cx:' : 'Lucro/un:'}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          product.unitsPerBox > 1
                            ? 'text-[#DCE7E1]'
                            : unitMargin >= 0
                              ? 'text-[#D4AF37]'
                              : 'text-red-400'
                        }`}
                      >
                        {product.unitsPerBox > 1
                          ? formatKz(boxCostReal, true)
                          : formatKz(unitMargin, true)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Rodapé de Ações */}
                {isDeleting ? (
                  <div className="pt-3 border-t border-emerald-900/40 flex items-center justify-between gap-2">
                    <span className="text-xs text-red-300 font-medium">Eliminar produto?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#182821] text-xs font-semibold text-white cursor-pointer"
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProduct(product.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] px-3 rounded-lg bg-red-600 text-xs font-semibold text-white cursor-pointer"
                      >
                        Sim, Eliminar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-emerald-900/40 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => onOpenSale(product)}
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Vender</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditProduct(product)}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-[#16261F] text-[#DCE7E1] hover:text-white hover:bg-[#1E3329] flex items-center justify-center cursor-pointer"
                      aria-label={`Editar ${product.name}`}
                      title="Editar produto"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(product.id)}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-[#16261F] text-[#9CB3A7] hover:text-red-400 hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                      aria-label={`Eliminar ${product.name}`}
                      title="Eliminar produto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
