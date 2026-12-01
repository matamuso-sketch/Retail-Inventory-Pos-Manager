import React, { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  PackagePlus,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { StockwalkLine, StockwalkReport } from '../../types/retail';
import { ExportResult, isAndroidWebView, shareExportResult } from '../../utils/exportDelivery';
import { findProductAndUnitByQuery, formatUsd, round2 } from '../../utils/packUtils';
import {
  downloadAllStockwalkReportsToExcel,
  downloadStockwalkReportToCsv,
  downloadStockwalkReportToExcel,
} from '../../utils/excelExport';
import { downloadStockwalkReportPdf } from '../../utils/pdfExport';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';

const ADJUSTMENT_REASONS = [
  'Stock In (Found / Extra)',
  'Damage',
  'Shrinkage / Theft',
  'Expired / Spoilage',
  'Internal Use',
  'Other',
];

export const StocktakeManagerView: React.FC = () => {
  const {
    products,
    stockwalks,
    stockAdjustments,
    shopProfile,
    saveStockwalkReport,
    addStockAdjustment,
  } = useRetail();

  const [title, setTitle] = useState(`Stocktake ${new Date().toLocaleDateString()}`);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [scanQuery, setScanQuery] = useState('');
  const [applyToInventory, setApplyToInventory] = useState(true);
  const [selectedReport, setSelectedReport] = useState<StockwalkReport | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [lastExportedFile, setLastExportedFile] = useState<ExportResult | null>(null);

  const runStocktakeExport = async (key: string, fn: () => ExportResult) => {
    const webView = isAndroidWebView();
    setExportingKey(key);
    setBanner('Generating...');
    if (!webView) {
      await new Promise<void>((r) => setTimeout(r, 40));
    }
    try {
      const res = fn();
      setLastExportedFile(res);
      if (webView || res.downloadBlocked) {
        const outcome = await shareExportResult(res);
        setBanner(
          outcome.status === 'shared'
            ? `Report saved & shared (${res.filename})`
            : outcome.status === 'cancelled'
            ? `Report saved (${res.filename}) — Tap Share to send via WhatsApp / Gmail / Save to Files.`
            : outcome.message
        );
      } else {
        setBanner(`Report saved (${res.filename})`);
      }
    } catch {
      setBanner('Export failed. Please try again.');
    } finally {
      setExportingKey(null);
    }
  };

  // Stock Adjustment modal state (moved here from Stockwalk / old Stock Report)
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjProductId, setAdjProductId] = useState('');
  const [adjDirection, setAdjDirection] = useState<'IN' | 'OUT'>('OUT');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('Damage');
  const [adjCustomReason, setAdjCustomReason] = useState('');

  useEffect(() => {
    setCounts((prev) => {
      const next: Record<string, number> = {};
      products.forEach((p) => {
        next[p.id] = prev[p.id] !== undefined ? prev[p.id] : p.stockUnits;
      });
      return next;
    });
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = scanQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [products, scanQuery]);

  const liveTotals = useMemo(() => {
    let systemUnits = 0;
    let countedUnits = 0;
    let varianceValueUsd = 0;
    products.forEach((p) => {
      const counted = Math.max(0, Number(counts[p.id] ?? p.stockUnits) || 0);
      const diff = counted - p.stockUnits;
      systemUnits += p.stockUnits;
      countedUnits += counted;
      varianceValueUsd = round2(varianceValueUsd + diff * p.unitCost);
    });
    return {
      systemUnits,
      countedUnits,
      varianceUnits: countedUnits - systemUnits,
      varianceValueUsd,
    };
  }, [products, counts]);

  const applyScannedCodeToStocktake = (rawCode: string, allowSingleFilteredFallback = false) => {
    const q = rawCode.trim();
    if (!q) return;

    const unitMatch = findProductAndUnitByQuery(products, q);
    const qLower = q.toLowerCase();
    const fallbackProd =
      !unitMatch && allowSingleFilteredFallback
        ? products.find(
            (p) =>
              p.name.toLowerCase().includes(qLower) ||
              (p.sku && p.sku.toLowerCase().includes(qLower))
          ) || (filteredProducts.length === 1 ? filteredProducts[0] : null)
        : null;

    const target = unitMatch?.product || fallbackProd;
    const delta = unitMatch ? Math.max(1, unitMatch.unit.conversionFactor || 1) : 1;
    if (!target) {
      setBanner(`No exact barcode or SKU match for "${q}".`);
      return;
    }

    setCounts((prev) => {
      const current = prev[target.id] ?? target.stockUnits;
      return { ...prev, [target.id]: current + delta };
    });
    setBanner(`Scanned "${target.name}" (+${delta} counted).`);
    setScanQuery('');
  };

  const handleBarcodeScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    applyScannedCodeToStocktake(scanQuery, true);
  };

  const handleSaveAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (products.length === 0) {
      setBanner('Add products first before running a Stocktake.');
      return;
    }
    const lines: StockwalkLine[] = products.map((p) => {
      const countedUnits = Math.max(0, Math.floor(counts[p.id] ?? p.stockUnits));
      const varianceUnits = countedUnits - p.stockUnits;
      return {
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        category: p.category,
        subCategory: p.subCategory || '',
        packSize: p.packSize,
        expectedUnits: p.stockUnits,
        countedUnits,
        varianceUnits,
        unitCost: p.unitCost,
        varianceValueUsd: round2(varianceUnits * p.unitCost),
      };
    });
    const saved = saveStockwalkReport({ title, lines, applyToInventory });
    setSelectedReport(saved);
    setBanner(`Saved "${saved.title}". Tap to view product line details or download Excel.`);
  };

  const handleOpenAdjustment = () => {
    if (products.length === 0) {
      setBanner('Add products first before recording a stock adjustment.');
      return;
    }
    setAdjProductId(products[0].id);
    setAdjDirection('OUT');
    setAdjQty('1');
    setAdjReason('Damage');
    setAdjCustomReason('');
    setAdjOpen(true);
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const rawQty = Math.max(0, Math.floor(Number(adjQty) || 0));
    if (!adjProductId || rawQty <= 0) return;
    const signedDelta = adjDirection === 'IN' ? rawQty : -rawQty;
    const reasonText =
      adjReason === 'Other' ? adjCustomReason.trim() || 'Other adjustment' : adjReason;

    const saved = addStockAdjustment({
      productId: adjProductId,
      qtyDeltaUnits: signedDelta,
      reason: reasonText,
    });

    if (!saved) {
      setBanner('Could not adjust stock below 0 units.');
      return;
    }
    setAdjOpen(false);
    setBanner(
      `Recorded stock adjustment: ${saved.qtyDeltaUnits > 0 ? '+' : ''}${saved.qtyDeltaUnits}u on ${saved.productName} (${formatUsd(saved.valueUsd)} at Cost).`
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Stocktake</h1>
          <p className="text-[12px] text-neutral-400">
            Scan barcode, enter counted qty, check System vs Counted variance, adjust stock &amp; save history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenAdjustment}
            className="h-9 px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
            <span>+ Adjust Stock</span>
          </button>

          {stockwalks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                runStocktakeExport('all-xlsx', () =>
                  downloadAllStockwalkReportsToExcel(stockwalks, shopProfile.shopName)
                )
              }
              className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {exportingKey === 'all-xlsx' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{exportingKey === 'all-xlsx' ? 'Generating...' : 'Download All Excel'}</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] flex flex-wrap justify-between items-center gap-2">
          <span>{banner}</span>
          <div className="flex items-center gap-2 shrink-0">
            {lastExportedFile && (
              <button
                type="button"
                onClick={() => shareExportResult(lastExportedFile)}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3 h-3" />
                <span>Share</span>
              </button>
            )}
            <button type="button" onClick={() => setBanner(null)} className="font-bold cursor-pointer">
              OK
            </button>
          </div>
        </div>
      )}

      {/* Active Stocktake Count Form */}
      <form
        onSubmit={handleSaveAudit}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Stocktake Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
          </div>
          <label className="flex items-center gap-2 min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[12px] text-neutral-200 cursor-pointer">
            <input
              type="checkbox"
              checked={applyToInventory}
              onChange={(e) => setApplyToInventory(e.target.checked)}
              className="accent-emerald-500 w-4 h-4"
            />
            <span>Adjust live system stock when saving</span>
          </label>
        </div>

        {/* Barcode Scanner / Product Search */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Barcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={scanQuery}
              onChange={(e) => setScanQuery(e.target.value)}
              onKeyDown={handleBarcodeScanKeyDown}
              placeholder="Scan barcode or search product..."
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-9 text-[12px] text-white"
            />
            {scanQuery && (
              <button
                type="button"
                onClick={() => setScanQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Scan</span>
          </button>
        </div>

        {/* Live Variance Summary */}
        <div className="grid grid-cols-3 gap-2 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
          <div>
            <span className="text-neutral-400 block">System Qty</span>
            <span className="font-mono font-bold text-white text-[13px]">{liveTotals.systemUnits}</span>
          </div>
          <div>
            <span className="text-neutral-400 block">Counted Qty</span>
            <span className="font-mono font-bold text-emerald-400 text-[13px]">{liveTotals.countedUnits}</span>
          </div>
          <div>
            <span className="text-neutral-400 block">Variance</span>
            <span
              className={`font-mono font-bold text-[13px] ${
                liveTotals.varianceUnits === 0
                  ? 'text-neutral-300'
                  : liveTotals.varianceUnits > 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}
            >
              {liveTotals.varianceUnits > 0 ? `+${liveTotals.varianceUnits}` : liveTotals.varianceUnits} ({formatUsd(liveTotals.varianceValueUsd)})
            </span>
          </div>
        </div>

        {products.length === 0 ? (
          <p className="text-[12px] text-neutral-500 py-3 text-center">
            No products to count yet.
          </p>
        ) : filteredProducts.length === 0 ? (
          <div className="text-[12px] text-neutral-400 py-4 text-center flex items-center justify-center gap-1.5">
            <Search className="w-4 h-4 text-neutral-500" />
            <span>No products match &ldquo;{scanQuery}&rdquo;.</span>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
            {filteredProducts.map((p) => {
              const counted = counts[p.id] ?? p.stockUnits;
              const diff = counted - p.stockUnits;
              return (
                <div
                  key={p.id}
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white truncate">{p.name}</div>
                    <div className="text-neutral-400 font-mono text-[11px]">
                      {p.barcode || p.sku} · System: {p.stockUnits}u · Variance:{' '}
                      <span
                        className={
                          diff === 0
                            ? 'text-neutral-400'
                            : diff > 0
                            ? 'text-emerald-400 font-bold'
                            : 'text-rose-400 font-bold'
                        }
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={counted}
                    onChange={(e) =>
                      setCounts((prev) => ({
                        ...prev,
                        [p.id]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-20 min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-right font-mono font-bold text-white"
                  />
                </div>
              );
            })}
          </div>
        )}

        <button
          type="submit"
          disabled={products.length === 0}
          className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-400 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {products.length === 0 ? 'Add 1 product to save' : 'Complete & Save Stocktake'}
          </span>
        </button>
      </form>

      {/* Recent Stock Adjustments */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2 text-[12px]">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white">
            Stock Adjustments ({stockAdjustments.length})
          </span>
          <button
            type="button"
            onClick={handleOpenAdjustment}
            className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
          >
            + Record Adjustment
          </button>
        </div>

        {stockAdjustments.length === 0 ? (
          <p className="text-neutral-500 text-[12px]">
            No manual stock adjustments recorded yet.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {stockAdjustments.slice(0, 15).map((adj) => (
              <div
                key={adj.id}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {adj.productName}{' '}
                    <span className="text-neutral-400 font-normal">({adj.category})</span>
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {adj.reason} · {adj.recordedBy} · {new Date(adj.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div
                    className={`font-bold ${
                      adj.qtyDeltaUnits > 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {adj.qtyDeltaUnits > 0 ? `+${adj.qtyDeltaUnits}` : adj.qtyDeltaUnits} units
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {formatUsd(adj.valueUsd)} cost
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Stocktake History */}
      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">
          Stocktake History ({stockwalks.length})
        </h2>
        {stockwalks.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            <ClipboardCheck className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            No saved stocktakes yet.
          </div>
        ) : (
          stockwalks.map((rep) => (
            <div
              key={rep.id}
              onClick={() =>
                setSelectedReport(selectedReport?.id === rep.id ? null : rep)
              }
              className="bg-neutral-900 hover:bg-neutral-800/70 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px] cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-bold text-white">{rep.title}</div>
                  <div className="text-neutral-400">
                    {new Date(rep.createdAt).toLocaleString()} · By {rep.createdBy} ·{' '}
                    {rep.items.length} products
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <span
                    className={`font-mono font-bold mr-1 ${
                      rep.totalVarianceValueUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatUsd(rep.totalVarianceValueUsd)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      runStocktakeExport(`pdf-${rep.id}`, () =>
                        downloadStockwalkReportPdf(rep, shopProfile)
                      );
                    }}
                    className="h-8 px-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <FileDown className="w-3 h-3" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      runStocktakeExport(`xlsx-${rep.id}`, () =>
                        downloadStockwalkReportToExcel(rep, shopProfile.shopName)
                      );
                    }}
                    className="h-8 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      runStocktakeExport(`csv-${rep.id}`, () =>
                        downloadStockwalkReportToCsv(rep, shopProfile.shopName)
                      );
                    }}
                    className="h-8 px-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-sky-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Line Details Breakdown */}
              {selectedReport?.id === rep.id && (
                <div
                  className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 overflow-x-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <table className="w-full text-left text-[11px]">
                    <thead className="text-neutral-400 border-b border-neutral-800">
                      <tr>
                        <th className="py-1.5 pr-2">Product</th>
                        <th className="py-1.5 px-2 text-right">Sys</th>
                        <th className="py-1.5 px-2 text-right">Count</th>
                        <th className="py-1.5 px-2 text-right">Diff</th>
                        <th className="py-1.5 pl-2 text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800 font-mono">
                      {rep.items.map((it) => (
                        <tr key={it.productId}>
                          <td className="py-1.5 pr-2 font-sans font-semibold text-white">
                            {it.productName}
                          </td>
                          <td className="py-1.5 px-2 text-right">{it.expectedUnits}</td>
                          <td className="py-1.5 px-2 text-right">{it.countedUnits}</td>
                          <td
                            className={`py-1.5 px-2 text-right ${
                              it.varianceUnits === 0
                                ? 'text-neutral-400'
                                : it.varianceUnits > 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {it.varianceUnits > 0 ? `+${it.varianceUnits}` : it.varianceUnits}
                          </td>
                          <td className="py-1.5 pl-2 text-right text-neutral-200">
                            {formatUsd(it.varianceValueUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Stock Adjustment Modal */}
      {adjOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-neutral-950 px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-emerald-400" />
                <h3 className="text-[14px] font-bold text-white">Record Stock Adjustment</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdjOpen(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustment} className="p-4 space-y-3 text-[13px]">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Product
                </label>
                <select
                  value={adjProductId}
                  onChange={(e) => setAdjProductId(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category} · {p.stockUnits}u @ {formatUsd(p.unitCost)}/u)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjDirection('IN');
                    if (adjReason === 'Damage') setAdjReason('Stock In (Found / Extra)');
                  }}
                  className={`min-h-[40px] rounded-xl font-bold border cursor-pointer text-[12px] ${
                    adjDirection === 'IN'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                  }`}
                >
                  + Stock In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjDirection('OUT');
                    if (adjReason === 'Stock In (Found / Extra)') setAdjReason('Damage');
                  }}
                  className={`min-h-[40px] rounded-xl font-bold border cursor-pointer text-[12px] ${
                    adjDirection === 'OUT'
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                  }`}
                >
                  - Out / Damage / Shrink
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Units
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Reason
                  </label>
                  <select
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white text-[12px]"
                  >
                    {ADJUSTMENT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {adjReason === 'Other' && (
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Custom Reason
                  </label>
                  <input
                    type="text"
                    required
                    value={adjCustomReason}
                    onChange={(e) => setAdjCustomReason(e.target.value)}
                    placeholder="Enter adjustment reason"
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAdjOpen(false)}
                  className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        title="Scan Stocktake Barcode"
        onDetected={(code) => applyScannedCodeToStocktake(code, false)}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
