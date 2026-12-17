import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  PackagePlus,
  Truck,
  Package,
  Layers,
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { Product, SaleMode } from '../../types/caixastock';
import { formatKz, generateId } from '../../utils/formatters';

export interface ProductFormPayload {
  id?: string;
  name: string;
  saleMethod: SaleMode;
  unitsPerBox: number;
  unitPrice: number;
  boxPrice: number;
  stockUnits: number;
  boxesPurchased: number;
  unitsPurchased: number;
  unitCostReal: number;
  lowStockThreshold: number;
  acquisitionCost: number;
  allocatedAdditionalCost: number;
  purchaseTotalCost: number;
}

export interface ProductSaveResult {
  items: ProductFormPayload[];
  totalAdditionalCost: number;
  deductFromCapital: boolean;
}

interface ProductModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  capitalLiquid: number;
  onClose: () => void;
  onSave: (result: ProductSaveResult) => void;
}

type AcquisitionBasis = 'auto' | 'unit' | 'box';

interface DraftItem {
  tempId: string;
  name: string;
  unitsPerBox: string;
  boxesQty: string;
  unitsQty: string;
  acquisitionPrice: string;
  acquisitionBasis: AcquisitionBasis;
  saleMethod: SaleMode;
  unitSalePrice: string;
  boxSalePrice: string;
  lowStockThreshold: string;
}

function createEmptyDraft(): DraftItem {
  return {
    tempId: generateId(),
    name: '',
    unitsPerBox: '12',
    boxesQty: '0',
    unitsQty: '0',
    acquisitionPrice: '',
    acquisitionBasis: 'auto',
    saleMethod: 'unit',
    unitSalePrice: '',
    boxSalePrice: '',
    lowStockThreshold: '5',
  };
}

