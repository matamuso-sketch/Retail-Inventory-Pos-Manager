import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Download, FileSpreadsheet } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { StockwalkLine, StockwalkReport } from '../../types/retail';
import { formatUsd, round2 } from '../../utils/packUtils';
import {
  downloadAllStockwalkReportsToExcel,
  downloadStockwalkReportToExcel,
} from '../../utils/excelExport';

export const StocktakeManagerView: React.FC = () => {
  const { products, stockwalks, shopProfile, saveStockwalkReport } = useRetail();
  const [title, setTitle] = useState(`Stockwalk ${new Date().toLocaleDateString()}`);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [applyToInventory, setApplyToInventory] = useState(true);
  const [selectedReport, setSelectedReport] = useState<StockwalkReport | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, number> = {};
    products.forEach((p) => {
      initial[p.id] = p.stockUnits;
    });
    setCounts(initial);
  }, [products]);

  const handleSaveAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (products.length === 0) {
      setBanner('Add products first before running a Stockwalk.');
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Stockwalk Audit</h1>
          <p className="text-[12px] text-neutral-400">
            Physical count by unit, click any report for line details, download to Excel
          </p>
        </div>

        {stockwalks.length > 0 && (
          <button
            type="button"
            onClick={() =>
              downloadAllStockwalkReportsToExcel(stockwalks, shopProfile.shopName)
            }
            className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download All Excel</span>
          </button>
        )}
      </div>

      {banner && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* Active Stockwalk Count Form */}
      <form
        onSubmit={handleSaveAudit}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Stockwalk Title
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
            <span>Update live product stock after saving</span>
          </label>
        </div>

        {products.length === 0 ? (
          <p className="text-[12px] text-neutral-500 py-3 text-center">
            No products to count yet.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
            {products.map((p) => {
              const counted = counts[p.id] ?? p.stockUnits;
              const diff = counted - p.stockUnits;
              return (
                <div
                  key={p.id}
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white truncate">{p.name}</div>
                    <div className="text-neutral-400 font-mono">
                      Expected: {p.stockUnits}u · Variance:{' '}
                      <span
                        className={
                          diff === 0
                            ? 'text-neutral-400'
                            : diff > 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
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
          className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Complete &amp; Save Stockwalk</span>
        </button>
      </form>

      {/* Saved Reports List (Click any report to view line details + Download Excel) */}
      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">
          Stockwalk Reports ({stockwalks.length})
        </h2>
        {stockwalks.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            <ClipboardCheck className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            No saved stockwalk reports yet.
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
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono font-bold ${
                      rep.totalVarianceValueUsd === 0
                        ? 'text-emerald-400'
                        : rep.totalVarianceValueUsd > 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatUsd(rep.totalVarianceValueUsd)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      downloadStockwalkReportToExcel(rep, shopProfile.shopName);
                    }}
                    className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel</span>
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
    </div>
  );
};
