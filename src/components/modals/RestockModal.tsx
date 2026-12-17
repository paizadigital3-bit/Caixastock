import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  PackageCheck,
  Truck,
  Package,
  Layers,
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { Product } from '../../types/caixastock';
import {
  formatKz,
  formatStockBreakdown,
  generateId,
} from '../../utils/formatters';

export interface RestockItemPayload {
  productId: string;
  boxesAdded: number;
  extraUnitsAdded: number;
  unitsPerBoxUsed: number;
  purchaseCost: number;
  transportCost: number;
}

export interface RestockSaveResult {
  items: RestockItemPayload[];
  totalAdditionalCost: number;
  deductFromCapital: boolean;
}

interface RestockModalProps {
  isOpen: boolean;
  product: Product | null;
  products: Product[];
  capitalLiquid: number;
  onClose: () => void;
  onRestock: (result: RestockSaveResult) => void;
}

type AcquisitionBasis = 'auto' | 'unit' | 'box';

interface RestockDraftItem {
  tempId: string;
  productId: string;
  unitsPerBox: string;
  boxesQty: string;
  unitsQty: string;
  acquisitionPrice: string;
  acquisitionBasis: AcquisitionBasis;
}

function createDraftForProduct(target: Product | null): RestockDraftItem {
  const upb = target && target.unitsPerBox > 1 ? target.unitsPerBox : 1;
  return {
    tempId: generateId(),
    productId: target?.id || '',
    unitsPerBox: String(upb > 1 ? upb : 12),
    boxesQty: '0',
    unitsQty: '0',
    acquisitionPrice: '',
    acquisitionBasis: 'auto',
  };
}

function parseRestockDraftMetrics(
  item: RestockDraftItem,
  productList: Product[]
) {
  const prod = productList.find((p) => p.id === item.productId) || null;
  const boxes = Math.max(0, Math.floor(Number(item.boxesQty) || 0));
  const loose = Math.max(0, Math.floor(Number(item.unitsQty) || 0));
  const prodUsesBoxes = prod ? prod.unitsPerBox > 1 || prod.saleMethod !== 'unit' : false;
  const usesBoxes = boxes > 0 || prodUsesBoxes;
  const upb = usesBoxes
    ? Math.max(
        1,
        Math.floor(
          Number(item.unitsPerBox) || (prod && prod.unitsPerBox > 1 ? prod.unitsPerBox : 1)
        )
      )
    : 1;
  const totalUnits = boxes * upb + loose;

  const mustUseBoxBasis = boxes > 0 && loose > 0;

  // Se comprou por caixa E por unidade (misto), é obrigatório colocar o custo por caixa
  const effectiveBasis: 'unit' | 'box' = mustUseBoxBasis
    ? 'box'
    : item.acquisitionBasis === 'auto'
      ? boxes > 0
        ? 'box'
        : 'unit'
      : item.acquisitionBasis;

  const acqPricePerBase = Math.max(0, Number(item.acquisitionPrice) || 0);
  const equivalentBoxes = upb > 0 ? totalUnits / upb : totalUnits;

  const acquisitionTotal =
    effectiveBasis === 'box'
      ? acqPricePerBase * equivalentBoxes
      : acqPricePerBase * totalUnits;

  return {
    prod,
    usesBoxes,
    upb,
    boxes,
    loose,
    totalUnits,
    mustUseBoxBasis,
    effectiveBasis,
    acqPricePerBase,
    acquisitionTotal,
  };
}