function parseDraftMetrics(item: DraftItem) {
  const boxes = Math.max(0, Math.floor(Number(item.boxesQty) || 0));
  const loose = Math.max(0, Math.floor(Number(item.unitsQty) || 0));
  const usesBoxes =
    boxes > 0 || item.saleMethod === 'box' || item.saleMethod === 'mixed';
  const upb = usesBoxes
    ? Math.max(1, Math.floor(Number(item.unitsPerBox) || 1))
    : 1;
  const totalUnits = boxes * upb + loose;

  const mustUseBoxBasis = boxes > 0 && loose > 0;

  // Determina automaticamente se o Preço de Aquisição é por caixa ou por unidade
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

  // Aquisição multiplica pela quantidade comprada (unidades ou caixas)
  const acquisitionTotal =
    effectiveBasis === 'box'
      ? acqPricePerBase * equivalentBoxes
      : acqPricePerBase * totalUnits;

  const unitSalePrice =
    item.saleMethod === 'box' ? 0 : Math.max(0, Number(item.unitSalePrice) || 0);
  const boxSalePrice =
    item.saleMethod === 'unit' ? 0 : Math.max(0, Number(item.boxSalePrice) || 0);
  const threshold = Math.max(0, Math.floor(Number(item.lowStockThreshold) || 0));

  return {
    usesBoxes,
    upb,
    boxes,
    loose,
    totalUnits,
    mustUseBoxBasis,
    effectiveBasis,
    acqPricePerBase,
    acquisitionTotal,
    unitSalePrice,
    boxSalePrice,
    threshold,
  };
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  editingProduct,
  capitalLiquid,
  onClose,
  onSave,
}) => {
  const [flowStep, setFlowStep] = useState<'choose' | 'single' | 'multi' | 'edit'>('choose');
  const [singleItem, setSingleItem] = useState<DraftItem>(createEmptyDraft);
  const [multiItems, setMultiItems] = useState<DraftItem[]>(() => [
    createEmptyDraft(),
  ]);
  const [additionalCosts, setAdditionalCosts] = useState('0');
  const [directUnitCost, setDirectUnitCost] = useState('0');
  const [deductFromCapital, setDeductFromCapital] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingProduct) {
      setFlowStep('edit');
      const inferredMethod: SaleMode =
        editingProduct.saleMethod ||
        (editingProduct.unitPrice > 0 && editingProduct.boxPrice > 0
          ? 'mixed'
          : editingProduct.boxPrice > 0
            ? 'box'
            : 'unit');
      setSingleItem({
        tempId: editingProduct.id,
        name: editingProduct.name,
        unitsPerBox: String(editingProduct.unitsPerBox),
        boxesQty: '0',
        unitsQty: String(editingProduct.stockUnits),
        acquisitionPrice: '',
        acquisitionBasis: 'auto',
        saleMethod: inferredMethod,
        unitSalePrice: editingProduct.unitPrice > 0 ? String(editingProduct.unitPrice) : '',
        boxSalePrice: editingProduct.boxPrice > 0 ? String(editingProduct.boxPrice) : '',
        lowStockThreshold: String(editingProduct.lowStockThreshold),
      });
      setDirectUnitCost(String(Number(editingProduct.unitCostReal.toFixed(2))));
      setAdditionalCosts('0');
      setDeductFromCapital(false);
    } else {
      setFlowStep('choose');
      setSingleItem(createEmptyDraft());
      setMultiItems([createEmptyDraft()]);
      setAdditionalCosts('0');
      setDirectUnitCost('0');
      setDeductFromCapital(capitalLiquid > 0);
    }
  }, [isOpen, editingProduct, capitalLiquid]);

  // Custo adicional nunca se multiplica — valor fixo total
  const additionalNum = Math.max(0, Number(additionalCosts) || 0);

  // Cálculos ao vivo para "1 Produto"
  const singleMetrics = useMemo(() => {
    const m = parseDraftMetrics(singleItem);
    // Custo Total = (Quantidade × Preço de Aquisição) + Custos Adicionais (nunca multiplicado)
    const totalCost = m.acquisitionTotal + additionalNum;
    const unitCostReal = m.totalUnits > 0 ? totalCost / m.totalUnits : 0;
    const boxCostReal = unitCostReal * m.upb;
    return {
      ...m,
      totalCost,
      unitCostReal,
      boxCostReal,
    };
  }, [singleItem, additionalNum]);

  // Cálculos ao vivo para "Vários Produtos" (Custos Adicionais no fim, nunca multiplicado, rateado proporcionalmente)
  const multiSummary = useMemo(() => {
    const parsed = multiItems.map((it) => ({
      raw: it,
      ...parseDraftMetrics(it),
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
      const unitCostReal = x.totalUnits > 0 ? totalCost / x.totalUnits : 0;
      const boxCostReal = unitCostReal * x.upb;
      return {
        ...x,
        allocatedAdditionalCost: share,
        totalCost,
        unitCostReal,
        boxCostReal,
      };
    });

    return {
      items: computed,
      totalAcquisition,
      totalOutlay: totalAcquisition + additionalNum,
      totalUnitsAll,
    };
  }, [multiItems, additionalNum]);

  if (!isOpen) return null;

  const validateItemFields = (
    item: DraftItem,
    labelPrefix: string,
    isEditMode: boolean
  ): string | null => {
    const m = parseDraftMetrics(item);
    if (!item.name.trim()) {
      return `${labelPrefix}Indique o nome do produto.`;
    }
    if (!isEditMode && m.totalUnits <= 0) {
      return `${labelPrefix}Indique a quantidade comprada em caixas e/ou unidades.`;
    }
    if (m.usesBoxes && (Number(item.unitsPerBox) || 0) < 1) {
      return `${labelPrefix}Indique quantas unidades tem cada caixa.`;
    }
    if (
      !isEditMode &&
      m.mustUseBoxBasis &&
      (item.acquisitionPrice.trim() === '' || m.acqPricePerBase <= 0)
    ) {
      return `${labelPrefix}Como preencheu compra por caixa e por unidade, é obrigatório indicar o Custo de Aquisição por Caixa em Kz.`;
    }
    if (!isEditMode && item.acquisitionPrice.trim() === '') {
      return `${labelPrefix}Preencha o Preço de Aquisição (${
        m.effectiveBasis === 'box' ? 'por Caixa' : 'por Unidade'
      }) em Kz.`;
    }
    if (item.saleMethod === 'unit' && m.unitSalePrice <= 0) {
      return `${labelPrefix}Indique o Preço de Venda (Unidade) em Kz.`;
    }
    if (item.saleMethod === 'box' && m.boxSalePrice <= 0) {
      return `${labelPrefix}Indique o Preço de Venda (Caixa) em Kz.`;
    }
    if (item.saleMethod === 'mixed' && (m.unitSalePrice <= 0 || m.boxSalePrice <= 0)) {
      return `${labelPrefix}No método "Pelos Dois", os preços de Caixa e de Unidade são obrigatórios.`;
    }
    return null;
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateItemFields(singleItem, '', false);
    if (err) {
      setError(err);
      return;
    }

    const m = singleMetrics;
    if (deductFromCapital && m.totalCost > capitalLiquid + 0.001) {
      setError(
        `Saldo insuficiente no Capital Líquido (${formatKz(
          capitalLiquid
        )}) para deduzir ${formatKz(m.totalCost)}. Desmarque a opção de deduzir do capital ou reduza o valor.`
      );
      return;
    }
    onSave({
      items: [
        {
          name: singleItem.name.trim(),
          saleMethod: singleItem.saleMethod,
          unitsPerBox: m.upb,
          unitPrice: m.unitSalePrice,
          boxPrice: m.boxSalePrice,
          stockUnits: m.totalUnits,
          boxesPurchased: m.boxes,
          unitsPurchased: m.loose,
          unitCostReal: m.unitCostReal,
          lowStockThreshold: m.threshold,
          acquisitionCost: m.acquisitionTotal,
          allocatedAdditionalCost: additionalNum,
          purchaseTotalCost: m.totalCost,
        },
      ],
      totalAdditionalCost: additionalNum,
      deductFromCapital,
    });
  };

  const handleSubmitMulti = (e: React.FormEvent) => {
    e.preventDefault();
    if (multiItems.length === 0) {
      setError('Adicione pelo menos 1 produto.');
      return;
    }

    for (let i = 0; i < multiItems.length; i++) {
      const err = validateItemFields(multiItems[i], `Produto ${i + 1}: `, false);
      if (err) {
        setError(err);
        return;
      }
    }

    if (deductFromCapital && multiSummary.totalOutlay > capitalLiquid + 0.001) {
      setError(
        `Saldo insuficiente no Capital Líquido (${formatKz(
          capitalLiquid
        )}) para deduzir ${formatKz(multiSummary.totalOutlay)}. Desmarque a opção de deduzir do capital ou reduza o valor.`
      );
      return;
    }

    onSave({
      items: multiSummary.items.map((x) => ({
        name: x.raw.name.trim(),
        saleMethod: x.raw.saleMethod,
        unitsPerBox: x.upb,
        unitPrice: x.unitSalePrice,
        boxPrice: x.boxSalePrice,
        stockUnits: x.totalUnits,
        boxesPurchased: x.boxes,
        unitsPurchased: x.loose,
        unitCostReal: x.unitCostReal,
        lowStockThreshold: x.threshold,
        acquisitionCost: x.acquisitionTotal,
        allocatedAdditionalCost: x.allocatedAdditionalCost,
        purchaseTotalCost: x.totalCost,
      })),
      totalAdditionalCost: additionalNum,
      deductFromCapital,
    });
  };

  const handleSubmitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    const err = validateItemFields(singleItem, '', true);
    if (err) {
      setError(err);
      return;
    }
    const m = parseDraftMetrics(singleItem);
    const unitCostVal = Math.max(0, Number(directUnitCost) || 0);

    onSave({
      items: [
        {
          id: editingProduct.id,
          name: singleItem.name.trim(),
          saleMethod: singleItem.saleMethod,
          unitsPerBox: m.upb,
          unitPrice: m.unitSalePrice,
          boxPrice: m.boxSalePrice,
          stockUnits: editingProduct.stockUnits,
          boxesPurchased: 0,
          unitsPurchased: 0,
          unitCostReal: unitCostVal,
          lowStockThreshold: m.threshold,
          acquisitionCost: 0,
          allocatedAdditionalCost: 0,
          purchaseTotalCost: 0,
        },
      ],
      totalAdditionalCost: 0,
      deductFromCapital: false,
    });
  };

  const updateMultiItem = (tempId: string, patch: Partial<DraftItem>) => {
    setError('');
    setMultiItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, ...patch } : it))
    );
  };

  const renderSaleMethodInputs = (
    item: DraftItem,
    onChange: (patch: Partial<DraftItem>) => void
  ) => (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
          Método de Venda
        </label>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0A110E] border border-emerald-900/50">
          {(
            [
              { id: 'unit', label: 'Por Unidade' },
              { id: 'box', label: 'Por Caixa' },
              { id: 'mixed', label: 'Pelos Dois' },
            ] as { id: SaleMode; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ saleMethod: opt.id })}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                item.saleMethod === opt.id
                  ? 'bg-[#0E6B47] text-white'
                  : 'text-[#9CB3A7] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {item.saleMethod === 'mixed' && (
          <p className="mt-1 text-[11px] text-[#D4AF37]">
            Caixa e Unidade: preencha os dois preços de venda abaixo.
          </p>
        )}
      </div>

      <div
        className={`grid gap-3 ${
          item.saleMethod === 'mixed' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(item.saleMethod === 'box' || item.saleMethod === 'mixed') && (
          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
              Preço de Venda (Caixa) em Kz *
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={item.boxSalePrice}
              onChange={(e) => onChange({ boxSalePrice: e.target.value })}
              placeholder="Ex: 6000"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        )}

        {(item.saleMethod === 'unit' || item.saleMethod === 'mixed') && (
          <div>
            <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
              Preço de Venda (Unidade) em Kz *
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={item.unitSalePrice}
              onChange={(e) => onChange({ unitSalePrice: e.target.value })}
              placeholder="Ex: 23000"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
        )}
      </div>
    </div>
  );

  const renderAcquisitionBlock = (
    item: DraftItem,
    metrics: ReturnType<typeof parseDraftMetrics>,
    onChange: (patch: Partial<DraftItem>) => void,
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
            {labelPrefix}Preço de Aquisição ({metrics.effectiveBasis === 'box' ? 'por Caixa' : 'por Unidade'}) em Kz *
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
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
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
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F7F4]">
                {editingProduct
                  ? 'Editar Produto'
                  : flowStep === 'choose'
                    ? 'Adicionar Novo Produto'
                    : flowStep === 'single'
                      ? 'Adicionar 1 Produto'
                      : 'Adicionar Vários Produtos'}
              </h2>
              <p className="text-xs text-[#9CB3A7]">
                {flowStep === 'choose'
                  ? 'Escolha como pretende registar a sua mercadoria'
                  : flowStep === 'single'
                    ? 'Registo individual: Aquisição × Quantidade + Custo Adicional único'
                    : 'Registo em lote com rateio único dos custos adicionais no fim'}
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
              Quantos produtos pretende adicionar neste registo?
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
                    Registo guiado de um único produto (Passos A a E).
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
                  <span className="block text-base font-bold text-white">Vários Produtos</span>
                  <span className="mt-1 block text-xs text-[#9CB3A7]">
                    Adicione vários itens de uma compra e aplique os custos adicionais no fim.
                  </span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* FLUXO 1 PRODUTO (Passos A -> B -> C -> D -> E, sem campo extra Unidade/Caixa no Passo A) */}
        {flowStep === 'single' && (
          <form onSubmit={handleSubmitSingle} className="p-5 space-y-5 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Passo A: Apenas Nome do Produto */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#D4AF37]">Passo A · Nome do Produto</p>
              <input
                type="text"
                value={singleItem.name}
                onChange={(e) => {
                  setError('');
                  setSingleItem((p) => ({ ...p, name: e.target.value }));
                }}
                placeholder="Ex: Arroz 25kg, Água Pura 1.5L, Óleo Fula..."
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] focus:outline-none focus:border-[#D4AF37]"
                autoFocus
              />
            </div>

            {/* Passo B: Quantidade comprada (Caixas e Unidades separados) */}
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
                    onChange={(e) =>
                      setSingleItem((p) => ({ ...p, boxesQty: e.target.value }))
                    }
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
                    onChange={(e) =>
                      setSingleItem((p) => ({ ...p, unitsQty: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {/* Só mostra Unidades por Caixa se o produto usar caixa */}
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
              (patch) => setSingleItem((prev) => ({ ...prev, ...patch })),
              'Passo C · '
            )}

            {/* Passo D: Custos Adicionais (nunca se multiplica) */}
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
                onChange={(e) => setAdditionalCosts(e.target.value)}
                placeholder="Transporte, frete, etc. (valor único)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
              />
              <p className="text-[11px] text-[#9CB3A7]">
                Valor único somado no total (nunca multiplicado pela quantidade).
              </p>
            </div>

            {/* Passo E: Método e Preço de Venda */}
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#D4AF37]">
                Passo E · Método e Preço de Venda
              </p>
              {renderSaleMethodInputs(singleItem, (patch) =>
                setSingleItem((prev) => ({ ...prev, ...patch }))
              )}
            </div>

            {/* Alerta de Stock Baixo + Capital Líquido */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                  Alerta de Stock Baixo (un mínimas)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={singleItem.lowStockThreshold}
                  onChange={(e) =>
                    setSingleItem((p) => ({ ...p, lowStockThreshold: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-[#0A110E] border border-emerald-900/50 cursor-pointer sm:mt-5">
                <input
                  type="checkbox"
                  checked={deductFromCapital}
                  onChange={(e) => setDeductFromCapital(e.target.checked)}
                  className="w-5 h-5 accent-[#0E6B47] rounded"
                />
                <div className="text-xs">
                  <span className="font-semibold text-[#F2F7F4] block">
                    Deduzir {formatKz(singleMetrics.totalCost)} do Capital
                  </span>
                  <span className="text-[#9CB3A7] tabular-nums">
                    Disp.: {formatKz(capitalLiquid)}
                  </span>
                </div>
              </label>
            </div>

            {/* Resumo Custo Único Real */}
            <div className="rounded-xl bg-[#0A110E] border border-emerald-900/60 p-3.5 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#9CB3A7]">
                <span>Total em Stock:</span>
                <span className="font-semibold text-white">
                  {singleMetrics.totalUnits} unidades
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
                <span>Custo Real Único por Unidade:</span>
                <span className="font-bold text-[#D4AF37]">
                  {formatKz(singleMetrics.unitCostReal, true)}
                </span>
              </div>
              {singleMetrics.usesBoxes && singleMetrics.upb > 1 && (
                <div className="flex justify-between text-[#9CB3A7]">
                  <span>Custo Real Único por Caixa ({singleMetrics.upb} un):</span>
                  <span className="font-bold text-[#D4AF37]">
                    {formatKz(singleMetrics.boxCostReal, true)}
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
                Registar Produto
              </button>
            </div>
          </form>
        )}

        {/* FLUXO VÁRIOS PRODUTOS (Lista de itens + Custos Adicionais NO FIM com rateio) */}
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
                        Nome do Produto *
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          updateMultiItem(item.tempId, { name: e.target.value })
                        }
                        placeholder="Ex: Arroz 25kg, Sabão Azul..."
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white placeholder-[#5F7569] focus:outline-none focus:border-[#D4AF37]"
                      />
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
                            updateMultiItem(item.tempId, { unitsPerBox: e.target.value })
                          }
                          className="w-full sm:w-44 min-h-[42px] px-3 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    )}

                    {renderAcquisitionBlock(item, computedItem, (patch) =>
                      updateMultiItem(item.tempId, patch)
                    )}

                    {renderSaleMethodInputs(item, (patch) =>
                      updateMultiItem(item.tempId, patch)
                    )}

                    {computedItem.totalUnits > 0 && (
                      <div className="pt-2 border-t border-emerald-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CB3A7] tabular-nums">
                        <span>
                          Total: <strong className="text-white">{computedItem.totalUnits} un</strong>
                          {computedItem.allocatedAdditionalCost > 0 && (
                            <> · Rateio extras: +{formatKz(computedItem.allocatedAdditionalCost, true)}</>
                          )}
                        </span>
                        <span className="text-[#D4AF37] font-semibold">
                          Custo real: {formatKz(computedItem.unitCostReal, true)}/un
                          {computedItem.usesBoxes &&
                            computedItem.upb > 1 &&
                            ` · ${formatKz(computedItem.boxCostReal, true)}/cx`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setMultiItems((prev) => [...prev, createEmptyDraft()])}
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
                <span>Produtos na sessão:</span>
                <span className="font-semibold text-white">
                  {multiItems.length}{' '}
                  {multiItems.length === 1 ? 'produto' : 'produtos'} ({multiSummary.totalUnitsAll} un)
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
                  ? 'Guardar Produto'
                  : `Guardar ${multiItems.length} Produtos`}
              </button>
            </div>
          </form>
        )}

        {/* MODO EDIÇÃO DE PRODUTO EXISTENTE */}
        {flowStep === 'edit' && editingProduct && (
          <form onSubmit={handleSubmitEdit} className="p-5 space-y-4 overflow-y-auto">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                Nome do Produto *
              </label>
              <input
                type="text"
                value={singleItem.name}
                onChange={(e) =>
                  setSingleItem((p) => ({ ...p, name: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {renderSaleMethodInputs(singleItem, (patch) =>
              setSingleItem((prev) => ({ ...prev, ...patch }))
            )}

            {(singleItem.saleMethod === 'box' ||
              singleItem.saleMethod === 'mixed' ||
              editingProduct.unitsPerBox > 1) && (
              <div>
                <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                  Unidades por Caixa
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={singleItem.unitsPerBox}
                  onChange={(e) =>
                    setSingleItem((p) => ({ ...p, unitsPerBox: e.target.value }))
                  }
                  className="w-full sm:w-44 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                  Custo Real Unitário (Kz)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={directUnitCost}
                  onChange={(e) => setDirectUnitCost(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9CB3A7] mb-1.5">
                  Alerta Stock Baixo (un)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={singleItem.lowStockThreshold}
                  onChange={(e) =>
                    setSingleItem((p) => ({ ...p, lowStockThreshold: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0A110E] border border-emerald-900/60 text-sm text-white tabular-nums focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] rounded-xl bg-[#182821] text-[#DCE7E1] text-sm font-semibold hover:bg-[#21352C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-[#0E6B47] text-white text-sm font-semibold hover:bg-[#138559] cursor-pointer"
              >
                Guardar Alterações
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
