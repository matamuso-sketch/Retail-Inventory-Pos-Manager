import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CurrencyCode,
  PaymentMethod,
  Product,
  Quotation,
  QuotationLineItem,
  QuotationStatus,
  Sale,
} from '../../types/retail';
import { downloadQuotationToExcel } from '../../utils/excelExport';
import {
  computeGrossProfitStats,
  formatUsd,
  getProductSellingUnits,
  isDecimalUom,
  normalizeUomDisplay,
  round2,
  roundQtyForUom,
} from '../../utils/packUtils';
import { downloadQuotationPdf } from '../../utils/pdfExport';
import { toLocalDateKey } from '../../utils/stockReport';
import {
  EMPTY_SEARCH_FILTERS,
  PaginationBar,
  SearchFilterState,
  SearchPanel,
} from '../common/SearchPanel';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { ReceiptModal } from '../pos/ReceiptModal';
import { ReportExportBar } from '../reports/ReportExportBar';

const PAGE_SIZE = 10;

const addDaysToDateKey = (baseKey: string, days: number): string => {
  const parts = baseKey.split('-').map(Number);
  if (parts.length !== 3) return baseKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return toLocalDateKey(d.toISOString());
};

const getEffectiveQuoteStatus = (q: Quotation, todayKey: string): QuotationStatus => {
  if (q.status === 'CONVERTED' || q.status === 'REJECTED') return q.status;
  if (q.validUntil && q.validUntil < todayKey) return 'EXPIRED';
  return q.status;
};

const QUOTE_STATUS_STYLE: Record<QuotationStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-neutral-800 border-neutral-700 text-neutral-300' },
  SENT: { label: 'Sent', cls: 'bg-sky-950/70 border-sky-700 text-sky-300' },
  ACCEPTED: { label: 'Accepted', cls: 'bg-emerald-950/70 border-emerald-700 text-emerald-300' },
  REJECTED: { label: 'Rejected', cls: 'bg-rose-950/70 border-rose-700 text-rose-300' },
  EXPIRED: { label: 'Expired', cls: 'bg-amber-950/70 border-amber-700 text-amber-300' },
  CONVERTED: { label: 'Converted', cls: 'bg-emerald-600/20 border-emerald-500 text-emerald-200' },
};