export const RestockModal: React.FC<RestockModalProps> = ({
  isOpen,
  product,
  products,
  capitalLiquid,
  onClose,
  onRestock,
}) => {
  const [flowStep, setFlowStep] = useState<'choose' | 'single' | 'multi'>('choose');
  const [singleItem, setSingleItem] = useState<RestockDraftItem>(() =>
    createDraftForProduct(null)
  );
  const [multiItems, setMultiItems] = useState<RestockDraftItem[]>(() => [
    createDraftForProduct(null),
  ]);
  const [additionalCosts, setAdditionalCosts] = useState('0');
  const [deductFromCapital, setDeductFromCapital] = useState(true);
  const [error, setError] = useState('');

  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setError('');
    const defaultProd = product || products[0] || null;
    setFlowStep(product ? 'single' : 'choose');
    setSingleItem(createDraftForProduct(defaultProd));
    setMultiItems([createDraftForProduct(defaultProd)]);
    setAdditionalCosts('0');
    setDeductFromCapital(capitalLiquid > 0);
  }, [isOpen, product, products, capitalLiquid]);

  const additionalNum = Math.max(0, Number(additionalCosts) || 0);

  // Cálculos ao vivo para "1 Produto"
  const singleMetrics = useMemo(() => {
    const m = parseRestockDraftMetrics(singleItem, products);
    const totalCost = m.acquisitionTotal + additionalNum;
    const batchUnitCost = m.totalUnits > 0 ? totalCost / m.totalUnits : 0;
    const batchBoxCost = batchUnitCost * m.upb;
    const existingUnits = Math.max(0, m.prod?.stockUnits || 0);
    const existingCost = m.prod?.unitCostReal || 0;
    const newTotalUnits = existingUnits + m.totalUnits;
    const newWeightedUnitCost =
      m.totalUnits > 0 && newTotalUnits > 0
        ? (existingUnits * existingCost + totalCost) / newTotalUnits
        : existingCost;
    return {
      ...m,
      totalCost,
      batchUnitCost,
      batchBoxCost,
      newTotalUnits,
      newWeightedUnitCost,
    };
  }, [singleItem, products, additionalNum]);

  // Cálculos ao vivo para "Vários Produtos" (rateio proporcional único no fim)
  const multiSummary = useMemo(() => {
    const parsed = multiItems.map((it) => ({
      raw: it,
      ...parseRestockDraftMetrics(it, products),
    }));
    const totalAcquisition = parsed.reduce((sum, x) => sum + x.acquisitionTotal, 0);
    const totalUnitsAll = parsed.reduce((sum, x) => sum + x.totalUnits, 0);

    const computed = parsed.map((x) => {
      let share = 0;
      if (additionalNum > 0) {
        if (totalAcquisition > 0) {
          share = additionalNum * (x.acquisitionTotal / totalAcquisition);
        } else if (totalUnitsAll > 0) {
          share = additionalNum * (x.totalUnits / totalUnitsAll);
        }
      }
      const totalCost = x.acquisitionTotal + share;
      const batchUnitCost = x.totalUnits > 0 ? totalCost / x.totalUnits : 0;
      const batchBoxCost = batchUnitCost * x.upb;
      const existingUnits = Math.max(0, x.prod?.stockUnits || 0);
      const existingCost = x.prod?.unitCostReal || 0;
      const newTotalUnits = existingUnits + x.totalUnits;
      const newWeightedUnitCost =
        x.totalUnits > 0 && newTotalUnits > 0
          ? (existingUnits * existingCost + totalCost) / newTotalUnits
          : existingCost;

      return {
        ...x,
        allocatedAdditionalCost: share,
        totalCost,
        batchUnitCost,
        batchBoxCost,
        newWeightedUnitCost,
      };
    });

    return {
      items: computed,
      totalAcquisition,
      totalOutlay: totalAcquisition + additionalNum,
      totalUnitsAll,
    };
  }, [multiItems, products, additionalNum]);

  if (!isOpen) return null;

  const validateItemFields = (
    item: RestockDraftItem,
    labelPrefix: string
  ): string | null => {
    const m = parseRestockDraftMetrics(item, products);
    if (!m.prod) {
      return `${labelPrefix}Selecione o produto que pretende repor.`;
    }
    if (m.totalUnits <= 0) {
      return `${labelPrefix}Indique a quantidade comprada em caixas e/ou unidades.`;
    }
    if (m.usesBoxes && (Number(item.unitsPerBox) || 0) < 1) {
      return `${labelPrefix}Indique quantas unidades tem cada caixa.`;
    }
    if (
      m.mustUseBoxBasis &&
      (item.acquisitionPrice.trim() === '' || m.acqPricePerBase <= 0)
    ) {
      return `${labelPrefix}Como preencheu compra por caixa e por unidade, é obrigatório indicar o Custo de Aquisição por Caixa em Kz.`;
    }
    if (item.acquisitionPrice.trim() === '') {
      return `${labelPrefix}Preencha o Preço de Aquisição (${
        m.effectiveBasis === 'box' ? 'por Caixa' : 'por Unidade'
      }) em Kz.`;
    }
    return null;
  };

  const handleSelectProductSingle = (nextId: string) => {
    setError('');
    const nextProd = products.find((p) => p.id === nextId) || null;
    setSingleItem((prev) => ({
      ...prev,
      productId: nextId,
      unitsPerBox:
        nextProd && nextProd.unitsPerBox > 1 ? String(nextProd.unitsPerBox) : '12',
    }));
  };

  const updateMultiItem = (tempId: string, patch: Partial<RestockDraftItem>) => {
    setError('');
    setMultiItems((prev) =>
      prev.map((it) => {
        if (it.tempId !== tempId) return it;
        if (patch.productId !== undefined && patch.productId !== it.productId) {
          const nextProd = products.find((p) => p.id === patch.productId) || null;
          return {
            ...it,
            ...patch,
            unitsPerBox:
              nextProd && nextProd.unitsPerBox > 1 ? String(nextProd.unitsPerBox) : '12',
          };
        }
        return { ...it, ...patch };
      })
    );
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateItemFields(singleItem, '');
    if (err) {
      setError(err);
      return;
    }

    const m = singleMetrics;
    if (deductFromCapital && m.totalCost > capitalLiquid + 0.001) {
      setError(
        `Saldo insuficiente no Capital Líquido (${formatKz(
          capitalLiquid
        )}) para deduzir ${formatKz(
          m.totalCost
        )}. Desmarque a opção de deduzir do capital ou reduza o valor.`
      );
      return;
    }

    onRestock({
      items: [
        {
          productId: m.prod!.id,
          boxesAdded: m.boxes,
          extraUnitsAdded: m.loose,
          unitsPerBoxUsed: m.upb,
          purchaseCost: m.acquisitionTotal,
          transportCost: additionalNum,
        },
      ],
      totalAdditionalCost: additionalNum,
      deductFromCapital,
    });
  };

  const handleSubmitMulti = (e: React.FormEvent) => {
    e.preventDefault();
    if (multiItems.length === 0) {
      setError('Adicione pelo menos 1 produto para repor.');
      return;
    }

    for (let i = 0; i < multiItems.length; i++) {
      const err = validateItemFields(multiItems[i], `Produto ${i + 1}: `);
      if (err) {
        setError(err);
        return;
      }
    }

    if (deductFromCapital && multiSummary.totalOutlay > capitalLiquid + 0.001) {
      setError(
        `Saldo insuficiente no Capital Líquido (${formatKz(
          capitalLiquid
        )}) para deduzir ${formatKz(
          multiSummary.totalOutlay
        )}. Desmarque a opção de deduzir do capital ou reduza o valor.`
      );
      return;
    }

    onRestock({
      items: multiSummary.items.map((x) => ({
        productId: x.prod!.id,
        boxesAdded: x.boxes,
        extraUnitsAdded: x.loose,
        unitsPerBoxUsed: x.upb,
        purchaseCost: x.acquisitionTotal,
        transportCost: x.allocatedAdditionalCost,
      })),
      totalAdditionalCost: additionalNum,
      deductFromCapital,
    });
  };

  const renderAcquisitionBlock = (
    item: RestockDraftItem,
    metrics: ReturnType<typeof parseRestockDraftMetrics>,
    onChange: (patch: Partial<RestockDraftItem>) => void,
    labelPrefix = ''
  ) => {
    const showBasisToggle = metrics.boxes > 0 && !metrics.mustUseBoxBasis;
    const qtyLabel =
      metrics.effectiveBasis === 'box'
        ? `${String(Number((metrics.totalUnits / metrics.upb).toFixed(2))).replace('.', ',')} cx`
        : `${metrics.totalUnits} un`;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="block text-xs font-bold text-[#D4AF37]">
            {labelPrefix}Preço de Aquisição (
            {metrics.effectiveBasis === 'box' ? 'por Caixa' : 'por Unidade'}) em Kz *
          </label>
          {metrics.mustUseBoxBasis ? (
            <span className="px-2 py-0.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[11px] font-bold text-[#FFE169]">
              Obrigatório por Caixa
            </span>
          ) : (
            showBasisToggle && (
              <div className="inline-flex rounded-lg bg-[#0A110E] border border-emerald-900/60 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChange({ acquisitionBasis: 'unit' })}
                  className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                    metrics.effectiveBasis === 'unit'
                      ? 'bg-[#0E6B47] text-white'
                      : 'text-[#9CB3A7]'
                  }`}
                >
                  Por Un.
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ acquisitionBasis: 'box' })}
                  className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                    metrics.effectiveBasis === 'box'
                      ? 'bg-[#0E6B47] text-white'
                      : 'text-[#9CB3A7]'
                  }`}
                >
                  Por Caixa
                </button>
              </div>
            )
          )}
        </div>

        <input
          type="number"
          min="0"
          step="any"
          value={item.acquisitionPrice}
          onChange={(e) => {
            setError('');
            onChange({ acquisitionPrice: e.target.value });
          }}
          placeholder={
            metrics.effectiveBasis === 'box'
              ? 'Ex: custo de 1 caixa em Kz'
              : 'Ex: 20000'
          }
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
        />

        {metrics.mustUseBoxBasis && (
          <p className="text-[11px] text-[#D4AF37]">
            Como preencheu caixas e unidades, coloque o custo de aquisição de 1 caixa (o total das unidades extras é calculado proporcionalmente).
          </p>
        )}

        {metrics.totalUnits > 0 && metrics.acqPricePerBase > 0 && (
          <p className="text-[11px] text-[#9CB3A7] tabular-nums">
            {qtyLabel} × {formatKz(metrics.acqPricePerBase)} ={' '}
            <strong className="text-white">{formatKz(metrics.acquisitionTotal)}</strong>
          </p>
        )}
      </div>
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
            {(flowStep === 'single' || flowStep === 'multi') && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setFlowStep('choose');
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#16261F] text-[#DCE7E1] hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Voltar à escolha inicial"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-[#0E6B47]/30 border border-emerald-700/50 flex items-center justify-center text-[#D4AF37] shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                {flowStep === 'choose'
                  ? 'Repor / Comprar Stock'
                  : flowStep === 'single'
                    ? 'Repor 1 Produto'
                    : 'Repor Vários Produtos'}
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                {flowStep === 'choose'
                  ? 'Escolha como pretende repor o seu stock'
                  : flowStep === 'single'
                    ? 'Reposição individual: Aquisição × Quantidade + Custo Adicional único'
                    : 'Reposição em lote com rateio único dos custos adicionais no fim'}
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

        {/* PASSO INICIAL: 1 PRODUTO vs VÁRIOS PRODUTOS */}
        {flowStep === 'choose' && (
          <div className="p-6 space-y-4 overflow-y-auto">
            <p className="text-sm font-medium text-[#DCE7E1]">
              Quantos produtos pretende repor neste registo?
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setFlowStep('single');
                }}
                className="min-h-[124px] p-5 rounded-2xl bg-[#0A110E] border border-emerald-800/70 hover:border-[#D4AF37] text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#0E6B47]/30 text-[#D4AF37] flex items-center justify-center group-hover:bg-[#0E6B47] group-hover:text-white transition-colors">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-base font-bold text-white">1 Produto</span>
                  <span className="mt-1 block text-xs text-[#9CB3A7]">
                    Reposição guiada de um único produto (Passos A a D).
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setFlowStep('multi');
                }}
                className="min-h-[124px] p-5 rounded-2xl bg-[#0A110E] border border-emerald-800/70 hover:border-[#D4AF37] text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center group-hover:bg-[#D4AF37] group-hover:text-[#0A110E] transition-colors">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-base font-bold text-white">
                    Vários Produtos
                  </span>
                  <span className="mt-1 block text-xs text-[#9CB3A7]">
                    Reponha vários itens de uma compra e aplique os custos adicionais no fim.
                  </span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* FLUXO 1 PRODUTO (Passos A -> B -> C -> D, sem método de venda que já existe) */}
        {flowStep === 'single' && (
          <form onSubmit={handleSubmitSingle} className="p-5 space-y-5 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Passo A: Selecionar Produto */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#D4AF37]">
                Passo A · Produto a Repor
              </p>
              <select
                value={singleItem.productId}
                onChange={(e) => handleSelectProductSingle(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatStockBreakdown(p.stockUnits, p.unitsPerBox)})
                  </option>
                ))}
              </select>
              {singleMetrics.prod && (
                <p className="text-[11px] text-[#9CB3A7] tabular-nums">
                  Stock atual:{' '}
                  <strong className="text-white">
                    {formatStockBreakdown(
                      singleMetrics.prod.stockUnits,
                      singleMetrics.prod.unitsPerBox
                    )}
                  </strong>{' '}
                  · Custo médio atual:{' '}
                  <strong className="text-[#D4AF37]">
                    {formatKz(singleMetrics.prod.unitCostReal, true)}/un
                  </strong>
                </p>
              )}
            </div>

            {/* Passo B: Quantidade Comprada */}
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#D4AF37]">
                Passo B · Quantidade Comprada
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                    Quantidade em Caixas
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={singleItem.boxesQty}
                    onChange={(e) => {
                      setError('');
                      setSingleItem((p) => ({ ...p, boxesQty: e.target.value }));
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                    Quantidade em Unidades
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={singleItem.unitsQty}
                    onChange={(e) => {
                      setError('');
                      setSingleItem((p) => ({ ...p, unitsQty: e.target.value }));
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {singleMetrics.usesBoxes && (
                <div>
                  <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                    Quantas unidades tem cada caixa?
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={singleItem.unitsPerBox}
                    onChange={(e) =>
                      setSingleItem((p) => ({ ...p, unitsPerBox: e.target.value }))
                    }
                    className="w-full sm:w-48 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}
            </div>

            {/* Passo C: Preço de Aquisição */}
            {renderAcquisitionBlock(
              singleItem,
              singleMetrics,
              (patch) => {
                setError('');
                setSingleItem((prev) => ({ ...prev, ...patch }));
              },
              'Passo C · '
            )}

            {/* Passo D: Custos Adicionais Totais (valor único) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                <span>Passo D · Custos Adicionais Totais (Kz)</span>
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={additionalCosts}
                onChange={(e) => {
                  setError('');
                  setAdditionalCosts(e.target.value);
                }}
                placeholder="Transporte, frete, etc. (valor único)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
              <p className="text-[11px] text-[#9CB3A7]">
                Valor único somado no total (nunca multiplicado pela quantidade).
              </p>
            </div>

            {/* Deduzir do Capital Líquido */}
            <label className="flex items-center gap-3 p-3 rounded-xl bg-[#0A110E] border border-emerald-900/50 cursor-pointer">
              <input
                type="checkbox"
                checked={deductFromCapital}
                onChange={(e) => {
                  setError('');
                  setDeductFromCapital(e.target.checked);
                }}
                className="w-5 h-5 accent-[#0E6B47] rounded"
              />
              <div className="text-xs">
                <span className="font-semibold text-[#F2F7F4] block">
                  Deduzir {formatKz(singleMetrics.totalCost)} do Capital Líquido
                </span>
                <span className="text-[#9CB3A7] tabular-nums">
                  Capital disponível: {formatKz(capitalLiquid)}
                </span>
              </div>
            </label>

            {/* Resumo Custo Único Real */}
            <div className="rounded-xl bg-[#0A110E] border border-emerald-900/60 p-3.5 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Entrada no Stock:</span>
                <span className="font-semibold text-white">
                  +{singleMetrics.totalUnits} unidades
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Total de Aquisição:</span>
                <span className="font-semibold text-white">
                  {formatKz(singleMetrics.acquisitionTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Custos Adicionais (fixo):</span>
                <span className="font-semibold text-white">
                  +{formatKz(additionalNum)}
                </span>
              </div>
              <div className="h-px bg-emerald-900/40 my-1" />
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Custo Total Investido:</span>
                <span className="font-bold text-white">
                  {formatKz(singleMetrics.totalCost)}
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Custo Real deste Lote (Unidade):</span>
                <span className="font-semibold text-white">
                  {formatKz(singleMetrics.batchUnitCost, true)}
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Novo Custo Médio Real (Unidade):</span>
                <span className="font-bold text-[#D4AF37]">
                  {formatKz(singleMetrics.newWeightedUnitCost, true)}
                </span>
              </div>
              {singleMetrics.usesBoxes && singleMetrics.upb > 1 && (
                <div className="flex justify-between text-[#9CB3A7]">
                  <span>Novo Custo Médio Real (Caixa {singleMetrics.upb} un):</span>
                  <span className="font-bold text-[#D4AF37]">
                    {formatKz(singleMetrics.newWeightedUnitCost * singleMetrics.upb, true)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] cursor-pointer"
              >
                Confirmar Reposição
              </button>
            </div>
          </form>
        )}

        {/* FLUXO VÁRIOS PRODUTOS (Lista de produtos + Custos Adicionais NO FIM com rateio) */}
        {flowStep === 'multi' && (
          <form onSubmit={handleSubmitMulti} className="p-5 space-y-5 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-4">
              {multiItems.map((item, idx) => {
                const computedItem = multiSummary.items[idx];
                return (
                  <div
                    key={item.tempId}
                    className="rounded-2xl bg-[#0D1712] border border-emerald-900/60 p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#D4AF37]">
                        Produto {idx + 1}
                      </span>
                      {multiItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMultiItems((prev) =>
                              prev.filter((x) => x.tempId !== item.tempId)
                            )
                          }
                          className="min-h-[34px] px-2.5 rounded-lg bg-red-950/40 text-xs font-semibold text-red-300 hover:bg-red-900/50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remover</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#9CB3A7] mb-1">
                        Produto a Repor *
                      </label>
                      <select
                        value={item.productId}
                        onChange={(e) =>
                          updateMultiItem(item.tempId, { productId: e.target.value })
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatStockBreakdown(p.stockUnits, p.unitsPerBox)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#9CB3A7] mb-1">
                          Qtd. Caixas
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.boxesQty}
                          onChange={(e) =>
                            updateMultiItem(item.tempId, { boxesQty: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#9CB3A7] mb-1">
                          Qtd. Unidades
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.unitsQty}
                          onChange={(e) =>
                            updateMultiItem(item.tempId, { unitsQty: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>

                    {computedItem.usesBoxes && (
                      <div>
                        <label className="block text-xs font-medium text-[#9CB3A7] mb-1">
                          Unidades por cada Caixa
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.unitsPerBox}
                          onChange={(e) =>
                            updateMultiItem(item.tempId, {
                              unitsPerBox: e.target.value,
                            })
                          }
                          className="w-full sm:w-44 min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    )}

                    {renderAcquisitionBlock(item, computedItem, (patch) =>
                      updateMultiItem(item.tempId, patch)
                    )}

                    {computedItem.totalUnits > 0 && (
                      <div className="pt-2 border-t border-emerald-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CB3A7] tabular-nums">
                        <span>
                          Entrada:{' '}
                          <strong className="text-white">
                            +{computedItem.totalUnits} un
                          </strong>
                          {computedItem.allocatedAdditionalCost > 0 && (
                            <>
                              {' '}
                              · Rateio extras: +
                              {formatKz(computedItem.allocatedAdditionalCost, true)}
                            </>
                          )}
                        </span>
                        <span className="text-[#D4AF37] font-semibold">
                          Novo médio: {formatKz(computedItem.newWeightedUnitCost, true)}
                          /un
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  const usedIds = new Set(multiItems.map((m) => m.productId));
                  const nextUnused =
                    products.find((p) => !usedIds.has(p.id)) || products[0] || null;
                  setMultiItems((prev) => [
                    ...prev,
                    createDraftForProduct(nextUnused),
                  ]);
                }}
                className="w-full min-h-[46px] rounded-xl border border-dashed border-[#D4AF37]/70 bg-[#0A110E] text-sm font-bold text-[#D4AF37] hover:bg-[#13221B] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Outro Produto</span>
              </button>
            </div>

            {/* CUSTOS ADICIONAIS NO FIM PARA TODOS OS PRODUTOS (NUNCA SE MULTIPLICA) */}
            <div className="rounded-2xl bg-[#0A110E] border border-[#D4AF37]/40 p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#D4AF37] mb-1.5 flex items-center gap-1.5">
                  <Truck className="w-4 h-4" />
                  <span>Custos Adicionais Totais (Transporte, Frete, etc.) em Kz</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={additionalCosts}
                  onChange={(e) => setAdditionalCosts(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111C17] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
                <p className="mt-1 text-[11px] text-[#9CB3A7]">
                  Valor único total (nunca multiplicado): é rateado proporcionalmente entre todos os produtos acima.
                </p>
              </div>

              <label className="flex items-center gap-3 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductFromCapital}
                  onChange={(e) => setDeductFromCapital(e.target.checked)}
                  className="w-5 h-5 accent-[#0E6B47] rounded"
                />
                <div className="text-xs">
                  <span className="font-semibold text-[#F2F7F4] block">
                    Deduzir total ({formatKz(multiSummary.totalOutlay)}) do Capital Líquido
                  </span>
                  <span className="text-[#9CB3A7] tabular-nums">
                    Capital disponível: {formatKz(capitalLiquid)}
                  </span>
                </div>
              </label>
            </div>

            {/* Resumo Geral da Sessão */}
            <div className="rounded-xl bg-[#0A110E] border border-emerald-900/60 p-3.5 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Produtos na reposição:</span>
                <span className="font-semibold text-white">
                  {multiItems.length}{' '}
                  {multiItems.length === 1 ? 'produto' : 'produtos'} (+
                  {multiSummary.totalUnitsAll} un)
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Total de Aquisição dos Produtos:</span>
                <span className="font-semibold text-white">
                  {formatKz(multiSummary.totalAcquisition)}
                </span>
              </div>
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Custos Adicionais (valor único):</span>
                <span className="font-semibold text-white">
                  +{formatKz(additionalNum)}
                </span>
              </div>
              <div className="h-px bg-emerald-900/40 my-1" />
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Total Geral (Aquisição + Custos Adicionais):</span>
                <span className="font-bold text-[#D4AF37]">
                  {formatKz(multiSummary.totalOutlay)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A110E] text-sm font-bold hover:bg-[#E0BE4C] cursor-pointer"
              >
                {multiItems.length === 1
                  ? 'Confirmar Reposição'
                  : `Repor ${multiItems.length} Produtos`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
