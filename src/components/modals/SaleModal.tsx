import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ShoppingBag,
  Banknote,
  Smartphone,
  Clock,
  AlertCircle,
  Minus,
  Plus,
  ArrowLeft,
  Package,
  Layers,
  ShoppingCart,
  Trash2,
  Search,
} from 'lucide-react';
import { PaymentMethod, Product, SaleMode } from '../../types/caixastock';
import {
  addDaysToDateString,
  formatKz,
  formatStockBreakdown,
  fuzzyMatchScore,
  generateId,
  normalizeText,
} from '../../utils/formatters';

export interface SaleItemPayload {
  productId: string;
  saleMode: SaleMode;
  boxesSold: number;
  extraUnitsSold: number;
  quantityUnits: number;
  totalAmount: number;
}

export interface SaleSaveResult {
  items: SaleItemPayload[];
  paymentMethod: PaymentMethod;
  customerName?: string;
  customerPhone?: string;
  dueDate?: string;
}

interface CartEntry {
  cartId: string;
  productId: string;
  productName: string;
  unitsPerBox: number;
  saleMode: SaleMode;
  boxesSold: number;
  extraUnitsSold: number;
  quantityUnits: number;
  totalAmount: number;
  capitalReturn: number;
  profitAmount: number;
}

interface SaleModalProps {
  isOpen: boolean;
  product: Product | null;
  products: Product[];
  referenceDate: string;
  onClose: () => void;
  onCompleteSale: (result: SaleSaveResult) => void;
}

function getAllowedModes(p: Product | null): SaleMode[] {
  if (!p) return ['unit'];
  const hasUnit = p.unitPrice > 0;
  const hasBox = p.boxPrice > 0;
  if (p.saleMethod === 'unit' || (hasUnit && !hasBox)) return ['unit'];
  if (p.saleMethod === 'box' || (hasBox && !hasUnit)) return ['box'];
  return ['unit', 'box', 'mixed'];
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const cleanQuery = normalizeText(query);
  if (!cleanQuery) return text;
  const terms = cleanQuery.split(/\s+/).filter((t) => t.length >= 2);
  if (terms.length === 0) terms.push(cleanQuery);

  // Map normalized characters back to original indices to preserve accents/case
  const normChars: string[] = [];
  const origIndices: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const decomposed = text[i]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    for (let j = 0; j < decomposed.length; j++) {
      normChars.push(decomposed[j]);
      origIndices.push(i);
    }
  }
  const normStr = normChars.join('');
  const highlightMask = new Array<boolean>(text.length).fill(false);

  for (const term of terms) {
    let startPos = 0;
    while (startPos < normStr.length) {
      const idx = normStr.indexOf(term, startPos);
      if (idx === -1) break;
      for (let k = idx; k < idx + term.length; k++) {
        const origIdx = origIndices[k];
        if (origIdx !== undefined) highlightMask[origIdx] = true;
      }
      startPos = idx + term.length;
    }
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const active = highlightMask[cursor];
    let end = cursor + 1;
    while (end < text.length && highlightMask[end] === active) end++;
    const slice = text.slice(cursor, end);
    parts.push(
      active ? (
        <mark
          key={`${cursor}-${end}`}
          className="bg-[#D4AF37]/30 text-[#FFE169] rounded px-0.5 font-extrabold"
        >
          {slice}
        </mark>
      ) : (
        <React.Fragment key={`${cursor}-${end}`}>{slice}</React.Fragment>
      )
    );
    cursor = end;
  }
  return parts;
}