export const QuotationsView: React.FC = () => {
  const {
    quotations,
    customers,
    products,
    departments,
    shopProfile,
    createQuotation,
    updateQuotationStatus,
    convertQuotationToSale,
  } = useRetail();

  const todayKey = useMemo(() => toLocalDateKey(new Date().toISOString()), []);

  // Create form state
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [quoteDate, setQuoteDate] = useState(todayKey);
  const [validUntil, setValidUntil] = useState(() => addDaysToDateKey(todayKey, 7));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  // Line builder state
  const [productQuery, setProductQuery] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [lineDiscount, setLineDiscount] = useState('0');
  const [lines, setLines] = useState<QuotationLineItem[]>([]);

  const [formError, setFormError] = useState('');
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Live Search state
  const [draftFilters, setDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [page, setPage] = useState(1);

  // Detail modal + convert to sale state
  const [detailQuoteId, setDetailQuoteId] = useState<string | null>(null);
  const [convertMethod, setConvertMethod] = useState<PaymentMethod>('Cash');
  const [convertCurrency, setConvertCurrency] = useState<CurrencyCode>('USD');
  const [convertError, setConvertError] = useState('');
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, customerQuery]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProdId) || null,
    [products, selectedProdId]
  );

  const selectedUnitOptions = useMemo(
    () => (selectedProduct ? getProductSellingUnits(selectedProduct) : []),
    [selectedProduct]
  );

  const activeUnit = useMemo(() => {
    if (selectedUnitOptions.length === 0) return null;
    return (
      selectedUnitOptions.find((u) => u.id === selectedUnitId) || selectedUnitOptions[0]
    );
  }, [selectedUnitOptions, selectedUnitId]);

  const candidatePreview = useMemo(() => {
    if (!selectedProduct || !activeUnit) return null;
    const rawQty = Number(lineQty) || 0;
    const qty = roundQtyForUom(rawQty, activeUnit.unitName);
    const price = Math.max(0, Number(linePrice) || 0);
    const discount = Math.max(0, Number(lineDiscount) || 0);
    const grossTotal = round2(qty * price);
    const clampedDiscount = Math.min(grossTotal, round2(discount));
    const lineTotal = round2(grossTotal - clampedDiscount);
    const qtyUnits = roundQtyForUom(
      qty * activeUnit.conversionFactor,
      normalizeUomDisplay(selectedProduct.baseUnit)
    );
    const lineCost = round2(qtyUnits * selectedProduct.unitCost);
    const gp = computeGrossProfitStats(lineCost, lineTotal);
    return {
      qty,
      qtyUnits,
      lineTotal,
      clampedDiscount,
      gpDollar: gp.grossProfitDollar,
      gpPct: gp.grossProfitPct,
    };
  }, [selectedProduct, activeUnit, lineQty, linePrice, lineDiscount]);

  const handleSelectProduct = (prodId: string) => {
    setSelectedProdId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (!prod) {
      setSelectedUnitId('');
      setLinePrice('');
      return;
    }
    const units = getProductSellingUnits(prod);
    const first = units[0];
    setSelectedUnitId(first.id);
    setLinePrice(String(first.sellingPrice));
    setLineQty('1');
    setLineDiscount('0');
  };

  const handleSelectUnit = (unitId: string) => {
    setSelectedUnitId(unitId);
    const unit = selectedUnitOptions.find((u) => u.id === unitId);
    if (unit) {
      setLinePrice(String(unit.sellingPrice));
      setLineQty((prev) =>
        String(Math.max(isDecimalUom(unit.unitName) ? 0.01 : 1, roundQtyForUom(Number(prev) || 1, unit.unitName)))
      );
    }
  };

  const handleAddLine = () => {
    setFormError('');
    if (!selectedProduct || !activeUnit) {
      setFormError('Select a product to add to the quotation.');
      return;
    }
    const qty = roundQtyForUom(Number(lineQty) || 0, activeUnit.unitName);
    if (qty <= 0) {
      setFormError('Enter a valid quantity greater than 0.');
      return;
    }
    const price = round2(Math.max(0, Number(linePrice) || 0));
    const gross = round2(qty * price);
    const discount = Math.min(gross, round2(Math.max(0, Number(lineDiscount) || 0)));
    const lineTotal = round2(gross - discount);
    const qtyUnits = roundQtyForUom(
      qty * activeUnit.conversionFactor,
      normalizeUomDisplay(selectedProduct.baseUnit)
    );
    const lineCost = round2(qtyUnits * selectedProduct.unitCost);
    const gp = computeGrossProfitStats(lineCost, lineTotal);

    const newItem: QuotationLineItem = {
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      unitName: activeUnit.unitName,
      conversionFactor: activeUnit.conversionFactor,
      qty,
      qtyUnits,
      unitPrice: price,
      discountUsd: discount,
      unitCost: selectedProduct.unitCost,
      lineTotal,
      grossProfitPct: gp.grossProfitPct,
    };

    setLines((prev) => [...prev, newItem]);
    setSelectedProdId('');
    setSelectedUnitId('');
    setLineQty('1');
    setLinePrice('');
    setLineDiscount('0');
  };

  const quoteTotals = useMemo(() => {
    const subtotal = round2(lines.reduce((s, it) => s + it.qty * it.unitPrice, 0));
    const discountTotal = round2(lines.reduce((s, it) => s + it.discountUsd, 0));
    const total = round2(lines.reduce((s, it) => s + it.lineTotal, 0));
    const totalCost = round2(lines.reduce((s, it) => s + it.qtyUnits * it.unitCost, 0));
    const gp = computeGrossProfitStats(totalCost, total);
    return { subtotal, discountTotal, total, totalCost, gpPct: gp.grossProfitPct, gpDollar: gp.grossProfitDollar };
  }, [lines]);

  const handleSaveQuotation = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBanner(null);

    const cust = customers.find((c) => c.id === customerId);
    if (!cust) {
      setFormError('Select a Customer before saving the quotation.');
      return;
    }
    if (!quoteDate || !validUntil || validUntil < quoteDate) {
      setFormError('Valid Until date must be on or after Quotation Date.');
      return;
    }
    if (lines.length === 0) {
      setFormError('Add at least 1 product line to save the quotation.');
      return;
    }

    const created = createQuotation({
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone,
      date: quoteDate,
      validUntil,
      referenceNumber,
      items: lines,
      notes,
    });

    setLines([]);
    setReferenceNumber('');
    setNotes('');
    setBanner({
      ok: true,
      text: `Quotation ${created.quotationNumber} saved for ${cust.name} (Draft). Stock and balances remain untouched.`,
    });
    setPage(1);
  };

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

  const filteredQuotations = useMemo(() => {
    const q = draftFilters.query.trim().toLowerCase();
    return quotations.filter((quote) => {
      const effStatus = getEffectiveQuoteStatus(quote, todayKey);
      if (draftFilters.dateFrom && quote.date < draftFilters.dateFrom) return false;
      if (draftFilters.dateTo && quote.date > draftFilters.dateTo) return false;
      if (draftFilters.status !== 'ALL' && effStatus !== draftFilters.status) return false;
      if (draftFilters.partyId !== 'ALL' && quote.customerId !== draftFilters.partyId) {
        return false;
      }
      if (draftFilters.department !== 'ALL') {
        const hasDept = quote.items.some(
          (it) =>
            (productMap.get(it.productId)?.category || '').trim() ===
            draftFilters.department
        );
        if (!hasDept) return false;
      }
      if (q) {
        const haystack = [
          quote.quotationNumber,
          quote.referenceNumber,
          quote.customerName,
          quote.customerPhone || '',
          quote.notes || '',
          ...quote.items.map((it) => it.productName),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [quotations, draftFilters, todayKey, productMap]);

  const pagedQuotations = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredQuotations.slice(start, start + PAGE_SIZE);
  }, [filteredQuotations, page]);

  const detailQuote = useMemo(
    () => (detailQuoteId ? quotations.find((q) => q.id === detailQuoteId) || null : null),
    [quotations, detailQuoteId]
  );

  const handleConvertToSale = () => {
    if (!detailQuote) return;
    setConvertError('');
    const res = convertQuotationToSale({
      quotationId: detailQuote.id,
      method: convertMethod,
      currency: convertCurrency,
      reference: detailQuote.quotationNumber,
    });
    if (!res.ok || !res.sale) {
      setConvertError(res.error || 'Failed to convert quotation.');
      return;
    }
    setDetailQuoteId(null);
    setReceiptSale(res.sale);
    setBanner({
      ok: true,
      text: `${detailQuote.quotationNumber} converted to Sale #${res.sale.receiptNumber}. Stock updated.`,
    });
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="print:hidden">
        <h1 className="text-[18px] font-bold text-white flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-emerald-400" />
          <span>Customer Quotations</span>
        </h1>
        <p className="text-[12px] text-neutral-400">
          Create price quotes for customers. Quotations never affect stock or balances until converted to a Sale.
        </p>
      </div>

      {banner && (
        <div
          className={`print:hidden px-3 py-2.5 rounded-xl border text-[12px] font-semibold flex items-center justify-between gap-2 ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create Quotation Form */}
      <form
        onSubmit={handleSaveQuotation}
        className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[12px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-bold text-white">Create Quotation</h2>
          <span className="text-[11px] text-neutral-400">
            Does NOT reduce stock until Converted to Sale
          </span>
        </div>

        {/* Customer + Dates + Reference */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-[11px] text-neutral-300 font-semibold block">
              Customer * (Search &amp; Select)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <input
                type="text"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Search customer name / phone..."
                className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              />
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="">-- Select Customer --</option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
              Date *
            </label>
            <input
              type="date"
              required
              value={quoteDate}
              onChange={(e) => setQuoteDate(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
              Valid Until *
            </label>
            <input
              type="date"
              required
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>

          <div>
            <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
              Reference #
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Optional (auto REF)"
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
        </div>

        {/* Add Line Builder */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
          <div className="text-[11px] font-bold text-neutral-300 uppercase">
            Add Product Line
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-4 space-y-1">
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Filter product name / SKU..."
                className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white text-[11px]"
              />
              <select
                value={selectedProdId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2 text-white"
              >
                <option value="">-- Select Product --</option>
                {filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stockUnits} in stock)
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct && selectedUnitOptions.length > 0 && (
              <div className="sm:col-span-2">
                <label className="text-[11px] text-neutral-400 block mb-1">Unit</label>
                <select
                  value={activeUnit?.id || ''}
                  onChange={(e) => handleSelectUnit(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2 text-white"
                >
                  {selectedUnitOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitName} ({u.conversionFactor}x)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="text-[11px] text-neutral-400 block mb-1">
                Qty ({normalizeUomDisplay(activeUnit?.unitName || selectedProduct?.baseUnit)})
              </label>
              <input
                type="number"
                step={activeUnit && isDecimalUom(activeUnit.unitName) ? '0.01' : '1'}
                min="0.01"
                value={lineQty}
                onChange={(e) => setLineQty(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] text-neutral-400 block mb-1">Price ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={linePrice}
                onChange={(e) => setLinePrice(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] text-neutral-400 block mb-1">Discount ($)</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={lineDiscount}
                  onChange={(e) => setLineDiscount(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2 text-white font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="min-h-[38px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Gross Profit % line before adding */}
          {candidatePreview && selectedProduct && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] border-t border-neutral-800/80">
              <span className="text-neutral-400 font-mono">
                {candidatePreview.qty} {normalizeUomDisplay(activeUnit?.unitName)} = {candidatePreview.qtyUnits}{' '}
                {normalizeUomDisplay(selectedProduct.baseUnit)} · Line Total:{' '}
                <b className="text-white">{formatUsd(candidatePreview.lineTotal)}</b>
              </span>
              <span
                className={`font-mono font-bold ${
                  candidatePreview.gpPct > 0
                    ? 'text-emerald-400'
                    : candidatePreview.gpPct < 0
                    ? 'text-rose-400'
                    : 'text-neutral-300'
                }`}
              >
                Gross Profit: {formatUsd(candidatePreview.gpDollar)} ({candidatePreview.gpPct.toFixed(1)}%)
              </span>
            </div>
          )}
        </div>

        {/* Added Lines Table */}
        {lines.length > 0 && (
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800">
                  <tr>
                    <th className="py-2 px-2.5">Product</th>
                    <th className="py-2 px-2 text-right">Qty / Unit</th>
                    <th className="py-2 px-2 text-right">Price</th>
                    <th className="py-2 px-2 text-right">Discount</th>
                    <th className="py-2 px-2 text-right">GP %</th>
                    <th className="py-2 px-2 text-right">Total</th>
                    <th className="py-2 px-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {lines.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`} className="text-neutral-200">
                      <td className="py-2 px-2.5 font-semibold">{it.productName}</td>
                      <td className="py-2 px-2 text-right font-mono">
                        {it.qty} {it.unitName} ({it.qtyUnits} base)
                      </td>
                      <td className="py-2 px-2 text-right font-mono">{formatUsd(it.unitPrice)}</td>
                      <td className="py-2 px-2 text-right font-mono text-amber-300">
                        {it.discountUsd > 0 ? `-${formatUsd(it.discountUsd)}` : '-'}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-mono font-bold ${
                          it.grossProfitPct > 0
                            ? 'text-emerald-400'
                            : it.grossProfitPct < 0
                            ? 'text-rose-400'
                            : 'text-neutral-300'
                        }`}
                      >
                        {it.grossProfitPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-bold text-white">
                        {formatUsd(it.lineTotal)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-3 py-2 bg-neutral-900 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-3 font-mono">
                <span className="text-neutral-400">
                  Subtotal: <b className="text-neutral-200">{formatUsd(quoteTotals.subtotal)}</b>
                </span>
                <span className="text-amber-300">
                  Discount: <b>-{formatUsd(quoteTotals.discountTotal)}</b>
                </span>
                <span
                  className={`font-bold ${
                    quoteTotals.gpPct > 0
                      ? 'text-emerald-400'
                      : quoteTotals.gpPct < 0
                      ? 'text-rose-400'
                      : 'text-neutral-300'
                  }`}
                >
                  Total GP: {formatUsd(quoteTotals.gpDollar)} ({quoteTotals.gpPct.toFixed(1)}%)
                </span>
              </div>
              <div className="text-[14px] font-extrabold font-mono text-white">
                Quote Total: {formatUsd(quoteTotals.total)}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional quotation notes / delivery terms..."
            className="sm:col-span-2 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
          />
          <button
            type="submit"
            disabled={lines.length === 0}
            className="min-h-[40px] bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-400 disabled:cursor-not-allowed text-white rounded-xl font-bold cursor-pointer"
          >
            {lines.length === 0 ? 'Add 1 product to save' : 'Save Quotation'}
          </button>
        </div>

        {formError && <p className="text-[12px] font-semibold text-rose-400">{formError}</p>}
      </form>

      {/* Live Search Panel */}
      <div className="print:hidden space-y-2.5">
        <SearchPanel
          title="Search Quotations"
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
            { value: 'DRAFT', label: 'Draft' },
            { value: 'SENT', label: 'Sent' },
            { value: 'ACCEPTED', label: 'Accepted' },
            { value: 'REJECTED', label: 'Rejected' },
            { value: 'EXPIRED', label: 'Expired' },
            { value: 'CONVERTED', label: 'Converted' },
          ]}
          departmentOptions={departmentOptions}
          partyLabel="Customer"
          partyOptions={customers.map((c) => ({ value: c.id, label: c.name }))}
          searchPlaceholder="Search Quote #, Customer, Product..."
        />

        <div className="space-y-2">
          <PaginationBar
            totalResults={filteredQuotations.length}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />

          {pagedQuotations.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 text-center text-[12px] text-neutral-400">
              {quotations.length === 0
                ? 'No quotations created yet.'
                : 'No quotations match your search filters.'}
            </div>
            ) : (
              <div className="space-y-2">
                {pagedQuotations.map((q) => {
                  const eff = getEffectiveQuoteStatus(q, todayKey);
                  const badge = QUOTE_STATUS_STYLE[eff];
                  return (
                    <div
                      key={q.id}
                      onClick={() => {
                        setDetailQuoteId(q.id);
                        setConvertError('');
                      }}
                      className="bg-neutral-900 hover:border-neutral-700 border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-extrabold text-[13px] text-white">
                            {q.quotationNumber}
                          </span>
                          <span className="font-mono text-[11px] text-neutral-400">
                            {q.referenceNumber}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[12px] text-neutral-200 font-semibold truncate">
                          {q.customerName}
                          {q.customerPhone ? ` · ${q.customerPhone}` : ''}
                        </div>
                        <div className="text-[11px] text-neutral-400 font-mono">
                          Date: {q.date} · Valid Until: {q.validUntil} · {q.items.length}{' '}
                          {q.items.length === 1 ? 'line' : 'lines'}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[15px] font-extrabold font-mono text-emerald-400">
                          {formatUsd(q.totalUsd)}
                        </div>
                        <div className="text-[11px] text-neutral-400">Tap for Actions / Print</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      </div>

      {/* Quotation Detail Modal */}
      {detailQuote && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 print:static print:bg-white print:p-0"
          onClick={() => setDetailQuoteId(null)}
        >
          <div
            className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col print:max-h-none print:border-0 print:shadow-none print:bg-white print:text-black"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Toolbar */}
            <div className="print:hidden bg-neutral-950 px-4 py-3 border-b border-neutral-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[14px] font-bold text-white truncate">
                  Quotation {detailQuote.quotationNumber}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                    QUOTE_STATUS_STYLE[getEffectiveQuoteStatus(detailQuote, todayKey)].cls
                  }`}
                >
                  {QUOTE_STATUS_STYLE[getEffectiveQuoteStatus(detailQuote, todayKey)].label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailQuoteId(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-[12px]">
              {/* Export / Print Toolbar */}
              <div className="print:hidden space-y-2">
                <ReportExportBar
                  onExportPdf={() => downloadQuotationPdf(detailQuote, shopProfile)}
                  onExportExcel={() => downloadQuotationToExcel(detailQuote, shopProfile.shopName)}
                  getThermalPrintData={() => ({
                    title: `QUOTATION ${detailQuote.quotationNumber}`,
                    subtitle: `Customer: ${detailQuote.customerName}`,
                    shopName: shopProfile.shopName || 'Muso Pos',
                    shopAddress: shopProfile.address,
                    shopPhone: shopProfile.phone,
                    lines: [
                      { left: 'Date', right: detailQuote.date },
                      { left: 'Valid Until', right: detailQuote.validUntil },
                      ...(detailQuote.referenceNumber
                        ? [{ left: 'Ref #', right: detailQuote.referenceNumber }]
                        : []),
                      { separator: true, left: '' },
                      ...detailQuote.items.map((line) => ({
                        left: `${line.productName} (${line.qty} ${line.unitName} x ${formatUsd(line.unitPrice)})`,
                        right: formatUsd(line.lineTotal),
                      })),
                      { separator: true, left: '' },
                      { left: 'Subtotal', right: formatUsd(detailQuote.subtotalUsd) },
                      ...(detailQuote.discountTotalUsd > 0
                        ? [{ left: 'Discount', right: `-${formatUsd(detailQuote.discountTotalUsd)}` }]
                        : []),
                      { left: 'TOTAL', right: formatUsd(detailQuote.totalUsd), bold: true },
                      ...(detailQuote.notes ? [{ left: `Note: ${detailQuote.notes}` }] : []),
                    ],
                  })}
                />
                <div className="flex flex-wrap items-center gap-2">

                {detailQuote.status !== 'CONVERTED' && detailQuote.status !== 'REJECTED' && (
                  <>
                    {detailQuote.status === 'DRAFT' && (
                      <button
                        type="button"
                        onClick={() => updateQuotationStatus(detailQuote.id, 'SENT')}
                        className="min-h-[36px] px-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send / Mark as Sent</span>
                      </button>
                    )}
                    {detailQuote.status !== 'ACCEPTED' && (
                      <button
                        type="button"
                        onClick={() => updateQuotationStatus(detailQuote.id, 'ACCEPTED')}
                        className="min-h-[36px] px-3 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Accepted</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateQuotationStatus(detailQuote.id, 'REJECTED')}
                      className="min-h-[36px] px-3 bg-rose-950/70 hover:bg-rose-900 border border-rose-700 text-rose-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
                </div>
              </div>

              {/* Printable White Document Sheet */}
              <div className="bg-white text-neutral-900 rounded-xl p-4 space-y-3 border border-neutral-200">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-3">
                  <div className="flex items-center gap-2.5">
                    <MusoPosMark size={38} customLogoUrl={shopProfile.logoDataUrl || undefined} />
                    <div>
                      <div className="text-[16px] font-extrabold text-neutral-950 uppercase">
                        {shopProfile.shopName || 'Muso Pos'}
                      </div>
                      {shopProfile.address && (
                        <div className="text-[11px] text-neutral-600">{shopProfile.address}</div>
                      )}
                      {shopProfile.phone && (
                        <div className="text-[11px] text-neutral-600">{shopProfile.phone}</div>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div className="text-[14px] font-extrabold text-emerald-700">
                      QUOTATION {detailQuote.quotationNumber}
                    </div>
                    <div>Ref: {detailQuote.referenceNumber || '-'}</div>
                    <div>Date: {detailQuote.date}</div>
                    <div>Valid Until: {detailQuote.validUntil}</div>
                  </div>
                </div>

                <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-2.5 text-[11px]">
                  <div>
                    <b>Customer:</b> {detailQuote.customerName}
                    {detailQuote.customerPhone ? ` (${detailQuote.customerPhone})` : ''}
                  </div>
                  <div>
                    <b>Prepared by:</b> {detailQuote.createdBy} · <b>Status:</b>{' '}
                    {QUOTE_STATUS_STYLE[getEffectiveQuoteStatus(detailQuote, todayKey)].label}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-emerald-50 text-emerald-900 border-b border-emerald-200">
                      <tr>
                        <th className="py-1.5 px-2">Product</th>
                        <th className="py-1.5 px-2 text-right">Qty / Unit</th>
                        <th className="py-1.5 px-2 text-right">Price</th>
                        <th className="py-1.5 px-2 text-right">Discount</th>
                        <th className="py-1.5 px-2 text-right">GP %</th>
                        <th className="py-1.5 px-2 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {detailQuote.items.map((line, i) => (
                        <tr key={`${line.productId}-${i}`}>
                          <td className="py-1.5 px-2 font-semibold">{line.productName}</td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            {line.qty} {line.unitName}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            {formatUsd(line.unitPrice)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            {line.discountUsd > 0 ? `-${formatUsd(line.discountUsd)}` : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            {line.grossProfitPct.toFixed(1)}%
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono font-bold">
                            {formatUsd(line.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-neutral-300 pt-2 flex flex-wrap justify-between items-center gap-2 font-mono text-[12px]">
                  <div>
                    <span>Subtotal: {formatUsd(detailQuote.subtotalUsd)}</span>
                    <span className="ml-3">Discount: {formatUsd(detailQuote.discountTotalUsd)}</span>
                  </div>
                  <div className="text-[15px] font-extrabold text-neutral-950">
                    TOTAL: {formatUsd(detailQuote.totalUsd)}
                  </div>
                </div>

                {detailQuote.notes && (
                  <div className="text-[11px] text-neutral-600 pt-1">
                    <b>Notes:</b> {detailQuote.notes}
                  </div>
                )}
              </div>

              {/* Convert to Sale / Invoice */}
              {detailQuote.status !== 'CONVERTED' && detailQuote.status !== 'REJECTED' && (
                <div className="print:hidden bg-emerald-950/35 border border-emerald-700/70 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <ShoppingCart className="w-4 h-4" />
                      <span>Convert to Sale / Invoice</span>
                    </div>
                    <span className="text-[11px] text-neutral-400">
                      Deducts stock &amp; issues receipt
                    </span>
                  </div>

                  {getEffectiveQuoteStatus(detailQuote, todayKey) === 'EXPIRED' && (
                    <div className="text-[11px] text-amber-300 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>This quotation has passed its Valid Until date ({detailQuote.validUntil}).</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] text-neutral-300 block mb-1">
                        Payment Method
                      </label>
                      <select
                        value={convertMethod}
                        onChange={(e) => setConvertMethod(e.target.value as PaymentMethod)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-lg px-2 text-white"
                      >
                        <option value="Cash">Cash</option>
                        <option value="EcoCash">EcoCash</option>
                        <option value="Card">Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Credit">Customer Credit</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-300 block mb-1">Currency</label>
                      <select
                        value={convertCurrency}
                        disabled={convertMethod === 'Credit'}
                        onChange={(e) => setConvertCurrency(e.target.value as CurrencyCode)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-lg px-2 text-white disabled:opacity-50"
                      >
                        <option value="USD">USD</option>
                        <option value="ZiG">ZiG</option>
                        <option value="ZAR">ZAR</option>
                        <option value="BWP">BWP</option>
                      </select>
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex items-end">
                      <button
                        type="button"
                        onClick={handleConvertToSale}
                        className="w-full min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                      >
                        Convert to Sale ({formatUsd(detailQuote.totalUsd)})
                      </button>
                    </div>
                  </div>

                  {convertError && (
                    <p className="text-[11px] font-semibold text-rose-400">{convertError}</p>
                  )}
                </div>
              )}

              {detailQuote.status === 'CONVERTED' && (
                <div className="print:hidden bg-emerald-950/40 border border-emerald-700/60 rounded-xl p-2.5 text-emerald-300 font-semibold text-[12px]">
                  Converted to Sale / Invoice. Stock has already been updated.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal after Converting Quotation to Sale */}
      <ReceiptModal
        sale={receiptSale}
        shopProfile={shopProfile}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
};
