import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Link2,
  Search,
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
  normalizeUomDisplay,
  round2,
  round4,
  roundQtyForUom,
} from '../../utils/packUtils';
import {
  computeLineDiscount,
  computeTotalDiscount,
  DiscountType,
  formatDiscountTag,
} from '../../utils/discountUtils';
import {
  getLinkedProductsForSupplier,
  getSupplierLinkForProduct,
  isProductLinkedToSupplier,
} from '../../utils/productSuppliers';
import { downloadOrderPdf, getPoStatusLabel } from '../../utils/pdfExport';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';
import { FixedTotalsBar } from '../common/FixedTotalsBar';
import { LinkProductToSupplierModal } from '../common/LinkProductToSupplierModal';
import { PaginationBar } from '../common/SearchPanel';
import { SearchableSupplierSelect } from '../common/SearchableSupplierSelect';
import { SearchableProductSelect } from '../common/SearchableProductSelect';
import { ProductModal } from '../inventory/ProductModal';
import { ReportExportBar } from '../reports/ReportExportBar';

const PAGE_SIZE = 10;

interface EditableOrderLine extends PurchaseOrderLine {
  qtyInput: string;
  costInput: string;
  sellingInput: string;
  discountType: DiscountType;
  discountInput: string;
}

const PO_LAST_DISC_KEY = 'muso_po_last_discount_type';

function readRememberedOrderDiscountType(): DiscountType {
  try {
    return sessionStorage.getItem(PO_LAST_DISC_KEY) === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  } catch {
    return 'PERCENT';
  }
}

type PoStatusChip = 'ALL' | 'DRAFT' | 'SENT' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

