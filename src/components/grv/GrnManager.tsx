import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  PackageCheck,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { GrnLine, GrnRecord, Product } from '../../types/retail';
import { downloadGrnToExcel } from '../../utils/excelExport';
import {
  computeGrossProfitStats,
  computeMarkupPct,
  computeSellingFromMarkup,
  computeUnitCost,
  formatUsd,
  getOrderGrvUnitOptions,
  isDecimalUom,
  normalizeUomDisplay,
  round2,
  round4,
  roundQtyForUom,
} from '../../utils/packUtils';
import { downloadGrnPdf } from '../../utils/pdfExport';
import { toLocalDateKey } from '../../utils/stockReport';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';
import { FixedTotalsBar } from '../common/FixedTotalsBar';
import {
  EMPTY_SEARCH_FILTERS,
  PaginationBar,
  SearchFilterState,
  SearchPanel,
} from '../common/SearchPanel';
import { ProductModal } from '../inventory/ProductModal';
import { HelpManualButton } from '../legal/PublicLegalManualPages';
import { ReportExportBar } from '../reports/ReportExportBar';

const PAGE_SIZE = 10;

interface EditableGrnLine extends GrnLine {
  qtyInput: string;
  markupInput: string;
  sellingInput: string;
}

function isLineNegativeProfit(unitCost: number, sellingPrice: number): boolean {
  if (unitCost > 0 && sellingPrice <= 0) return true;
  if (sellingPrice < unitCost) return true;
  const gp = computeGrossProfitStats(unitCost, sellingPrice);
  return gp.grossProfitPct < 0;
}

