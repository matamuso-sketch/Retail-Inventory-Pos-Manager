import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, PurchaseOrder, PurchaseOrderLine } from '../../types/retail';
import { downloadOrderToExcel } from '../../utils/excelExport';
import {
  computeGrossProfitStats,
  computeUnitCost,
  formatUsd,
  getOrderGrvUnitOptions,
  isDecimalUom,
  round2,
  round4,
  roundQtyForUom,
} from '../../utils/packUtils';
import { downloadOrderPdf, getPoStatusLabel } from '../../utils/pdfExport';
import { toLocalDateKey } from '../../utils/stockReport';
import {
  EMPTY_SEARCH_FILTERS,
  PaginationBar,
  SearchFilterState,
  SearchPanel,
} from '../common/SearchPanel';
import { ProductModal } from '../inventory/ProductModal';

const PAGE_SIZE = 10;

export const PurchaseOrdersView: React.FC = () => {
  const {
    products,
    suppliers,
    departments,
    purchaseOrders,
    shopProfile,
    addProduct,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [orderStatus, setOrderStatus] = useState<'DRAFT' | 'SENT' | 'PENDING'>('PENDING');
  const [notes, setNotes] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [qtyPacks, setQtyPacks] = useState('1');
  const [packCostInput, setPackCostInput] = useState('');
  const [lines, setLines] = useState<PurchaseOrderLine[]>([]);
  const [isNewProdOpen, setIsNewProdOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [limitUpgradePrompt, setLimitUpgradePrompt] = useState<string | null>(null);

  // Search Panel state (no full list on load)
  const [draftFilters, setDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<SearchFilterState | null>(null);
  const [page, setPage] = useState(1);

  // Detail modal for Print / PDF / Excel
  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d) => {
      if (d.name.trim()) set.add(d.name.trim());
    });
    products.forEach((p) => {
      if (p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products]);

  const filteredOrders = useMemo(() => {
    if (!appliedFilters) return [];
    const q = appliedFilters.query.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      const dateKey = toLocalDateKey(po.createdAt);
      if (appliedFilters.dateFrom && dateKey < appliedFilters.dateFrom) return false;
      if (appliedFilters.dateTo && dateKey > appliedFilters.dateTo) return false;

      if (appliedFilters.status !== 'ALL') {
        const normalizedStatus = po.status === 'ORDERED' ? 'PENDING' : po.status;
        if (normalizedStatus !== appliedFilters.status) return false;
      }

      if (appliedFilters.partyId !== 'ALL' && po.supplierId !== appliedFilters.partyId) {
        return false;
      }

      if (appliedFilters.department !== 'ALL') {
        const hasDept = po.items.some(
          (it) =>
            (productMap.get(it.productId)?.category || '').trim() === appliedFilters.department
        );
        if (!hasDept) return false;
      }

      if (q) {
        const haystack = [
          po.poNumber,
          po.invoiceNumber || '',
          po.referenceNumber || '',
          po.supplierName,
          po.notes || '',
          ...po.items.map((it) => it.productName),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [appliedFilters, purchaseOrders, productMap]);

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, page]);

  const handleOpenNewProduct = () => {
    const limit = checkProductLimit();
    if (!limit.allowed) {
      setLimitUpgradePrompt(limit.upgradeMessage || 'Product limit reached.');
      return;
    }
    setLimitUpgradePrompt(null);
    setIsNewProdOpen(true);
  };

  const addProductLine = (
    prod: Product,
    qtyInUnit: number,
    customUnitCost?: number,
    unitIdOverride?: string
  ) => {
    const unitOptions = getOrderGrvUnitOptions(prod);
    const chosenUnit =
      unitOptions.find((u) => u.id === (unitIdOverride || selectedUnitId)) ||
      unitOptions.find((u) => u.unitName === 'Packs') ||
      unitOptions[0];
    const unitAllowsDec = isDecimalUom(chosenUnit.unitName);
    const rawQty = Number(qtyInUnit) || 1;
    const safeDisplayQty = unitAllowsDec
      ? Math.max(0.01, Math.round(rawQty * 1000) / 1000)
      : Math.max(1, Math.floor(rawQty));
    const factor = Math.max(0.001, Number(chosenUnit.conversionFactor) || 1);
    const qtyUnits = roundQtyForUom(safeDisplayQty * factor, prod.baseUnit);
    const defaultCostForUnit =
      chosenUnit.unitName === 'Packs' && factor === prod.packSize
        ? prod.packCost
        : round2(prod.unitCost * factor);
    const unitOrderCost = round2(
      customUnitCost !== undefined && customUnitCost >= 0 ? customUnitCost : defaultCostForUnit
    );
    const baseUnitCost = round4(unitOrderCost / factor);

    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        packSize: factor,
        qtyPacks: safeDisplayQty,
        qtyUnits,
        unitName: chosenUnit.unitName,
        conversionFactor: factor,
        displayQty: safeDisplayQty,
        packCost: unitOrderCost,
        unitCost: baseUnitCost,
        sellingPrice: round2(Number(prod.sellingPrice) || 0),
        receivedUnits: 0,
      },
    ]);
  };

  const handleAddSelected = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const customCost = packCostInput ? Number(packCostInput) : undefined;
    addProductLine(prod, Number(qtyPacks) || 1, customCost, selectedUnitId);
    setSelectedProdId('');
    setSelectedUnitId('');
    setQtyPacks('1');
    setPackCostInput('');
  };

  const handleSubmitPo = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (lines.length === 0) {
      setFormError('Add at least one product to the Purchase Order.');
      return;
    }
    const supp = suppliers.find((s) => s.id === supplierId);
    try {
      const po = createPurchaseOrder({
        invoiceNumber: invoiceNumber.trim(),
        referenceNumber: referenceNumber.trim(),
        status: orderStatus,
        supplierId: supp?.id || '',
        supplierName: supp?.name || 'General Supplier',
        items: lines,
        notes,
      });
      setLines([]);
      setNotes('');
      setInvoiceNumber('');
      setReferenceNumber('');
      setSupplierId('');
      setOrderStatus('PENDING');
      setBanner(`Created ${po.poNumber} (${formatUsd(po.totalCostUsd)}).`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save Purchase Order.');
    }
  };

  const draftTotal = round2(lines.reduce((s, l) => s + l.qtyPacks * l.packCost, 0));
  const draftSellingTotal = round2(
    lines.reduce((s, l) => {
      const selling =
        l.sellingPrice ?? products.find((p) => p.id === l.productId)?.sellingPrice ?? 0;
      return s + l.qtyUnits * selling;
    }, 0)
  );
  const { grossProfitPct: orderGrossProfitPct } = computeGrossProfitStats(
    draftTotal,
    draftSellingTotal
  );
  const selectedProduct = products.find((p) => p.id === selectedProdId) || null;
  const selectedProdUnits = useMemo(
    () => (selectedProduct ? getOrderGrvUnitOptions(selectedProduct) : []),
    [selectedProduct]
  );
  const activeOrderUnit = useMemo(() => {
    if (!selectedProduct || selectedProdUnits.length === 0) return null;
    return (
      selectedProdUnits.find((u) => u.id === selectedUnitId) ||
      selectedProdUnits.find((u) => u.unitName === 'Packs') ||
      selectedProdUnits[0]
    );
  }, [selectedProduct, selectedProdUnits, selectedUnitId]);

  const previewFactor = activeOrderUnit?.conversionFactor || selectedProduct?.packSize || 1;
  const previewPackCost =
    selectedProduct && packCostInput !== ''
      ? Math.max(0, Number(packCostInput) || 0)
      : selectedProduct
      ? round2(selectedProduct.unitCost * previewFactor)
      : 0;
  const previewUnitCost = selectedProduct
    ? computeUnitCost(previewPackCost, previewFactor)
    : 0;
  const previewGp = selectedProduct
    ? computeGrossProfitStats(previewUnitCost, selectedProduct.sellingPrice)
    : null;

  const getStatusBadgeClass = (status: PurchaseOrder['status']) => {
    switch (status) {
      case 'RECEIVED':
        return 'bg-emerald-950 text-emerald-400 border border-emerald-700/60';
      case 'PARTIAL':
        return 'bg-sky-950 text-sky-300 border border-sky-700/60';
      case 'SENT':
        return 'bg-indigo-950 text-indigo-300 border border-indigo-700/60';
      case 'DRAFT':
        return 'bg-neutral-800 text-neutral-300 border border-neutral-700';
      default:
        return 'bg-amber-950 text-amber-300 border border-amber-700/60';
    }
  };

  const detailMetrics = useMemo(() => {
    if (!detailPo) return null;
    let totalCost = 0;
    let totalSell = 0;
    const rows = detailPo.items.map((l) => {
      const selling = l.sellingPrice ?? productMap.get(l.productId)?.sellingPrice ?? 0;
      const lineTotal = round2(l.qtyPacks * l.packCost);
      const gp = computeGrossProfitStats(l.unitCost, selling);
      totalCost = round2(totalCost + lineTotal);
      totalSell = round2(totalSell + l.qtyUnits * selling);
      return { ...l, selling, lineTotal, gpPct: gp.grossProfitPct };
    });
    const totalGpPct = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;
    return { rows, totalCost, totalSell, totalGpPct };
  }, [detailPo, productMap]);

  return (
    <>
      <div className={detailPo ? 'space-y-3 print:hidden' : 'space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-[18px] font-bold text-white">Purchase Orders</h1>
            <p className="text-[12px] text-neutral-400">
              Orders never post stock. Only GRV can receive stock and finalise an Order.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNewProduct}
            className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Product</span>
          </button>
        </div>

        {limitUpgradePrompt && (
          <div className="bg-amber-950/60 border border-amber-700 text-amber-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center gap-2">
            <span>{limitUpgradePrompt}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openPaywall}
                className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
              >
                Upgrade
              </button>
              <button
                type="button"
                onClick={() => setLimitUpgradePrompt(null)}
                className="font-bold cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        )}

        {banner && (
          <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center">
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {formError && (
          <div className="bg-rose-950/70 border border-rose-600 text-rose-200 rounded-xl px-3 py-2 text-[12px] font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              {formError}
            </span>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* New Purchase Order Builder */}
        <form
          onSubmit={handleSubmitPo}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Supplier
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="">General / Direct Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Order Status
              </label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as 'DRAFT' | 'SENT' | 'PENDING')}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="PENDING">Pending</option>
                <option value="SENT">Sent</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Invoice Number <span className="text-neutral-500 text-[11px]">(Optional)</span>
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-014"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Reference Number <span className="text-neutral-500 text-[11px]">(Optional)</span>
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. REF-9081"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Order Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions or notes..."
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
          </div>

          {/* Add Product Line */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-neutral-300">Add Product to Order</span>
              <button
                type="button"
                onClick={handleOpenNewProduct}
                className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                + New Product
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={selectedProdId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setSelectedProdId(pid);
                  const found = products.find((p) => p.id === pid);
                  if (found) {
                    const opts = getOrderGrvUnitOptions(found);
                    const defUnit = opts.find((u) => u.unitName === 'Packs') || opts[0];
                    setSelectedUnitId(defUnit?.id || '');
                    const defCost =
                      defUnit && defUnit.conversionFactor === found.packSize && found.packCost > 0
                        ? found.packCost
                        : round2(found.unitCost * (defUnit?.conversionFactor || 1));
                    setPackCostInput(String(defCost));
                  } else {
                    setSelectedUnitId('');
                    setPackCostInput('');
                  }
                }}
                className="sm:col-span-4 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
              >
                <option value="">Select existing product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.baseUnit || 'Units'})
                  </option>
                ))}
              </select>

              <select
                value={activeOrderUnit?.id || ''}
                disabled={!selectedProduct}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedUnitId(nextId);
                  const chosen = selectedProdUnits.find((u) => u.id === nextId);
                  if (selectedProduct && chosen) {
                    const defCost =
                      chosen.conversionFactor === selectedProduct.packSize &&
                      selectedProduct.packCost > 0
                        ? selectedProduct.packCost
                        : round2(selectedProduct.unitCost * chosen.conversionFactor);
                    setPackCostInput(String(defCost));
                  }
                }}
                className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2 text-[12px] text-white disabled:opacity-50"
              >
                {!selectedProduct ? (
                  <option value="">Unit</option>
                ) : (
                  selectedProdUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitName} ({u.conversionFactor} {selectedProduct.baseUnit || 'u'})
                    </option>
                  ))
                )}
              </select>

              <input
                type="number"
                step={activeOrderUnit && isDecimalUom(activeOrderUnit.unitName) ? '0.01' : '1'}
                min={activeOrderUnit && isDecimalUom(activeOrderUnit.unitName) ? '0.01' : '1'}
                value={qtyPacks}
                onChange={(e) => setQtyPacks(e.target.value)}
                placeholder="Qty"
                className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
              />

              <input
                type="number"
                step="0.01"
                min="0"
                value={packCostInput}
                onChange={(e) => setPackCostInput(e.target.value)}
                placeholder="Cost $"
                className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
              />

              <button
                type="button"
                onClick={handleAddSelected}
                className="sm:col-span-2 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold cursor-pointer"
              >
                Add Line
              </button>
            </div>

            {selectedProduct && previewGp && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-neutral-800 text-[11px] font-mono">
                <span className="text-neutral-400">
                  Cost / {selectedProduct.baseUnit || 'u'}:{' '}
                  <span className="text-neutral-200">{formatUsd(previewUnitCost)}</span> · Selling:{' '}
                  <span className="text-white">{formatUsd(selectedProduct.sellingPrice)}</span>
                </span>
                <span
                  className={`font-bold ${
                    previewGp.grossProfitPct > 0
                      ? 'text-emerald-400'
                      : previewGp.grossProfitPct < 0
                      ? 'text-rose-400'
                      : 'text-neutral-300'
                  }`}
                >
                  Gross Profit: {previewGp.grossProfitPct.toFixed(1)}% (
                  {formatUsd(previewGp.grossProfitDollar)}/{selectedProduct.baseUnit || 'u'})
                </span>
              </div>
            )}
          </div>

          {/* Order Lines */}
          {lines.length > 0 && (
            <div className="space-y-1.5">
              {lines.map((l, idx) => {
                const prod = productMap.get(l.productId);
                const baseUnit = prod?.baseUnit || 'Units';
                const selling = l.sellingPrice ?? prod?.sellingPrice ?? 0;
                const { grossProfitPct } = computeGrossProfitStats(l.unitCost, selling);
                const unitDisplay = l.unitName || 'Packs';
                const qtyDisplay = l.displayQty ?? l.qtyPacks;
                return (
                  <div
                    key={`${l.productId}-${idx}`}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{l.productName}</div>
                      <div className="text-neutral-400 font-mono text-[11px]">
                        {qtyDisplay} {unitDisplay} ({l.qtyUnits} {baseUnit}) · Cost{' '}
                        {formatUsd(l.unitCost)}/{baseUnit} · Sell {formatUsd(selling)}/{baseUnit} ·{' '}
                        <span
                          className={`font-bold ${
                            grossProfitPct > 0
                              ? 'text-emerald-400'
                              : grossProfitPct < 0
                              ? 'text-rose-400'
                              : 'text-neutral-300'
                          }`}
                        >
                          GP {grossProfitPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-emerald-400">
                        {formatUsd(l.qtyPacks * l.packCost)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-neutral-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-800/80">
            <div className="space-y-0.5">
              <div className="text-[13px]">
                <span className="text-neutral-400">Order Total (Cost): </span>
                <span className="font-mono font-extrabold text-emerald-400">
                  {formatUsd(draftTotal)}
                </span>
              </div>
              <div className="text-[12px]">
                <span className="text-neutral-400">Total Gross Profit %: </span>
                <span
                  className={`font-mono font-extrabold ${
                    orderGrossProfitPct > 0
                      ? 'text-emerald-400'
                      : orderGrossProfitPct < 0
                      ? 'text-rose-400'
                      : 'text-neutral-300'
                  }`}
                >
                  {orderGrossProfitPct.toFixed(1)}%
                </span>
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save Purchase Order</span>
            </button>
          </div>
        </form>

        {/* Search Panel (do not show full list on load) */}
        <SearchPanel
          title="Search Purchase Orders"
          filters={draftFilters}
          onChange={setDraftFilters}
          onSearch={() => {
            setAppliedFilters({ ...draftFilters });
            setPage(1);
          }}
          onClear={() => {
            setDraftFilters(EMPTY_SEARCH_FILTERS);
            setAppliedFilters(null);
            setPage(1);
          }}
          statusOptions={[
            { value: 'DRAFT', label: 'Draft' },
            { value: 'SENT', label: 'Sent' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'PARTIAL', label: 'Partially Received' },
            { value: 'RECEIVED', label: 'Received / Closed' },
          ]}
          departmentOptions={departmentOptions}
          partyLabel="Supplier"
          partyOptions={suppliers.map((s) => ({ value: s.id, label: s.name }))}
          searchPlaceholder="Search PO #, Invoice #, Reference #, Supplier, Product..."
        />

        {/* Paginated Results shown ONLY after user clicks Search */}
        {appliedFilters !== null && (
          <div className="space-y-2">
            <PaginationBar
              totalResults={filteredOrders.length}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />

            {pagedOrders.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                <Truck className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
                No purchase orders match your search filters.
              </div>
            ) : (
              pagedOrders.map((po) => {
                const isOpen =
                  po.status === 'DRAFT' ||
                  po.status === 'SENT' ||
                  po.status === 'PENDING' ||
                  po.status === 'ORDERED';
                return (
                  <div
                    key={po.id}
                    className="bg-neutral-900 border border-neutral-800 hover:border-neutral-700 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailPo(po)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-white">{po.poNumber}</span>
                        <span className="text-neutral-300 font-semibold">{po.supplierName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${getStatusBadgeClass(
                            po.status
                          )}`}
                        >
                          {getPoStatusLabel(po.status)}
                        </span>
                      </div>
                      <div className="text-neutral-400 mt-0.5 font-mono text-[11px]">
                        {po.invoiceNumber ? `Inv: ${po.invoiceNumber}` : ''}{' '}
                        {po.referenceNumber ? `Ref: ${po.referenceNumber}` : ''} · {po.items.length}{' '}
                        lines · {new Date(po.createdAt).toLocaleDateString()}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-emerald-400 text-[14px]">
                        {formatUsd(po.totalCostUsd)}
                      </span>
                      {isOpen && (
                        <select
                          aria-label={`Status for ${po.poNumber}`}
                          value={po.status === 'ORDERED' ? 'PENDING' : po.status}
                          onChange={(e) =>
                            updatePurchaseOrderStatus(
                              po.id,
                              e.target.value as 'DRAFT' | 'SENT' | 'PENDING'
                            )
                          }
                          className="h-8 bg-neutral-950 border border-neutral-700 rounded-lg px-2 text-[11px] text-neutral-200 cursor-pointer"
                        >
                          <option value="DRAFT">Draft</option>
                          <option value="SENT">Sent</option>
                          <option value="PENDING">Pending</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailPo(po)}
                        className="h-8 px-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        View / Export
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <ProductModal
          isOpen={isNewProdOpen}
          defaultSupplierId={supplierId}
          onClose={() => setIsNewProdOpen(false)}
          onSave={(data) => {
            const created = addProduct(data);
            addProductLine(created, 1, created.packCost);
            setBanner(`Created "${created.name}" and added 1 pack to current order.`);
          }}
        />
      </div>

      {/* ORDER DETAIL MODAL (Print / Save as PDF / Save as Excel) */}
      {detailPo && detailMetrics && (
        <div
          className="fixed inset-0 z-50 bg-black/85 print:static print:bg-white flex items-center justify-center p-3 print:p-0 overflow-y-auto"
          onClick={() => setDetailPo(null)}
        >
          <div
            className="w-full max-w-2xl bg-neutral-900 print:bg-white border border-neutral-800 print:border-0 rounded-2xl p-4 sm:p-5 space-y-3 text-[12px] text-neutral-100 print:text-black max-h-[92vh] overflow-y-auto print:max-h-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-800 print:border-black pb-2.5">
              <div>
                <div className="text-[11px] font-bold text-emerald-400 print:text-black uppercase tracking-wide">
                  {shopProfile.shopName || 'Muso Pos'}
                </div>
                <h2 className="text-[17px] font-extrabold text-white print:text-black">
                  Purchase Order {detailPo.poNumber}
                </h2>
                <div className="text-neutral-400 print:text-black text-[11px] mt-0.5">
                  Supplier: <strong className="text-white print:text-black">{detailPo.supplierName}</strong>{' '}
                  · Status:{' '}
                  <strong className="text-white print:text-black">
                    {getPoStatusLabel(detailPo.status)}
                  </strong>
                </div>
                <div className="text-neutral-400 print:text-black font-mono text-[11px] mt-0.5">
                  Invoice #: {detailPo.invoiceNumber || '-'} · Ref #:{' '}
                  {detailPo.referenceNumber || '-'} · {new Date(detailPo.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailPo(null)}
                className="print:hidden p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => downloadOrderPdf(detailPo, shopProfile, products)}
                className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Save as PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadOrderToExcel(detailPo, shopProfile.shopName || 'Muso Pos', products)
                }
                className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 border border-emerald-700/60 text-emerald-300 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Save as Excel</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-neutral-800 print:border-black rounded-xl">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
                  <tr>
                    <th className="py-2 px-2.5">Product</th>
                    <th className="py-2 px-2.5 text-right">Qty</th>
                    <th className="py-2 px-2.5 text-right">Unit Cost</th>
                    <th className="py-2 px-2.5 text-right">Selling</th>
                    <th className="py-2 px-2.5 text-right">GP %</th>
                    <th className="py-2 px-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 print:divide-neutral-300 font-mono">
                  {detailMetrics.rows.map((r, i) => (
                    <tr key={`${r.productId}-${i}`}>
                      <td className="py-2 px-2.5 font-sans font-semibold text-white print:text-black">
                        {r.productName}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        {r.displayQty ?? r.qtyPacks} {r.unitName || 'Packs'} ({r.qtyUnits}{' '}
                        {productMap.get(r.productId)?.baseUnit || 'u'})
                      </td>
                      <td className="py-2 px-2.5 text-right">{formatUsd(r.unitCost)}</td>
                      <td className="py-2 px-2.5 text-right">{formatUsd(r.selling)}</td>
                      <td
                        className={`py-2 px-2.5 text-right font-bold ${
                          r.gpPct < 0
                            ? 'text-rose-400 print:text-black'
                            : 'text-emerald-400 print:text-black'
                        }`}
                      >
                        {r.gpPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold text-white print:text-black">
                        {formatUsd(r.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-neutral-950 print:bg-neutral-100 border border-neutral-800 print:border-black rounded-xl p-3 font-mono">
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Order Total (Cost)
                </div>
                <div className="text-[15px] font-extrabold text-emerald-400 print:text-black">
                  {formatUsd(detailMetrics.totalCost)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Est. Selling Total
                </div>
                <div className="text-[15px] font-extrabold text-white print:text-black">
                  {formatUsd(detailMetrics.totalSell)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Total Gross Profit %
                </div>
                <div className="text-[15px] font-extrabold text-emerald-400 print:text-black">
                  {detailMetrics.totalGpPct.toFixed(1)}%
                </div>
              </div>
            </div>

            {detailPo.notes && (
              <div className="text-[11px] text-neutral-400 print:text-black">
                Notes: {detailPo.notes}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