const PO_STATUS_CHIPS: { value: PoStatusChip; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SENT', label: 'Sent' },
  { value: 'PARTIAL', label: 'Partially Received' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export const PurchaseOrdersView: React.FC = () => {
  const {
    products,
    suppliers,
    grns,
    supplierTransactions,
    purchaseOrders,
    shopProfile,
    addProduct,
    linkProductToSupplier,
    setProductSupplierLinks,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [supplierId, setSupplierId] = useState('');
  const [supplierDocRef, setSupplierDocRef] = useState('');
  const [orderStatus, setOrderStatus] = useState<'DRAFT' | 'SENT'>('DRAFT');
  const [notes, setNotes] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [qtyPacks, setQtyPacks] = useState('1');
  const [packCostInput, setPackCostInput] = useState('');
  const [sellingPriceInput, setSellingPriceInput] = useState('');
  const [lines, setLines] = useState<EditableOrderLine[]>([]);
  const [isNewProdOpen, setIsNewProdOpen] = useState(false);
  const [newProdInitialBarcode, setNewProdInitialBarcode] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [limitUpgradePrompt, setLimitUpgradePrompt] = useState<string | null>(null);
  const [pendingSupplierChangeId, setPendingSupplierChangeId] = useState<string | null>(null);
  const [linkProductsModalOpen, setLinkProductsModalOpen] = useState(false);
  const [lastDiscountType, setLastDiscountType] = useState<DiscountType>(
    readRememberedOrderDiscountType
  );
  const [orderDiscountType, setOrderDiscountType] = useState<DiscountType>(
    readRememberedOrderDiscountType
  );
  const [orderDiscountInput, setOrderDiscountInput] = useState('');

  const updatePreferredDiscountType = (next: DiscountType) => {
    setLastDiscountType(next);
    try {
      sessionStorage.setItem(PO_LAST_DISC_KEY, next);
    } catch {
      // ignore
    }
  };

  // Live filter: Search + Status chips only (no Department filter)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PoStatusChip>('ALL');
  const [page, setPage] = useState(1);

  // Detail modal for Print / PDF / Excel
  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const selectedSupplier = useMemo(
    () => (supplierId ? suppliers.find((s) => s.id === supplierId) || null : null),
    [suppliers, supplierId]
  );

  const supplierLinkedProducts = useMemo(
    () => (supplierId ? getLinkedProductsForSupplier(products, supplierId) : []),
    [products, supplierId]
  );

  const pendingSupplierChange = useMemo(
    () =>
      pendingSupplierChangeId !== null
        ? suppliers.find((s) => s.id === pendingSupplierChangeId) || null
        : null,
    [pendingSupplierChangeId, suppliers]
  );

  const getDefaultSupplierCost = (
    prod: Product,
    unitFactor: number,
    activeSupplierId: string
  ): number => {
    const supLink = activeSupplierId
      ? getSupplierLinkForProduct(prod, activeSupplierId)
      : undefined;
    if (
      supLink?.costPrice !== undefined &&
      Number.isFinite(supLink.costPrice) &&
      supLink.costPrice >= 0
    ) {
      return round2(supLink.costPrice);
    }
    return unitFactor === prod.packSize && prod.packCost > 0
      ? prod.packCost
      : round2(prod.unitCost * unitFactor);
  };

  const handleRequestSupplierChange = (nextSupplierId: string) => {
    if (nextSupplierId === supplierId) return;
    if (lines.length > 0) {
      const hasUnlinked = lines.some((l) => {
        const prod = productMap.get(l.productId);
        return !prod || !isProductLinkedToSupplier(prod, nextSupplierId);
      });
      if (hasUnlinked) {
        setPendingSupplierChangeId(nextSupplierId);
        return;
      }
    }
    setSupplierId(nextSupplierId);
    setSelectedProdId('');
    setSelectedUnitId('');
    setPackCostInput('');
    setSellingPriceInput('');
    setFormError(null);
  };

  const handleConfirmSupplierChange = () => {
    if (pendingSupplierChangeId === null) return;
    const nextId = pendingSupplierChangeId;
    setLines((prev) =>
      prev.filter((l) => {
        const prod = productMap.get(l.productId);
        return prod ? isProductLinkedToSupplier(prod, nextId) : false;
      })
    );
    setSupplierId(nextId);
    setSelectedProdId('');
    setSelectedUnitId('');
    setPackCostInput('');
    setSellingPriceInput('');
    setPendingSupplierChangeId(null);
    setFormError(null);
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (statusFilter !== 'ALL') {
        const normalizedStatus =
          po.status === 'ORDERED' || po.status === 'PENDING' ? 'SENT' : po.status;
        if (normalizedStatus !== statusFilter) return false;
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
  }, [searchQuery, statusFilter, purchaseOrders]);

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, page]);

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

  const addProductLine = (
    prod: Product,
    qtyInUnit: number,
    customUnitCost?: number,
    unitIdOverride?: string,
    customSellingPrice?: number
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
    const defaultCostForUnit = getDefaultSupplierCost(prod, factor, supplierId);
    const unitOrderCost = round2(
      customUnitCost !== undefined && customUnitCost >= 0 ? customUnitCost : defaultCostForUnit
    );
    const baseUnitCost = round4(unitOrderCost / factor);
    const resolvedSellingPrice = round2(
      customSellingPrice !== undefined && Number.isFinite(customSellingPrice) && customSellingPrice >= 0
        ? customSellingPrice
        : Number(prod.sellingPrice) || 0
    );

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
        sellingPrice: resolvedSellingPrice,
        receivedUnits: 0,
        qtyInput: String(safeDisplayQty),
        costInput: String(unitOrderCost),
        sellingInput: String(resolvedSellingPrice),
        discountType: lastDiscountType,
        discountInput: '',
      },
    ]);
  };

  const handleAddSelected = () => {
    if (!supplierId) {
      setFormError('Select a Supplier first before adding products.');
      return;
    }
    const prod = supplierLinkedProducts.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const customCost = packCostInput !== '' ? Number(packCostInput) : undefined;
    const customSelling = sellingPriceInput !== '' ? Number(sellingPriceInput) : undefined;
    addProductLine(prod, Number(qtyPacks) || 1, customCost, selectedUnitId, customSelling);
    setSelectedProdId('');
    setSelectedUnitId('');
    setQtyPacks('1');
    setPackCostInput('');
    setSellingPriceInput('');
  };

  const handleBarcodeDetected = (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    if (!supplierId) {
      setFormError('Select a Supplier first before scanning products.');
      return;
    }
    const found = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === clean.toLowerCase()) ||
        (p.sku && p.sku.toLowerCase() === clean.toLowerCase())
    );
    if (!found) {
      setNotFoundBarcode(clean);
      return;
    }
    if (!isProductLinkedToSupplier(found, supplierId)) {
      setFormError(
        `"${found.name}" is not linked to ${selectedSupplier?.name || 'the selected supplier'}.`
      );
      return;
    }
    const opts = getOrderGrvUnitOptions(found);
    const defUnit = opts.find((u) => u.unitName === 'Packs') || opts[0];
    const defCost = getDefaultSupplierCost(
      found,
      defUnit?.conversionFactor || 1,
      supplierId
    );
    addProductLine(found, 1, defCost, defUnit?.id, found.sellingPrice);
    setBanner(`Scanned & added "${found.name}" to order.`);
  };

  const updateLineQty = (idx: number, rawQty: string) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const prod = productMap.get(l.productId);
        const unitLabel = l.unitName || 'Packs';
        const allowsDec = isDecimalUom(unitLabel);
        if (
          rawQty === '' ||
          (allowsDec && (rawQty.endsWith('.') || rawQty === '0'))
        ) {
          return { ...l, qtyInput: rawQty };
        }
        const parsed = Number(rawQty);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return { ...l, qtyInput: rawQty };
        }
        const displayQty = allowsDec
          ? Math.max(0.01, Math.round(parsed * 1000) / 1000)
          : Math.max(1, Math.round(parsed));
        const factor = Math.max(0.001, Number(l.conversionFactor || l.packSize) || 1);
        return {
          ...l,
          qtyInput: allowsDec ? rawQty : String(displayQty),
          qtyPacks: displayQty,
          displayQty,
          qtyUnits: roundQtyForUom(displayQty * factor, prod?.baseUnit),
        };
      })
    );
  };

  const updateLineCost = (idx: number, rawCost: string) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (rawCost === '') {
          return { ...l, costInput: '' };
        }
        const parsed = Number(rawCost);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ...l, costInput: rawCost };
        }
        const nextPackCost = round2(parsed);
        const factor = Math.max(0.001, Number(l.conversionFactor || l.packSize) || 1);
        return {
          ...l,
          costInput: rawCost,
          packCost: nextPackCost,
          unitCost: round4(nextPackCost / factor),
        };
      })
    );
  };

  const updateLineSellingPrice = (idx: number, rawSelling: string) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (rawSelling === '') {
          return { ...l, sellingInput: '' };
        }
        const parsed = Number(rawSelling);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ...l, sellingInput: rawSelling };
        }
        return {
          ...l,
          sellingInput: rawSelling,
          sellingPrice: round2(parsed),
        };
      })
    );
  };

  const computedLines = useMemo(
    () =>
      lines.map((l) => {
        const grossTotal = round2(l.qtyPacks * l.packCost);
        const rawVal = l.discountInput.trim() === '' ? 0 : Number(l.discountInput);
        const discountResult = computeLineDiscount(grossTotal, l.discountType, rawVal);
        const netLineTotal = discountResult.netTotal;
        const effectiveUnitCost =
          l.qtyUnits > 0 ? round4(netLineTotal / l.qtyUnits) : l.unitCost;
        return {
          ...l,
          grossTotal,
          rawDiscountValue: rawVal,
          discountResult,
          lineDiscountUsd: discountResult.discountUsd,
          netLineTotal,
          effectiveUnitCost,
        };
      }),
    [lines]
  );

  const subtotalAfterLineDiscounts = round2(
    computedLines.reduce((s, l) => s + l.netLineTotal, 0)
  );
  const rawOrderDiscountVal =
    orderDiscountInput.trim() === '' ? 0 : Number(orderDiscountInput);
  const orderDiscountResult = computeTotalDiscount(
    subtotalAfterLineDiscounts,
    orderDiscountType,
    rawOrderDiscountVal
  );
  const orderDiscountUsd = orderDiscountResult.discountUsd;
  const orderVatUsd = 0;
  const draftTotal = round2(orderDiscountResult.netTotal + orderVatUsd);

  const lineDiscountValidationError =
    computedLines.find((r) => !r.discountResult.valid)?.discountResult.error || null;
  const orderDiscountValidationError = !orderDiscountResult.valid
    ? orderDiscountResult.error || 'Invalid order discount.'
    : null;
  const discountValidationError =
    lineDiscountValidationError || orderDiscountValidationError || null;

  const orderDiscountDisplayValue = useMemo(() => {
    if (orderDiscountUsd <= 0) return formatUsd(0);
    if (orderDiscountType === 'PERCENT' && rawOrderDiscountVal > 0) {
      return `${formatDiscountTag('PERCENT', rawOrderDiscountVal, orderDiscountUsd)} (-${formatUsd(
        orderDiscountUsd
      )})`;
    }
    return `-${formatUsd(orderDiscountUsd)}`;
  }, [orderDiscountUsd, orderDiscountType, rawOrderDiscountVal]);

  const handleSubmitPo = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);
    if (!supplierId) {
      setFormError('Select a Supplier first to create a Purchase Order.');
      return;
    }
    if (lines.length === 0) {
      setFormError('Add 1 product to save');
      return;
    }
    if (discountValidationError) {
      setFormError(discountValidationError);
      return;
    }
    const cleanItems: PurchaseOrderLine[] = computedLines.map((row) => {
      const {
        qtyInput: _q,
        costInput: _c,
        sellingInput: _s,
        discountType: rowDiscType,
        discountInput: _di,
        grossTotal: _gt,
        rawDiscountValue,
        discountResult: _dr,
        lineDiscountUsd: _ld,
        netLineTotal,
        effectiveUnitCost: _euc,
        ...rest
      } = row;
      return {
        ...rest,
        ...(row.lineDiscountUsd > 0
          ? {
              discountType: rowDiscType,
              discountValue: round2(rawDiscountValue),
              lineDiscountUsd: row.lineDiscountUsd,
            }
          : {}),
        netLineTotalUsd: netLineTotal,
      };
    });
    const supp = suppliers.find((s) => s.id === supplierId);
    const docRef = supplierDocRef.trim();
    try {
      const po = createPurchaseOrder({
        invoiceNumber: docRef,
        referenceNumber: docRef,
        status: orderStatus,
        supplierId: supp?.id || '',
        supplierName: supp?.name || 'General Supplier',
        items: cleanItems,
        subtotalUsd: subtotalAfterLineDiscounts,
        discountType: orderDiscountUsd > 0 ? orderDiscountType : undefined,
        discountValue: orderDiscountUsd > 0 ? round2(rawOrderDiscountVal) : undefined,
        discountUsd: orderDiscountUsd,
        vatUsd: orderVatUsd,
        totalCostUsd: draftTotal,
        notes,
      });
      setLines([]);
      setNotes('');
      setSupplierDocRef('');
      setSupplierId('');
      setOrderStatus('DRAFT');
      setOrderDiscountInput('');
      setBanner(`Created ${po.poNumber} (${formatUsd(po.totalCostUsd)}).`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save Purchase Order.');
    }
  };

  const draftSellingTotal = round2(
    computedLines.reduce((s, l) => {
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
  const previewSellingPrice =
    selectedProduct && sellingPriceInput !== ''
      ? Math.max(0, Number(sellingPriceInput) || 0)
      : selectedProduct
      ? round2(selectedProduct.sellingPrice)
      : 0;
  const previewGp = selectedProduct
    ? computeGrossProfitStats(previewUnitCost, previewSellingPrice)
    : null;

  const getStatusBadgeClass = (status: PurchaseOrder['status']) => {
    switch (status) {
      case 'RECEIVED':
        return 'bg-emerald-950 text-emerald-400 border border-emerald-700/60';
      case 'PARTIAL':
        return 'bg-sky-950 text-sky-300 border border-sky-700/60';
      case 'SENT':
        return 'bg-indigo-950 text-indigo-300 border border-indigo-700/60';
      case 'CANCELLED':
        return 'bg-rose-950 text-rose-300 border border-rose-700/60';
      case 'DRAFT':
        return 'bg-neutral-800 text-neutral-300 border border-neutral-700';
      default:
        return 'bg-amber-950 text-amber-300 border border-amber-700/60';
    }
  };

  const detailMetrics = useMemo(() => {
    if (!detailPo) return null;
    let sumLineNetCost = 0;
    let totalSell = 0;
    const rows = detailPo.items.map((l) => {
      const selling = l.sellingPrice ?? productMap.get(l.productId)?.sellingPrice ?? 0;
      const grossLine = round2(l.qtyPacks * l.packCost);
      const lineDisc = round2(Number(l.lineDiscountUsd) || 0);
      const lineTotal =
        l.netLineTotalUsd !== undefined
          ? round2(l.netLineTotalUsd)
          : round2(Math.max(0, grossLine - lineDisc));
      const discTag = formatDiscountTag(l.discountType, l.discountValue, lineDisc);
      const effectiveCostPerUnit = l.qtyUnits > 0 ? lineTotal / l.qtyUnits : l.unitCost;
      const gp = computeGrossProfitStats(effectiveCostPerUnit, selling);
      sumLineNetCost = round2(sumLineNetCost + lineTotal);
      totalSell = round2(totalSell + l.qtyUnits * selling);
      return { ...l, selling, grossLine, lineDisc, discTag, lineTotal, gpPct: gp.grossProfitPct };
    });
    const subtotalCost = round2(detailPo.subtotalUsd ?? sumLineNetCost);
    const orderDisc = round2(Number(detailPo.discountUsd) || 0);
    const orderDiscTag = formatDiscountTag(
      detailPo.discountType,
      detailPo.discountValue,
      orderDisc
    );
    const vatUsd = round2(Number(detailPo.vatUsd) || 0);
    const totalCost = round2(
      detailPo.totalCostUsd ?? Math.max(0, subtotalCost - orderDisc + vatUsd)
    );
    const totalGpPct = computeGrossProfitStats(totalCost, totalSell).grossProfitPct;
    return {
      rows,
      subtotalCost,
      orderDisc,
      orderDiscTag,
      vatUsd,
      totalCost,
      totalSell,
      totalGpPct,
    };
  }, [detailPo, productMap]);

  return (
    <>
      <div
        className={`${
          detailPo ? 'print:hidden ' : ''
        }flex flex-col h-screen max-h-full print:h-auto print:overflow-visible`}
      >
        <div className="shrink-0 pb-2">
          <h1 className="text-[18px] font-bold text-white">Purchase Orders</h1>
          <p className="text-[12px] text-neutral-400">
            Orders never post stock. Only GRV can receive stock and finalise an Order.
          </p>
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

        {/* New Purchase Order Builder */}
        <form
          onSubmit={handleSubmitPo}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Supplier <span className="text-rose-400">*</span>
              </label>
              <SearchableSupplierSelect
                suppliers={suppliers}
                grns={grns}
                supplierTransactions={supplierTransactions}
                value={supplierId}
                onChange={handleRequestSupplierChange}
                placeholder="-- Select Supplier First --"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Order Status
              </label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as 'DRAFT' | 'SENT')}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="DRAFT">Draft</option>
                <option value="SENT">Sent</option>
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Supplier Invoice / Reference #
              </label>
              <input
                type="text"
                value={supplierDocRef}
                onChange={(e) => setSupplierDocRef(e.target.value)}
                placeholder="e.g. INV-2026-014"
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

          {/* Add Product Line (Ring-fenced to selected Supplier) */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[12px] font-bold text-neutral-300">
                  Add Product to Order
                </span>
                {supplierId && (
                  <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-700/60 rounded px-1.5 py-0.5 truncate">
                    {supplierLinkedProducts.length} linked
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!supplierId}
                  onClick={() => setIsScannerOpen(true)}
                  className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 border border-neutral-700 text-neutral-100 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Barcode className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Scan Barcode</span>
                </button>
                {supplierId && (
                  <button
                    type="button"
                    onClick={() => setLinkProductsModalOpen(true)}
                    className="text-[12px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Link Product</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!supplierId}
                  onClick={() => handleOpenNewProduct('')}
                  className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  + New Product
                </button>
              </div>
            </div>

            {!supplierId ? (
              <div className="bg-amber-950/40 border border-amber-700/70 rounded-xl px-3 py-2.5 text-[12px] text-amber-200 font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Select a Supplier first to add linked products.</span>
              </div>
            ) : supplierLinkedProducts.length === 0 ? (
              <div className="bg-neutral-900 border border-dashed border-neutral-700 rounded-xl p-3 text-center space-y-2">
                <div className="text-[13px] font-bold text-neutral-200">
                  No products linked to this supplier
                </div>
                <p className="text-[11px] text-neutral-400">
                  Link existing products or create a new product for{' '}
                  <strong className="text-white">
                    {selectedSupplier?.name || 'this supplier'}
                  </strong>
                  .
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLinkProductsModalOpen(true)}
                    className="min-h-[38px] px-3.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Link Products</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenNewProduct('')}
                    className="min-h-[38px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold cursor-pointer"
                  >
                    + New Product
                  </button>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
              <div className="col-span-2 sm:col-span-4">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Product
                </label>
                <SearchableProductSelect
                  products={supplierLinkedProducts}
                  value={selectedProdId}
                  disabled={!supplierId || supplierLinkedProducts.length === 0}
                  onChange={(pid) => {
                    setSelectedProdId(pid);
                    const found = supplierLinkedProducts.find((p) => p.id === pid);
                    if (found) {
                      const opts = getOrderGrvUnitOptions(found);
                      const defUnit = opts.find((u) => u.unitName === 'Packs') || opts[0];
                      setSelectedUnitId(defUnit?.id || '');
                      const defCost = getDefaultSupplierCost(
                        found,
                        defUnit?.conversionFactor || 1,
                        supplierId
                      );
                      setPackCostInput(String(defCost));
                      setSellingPriceInput(String(round2(found.sellingPrice || 0)));
                    } else {
                      setSelectedUnitId('');
                      setPackCostInput('');
                      setSellingPriceInput('');
                    }
                  }}
                  placeholder={
                    !supplierId
                      ? 'Select supplier first...'
                      : supplierLinkedProducts.length === 0
                        ? 'No products linked'
                        : 'Select linked product...'
                  }
                  title={
                    selectedSupplier
                      ? `${selectedSupplier.name} Products`
                      : 'Select Product'
                  }
                />
              </div>

              {selectedProduct && selectedProdUnits.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                    Unit
                  </label>
                  <select
                    value={activeOrderUnit?.id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedUnitId(nextId);
                      const chosen = selectedProdUnits.find((u) => u.id === nextId);
                      if (selectedProduct && chosen) {
                        const defCost = getDefaultSupplierCost(
                          selectedProduct,
                          chosen.conversionFactor,
                          supplierId
                        );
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
                  Qty ({normalizeUomDisplay(activeOrderUnit?.unitName || selectedProduct?.baseUnit)})
                </label>
                <input
                  type="number"
                  step={activeOrderUnit && isDecimalUom(activeOrderUnit.unitName) ? '0.01' : '1'}
                  min={activeOrderUnit && isDecimalUom(activeOrderUnit.unitName) ? '0.01' : '1'}
                  value={qtyPacks}
                  onChange={(e) => setQtyPacks(e.target.value)}
                  placeholder="Qty"
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Cost / {normalizeUomDisplay(activeOrderUnit?.unitName)} ($)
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

              <div className="col-span-2 sm:col-span-2">
                <label className="text-[10px] text-neutral-400 font-semibold block mb-0.5">
                  Selling / {normalizeUomDisplay(selectedProduct?.baseUnit)} ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={sellingPriceInput}
                  onChange={(e) => setSellingPriceInput(e.target.value)}
                  placeholder="Selling $"
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-neutral-800">
              {selectedProduct && previewGp ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
                  <span className="text-neutral-400">
                    Cost / {normalizeUomDisplay(selectedProduct.baseUnit)}:{' '}
                    <span className="text-neutral-200">{formatUsd(previewUnitCost)}</span> · Selling:{' '}
                    <span className="text-white">{formatUsd(previewSellingPrice)}</span>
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
                  {(() => {
                    const sl = getSupplierLinkForProduct(selectedProduct, supplierId);
                    if (!sl || (sl.costPrice === undefined && !sl.supplierProductCode)) return null;
                    return (
                      <span className="text-sky-300 font-semibold">
                        {sl.costPrice !== undefined ? `Supplier cost: ${formatUsd(sl.costPrice)}` : ''}
                        {sl.costPrice !== undefined && sl.supplierProductCode ? ' · ' : ''}
                        {sl.supplierProductCode ? `Code: ${sl.supplierProductCode}` : ''}
                      </span>
                    );
                  })()}
                </div>
              ) : (
                <span className="text-[11px] text-neutral-500">
                  Select or scan a product to set Cost Price &amp; Selling Price
                </span>
              )}
              <button
                type="button"
                onClick={handleAddSelected}
                disabled={!selectedProduct}
                className="min-h-[36px] px-4 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white rounded-xl text-[12px] font-bold cursor-pointer ml-auto"
              >
                Add Line
              </button>
            </div>
          </div>

          {/* Order Lines */}
          {computedLines.length > 0 && (
            <div className="space-y-1.5">
              {computedLines.map((l, idx) => {
                const prod = productMap.get(l.productId);
                const baseUnit = normalizeUomDisplay(prod?.baseUnit);
                const selling = l.sellingPrice ?? prod?.sellingPrice ?? 0;
                const { grossProfitPct } = computeGrossProfitStats(l.effectiveUnitCost, selling);
                const unitDisplay = normalizeUomDisplay(l.unitName || 'Packs');
                const qtyDisplay = l.displayQty ?? l.qtyPacks;
                const allowsDec = isDecimalUom(unitDisplay);
                const lineDiscTag = formatDiscountTag(
                  l.discountType,
                  l.rawDiscountValue,
                  l.lineDiscountUsd
                );
                return (
                  <div
                    key={`${l.productId}-${idx}`}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 space-y-2 text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{l.productName}</div>
                        {(() => {
                          const sl = prod ? getSupplierLinkForProduct(prod, supplierId) : undefined;
                          if (!sl || (sl.costPrice === undefined && !sl.supplierProductCode)) return null;
                          return (
                            <div className="text-[10px] font-mono text-sky-300 truncate">
                              {sl.costPrice !== undefined ? `Supplier cost: ${formatUsd(sl.costPrice)}` : ''}
                              {sl.costPrice !== undefined && sl.supplierProductCode ? ' · ' : ''}
                              {sl.supplierProductCode ? `Code: ${sl.supplierProductCode}` : ''}
                            </div>
                          );
                        })()}
                        <div className="text-neutral-400 font-mono text-[11px]">
                          {qtyDisplay} {unitDisplay} ({l.qtyUnits} {baseUnit}) · Cost{' '}
                          {formatUsd(l.effectiveUnitCost)}/{baseUnit} · Sell {formatUsd(selling)}/
                          {baseUnit} ·{' '}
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
                        <div className="text-right font-mono">
                          <span className="font-bold text-emerald-400 block">
                            {formatUsd(l.netLineTotal)}
                          </span>
                          {l.lineDiscountUsd > 0 && lineDiscTag && (
                            <span className="text-[10px] font-bold text-amber-300 block">
                              {lineDiscTag}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                      <div>
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Qty ({unitDisplay})
                        </label>
                        <input
                          type="number"
                          step={allowsDec ? '0.01' : '1'}
                          min={allowsDec ? '0.01' : '1'}
                          aria-label={`Quantity in ${unitDisplay} for ${l.productName}`}
                          value={l.qtyInput}
                          onChange={(e) => updateLineQty(idx, e.target.value)}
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
                      <div>
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Cost / {unitDisplay} ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Cost price for ${l.productName}`}
                          value={l.costInput}
                          onChange={(e) => updateLineCost(idx, e.target.value)}
                          onBlur={() => {
                            if (l.costInput === '') updateLineCost(idx, String(l.packCost));
                          }}
                          className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-sans text-neutral-400 block mb-0.5">
                          Selling / {baseUnit} ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Selling price for ${l.productName}`}
                          value={l.sellingInput}
                          onChange={(e) => updateLineSellingPrice(idx, e.target.value)}
                          onBlur={() => {
                            if (l.sellingInput === '') updateLineSellingPrice(idx, String(selling));
                          }}
                          className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-sans text-neutral-400 flex items-center justify-between mb-0.5">
                          <span>Discount</span>
                          {l.lineDiscountUsd > 0 && (
                            <span className="text-amber-300 font-mono">
                              -{formatUsd(l.lineDiscountUsd)}
                            </span>
                          )}
                        </label>
                        <div className="flex items-center gap-1">
                          <div className="flex rounded-lg overflow-hidden border border-neutral-700 shrink-0 h-[34px]">
                            {(['AMOUNT', 'PERCENT'] as DiscountType[]).map((dt) => (
                              <button
                                key={dt}
                                type="button"
                                onClick={() => {
                                  updatePreferredDiscountType(dt);
                                  setLines((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, discountType: dt } : row
                                    )
                                  );
                                }}
                                className={`px-1.5 text-[10px] font-sans font-extrabold cursor-pointer ${
                                  l.discountType === dt
                                    ? 'bg-amber-500 text-neutral-950'
                                    : 'bg-neutral-900 text-neutral-400 hover:text-white'
                                }`}
                              >
                                {dt === 'AMOUNT' ? '$' : '%'}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            aria-label={`Line discount for ${l.productName}`}
                            value={l.discountInput}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, discountInput: e.target.value } : row
                                )
                              )
                            }
                            placeholder={l.discountType === 'PERCENT' ? '0%' : '$0'}
                            className={`w-full min-w-0 min-h-[34px] bg-neutral-900 border rounded-lg px-2 text-amber-300 ${
                              l.discountResult.valid ? 'border-neutral-700' : 'border-rose-500'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                    {!l.discountResult.valid && (
                      <div className="text-[11px] font-semibold text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{l.discountResult.error}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {lines.length > 0 && (
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-neutral-300 block">
                    Order Total Discount ($ or %)
                  </label>
                  <span className="text-[10px] text-neutral-500">
                    Applied on subtotal ({formatUsd(subtotalAfterLineDiscounts)})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="flex rounded-lg overflow-hidden border border-neutral-700 h-[34px]">
                    {(['AMOUNT', 'PERCENT'] as DiscountType[]).map((dt) => (
                      <button
                        key={dt}
                        type="button"
                        onClick={() => {
                          updatePreferredDiscountType(dt);
                          setOrderDiscountType(dt);
                        }}
                        className={`px-2.5 text-[11px] font-extrabold cursor-pointer ${
                          orderDiscountType === dt
                            ? 'bg-amber-500 text-neutral-950'
                            : 'bg-neutral-900 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {dt === 'AMOUNT' ? '$' : '%'}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orderDiscountInput}
                    onChange={(e) => setOrderDiscountInput(e.target.value)}
                    placeholder={orderDiscountType === 'PERCENT' ? '0%' : '$0.00'}
                    className={`w-28 min-h-[34px] bg-neutral-900 border rounded-lg px-2 text-amber-300 font-mono ${
                      orderDiscountResult.valid ? 'border-neutral-700' : 'border-rose-500'
                    }`}
                  />
                </div>
              </div>
              {orderDiscountValidationError && (
                <div className="text-[11px] font-semibold text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{orderDiscountValidationError}</span>
                </div>
              )}
              <div className="text-[12px] pt-1.5 border-t border-neutral-800/80 flex items-center justify-between">
                <span className="text-neutral-400">Estimated Gross Profit %:</span>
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
          )}
        </form>

        {/* Live Search + Status Chips ONLY (No Department filter) */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5 text-[12px]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search PO #, Supplier, Product..."
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-8 text-white focus:border-emerald-500 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PO_STATUS_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setStatusFilter(chip.value);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                  statusFilter === chip.value
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Purchase Orders List */}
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
              {purchaseOrders.length === 0
                ? 'No purchase orders created yet.'
                : 'No purchase orders match your filter.'}
            </div>
          ) : (
            pagedOrders.map((po) => {
              const isOpen =
                po.status === 'DRAFT' ||
                po.status === 'SENT' ||
                po.status === 'PENDING' ||
                po.status === 'ORDERED' ||
                po.status === 'CANCELLED';
              const docNum = po.invoiceNumber || po.referenceNumber;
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
                      {docNum ? `Inv/Ref: ${docNum} · ` : ''}
                      {po.items.length} lines · {new Date(po.createdAt).toLocaleDateString()}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-emerald-400 text-[14px]">
                      {formatUsd(po.totalCostUsd)}
                    </span>
                    {isOpen && (
                      <select
                        aria-label={`Status for ${po.poNumber}`}
                        value={
                          po.status === 'ORDERED' || po.status === 'PENDING'
                            ? 'SENT'
                            : po.status
                        }
                        onChange={(e) =>
                          updatePurchaseOrderStatus(
                            po.id,
                            e.target.value as 'DRAFT' | 'SENT' | 'CANCELLED'
                          )
                        }
                        className="h-8 bg-neutral-950 border border-neutral-700 rounded-lg px-2 text-[11px] text-neutral-200 cursor-pointer"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="SENT">Sent</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailPo(po)}
                      className="h-8 px-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      View / Export
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        </div>

        <FixedTotalsBar
          errorMessage={discountValidationError || formError}
          metrics={[
            {
              label: 'Total Items',
              value: String(lines.length),
            },
            {
              label: 'Subtotal',
              value: formatUsd(subtotalAfterLineDiscounts),
            },
            {
              label: 'Discount',
              value: orderDiscountDisplayValue,
              tone: orderDiscountUsd > 0 ? 'negative' : 'default',
            },
            {
              label: 'VAT',
              value: formatUsd(orderVatUsd),
            },
            {
              label: 'Total Cost',
              value: formatUsd(draftTotal),
              tone: 'total',
            },
          ]}
          actionLabel={lines.length === 0 ? 'Add 1 product' : 'PLACE ORDER'}
          actionDisabled={lines.length === 0 || Boolean(discountValidationError)}
          actionIcon={<CheckCircle2 className="w-4 h-4" />}
          onAction={() => handleSubmitPo()}
        />
      </div>

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        title="Scan Product for Purchase Order"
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
          if (isProductLinkedToSupplier(created, supplierId)) {
            const opts = getOrderGrvUnitOptions(created);
            const defUnit = opts.find((u) => u.unitName === 'Packs') || opts[0];
            const defCost = getDefaultSupplierCost(
              created,
              defUnit?.conversionFactor || 1,
              supplierId
            );
            addProductLine(created, 1, defCost, defUnit?.id, created.sellingPrice);
            setBanner(`Created "${created.name}" and added 1 pack to current order.`);
          } else {
            setBanner(`Created "${created.name}".`);
          }
        }}
      />

      <LinkProductToSupplierModal
        isOpen={linkProductsModalOpen}
        supplier={selectedSupplier}
        products={products}
        suppliers={suppliers}
        onLinkProduct={linkProductToSupplier}
        onUpdateProductLinks={setProductSupplierLinks}
        onClose={() => setLinkProductsModalOpen(false)}
      />

      {pendingSupplierChangeId !== null && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setPendingSupplierChangeId(null)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-amber-700/80 rounded-2xl p-4 space-y-3 text-[13px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-[15px] font-extrabold text-white">Change Supplier?</h3>
                <p className="text-[12px] text-neutral-300 leading-snug">
                  Changing supplier will remove items not linked to new supplier.
                </p>
                {pendingSupplierChange && (
                  <p className="text-[11px] text-amber-300 font-semibold">
                    New supplier: {pendingSupplierChange.name}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingSupplierChangeId(null)}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSupplierChange}
                className="flex-1 min-h-[40px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-extrabold cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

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
                  Supplier Inv / Ref #: {detailPo.invoiceNumber || detailPo.referenceNumber || '-'} ·{' '}
                  {new Date(detailPo.createdAt).toLocaleString()}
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

            <ReportExportBar
              onExportPdf={() => downloadOrderPdf(detailPo, shopProfile, products)}
              onExportExcel={() =>
                downloadOrderToExcel(detailPo, shopProfile.shopName || 'Muso Pos', products)
              }
              getThermalPrintData={() => ({
                title: `PURCHASE ORDER ${detailPo.poNumber}`,
                subtitle: `Supplier: ${detailPo.supplierName}`,
                shopName: shopProfile.shopName || 'Muso Pos',
                shopAddress: shopProfile.address,
                shopPhone: shopProfile.phone,
                lines: [
                  { left: 'Date', right: new Date(detailPo.createdAt).toLocaleDateString() },
                  { left: 'Status', right: getPoStatusLabel(detailPo.status) },
                  { separator: true, left: '' },
                  ...detailMetrics.rows.map((r) => ({
                    left: `${r.productName} (${r.displayQty ?? r.qtyPacks} ${normalizeUomDisplay(r.unitName || 'Packs')})`,
                    right: formatUsd(r.lineTotal),
                  })),
                  { separator: true, left: '' },
                  { left: 'Subtotal', right: formatUsd(detailMetrics.subtotalCost) },
                  ...(detailMetrics.orderDisc > 0
                    ? [{ left: 'Discount', right: `-${formatUsd(detailMetrics.orderDisc)}` }]
                    : []),
                  { left: 'ORDER TOTAL', right: formatUsd(detailMetrics.totalCost), bold: true },
                ],
              })}
            />

            <div className="overflow-x-auto border border-neutral-800 print:border-black rounded-xl">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-neutral-950 print:bg-neutral-100 text-neutral-400 print:text-black border-b border-neutral-800 print:border-black">
                  <tr>
                    <th className="py-2 px-2.5">Product</th>
                    <th className="py-2 px-2.5 text-right">Qty</th>
                    <th className="py-2 px-2.5 text-right">Unit Cost</th>
                    <th className="py-2 px-2.5 text-right">Discount</th>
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
                        {r.displayQty ?? r.qtyPacks} {normalizeUomDisplay(r.unitName || 'Packs')} ({r.qtyUnits}{' '}
                        {normalizeUomDisplay(productMap.get(r.productId)?.baseUnit)})
                      </td>
                      <td className="py-2 px-2.5 text-right">{formatUsd(r.unitCost)}</td>
                      <td className="py-2 px-2.5 text-right text-amber-300 print:text-black">
                        {r.lineDisc > 0 ? `${r.discTag} (${formatUsd(r.lineDisc)})` : '-'}
                      </td>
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

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-neutral-950 print:bg-neutral-100 border border-neutral-800 print:border-black rounded-xl p-3 font-mono">
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Subtotal
                </div>
                <div className="text-[14px] font-bold text-white print:text-black">
                  {formatUsd(detailMetrics.subtotalCost)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-neutral-400 print:text-black">
                  Order Discount
                </div>
                <div className="text-[14px] font-bold text-amber-300 print:text-black">
                  {detailMetrics.orderDisc > 0
                    ? `${detailMetrics.orderDiscTag} (-${formatUsd(detailMetrics.orderDisc)})`
                    : formatUsd(0)}
                </div>
              </div>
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
                <div className="text-[14px] font-bold text-white print:text-black">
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