export const GrnManager: React.FC = () => {
  const {
    products,
    suppliers,
    departments,
    purchaseOrders,
    grns,
    shopProfile,
    addProduct,
    createGrn,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [selectedPoId, setSelectedPoId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [paymentType, setPaymentType] = useState<'CASH' | 'CREDIT' | 'PARTIAL'>('CASH');
  const [paidInput, setPaidInput] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [qtyPacks, setQtyPacks] = useState('1');
  const [packCostInput, setPackCostInput] = useState('');
  const [lines, setLines] = useState<EditableGrnLine[]>([]);
  const [isNewProdOpen, setIsNewProdOpen] = useState(false);
  const [newProdInitialBarcode, setNewProdInitialBarcode] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [limitUpgradePrompt, setLimitUpgradePrompt] = useState<string | null>(null);

  // Live Search state
  const [draftFilters, setDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [page, setPage] = useState(1);

  // Detail modal
  const [detailGrn, setDetailGrn] = useState<GrnRecord | null>(null);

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

  const filteredGrns = useMemo(() => {
    const q = draftFilters.query.trim().toLowerCase();
    return grns.filter((g) => {
      const dateKey = toLocalDateKey(g.createdAt);
      if (draftFilters.dateFrom && dateKey < draftFilters.dateFrom) return false;
      if (draftFilters.dateTo && dateKey > draftFilters.dateTo) return false;

      if (draftFilters.status !== 'ALL' && g.paymentType !== draftFilters.status) {
        return false;
      }

      if (draftFilters.partyId !== 'ALL' && g.supplierId !== draftFilters.partyId) {
        return false;
      }

      if (draftFilters.department !== 'ALL') {
        const hasDept = g.items.some(
          (it) =>
            (productMap.get(it.productId)?.category || '').trim() === draftFilters.department
        );
        if (!hasDept) return false;
      }

      if (q) {
        const haystack = [
          g.grnNumber,
          g.invoiceNumber || '',
          g.paymentReference || '',
          g.supplierName,
          g.receivedBy,
          ...g.items.map((it) => it.productName),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [draftFilters, grns, productMap]);

  const pagedGrns = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredGrns.slice(start, start + PAGE_SIZE);
  }, [filteredGrns, page]);

  const handleOpenNewProduct = (prefillBarcode = '') => {
    const limit = checkProductLimit();
    if (!limit.allowed) {
      setLimitUpgradePrompt(limit.upgradeMessage || 'Product limit reached.');
      return;
    }
    setLimitUpgradePrompt(null);
    setNewProdInitialBarcode(prefillBarcode);
    setIsNewProdOpen(true);
  };

  const openPos = purchaseOrders.filter(
    (p) => p.status !== 'RECEIVED' && p.status !== 'CANCELLED'
  );

  const toEditableLine = (base: GrnLine): EditableGrnLine => {
    const selling = round2(Number(base.sellingPrice) || 0);
    const markup =
      base.markupPct !== undefined
        ? round2(base.markupPct)
        : computeMarkupPct(base.unitCost, selling);
    return {
      ...base,
      sellingPrice: selling,
      markupPct: markup,
      qtyInput: String(base.displayQty ?? base.qtyPacks),
      markupInput: markup.toFixed(1),
      sellingInput: selling.toFixed(2),
    };
  };

  const handleLoadPo = (poId: string) => {
    setSelectedPoId(poId);
    setFormError(null);
    const po = purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    setSupplierId(po.supplierId || '');
    if (po.invoiceNumber && !invoiceNumber) setInvoiceNumber(po.invoiceNumber);
    if (po.referenceNumber && !paymentReference) setPaymentReference(po.referenceNumber);

    const remainingItems = po.items.filter(
      (it) => (it.qtyUnits || 0) - (it.receivedUnits || 0) > 0
    );
    const sourceItems = remainingItems.length > 0 ? remainingItems : po.items;

    setLines(
      sourceItems.map((it) => {
        const prod = productMap.get(it.productId);
        const factor = Math.max(0.001, Number(it.conversionFactor || it.packSize) || 1);
        const unitLabel = it.unitName || 'Packs';
        const remainingUnits = Math.max(0.01, it.qtyUnits - (it.receivedUnits || 0));
        const displayQty =
          remainingItems.length > 0
            ? isDecimalUom(unitLabel)
              ? Math.max(0.01, Math.round((remainingUnits / factor) * 1000) / 1000)
              : Math.max(1, Math.ceil(remainingUnits / factor))
            : it.displayQty ?? it.qtyPacks;
        const units = roundQtyForUom(displayQty * factor, prod?.baseUnit);
        const selling = round2(it.sellingPrice ?? prod?.sellingPrice ?? 0);
        return toEditableLine({
          productId: it.productId,
          productName: it.productName,
          packSize: factor,
          qtyPacks: displayQty,
          qtyUnits: units,
          unitName: unitLabel,
          conversionFactor: factor,
          displayQty,
          packCost: it.packCost,
          unitCost: it.unitCost,
          sellingPrice: selling,
          lineTotalUsd: round2(displayQty * it.packCost),
        });
      })
    );
  };

  const appendProductLine = (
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
    const unitCostInOrderUnit = round2(
      customUnitCost !== undefined && customUnitCost >= 0 ? customUnitCost : defaultCostForUnit
    );
    const baseUnitCost = round4(unitCostInOrderUnit / factor);
    const selling = round2(Number(prod.sellingPrice) || 0);
    setLines((prev) => [
      ...prev,
      toEditableLine({
        productId: prod.id,
        productName: prod.name,
        packSize: factor,
        qtyPacks: safeDisplayQty,
        qtyUnits,
        unitName: chosenUnit.unitName,
        conversionFactor: factor,
        displayQty: safeDisplayQty,
        packCost: unitCostInOrderUnit,
        unitCost: baseUnitCost,
        sellingPrice: selling,
        lineTotalUsd: round2(safeDisplayQty * unitCostInOrderUnit),
      }),
    ]);
  };

  const selectProductForReceive = (found: Product) => {
    setSelectedProdId(found.id);
    const opts = getOrderGrvUnitOptions(found);
    const defUnit = opts.find((u) => u.unitName === 'Packs') || opts[0];
    setSelectedUnitId(defUnit?.id || '');
    const defCost =
      defUnit && defUnit.conversionFactor === found.packSize && found.packCost > 0
        ? found.packCost
        : round2(found.unitCost * (defUnit?.conversionFactor || 1));
    setPackCostInput(String(defCost));
    setQtyPacks('1');
  };

  const handleBarcodeDetected = (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    const found = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === clean.toLowerCase()) ||
        (p.sku && p.sku.toLowerCase() === clean.toLowerCase())
    );
    if (!found) {
      setNotFoundBarcode(clean);
      return;
    }
    selectProductForReceive(found);
    setBanner(`Found "${found.name}" — enter Qty and tap Add.`);
    setTimeout(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    }, 80);
  };

  const handleAddLine = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    appendProductLine(
      prod,
      Number(qtyPacks) || 1,
      packCostInput ? Number(packCostInput) : undefined,
      selectedUnitId
    );
    setSelectedProdId('');
    setSelectedUnitId('');
    setQtyPacks('1');
    setPackCostInput('');
    setFormError(null);
  };

  const updateLinePacks = (idx: number, rawPacks: string) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const prod = productMap.get(l.productId);
        const unitLabel = l.unitName || 'Packs';
        const allowsDec = isDecimalUom(unitLabel);
        if (
          rawPacks === '' ||
          (allowsDec && (rawPacks.endsWith('.') || rawPacks === '0'))
        ) {
          return { ...l, qtyInput: rawPacks };
        }
        const raw = Number(rawPacks);
        if (!Number.isFinite(raw) || raw <= 0) {
          return { ...l, qtyInput: rawPacks };
        }
        const displayQty = allowsDec
          ? Math.max(0.01, Math.round(raw * 1000) / 1000)
          : Math.max(1, Math.round(raw));
        const factor = Math.max(0.001, Number(l.conversionFactor || l.packSize) || 1);
        return {
          ...l,
          qtyInput: allowsDec ? rawPacks : String(displayQty),
          qtyPacks: displayQty,
          displayQty,
          qtyUnits: roundQtyForUom(displayQty * factor, prod?.baseUnit),
          lineTotalUsd: round2(displayQty * l.packCost),
        };
      })
    );
  };

  const updateLinePackCost = (idx: number, rawPackCost: string) => {
    const packCost = Math.max(0, Number(rawPackCost) || 0);
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const factor = Math.max(0.001, Number(l.conversionFactor || l.packSize) || 1);
        const unitCost = round4(packCost / factor);
        const currentMarkup = Number(l.markupInput);
        const nextSelling = Number.isFinite(currentMarkup)
          ? computeSellingFromMarkup(unitCost, currentMarkup)
          : round2(l.sellingPrice || 0);
        const displayQty = l.displayQty ?? l.qtyPacks;
        return {
          ...l,
          packCost: round2(packCost),
          unitCost,
          lineTotalUsd: round2(displayQty * packCost),
          sellingPrice: nextSelling,
          sellingInput: nextSelling.toFixed(2),
        };
      })
    );
  };

  const updateLineMarkup = (idx: number, rawMarkup: string) => {
    setFormError(null);
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const parsed = Number(rawMarkup);
        if (rawMarkup === '' || rawMarkup === '-' || !Number.isFinite(parsed)) {
          return { ...l, markupInput: rawMarkup };
        }
        const nextSelling = computeSellingFromMarkup(l.unitCost, parsed);
        return {
          ...l,
          markupInput: rawMarkup,
          markupPct: round2(parsed),
          sellingPrice: nextSelling,
          sellingInput: nextSelling.toFixed(2),
        };
      })
    );
  };

  const updateLineSelling = (idx: number, rawSelling: string) => {
    setFormError(null);
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const parsed = Number(rawSelling);
        if (rawSelling === '' || rawSelling === '-' || !Number.isFinite(parsed)) {
          return { ...l, sellingInput: rawSelling };
        }
        const safeSell = round2(parsed);
        const nextMarkup = computeMarkupPct(l.unitCost, safeSell);
        return {
          ...l,
          sellingInput: rawSelling,
          sellingPrice: safeSell,
          markupPct: nextMarkup,
          markupInput: nextMarkup.toFixed(1),
        };
      })
    );
  };

  const hasNegativeGpLine = useMemo(
    () => lines.some((l) => isLineNegativeProfit(l.unitCost, Number(l.sellingPrice) || 0)),
    [lines]
  );

  const totalCostUsd = round2(lines.reduce((s, l) => s + l.lineTotalUsd, 0));
  const totalSellingUsd = round2(
    lines.reduce((s, l) => s + l.qtyUnits * (Number(l.sellingPrice) || 0), 0)
  );
  const { grossProfitPct: grvGrossProfitPct } = computeGrossProfitStats(
    totalCostUsd,
    totalSellingUsd
  );

  const selectedProduct = products.find((p) => p.id === selectedProdId) || null;
  const selectedProdUnits = useMemo(
    () => (selectedProduct ? getOrderGrvUnitOptions(selectedProduct) : []),
    [selectedProduct]
  );
  const activeGrvUnit = useMemo(() => {
    if (!selectedProduct || selectedProdUnits.length === 0) return null;
    return (
      selectedProdUnits.find((u) => u.id === selectedUnitId) ||
      selectedProdUnits.find((u) => u.unitName === 'Packs') ||
      selectedProdUnits[0]
    );
  }, [selectedProduct, selectedProdUnits, selectedUnitId]);

  const previewFactor = activeGrvUnit?.conversionFactor || selectedProduct?.packSize || 1;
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

  const handleSubmitGrv = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);
    if (!invoiceNumber.trim()) {
      setFormError('Invoice Number required to post GRV');
      return;
    }
    if (lines.length === 0) {
      setFormError('Add at least one received product line.');
      return;
    }
    if (hasNegativeGpLine) {
      setFormError('Gross Profit is Negative on one or more lines. Adjust Markup % or Selling Price before finalising.');
      return;
    }

    const cleanLines: GrnLine[] = lines.map(
      ({ qtyInput: _q, markupInput: _m, sellingInput: _s, ...rest }) => ({
        ...rest,
        sellingPrice: round2(Number(rest.sellingPrice) || 0),
        markupPct: computeMarkupPct(rest.unitCost, round2(Number(rest.sellingPrice) || 0)),
      })
    );

    const supp = suppliers.find((s) => s.id === supplierId);
    try {
      const grn = createGrn({
        poId: selectedPoId,
        invoiceNumber: invoiceNumber.trim(),
        supplierId: supp?.id || '',
        supplierName: supp?.name || 'Direct Supplier',
        paymentType,
        paymentReference: paymentReference.trim(),
        paidUsd:
          paymentType === 'CASH'
            ? totalCostUsd
            : paymentType === 'CREDIT'
            ? 0
            : Number(paidInput) || 0,
        items: cleanLines,
      });
      const totalUnitsAdded = cleanLines.reduce((s, l) => s + l.qtyUnits, 0);
      setLines([]);
      setSelectedPoId('');
      setInvoiceNumber('');
      setPaidInput('');
      setPaymentReference('');
      setBanner(
        `Posted ${grn.grnNumber}. Added ${totalUnitsAdded} units to stock & updated product selling prices.`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to finalise GRV.');
    }
  };

  const detailMetrics = useMemo(() => {
    if (!detailGrn) return null;
    let totalCost = 0;
    let totalSell = 0;
    const rows = detailGrn.items.map((l) => {
      const selling = l.sellingPrice ?? productMap.get(l.productId)?.sellingPrice ?? 0;
      const markupPct =
        l.markupPct !== undefined ? l.markupPct : computeMarkupPct(l.unitCost, selling);
      const gpPct = computeGrossProfitStats(l.unitCost, selling).grossProfitPct;
      totalCost = round2(totalCost + l.lineTotalUsd);
      totalSell = round2(totalSell + l.qtyUnits * selling);
      return { ...l, selling, markupPct, gpPct };
    });
    const totalGpPct = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;
    return { rows, totalCost, totalSell, totalGpPct };
  }, [detailGrn, productMap]);

  return (
    <>
      <div
        className={`${
          detailGrn ? 'print:hidden ' : ''
        }flex flex-col h-screen max-h-full print:h-auto print:overflow-visible`}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 pb-2">
          <div>
            <h1 className="text-[18px] font-bold text-white">Receive Stock (GRV)</h1>
            <p className="text-[12px] text-neutral-400">
              Scan barcode or select products, adjust Markup % &amp; Selling Price, and post stock
            </p>
          </div>
          <HelpManualButton sectionId="stock-grv" />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5 pb-3">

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

        <form
          onSubmit={handleSubmitGrv}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Load From Purchase Order (Optional)
              </label>
              <select
                value={selectedPoId}
                onChange={(e) => handleLoadPo(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="">Direct Delivery (No PO)</option>
                {openPos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} · {po.supplierName} ({po.status === 'PARTIAL' ? 'Partial' : formatUsd(po.totalCostUsd)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Supplier
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="">Direct / Cash Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Add Received Item */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-neutral-300">Received Items</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsScannerOpen(true)}
                  className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-100 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Barcode className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Scan Barcode</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenNewProduct('')}
                  className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Product</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-4">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Product
                </label>
                <select
                  value={selectedProdId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const found = products.find((p) => p.id === pid);
                    if (found) {
                      selectProductForReceive(found);
                    } else {
                      setSelectedProdId('');
                      setSelectedUnitId('');
                      setPackCostInput('');
                    }
                  }}
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
                >
                  <option value="">Select product received...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && selectedProdUnits.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                    Unit
                  </label>
                  <select
                    value={activeGrvUnit?.id || ''}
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
                    className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2 text-[12px] text-white"
                  >
                    {selectedProdUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitName} ({u.conversionFactor}x)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Qty Received ({normalizeUomDisplay(activeGrvUnit?.unitName || selectedProduct?.baseUnit)})
                </label>
                <input
                  ref={qtyInputRef}
                  type="number"
                  step={activeGrvUnit && isDecimalUom(activeGrvUnit.unitName) ? '0.01' : '1'}
                  min={activeGrvUnit && isDecimalUom(activeGrvUnit.unitName) ? '0.01' : '1'}
                  value={qtyPacks}
                  onChange={(e) => setQtyPacks(e.target.value)}
                  placeholder="Qty"
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Cost / {normalizeUomDisplay(activeGrvUnit?.unitName)} ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={packCostInput}
                  onChange={(e) => setPackCostInput(e.target.value)}
                  placeholder="Cost $"
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
                />
              </div>

              <button
                type="button"
                disabled={!selectedProduct}
                onClick={handleAddLine}
                className="sm:col-span-2 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white rounded-xl text-[12px] font-bold cursor-pointer"
              >
                Add Line
              </button>
            </div>

            {selectedProduct && previewGp && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-neutral-800 text-[11px] font-mono">
                <span className="text-neutral-400">
                  Cost / {normalizeUomDisplay(selectedProduct.baseUnit)}:{' '}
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
                  {formatUsd(previewGp.grossProfitDollar)}/{normalizeUomDisplay(selectedProduct.baseUnit)})
                </span>
              </div>
            )}
          </div>

          {/* GRV Line Items Table/Grid with Cost Price | Markup % | New Selling Price | Gross Profit % */}
          {lines.length > 0 && (
            <div className="space-y-2">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-3 text-[11px] font-bold text-neutral-400">
                <div className="col-span-3">Product / Qty</div>
                <div className="col-span-2">Pack Cost</div>
                <div className="col-span-2">Cost Price (Unit)</div>
                <div className="col-span-2">Markup %</div>
                <div className="col-span-2">New Selling Price</div>
                <div className="col-span-1 text-right">GP %</div>
              </div>

              {lines.map((l, idx) => {
                const sellingVal = Number(l.sellingPrice) || 0;
                const { grossProfitPct } = computeGrossProfitStats(l.unitCost, sellingVal);
                const isNeg = isLineNegativeProfit(l.unitCost, sellingVal);
                return (
                  <div
                    key={`${l.productId}-${idx}`}
                    className={`rounded-xl p-2.5 border space-y-2 text-[12px] ${
                      isNeg
                        ? 'bg-rose-950/45 border-rose-500'
                        : 'bg-neutral-950 border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{l.productName}</div>
                        <div className="text-neutral-400 font-mono text-[11px]">
                          {l.displayQty ?? l.qtyPacks} {normalizeUomDisplay(l.unitName || 'Packs')} (+{l.qtyUnits}{' '}
                          {normalizeUomDisplay(productMap.get(l.productId)?.baseUnit)}) · Line Total:{' '}
                          <span className="text-emerald-400 font-bold">
                            {formatUsd(l.lineTotalUsd)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isNeg && (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-extrabold">
                            Gross Profit is Negative
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-rose-400 cursor-pointer p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end font-mono text-[11px]">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Qty ({normalizeUomDisplay(l.unitName || 'Packs')})
                        </label>
                        <input
                          type="number"
                          step={isDecimalUom(l.unitName || 'Packs') ? '0.01' : '1'}
                          min={isDecimalUom(l.unitName || 'Packs') ? '0.01' : '1'}
                          value={l.qtyInput}
                          onChange={(e) => updateLinePacks(idx, e.target.value)}
                          onBlur={() => {
                            const parsed = Number(l.qtyInput);
                            if (!Number.isFinite(parsed) || parsed <= 0) {
                              setLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, qtyInput: String(row.displayQty ?? row.qtyPacks) }
                                    : row
                                )
                              );
                            }
                          }}
                          className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Cost / {normalizeUomDisplay(l.unitName || 'Packs')} ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={l.packCost}
                          onChange={(e) => updateLinePackCost(idx, e.target.value)}
                          className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Cost Price
                        </label>
                        <div className="min-h-[34px] flex items-center px-2 rounded-lg bg-neutral-900/70 border border-neutral-800 text-neutral-200 font-bold">
                          {formatUsd(l.unitCost)}
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-300 font-semibold block mb-0.5">
                          Markup %
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={l.markupInput}
                          onChange={(e) => updateLineMarkup(idx, e.target.value)}
                          className={`w-full min-h-[34px] bg-neutral-900 border rounded-lg px-2 text-white ${
                            isNeg ? 'border-rose-500' : 'border-neutral-700'
                          }`}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-300 font-semibold block mb-0.5">
                          New Selling Price
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={l.sellingInput}
                          onChange={(e) => updateLineSelling(idx, e.target.value)}
                          className={`w-full min-h-[34px] bg-neutral-900 border rounded-lg px-2 text-white ${
                            isNeg ? 'border-rose-500' : 'border-neutral-700'
                          }`}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Gross Profit %
                        </label>
                        <div
                          className={`min-h-[34px] flex items-center justify-end px-2 rounded-lg border font-extrabold ${
                            isNeg
                              ? 'bg-rose-950 border-rose-500 text-rose-300'
                              : grossProfitPct > 0
                              ? 'bg-emerald-950/50 border-emerald-800 text-emerald-400'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                          }`}
                        >
                          {grossProfitPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hasNegativeGpLine && (
            <div className="bg-rose-950/70 border border-rose-500 text-rose-200 rounded-xl px-3 py-2 text-[12px] font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Gross Profit is Negative on highlighted line(s). Increase Markup % or New Selling
                Price to finalise this GRV.
              </span>
            </div>
          )}

          {/* Payment Terms + Invoice / Ref */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[12px]">
            <div>
              <label className="text-neutral-300 font-semibold block mb-1">Payment</label>
              <select
                value={paymentType}
                onChange={(e) =>
                  setPaymentType(e.target.value as 'CASH' | 'CREDIT' | 'PARTIAL')
                }
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="CASH">Paid Full (Cash/Bank)</option>
                <option value="CREDIT">On Supplier Credit</option>
                <option value="PARTIAL">Partial Payment</option>
              </select>
            </div>

            {paymentType === 'PARTIAL' && (
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">
                  Paid Now (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>
            )}

            <div>
              <label className="text-neutral-300 font-semibold block mb-1">
                Invoice Number <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => {
                  setInvoiceNumber(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Required supplier Invoice #"
                className={`w-full min-h-[38px] bg-neutral-950 border rounded-xl px-2.5 text-white font-mono ${
                  formError && !invoiceNumber.trim() ? 'border-rose-500' : 'border-neutral-700'
                }`}
              />
            </div>

            <div>
              <label className="text-neutral-300 font-semibold block mb-1">
                Reference #
              </label>
              <input
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Optional reference"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
          </div>

        </form>

        {/* Live Search Panel */}
        <SearchPanel
          title="Search Received Vouchers (GRVs)"
          filters={draftFilters}
          onChange={(next) => {
            setDraftFilters(next);
            setPage(1);
          }}
          onClear={() => {
            setDraftFilters(EMPTY_SEARCH_FILTERS);
            setPage(1);
          }}
          statusOptions={[
            { value: 'CASH', label: 'Paid Full (Cash/Bank)' },
            { value: 'CREDIT', label: 'Supplier Credit' },
            { value: 'PARTIAL', label: 'Partial Payment' },
          ]}
          departmentOptions={departmentOptions}
          partyLabel="Supplier"
          partyOptions={suppliers.map((s) => ({ value: s.id, label: s.name }))}
          searchPlaceholder="Search GRV #, Supplier, Product..."
        />

        {/* Live GRV Results */}
        <div className="space-y-2">
          <PaginationBar
            totalResults={filteredGrns.length}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />

          {pagedGrns.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
              {grns.length === 0
                ? 'No GRVs recorded yet.'
                : 'No GRVs match your search filters.'}
            </div>
          ) : (
            pagedGrns.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setDetailGrn(g)}
                className="w-full text-left bg-neutral-900 hover:bg-neutral-800/80 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2 text-[12px] cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-white">
                    {g.grnNumber} · {g.supplierName}
                  </div>
                  <div className="text-neutral-400 text-[11px]">
                    {g.invoiceNumber ? `Inv: ${g.invoiceNumber} · ` : ''}
                    {g.paymentReference ? `Ref: ${g.paymentReference} · ` : ''}
                    {g.items.length} products · {g.paymentType} ·{' '}
                    {new Date(g.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="font-bold text-emerald-400">{formatUsd(g.totalCostUsd)}</div>
                  {g.creditBalanceUsd > 0 && (
                    <div className="text-amber-400 text-[11px]">
                      Owed: {formatUsd(g.creditBalanceUsd)}
                    </div>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
        </div>

        <FixedTotalsBar
          errorMessage={
            formError ||
            (hasNegativeGpLine
              ? 'Gross Profit is Negative on highlighted line(s). Adjust price before posting.'
              : null)
          }
          metrics={[
            {
              label: 'Total Cost',
              value: formatUsd(totalCostUsd),
              tone: 'total',
            },
            {
              label: 'Total Gross Profit %',
              value: `${grvGrossProfitPct.toFixed(1)}%`,
              tone:
                lines.length === 0
                  ? 'default'
                  : grvGrossProfitPct > 0
                  ? 'positive'
                  : grvGrossProfitPct < 0
                  ? 'negative'
                  : 'default',
            },
          ]}
          actionLabel={lines.length === 0 ? 'Add 1 product' : 'POST'}
          actionDisabled={lines.length === 0 || hasNegativeGpLine}
          actionIcon={<PackageCheck className="w-4 h-4" />}
          onAction={() => handleSubmitGrv()}
        />
      </div>

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        title="Scan Barcode to Receive Stock"
        onClose={() => setIsScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      {notFoundBarcode && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setNotFoundBarcode(null)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15px] font-bold text-white">Barcode Not Found</h3>
            <p className="text-neutral-300 text-[12px]">
              No product matched barcode <strong className="font-mono">{notFoundBarcode}</strong>. Add as a new product?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setNotFoundBarcode(null)}
                className="flex-1 min-h-[38px] bg-neutral-800 text-neutral-200 rounded-xl font-semibold cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => {
                  const code = notFoundBarcode;
                  setNotFoundBarcode(null);
                  handleOpenNewProduct(code);
                }}
                className="flex-1 min-h-[38px] bg-emerald-600 text-white rounded-xl font-bold cursor-pointer"
              >
                Yes, Add Product
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductModal
        isOpen={isNewProdOpen}
        initialBarcode={newProdInitialBarcode}
        defaultSupplierId={supplierId}
        onClose={() => {
          setIsNewProdOpen(false);
          setNewProdInitialBarcode('');
        }}
        onSave={(data) => {
          const created = addProduct(data);
          appendProductLine(created, 1, created.packCost);
          setBanner(`Created "${created.name}" and added 1 pack to current GRV.`);
        }}
      />

      {/* GRV DETAIL MODAL (Print / Save as PDF / Save as Excel) */}
      {detailGrn && detailMetrics && (
        <div
          className="fixed inset-0 z-50 bg-black/85 print:static print:bg-white flex items-center justify-center p-3 print:p-0 overflow-y-auto"
          onClick={() => setDetailGrn(null)}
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
                  Goods Received Voucher {detailGrn.grnNumber}
                </h2>
                <div className="text-neutral-400 print:text-black text-[11px] mt-0.5">
                  Supplier:{' '}
                  <strong className="text-white print:text-black">{detailGrn.supplierName}</strong>{' '}
                  · Payment:{' '}
                  <strong className="text-white print:text-black">{detailGrn.paymentType}</strong>
                </div>
                <div className="text-neutral-400 print:text-black font-mono text-[11px] mt-0.5">
                  Invoice #: {detailGrn.invoiceNumber || '-'} · Ref #:{' '}
                  {detailGrn.paymentReference || '-'} ·{' '}
                  {new Date(detailGrn.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailGrn(null)}
                className="print:hidden p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ReportExportBar
              onExportPdf={() => downloadGrnPdf(detailGrn, shopProfile, products)}
              onExportExcel={() =>
                downloadGrnToExcel(detailGrn, shopProfile.shopName || 'Muso Pos', products)
              }
              getThermalPrintData={() => ({
                title: `GRV ${detailGrn.grnNumber}`,
                subtitle: `Supplier: ${detailGrn.supplierName}`,
                shopName: shopProfile.shopName || 'Muso Pos',
                shopAddress: shopProfile.address,
                shopPhone: shopProfile.phone,
                lines: [
                  { left: 'Date', right: new Date(detailGrn.createdAt).toLocaleDateString() },
                  { left: 'Payment', right: detailGrn.paymentType },
                  ...(detailGrn.invoiceNumber
                    ? [{ left: 'Invoice #', right: detailGrn.invoiceNumber }]
                    : []),
                  { separator: true, left: '' },
                  ...detailMetrics.rows.map((r) => ({
                    left: `${r.productName} (${r.displayQty ?? r.qtyPacks} ${r.unitName || 'Packs'})`,
                    right: formatUsd(r.lineTotalUsd),
                  })),
                  { separator: true, left: '' },
                  { left: 'GRV TOTAL COST', right: formatUsd(detailMetrics.totalCost), bold: true },
                ],
              })}
            />

            <div className="overflow-x-auto border border-neutral-800 print:border-black rounded-xl">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
                  <tr>
                    <th className="py-2 px-2.5">Product</th>
                    <th className="py-2 px-2.5 text-right">Qty</th>
                    <th className="py-2 px-2.5 text-right">Cost Price</th>
                    <th className="py-2 px-2.5 text-right">Markup %</th>
                    <th className="py-2 px-2.5 text-right">New Selling</th>
                    <th className="py-2 px-2.5 text-right">GP %</th>
                    <th className="py-2 px-2.5 text-right">Total Cost</th>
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
                      <td className="py-2 px-2.5 text-right">{r.markupPct.toFixed(1)}%</td>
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
                        {formatUsd(r.lineTotalUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-neutral-950 print:bg-neutral-100 border border-neutral-800 print:border-black rounded-xl p-3 font-mono">
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  GRV Total (Cost)
                </div>
                <div className="text-[15px] font-extrabold text-emerald-400 print:text-black">
                  {formatUsd(detailMetrics.totalCost)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Paid / Credit Owed
                </div>
                <div className="text-[13px] font-bold text-white print:text-black">
                  {formatUsd(detailGrn.paidUsd)} /{' '}
                  <span className="text-amber-400 print:text-black">
                    {formatUsd(detailGrn.creditBalanceUsd)}
                  </span>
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
          </div>
        </div>
      )}
    </>
  );
};