export const SaleModal: React.FC<SaleModalProps> = ({
  isOpen,
  product,
  products,
  referenceDate,
  onClose,
  onCompleteSale,
}) => {
  const availableProducts = useMemo(
    () => products.filter((p) => p.stockUnits > 0),
    [products]
  );

  const [flowStep, setFlowStep] = useState<'choose' | 'single' | 'multi'>('choose');
  const [selectedId, setSelectedId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [saleMode, setSaleMode] = useState<SaleMode>('unit');
  const [boxesQty, setBoxesQty] = useState(1);
  const [unitsQty, setUnitsQty] = useState(1);
  const [cartItems, setCartItems] = useState<CartEntry[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const resetBuilderForProduct = (target: Product | null) => {
    setSelectedId(target?.id || '');
    const allowed = getAllowedModes(target);
    const defaultMode: SaleMode = allowed.includes('unit') ? 'unit' : allowed[0];
    setSaleMode(defaultMode);
    setBoxesQty(target && target.stockUnits >= target.unitsPerBox ? 1 : 0);
    setUnitsQty(1);
  };

  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setError('');
    setAddedNotice(null);
    setSearchQuery('');
    setCartItems([]);
    const initialProd =
      product && product.stockUnits > 0 ? product : availableProducts[0] || null;
    setFlowStep(product ? 'single' : 'choose');
    resetBuilderForProduct(initialProd);
    setPaymentMethod('cash');
    setCustomerName('');
    setCustomerPhone('');
    setDueDate(addDaysToDateString(referenceDate, 7));
  }, [isOpen, product, referenceDate, availableProducts]);

  useEffect(() => {
    if (!addedNotice) return;
    const t = setTimeout(() => setAddedNotice(null), 2200);
    return () => clearTimeout(t);
  }, [addedNotice]);

  // Unidades já colocadas no cesto por produto (no modo Vários)
  const reservedUnitsByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cartItems) {
      map.set(c.productId, (map.get(c.productId) || 0) + c.quantityUnits);
    }
    return map;
  }, [cartItems]);

  const cartTotals = useMemo(() => {
    let totalAmount = 0;
    let capitalReturn = 0;
    let profitAmount = 0;
    let totalUnits = 0;
    for (const item of cartItems) {
      totalAmount += item.totalAmount;
      capitalReturn += item.capitalReturn;
      profitAmount += item.profitAmount;
      totalUnits += item.quantityUnits;
    }
    return { totalAmount, capitalReturn, profitAmount, totalUnits };
  }, [cartItems]);

  const trimmedQuery = searchQuery.trim();
  const filteredAvailableProducts = useMemo(() => {
    if (!trimmedQuery) return availableProducts;
    return availableProducts
      .map((p) => {
        const score = fuzzyMatchScore(trimmedQuery, p.name);
        const rem =
          flowStep === 'multi'
            ? Math.max(0, p.stockUnits - (reservedUnitsByProduct.get(p.id) || 0))
            : p.stockUnits;
        return { p, score, rem };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if ((b.rem > 0 ? 1 : 0) !== (a.rem > 0 ? 1 : 0)) {
          return (b.rem > 0 ? 1 : 0) - (a.rem > 0 ? 1 : 0);
        }
        return a.p.name.localeCompare(b.p.name, 'pt');
      })
      .map((entry) => entry.p);
  }, [availableProducts, trimmedQuery, flowStep, reservedUnitsByProduct]);

  if (!isOpen) return null;

  const activeProduct = products.find((p) => p.id === selectedId) || null;
  const allowedModes = getAllowedModes(activeProduct);
  const effectiveMode: SaleMode = allowedModes.includes(saleMode)
    ? saleMode
    : allowedModes[0];
  const upb = activeProduct?.unitsPerBox || 1;

  const effectiveBoxes = effectiveMode === 'unit' ? 0 : Math.max(0, boxesQty);
  const effectiveUnits = effectiveMode === 'box' ? 0 : Math.max(0, unitsQty);
  const totalUnitsDraft = effectiveBoxes * upb + effectiveUnits;

  const unitPriceApplied = activeProduct?.unitPrice || 0;
  const boxPriceApplied = activeProduct?.boxPrice || 0;

  const draftTotalAmount = activeProduct
    ? effectiveBoxes * boxPriceApplied + effectiveUnits * unitPriceApplied
    : 0;

  const unitRealCost = activeProduct?.unitCostReal || 0;
  const boxRealCost = unitRealCost * upb;
  const draftCapitalReturn = activeProduct ? totalUnitsDraft * unitRealCost : 0;
  const draftProfitAmount = draftTotalAmount - draftCapitalReturn;

  const alreadyInCartForActive =
    flowStep === 'multi' && activeProduct
      ? reservedUnitsByProduct.get(activeProduct.id) || 0
      : 0;
  const remainingStockForActive = activeProduct
    ? Math.max(0, activeProduct.stockUnits - alreadyInCartForActive)
    : 0;
  const exceedsStock = activeProduct
    ? totalUnitsDraft > remainingStockForActive
    : true;

  const handleProductChange = (nextId: string) => {
    setError('');
    const nextProd = products.find((p) => p.id === nextId) || null;
    resetBuilderForProduct(nextProd);
  };

  const handleModeChange = (mode: SaleMode) => {
    setSaleMode(mode);
    setError('');
    if (mode === 'box' && boxesQty === 0) setBoxesQty(1);
    if (mode === 'unit' && unitsQty === 0) setUnitsQty(1);
    if (mode === 'mixed') {
      if (boxesQty === 0) setBoxesQty(1);
      if (unitsQty === 0) setUnitsQty(1);
    }
  };

  const handleAddToCart = () => {
    setError('');
    if (!activeProduct) {
      setError('Selecione um produto disponível em stock.');
      return;
    }
    if (totalUnitsDraft <= 0) {
      setError('Indique pelo menos 1 unidade ou caixa para adicionar.');
      return;
    }
    if (exceedsStock) {
      setError(
        `Stock restante insuficiente (${formatStockBreakdown(
          remainingStockForActive,
          upb
        )} disponíveis para "${activeProduct.name}").`
      );
      return;
    }

    const newEntry: CartEntry = {
      cartId: generateId(),
      productId: activeProduct.id,
      productName: activeProduct.name,
      unitsPerBox: upb,
      saleMode: effectiveMode,
      boxesSold: effectiveBoxes,
      extraUnitsSold: effectiveUnits,
      quantityUnits: totalUnitsDraft,
      totalAmount: draftTotalAmount,
      capitalReturn: draftCapitalReturn,
      profitAmount: draftProfitAmount,
    };

    const nextCart = [...cartItems, newEntry];
    setCartItems(nextCart);
    setSearchQuery('');
    setAddedNotice(`${activeProduct.name} adicionado ao cesto!`);

    // Calcular stock restante após adicionar e preparar próximo produto se esgotou
    const nextReserved = new Map(reservedUnitsByProduct);
    nextReserved.set(
      activeProduct.id,
      (nextReserved.get(activeProduct.id) || 0) + totalUnitsDraft
    );

    const remainingNow = activeProduct.stockUnits - (nextReserved.get(activeProduct.id) || 0);
    if (remainingNow <= 0) {
      const nextWithStock = availableProducts.find(
        (p) => p.stockUnits - (nextReserved.get(p.id) || 0) > 0
      );
      if (nextWithStock) {
        resetBuilderForProduct(nextWithStock);
      }
    } else {
      setBoxesQty(effectiveMode === 'box' || effectiveMode === 'mixed' ? (remainingNow >= upb ? 1 : 0) : 0);
      setUnitsQty(effectiveMode === 'box' ? 0 : 1);
    }
  };

  const handleRemoveFromCart = (cartId: string) => {
    setError('');
    setCartItems((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const validatePaymentDetails = (): string | null => {
    if (paymentMethod === 'fiado') {
      if (!customerName.trim()) {
        return 'O nome do cliente é obrigatório para vendas Fiado.';
      }
      if (!dueDate) {
        return 'Indique o prazo de pagamento do Fiado.';
      }
    }
    return null;
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) {
      setError('Nenhum produto disponível em stock.');
      return;
    }
    if (totalUnitsDraft <= 0) {
      setError('Indique pelo menos 1 unidade ou caixa para vender.');
      return;
    }
    if (exceedsStock) {
      setError(
        `Quantidade superior ao stock disponível (${formatStockBreakdown(
          activeProduct.stockUnits,
          upb
        )}).`
      );
      return;
    }
    const payErr = validatePaymentDetails();
    if (payErr) {
      setError(payErr);
      return;
    }

    onCompleteSale({
      items: [
        {
          productId: activeProduct.id,
          saleMode: effectiveMode,
          boxesSold: effectiveBoxes,
          extraUnitsSold: effectiveUnits,
          quantityUnits: totalUnitsDraft,
          totalAmount: draftTotalAmount,
        },
      ],
      paymentMethod,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      dueDate: paymentMethod === 'fiado' ? dueDate : undefined,
    });
  };

  const handleSubmitMulti = (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      setError('Adicione pelo menos 1 produto ao cesto antes de vender.');
      return;
    }
    const payErr = validatePaymentDetails();
    if (payErr) {
      setError(payErr);
      return;
    }

    onCompleteSale({
      items: cartItems.map((c) => ({
        productId: c.productId,
        saleMode: c.saleMode,
        boxesSold: c.boxesSold,
        extraUnitsSold: c.extraUnitsSold,
        quantityUnits: c.quantityUnits,
        totalAmount: c.totalAmount,
      })),
      paymentMethod,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      dueDate: paymentMethod === 'fiado' ? dueDate : undefined,
    });
  };

  const renderPaymentMethodSection = () => (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
          Método de Pagamento
        </label>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setPaymentMethod('cash')}
            className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              paymentMethod === 'cash'
                ? 'bg-[#0E6B47] border-[#D4AF37] text-white'
                : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
            }`}
          >
            <Banknote className="w-4 h-4" />
            <span>Dinheiro</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod('mcx')}
            className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              paymentMethod === 'mcx'
                ? 'bg-[#0E6B47] border-[#D4AF37] text-white'
                : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>Multicaixa Express</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod('fiado')}
            className={`min-h-[48px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              paymentMethod === 'fiado'
                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A110E]'
                : 'bg-[#0A110E] border-emerald-900/60 text-[#9CB3A7] hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Fiado</span>
          </button>
        </div>
      </div>

      {paymentMethod === 'fiado' && (
        <div className="p-3.5 rounded-xl bg-[#0A110E] border border-[#D4AF37]/40 space-y-3">
          <p className="text-xs font-semibold text-[#D4AF37]">
            Dados do Cliente (Fiado)
          </p>
          <div>
            <label className="block text-xs text-[#9CB3A7] mb-1">
              Nome do Cliente *
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ex: Manuel Domingos"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#9CB3A7] mb-1">
                Telefone (opcional)
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="923 000 000"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CB3A7] mb-1">
                Prazo de Pagamento *
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderCapitalProfitPreview = (
    titleLabel: string,
    totalVal: number,
    capitalVal: number,
    profitVal: number,
    profitLabel: string
  ) => (
    <div className="rounded-xl bg-[#0A110E] border border-[#D4AF37]/40 p-4 space-y-3">
      <div className="flex justify-between items-center">
        <span className="text-xs font-medium text-[#9CB3A7]">{titleLabel}</span>
        <span className="text-xl font-extrabold text-white tabular-nums">
          {formatKz(totalVal)}
        </span>
      </div>

      <div className="h-px bg-emerald-900/50" />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-[#111C17] border border-emerald-900/50 p-2.5">
          <p className="text-[11px] text-[#9CB3A7]">
            {paymentMethod === 'fiado'
              ? 'Capital Líquido (ao receber)'
              : 'Vai para Capital Líquido'}
          </p>
          <p className="mt-1 text-sm sm:text-base font-bold text-[#DCE7E1] tabular-nums">
            {formatKz(capitalVal, true)}
          </p>
          <p className="mt-0.5 text-[10px] text-[#7B9486]">
            Recuperação do custo real
          </p>
        </div>

        <div className="rounded-lg bg-[#111C17] border border-emerald-900/50 p-2.5">
          <p className="text-[11px] text-[#9CB3A7]">
            {paymentMethod === 'fiado' ? 'Lucro (ao receber)' : profitLabel}
          </p>
          <p
            className={`mt-1 text-sm sm:text-base font-extrabold tabular-nums ${
              profitVal >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatKz(profitVal, true)}
          </p>
          <p className="mt-0.5 text-[10px] text-[#7B9486]">
            Venda menos custo real
          </p>
        </div>
      </div>
    </div>
  );

  const renderProductPicker = (isCartMode: boolean) => {
    const isSearching = searchQuery.trim().length > 0;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-bold text-[#DCE7E1]">
            Produto ({availableProducts.length} em stock)
          </label>
          {isSearching && (
            <span className="text-[11px] font-semibold text-[#D4AF37] tabular-nums">
              {filteredAvailableProducts.length}{' '}
              {filteredAvailableProducts.length === 1 ? 'encontrado' : 'encontrados'}
            </span>
          )}
        </div>

        {/* Pesquisa inteligente e intuitiva de produto */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                if (filteredAvailableProducts.length > 0) {
                  handleProductChange(filteredAvailableProducts[0].id);
                  setSearchQuery('');
                }
              } else if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                setSearchQuery('');
              }
            }}
            placeholder="Pesquisar produto (ex: arroz, agua 1.5...)"
            aria-label="Pesquisar produto"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-[#0A110E] border border-emerald-800/80 text-sm text-white placeholder-[#7B9486] focus:outline-none focus:border-[#D4AF37]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] rounded-lg text-[#9CB3A7] hover:text-white hover:bg-white/5 flex items-center justify-center cursor-pointer"
              aria-label="Limpar pesquisa"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isSearching ? (
          filteredAvailableProducts.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-[#060B09] border border-emerald-900/60 flex items-center justify-between gap-3">
              <span className="text-xs text-[#9CB3A7]">
                Nenhum produto encontrado para &quot;{searchQuery.trim()}&quot;. Verifique o nome ou limpe a pesquisa.
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-2.5 py-1.5 rounded-lg bg-[#16261F] text-xs font-semibold text-[#FFE169] hover:bg-[#1E352B] shrink-0 cursor-pointer"
              >
                Limpar
              </button>
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto rounded-xl bg-[#060B09] border-2 border-[#D4AF37]/60 divide-y divide-emerald-900/40">
              {filteredAvailableProducts.map((p, idx) => {
                const inCartUnits = isCartMode
                  ? reservedUnitsByProduct.get(p.id) || 0
                  : 0;
                const rem = isCartMode
                  ? Math.max(0, p.stockUnits - inCartUnits)
                  : p.stockUnits;
                const isSelected = p.id === selectedId;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      handleProductChange(p.id);
                      setSearchQuery('');
                    }}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0E6B47]/35 text-[#FFE169]'
                        : idx === 0
                          ? 'bg-[#111C17]/70 hover:bg-[#16261F] text-white'
                          : 'hover:bg-[#111C17] text-white'
                    }`}
                  >
                    <p className="text-sm font-bold leading-snug break-words">
                      {highlightMatch(p.name, searchQuery)}
                    </p>
                    <p
                      className={`text-xs font-semibold tabular-nums ${
                        rem === 0 ? 'text-red-400' : 'text-[#D4AF37]'
                      }`}
                    >
                      {rem === 0
                        ? 'Restante: 0 un (tudo no cesto)'
                        : `${isCartMode ? 'Restante' : 'Disponível'}: ${formatStockBreakdown(
                            rem,
                            p.unitsPerBox
                          )}`}
                    </p>
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <select
            value={selectedId}
            onChange={(e) => handleProductChange(e.target.value)}
            className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#060B09] border-2 border-[#D4AF37]/70 text-sm sm:text-base font-extrabold text-[#FFE169] focus:outline-none focus:border-[#FFE169]"
          >
            {availableProducts.map((p) => {
              const inCartUnits = isCartMode
                ? reservedUnitsByProduct.get(p.id) || 0
                : 0;
              const rem = isCartMode
                ? Math.max(0, p.stockUnits - inCartUnits)
                : p.stockUnits;
              return (
                <option key={p.id} value={p.id}>
                  {p.name} — {isCartMode ? 'Restante' : 'Disp'}:{' '}
                  {formatStockBreakdown(rem, p.unitsPerBox)}
                  {inCartUnits > 0 ? ` (${inCartUnits} un no cesto)` : ''}
                </option>
              );
            })}
          </select>
        )}
      </div>
    );
  };

  const renderProductQuantityBuilder = () => {
    if (!activeProduct) return null;
    return (
      <>
        {/* Destaque de Alta Legibilidade ao Sol: Produto + Quantidade */}
        <div className="rounded-xl bg-[#050A08] border-2 border-[#FFE169]/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#9CB3A7]">
              Produto Selecionado
            </span>
            <p className="text-lg sm:text-xl font-black text-[#FFE169] leading-tight break-words">
              {activeProduct.name}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#9CB3A7] tabular-nums">
              Restam:{' '}
              <span className="text-[#D4AF37]">
                {formatStockBreakdown(remainingStockForActive, upb)}
              </span>
            </p>
          </div>
          <div className="sm:text-right shrink-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#9CB3A7]">
              Qtd. a Vender
            </span>
            <p className="text-lg sm:text-xl font-black text-white tabular-nums leading-tight">
              {formatStockBreakdown(totalUnitsDraft, upb)}
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
            Modo de Venda
          </label>
          {allowedModes.length === 1 ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/50 text-xs font-semibold text-[#D4AF37]">
              {allowedModes[0] === 'unit'
                ? `Venda configurada Por Unidade (${formatKz(unitPriceApplied)}/un)`
                : `Venda configurada Por Caixa (${formatKz(boxPriceApplied)}/cx de ${upb} un)`}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0A110E] border border-emerald-900/50">
              {(
                [
                  { id: 'unit', label: 'Unidade' },
                  { id: 'box', label: 'Caixa' },
                  { id: 'mixed', label: 'Ambos' },
                ] as { id: SaleMode; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleModeChange(mode.id)}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    effectiveMode === mode.id
                      ? 'bg-[#0E6B47] text-white'
                      : 'text-[#9CB3A7] hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          className={`grid gap-3 ${
            effectiveMode === 'mixed' ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(effectiveMode === 'box' || effectiveMode === 'mixed') && (
            <div className="p-3 rounded-xl bg-[#060B09] border-2 border-emerald-800/70">
              <div className="flex items-center justify-between text-xs mb-2 gap-1">
                <span className="font-extrabold text-white">
                  Caixas ({upb} un)
                </span>
                <span className="text-[#FFE169] font-bold tabular-nums">
                  Venda {formatKz(boxPriceApplied)} · Custo{' '}
                  {formatKz(boxRealCost, true)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBoxesQty((v) => Math.max(0, v - 1))}
                  className="min-h-[46px] min-w-[46px] rounded-xl bg-[#16261F] flex items-center justify-center text-white hover:bg-[#1E352B] cursor-pointer"
                  aria-label="Diminuir caixas"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={boxesQty}
                  onChange={(e) =>
                    setBoxesQty(
                      Math.max(0, Math.floor(Number(e.target.value) || 0))
                    )
                  }
                  className="w-full min-h-[46px] text-center rounded-xl bg-[#0A110E] border-2 border-[#D4AF37]/70 text-2xl font-black text-[#FFE169] tabular-nums focus:outline-none focus:border-[#FFE169]"
                />
                <button
                  type="button"
                  onClick={() => setBoxesQty((v) => v + 1)}
                  className="min-h-[46px] min-w-[46px] rounded-xl bg-[#16261F] flex items-center justify-center text-white hover:bg-[#1E352B] cursor-pointer"
                  aria-label="Aumentar caixas"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {(effectiveMode === 'unit' || effectiveMode === 'mixed') && (
            <div className="p-3 rounded-xl bg-[#060B09] border-2 border-emerald-800/70">
              <div className="flex items-center justify-between text-xs mb-2 gap-1">
                <span className="font-extrabold text-white">Unidades</span>
                <span className="text-[#FFE169] font-bold tabular-nums">
                  Venda {formatKz(unitPriceApplied)} · Custo{' '}
                  {formatKz(unitRealCost, true)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUnitsQty((v) => Math.max(0, v - 1))}
                  className="min-h-[46px] min-w-[46px] rounded-xl bg-[#16261F] flex items-center justify-center text-white hover:bg-[#1E352B] cursor-pointer"
                  aria-label="Diminuir unidades"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={unitsQty}
                  onChange={(e) =>
                    setUnitsQty(
                      Math.max(0, Math.floor(Number(e.target.value) || 0))
                    )
                  }
                  className="w-full min-h-[46px] text-center rounded-xl bg-[#0A110E] border-2 border-[#D4AF37]/70 text-2xl font-black text-[#FFE169] tabular-nums focus:outline-none focus:border-[#FFE169]"
                />
                <button
                  type="button"
                  onClick={() => setUnitsQty((v) => v + 1)}
                  className="min-h-[46px] min-w-[46px] rounded-xl bg-[#16261F] flex items-center justify-center text-white hover:bg-[#1E352B] cursor-pointer"
                  aria-label="Aumentar unidades"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {exceedsStock && (
          <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/70 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>
              Stock insuficiente: pediu{' '}
              <strong className="tabular-nums">
                {formatStockBreakdown(totalUnitsDraft, upb)}
              </strong>
              , mas só restam{' '}
              <strong className="tabular-nums">
                {formatStockBreakdown(remainingStockForActive, upb)}
              </strong>{' '}
              disponíveis{alreadyInCartForActive > 0 ? ' (descontando o cesto)' : ''}.
            </span>
          </div>
        )}
      </>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111C17] border border-emerald-900/60 shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-900/50 shrink-0">
          <div className="flex items-center gap-3">
            {(flowStep === 'single' || flowStep === 'multi') &&
              availableProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSearchQuery('');
                    setFlowStep('choose');
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#16261F] text-[#DCE7E1] hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Voltar à escolha inicial"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/30 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shrink-0">
              {flowStep === 'multi' ? (
                <ShoppingCart className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                {flowStep === 'choose'
                  ? 'Nova Venda'
                  : flowStep === 'single'
                    ? 'Vender 1 Produto'
                    : 'Vender Vários Produtos (Cesto)'}
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                {flowStep === 'choose'
                  ? 'Escolha como pretende registar a venda'
                  : flowStep === 'single'
                    ? 'Separação automática entre Capital Líquido e Lucro Real'
                    : 'Adicione produtos ao cesto e finalize tudo de uma só vez'}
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

        {/* Sem stock disponível */}
        {availableProducts.length === 0 ? (
          <div className="p-6 space-y-4">
            <div className="p-6 text-center rounded-xl bg-[#0A110E] border border-emerald-900/50 text-sm text-[#9CB3A7]">
              Não há produtos com stock disponível para venda. Registe ou reponha stock primeiro.
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
            >
              Fechar
            </button>
          </div>
        ) : flowStep === 'choose' ? (
          /* PASSO INICIAL: VENDER 1 vs VENDER VÁRIOS */
          <div className="p-6 space-y-4 overflow-y-auto">
            <p className="text-sm font-medium text-[#DCE7E1]">
              Quantos produtos pretende vender neste atendimento?
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSearchQuery('');
                  setFlowStep('single');
                }}
                className="min-h-[124px] p-5 rounded-2xl bg-[#0A110E] border border-emerald-800/70 hover:border-[#D4AF37] text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#0E6B47]/30 text-[#D4AF37] flex items-center justify-center group-hover:bg-[#0E6B47] group-hover:text-white transition-colors">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-base font-bold text-white">
                    Vender 1 Produto
                  </span>
                  <span className="mt-1 block text-xs text-[#9CB3A7]">
                    Venda rápida de um único produto (Dinheiro, Multicaixa ou Fiado).
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSearchQuery('');
                  setFlowStep('multi');
                }}
                className="min-h-[124px] p-5 rounded-2xl bg-[#0A110E] border border-emerald-800/70 hover:border-[#D4AF37] text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center group-hover:bg-[#D4AF37] group-hover:text-[#0A110E] transition-colors">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-base font-bold text-white">
                    Vender Vários (Cesto)
                  </span>
                  <span className="mt-1 block text-xs text-[#9CB3A7]">
                    Adicione vários produtos ao cesto, veja o capital e o lucro e venda tudo de uma só vez.
                  </span>
                </div>
              </button>
            </div>
          </div>
        ) : flowStep === 'single' ? (
          /* FLUXO VENDER 1 PRODUTO */
          <form onSubmit={handleSubmitSingle} className="p-5 space-y-4 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/70 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {renderProductPicker(false)}

            {renderProductQuantityBuilder()}
            {renderPaymentMethodSection()}

            {renderCapitalProfitPreview(
              `Total da Venda (${totalUnitsDraft} un)`,
              draftTotalAmount,
              draftCapitalReturn,
              draftProfitAmount,
              'Lucro desta Venda'
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={exceedsStock || totalUnitsDraft <= 0}
                className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Confirmar Venda
              </button>
            </div>
          </form>
        ) : (
          /* FLUXO VENDER VÁRIOS (CESTO) */
          <form onSubmit={handleSubmitMulti} className="p-5 space-y-5 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-700/70 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Passo 1: Escolher Produto + Quantidade + Ver Capital/Lucro + Adicionar */}
            <div className="rounded-2xl bg-[#0D1712] border border-emerald-900/60 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                  1. Escolher Produto e Quantidade
                </p>
                {addedNotice && (
                  <span className="text-xs font-bold text-emerald-400">
                    {addedNotice}
                  </span>
                )}
              </div>

              {renderProductPicker(true)}

              {renderProductQuantityBuilder()}

              {/* Preview imediato: quanto vai para o Capital e para o Lucro deste item */}
              {renderCapitalProfitPreview(
                `Subtotal deste Produto (${totalUnitsDraft} un)`,
                draftTotalAmount,
                draftCapitalReturn,
                draftProfitAmount,
                'Lucro deste Produto'
              )}

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={exceedsStock || totalUnitsDraft <= 0 || !activeProduct}
                className="w-full min-h-[46px] rounded-xl bg-[#0E6B47] text-white text-sm font-extrabold hover:bg-[#138559] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#FFE169]" />
                <span>Adicionar ao Cesto</span>
              </button>
            </div>

            {/* Passo 2: Lista de Produtos no Cesto */}
            <div className="rounded-2xl bg-[#0D1712] border border-[#D4AF37]/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4" />
                  <span>2. Produtos no Cesto ({cartItems.length})</span>
                </p>
                {cartItems.length > 0 && (
                  <span className="text-xs text-[#9CB3A7] tabular-nums">
                    {cartTotals.totalUnits} un no total
                  </span>
                )}
              </div>

              {cartItems.length === 0 ? (
                <p className="text-xs text-[#9CB3A7] py-3 text-center">
                  O cesto está vazio. Escolha um produto acima, veja o capital e o lucro e clique em &quot;Adicionar ao Cesto&quot;.
                </p>
              ) : (
                <div className="divide-y divide-emerald-900/40 rounded-xl bg-[#0A110E] border border-emerald-900/50 px-3">
                  {cartItems.map((item) => (
                    <div
                      key={item.cartId}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-[#9CB3A7] tabular-nums">
                          {formatStockBreakdown(item.quantityUnits, item.unitsPerBox)} ·
                          Capital:{' '}
                          <span className="text-[#DCE7E1]">
                            {formatKz(item.capitalReturn, true)}
                          </span>{' '}
                          · Lucro:{' '}
                          <span className="text-emerald-400 font-semibold">
                            {formatKz(item.profitAmount, true)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-extrabold text-[#FFE169] tabular-nums">
                          {formatKz(item.totalAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromCart(item.cartId)}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-red-950/50 text-red-300 hover:bg-red-900/60 flex items-center justify-center cursor-pointer"
                          aria-label={`Remover ${item.productName} do cesto`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cartItems.length > 0 && (
              <>
                {renderPaymentMethodSection()}

                {renderCapitalProfitPreview(
                  `Total do Cesto (${cartItems.length} ${
                    cartItems.length === 1 ? 'produto' : 'produtos'
                  } · ${cartTotals.totalUnits} un)`,
                  cartTotals.totalAmount,
                  cartTotals.capitalReturn,
                  cartTotals.profitAmount,
                  'Lucro Total da Venda'
                )}
              </>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cartItems.length === 0}
                className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-extrabold hover:bg-[#E0BE4C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {cartItems.length === 0
                  ? 'Vender'
                  : `Vender (${formatKz(cartTotals.totalAmount)})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
