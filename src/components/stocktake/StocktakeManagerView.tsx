import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { StocktakeSession, VarianceReason } from '../../types';
import { exportStocktakeCsv } from '../../utils/stocktake';
import { playScannerBeep } from '../../utils/audio';
import { CancelStocktakeModal } from './CancelStocktakeModal';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  ScanBarcode,
  Search,
  Filter,
  Download,
  Play,
  Pause,
  Plus,
  Minus,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Package,
  FileSpreadsheet,
  History,
  ShieldCheck,
  Building,
  ArrowRight,
} from 'lucide-react';

interface StocktakeManagerViewProps {
  onOpenStartModal: () => void;
  onOpenFinaliseModal: () => void;
  onViewCertificate: (session: StocktakeSession) => void;
}

export const StocktakeManagerView: React.FC<StocktakeManagerViewProps> = ({
  onOpenStartModal,
  onOpenFinaliseModal,
  onViewCertificate,
}) => {
  const {
    activeStocktake,
    startStocktake,
    stocktakeHistory,
    updateStocktakeCount,
    batchUpdateStocktakeCounts,
    markAllUncountedAsExpected,
    markAllUncountedAsZero,
    pauseStocktake,
    resumeStocktake,
    cancelStocktake,
    products,
  } = useRetail();

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'AUDIT_ITEMS' | 'HISTORY'>('AUDIT_ITEMS');
  const [filterStatus, setFilterStatus] = useState<
    'ALL' | 'UNCOUNTED' | 'VARIANCES' | 'SHORTAGE' | 'OVERAGE' | 'BALANCED'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Barcode quick scan state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanQty, setScanQty] = useState(1);
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const categories = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category)));
  }, [products]);

  // Active items list
  const rawItems = useMemo(() => {
    if (!activeStocktake) return [];
    return Object.values(activeStocktake.items);
  }, [activeStocktake]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return rawItems.filter((item) => {
      // Category filter
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
        return false;
      }

      // Status filter
      if (filterStatus === 'UNCOUNTED') {
        if (item.isCounted && item.countedStock !== undefined) return false;
      } else if (filterStatus === 'VARIANCES') {
        if (!item.isCounted || item.varianceQty === 0) return false;
      } else if (filterStatus === 'SHORTAGE') {
        if (!item.isCounted || item.varianceQty >= 0) return false;
      } else if (filterStatus === 'OVERAGE') {
        if (!item.isCounted || item.varianceQty <= 0) return false;
      } else if (filterStatus === 'BALANCED') {
        if (!item.isCounted || item.varianceQty !== 0) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.productName.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.barcode.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [rawItems, selectedCategory, filterStatus, searchQuery]);

  // Handle barcode quick entry
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStocktake || !barcodeInput.trim()) return;

    const trimmed = barcodeInput.trim();
    const item = rawItems.find(
      (i) =>
        i.barcode.toLowerCase() === trimmed.toLowerCase() ||
        i.sku.toLowerCase() === trimmed.toLowerCase()
    );

    if (!item) {
      setScanFeedback({
        type: 'error',
        text: `No matching product found for code "${trimmed}".`,
      });
      return;
    }

    const currentCount = item.countedStock ?? 0;
    const newCount = currentCount + scanQty;
    updateStocktakeCount(item.productId, newCount);
    playScannerBeep();

    setScanFeedback({
      type: 'success',
      text: `Counted "${item.productName}" (+${scanQty} ${item.unit}s). Total: ${newCount} (Variance: ${
        newCount - item.expectedStock
      })`,
    });
    setBarcodeInput('');
  };

  // If no active stocktake session exists - Prompt to Request Activation First
  if (!activeStocktake) {
    return (
      <div className="space-y-6">
        {/* Header with Inactive Status Badge */}
        <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                STATUS: INACTIVE &bull; ACTIVATION REQUIRED
              </span>
              <span className="text-xs text-neutral-400">&bull;</span>
              <span className="text-xs text-neutral-500">Physical Inventory Auditing</span>
            </div>
            <h1 className="text-2xl font-bold text-neutral-900 mt-1">Stocktake Mode</h1>
            <p className="text-sm text-neutral-500 mt-1">
              Stocktake Mode must be activated first before conducting physical counts, locking inventory baselines, or recording variance adjustments.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              id="btn-request-activate-stocktake"
              onClick={onOpenStartModal}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Scale className="w-4 h-4" />
              <span>Request to Activate Stocktake Mode</span>
            </button>
          </div>
        </div>

        {/* Primary Activation Request Card */}
        <div className="bg-white rounded-xl border border-neutral-200 shadow-xs p-8 max-w-3xl mx-auto space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
            <Scale className="w-8 h-8" />
          </div>

          <div>
            <span className="text-xs font-bold tracking-wider text-amber-700 uppercase bg-amber-100/70 px-3 py-1 rounded-full border border-amber-200">
              Activation Required
            </span>
            <h2 className="text-xl font-bold text-neutral-900 mt-3">
              Stocktake Mode is Currently Inactive
            </h2>
            <p className="text-sm text-neutral-600 mt-2 max-w-lg mx-auto">
              Please request and confirm activation of Stocktake Mode before initiating audits. Activation captures an immutable snapshot of current book inventory across all store SKUs, unlocks rapid barcode auditing, and enables real-time variance calculation at wholesale cost price.
            </p>
          </div>

          {/* 3-Step Protocol Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
                Step 1 &bull; Snapshot
              </span>
              <span className="text-xs font-semibold text-neutral-900 block">Baseline Freeze</span>
              <p className="text-[11px] text-neutral-500">
                Locks expected book quantity across {products.length} SKUs or selected categories.
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1">
              <span className="text-[11px] font-bold text-sky-700 uppercase tracking-wider block">
                Step 2 &bull; Count
              </span>
              <span className="text-xs font-semibold text-neutral-900 block">Physical Audit</span>
              <p className="text-[11px] text-neutral-500">
                Rapid barcode scans, case/pack multipliers, and real-time discrepancy detection.
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">
                Step 3 &bull; Reconcile
              </span>
              <span className="text-xs font-semibold text-neutral-900 block">Certify &amp; Post</span>
              <p className="text-[11px] text-neutral-500">
                Manager sign-off, inventory book updates, and official Certificate of Audit.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              id="btn-activate-stocktake-primary"
              onClick={onOpenStartModal}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold shadow-md cursor-pointer transition-all flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Request &amp; Activate Stocktake Mode</span>
            </button>

            <button
              id="btn-quick-activate-stocktake"
              onClick={() => {
                startStocktake(
                  'Storewide Physical Stocktake & Aisle Audit',
                  'Marcus Sterling (Lead Auditor)',
                  'ALL_STORE'
                );
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white rounded-lg text-sm font-semibold border border-neutral-700 transition-colors flex items-center justify-center space-x-2 cursor-pointer"
            >
              <span>Quick-Activate Storewide Audit</span>
              <ArrowRight className="w-4 h-4 text-neutral-400" />
            </button>
          </div>
        </div>

        {/* Historical Sessions if any */}
        {stocktakeHistory.length > 0 && (
          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            <div className="p-4 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-900 flex items-center space-x-2">
                <History className="w-4 h-4 text-neutral-500" />
                <span>Finalised Stocktake History ({stocktakeHistory.length})</span>
              </h3>
            </div>
            <div className="divide-y divide-neutral-200">
              {stocktakeHistory.map((hist) => (
                <div
                  key={hist.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50 transition-colors"
                >
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono font-bold text-neutral-900">{hist.sessionNumber}</span>
                      <span className="text-xs text-neutral-500">&bull;</span>
                      <span className="font-semibold text-neutral-800">{hist.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          hist.status === 'CANCELLED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {hist.status}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-500 mt-1 flex flex-wrap gap-x-3">
                      <span>Auditor: {hist.auditorName}</span>
                      <span>Sign-Off: {hist.managerSignOff}</span>
                      <span>
                        Date: {hist.finalisedAt ? new Date(hist.finalisedAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className="text-right text-xs">
                      <div className="font-mono font-bold text-neutral-900">
                        {hist.summary.netVarianceValuation >= 0 ? '+' : ''}$
                        {hist.summary.netVarianceValuation.toFixed(2)}
                      </div>
                      <div className="text-neutral-500">
                        {hist.summary.shortageSkus + hist.summary.overageSkus} variances reconciled
                      </div>
                    </div>
                    <button
                      onClick={() => onViewCertificate(hist)}
                      className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-md text-xs font-semibold cursor-pointer"
                    >
                      View Certificate
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const { summary, sessionNumber, title, status, auditorName, startedAt } = activeStocktake;
  const isPaused = status === 'PAUSED';
  const percentComplete =
    summary.totalSkus > 0 ? Math.round((summary.countedSkus / summary.totalSkus) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Active Session Header Banner */}
      <div className="bg-neutral-900 text-white p-6 rounded-xl border border-neutral-800 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <span
                className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded tracking-wider ${
                  isPaused
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {isPaused ? 'STOCKTAKE PAUSED' : 'STOCKTAKE IN PROGRESS'}
              </span>
              <span className="font-mono text-xs text-neutral-400">{sessionNumber}</span>
              <span className="text-neutral-600">&bull;</span>
              <span className="text-xs text-neutral-400">
                Started {new Date(startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            <h1 className="text-2xl font-bold text-white mt-1.5">{title}</h1>
            <p className="text-xs text-neutral-400 mt-1">
              Lead Auditor: <strong className="text-white">{auditorName}</strong> &bull; Baseline book
              quantities frozen for audit verification.
            </p>
          </div>

          {/* Top Session Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {isPaused ? (
              <button
                onClick={resumeStocktake}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Resume Audit</span>
              </button>
            ) : (
              <button
                onClick={pauseStocktake}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </button>
            )}

            <button
              onClick={() => exportStocktakeCsv(activeStocktake)}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>

            <button
              id="btn-stocktake-finalise-main"
              onClick={onOpenFinaliseModal}
              className="inline-flex items-center space-x-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-md transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Finalise Stocktake</span>
            </button>

            <button
              id="btn-stocktake-cancel-main"
              onClick={() => setIsCancelModalOpen(true)}
              className="px-3 py-2 text-xs text-neutral-400 hover:text-rose-400 transition-colors cursor-pointer"
            >
              Cancel Session
            </button>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-neutral-800">
          <div className="p-3 bg-neutral-800/80 rounded-lg border border-neutral-700">
            <div className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wide">
              Counted Progress
            </div>
            <div className="text-xl font-bold text-white mt-1">
              {summary.countedSkus} <span className="text-xs text-neutral-400 font-normal">/ {summary.totalSkus} SKUs</span>
            </div>
            <div className="w-full bg-neutral-700 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className={`h-full ${isPaused ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${percentComplete}%` }}
              />
            </div>
          </div>

          <div className="p-3 bg-neutral-800/80 rounded-lg border border-neutral-700">
            <div className="text-[11px] font-semibold text-rose-400 uppercase tracking-wide flex items-center justify-between">
              <span>Shrinkage Loss</span>
              <TrendingDown className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-bold text-rose-400 mt-1 font-mono">
              -${summary.totalShortageValuation.toFixed(2)}
            </div>
            <div className="text-[11px] text-neutral-400 mt-1">
              {summary.shortageSkus} SKU shortages
            </div>
          </div>

          <div className="p-3 bg-neutral-800/80 rounded-lg border border-neutral-700">
            <div className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wide flex items-center justify-between">
              <span>Surplus Gain</span>
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-bold text-emerald-400 mt-1 font-mono">
              +${summary.totalOverageValuation.toFixed(2)}
            </div>
            <div className="text-[11px] text-neutral-400 mt-1">
              {summary.overageSkus} SKU overages
            </div>
          </div>

          <div className="p-3 bg-neutral-800/80 rounded-lg border border-neutral-700">
            <div className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wide">
              Net Financial Impact
            </div>
            <div
              className={`text-xl font-bold mt-1 font-mono ${
                summary.netVarianceValuation < 0
                  ? 'text-rose-400'
                  : summary.netVarianceValuation > 0
                  ? 'text-emerald-400'
                  : 'text-neutral-200'
              }`}
            >
              {summary.netVarianceValuation >= 0 ? '+' : ''}$
              {summary.netVarianceValuation.toFixed(2)}
            </div>
            <div className="text-[11px] text-neutral-400 mt-1">
              {summary.shortageSkus + summary.overageSkus} total variances
            </div>
          </div>
        </div>
      </div>

      {/* Barcode Quick Count Station */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
        <form onSubmit={handleBarcodeSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center space-x-2 text-neutral-700 flex-shrink-0">
            <ScanBarcode className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-bold uppercase tracking-wider">Fast Scan-to-Count:</span>
          </div>

          <div className="relative flex-1">
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan barcode or type SKU / Barcode then press Enter..."
              className="w-full pl-3 pr-24 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-semibold text-neutral-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center space-x-1">
              <span className="text-[10px] text-neutral-500">Qty:</span>
              <input
                type="number"
                min={1}
                value={scanQty}
                onChange={(e) => setScanQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-12 px-1.5 py-0.5 bg-white border border-neutral-300 rounded text-[11px] font-mono font-bold text-center"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            Add Count
          </button>
        </form>

        {scanFeedback && (
          <div
            className={`mt-2.5 p-2.5 rounded-lg text-xs flex items-center space-x-2 ${
              scanFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {scanFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{scanFeedback.text}</span>
          </div>
        )}
      </div>

      {/* Filter Toolbar & Batch Operations */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Filter Status Tabs */}
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setFilterStatus('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'ALL'
                  ? 'bg-neutral-900 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              All SKUs ({rawItems.length})
            </button>
            <button
              onClick={() => setFilterStatus('UNCOUNTED')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'UNCOUNTED'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              Uncounted ({summary.uncountedSkus})
            </button>
            <button
              onClick={() => setFilterStatus('VARIANCES')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'VARIANCES'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              All Variances ({summary.shortageSkus + summary.overageSkus})
            </button>
            <button
              onClick={() => setFilterStatus('SHORTAGE')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'SHORTAGE'
                  ? 'bg-rose-700 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              Shortages ({summary.shortageSkus})
            </button>
            <button
              onClick={() => setFilterStatus('OVERAGE')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'OVERAGE'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              Overages ({summary.overageSkus})
            </button>
            <button
              onClick={() => setFilterStatus('BALANCED')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                filterStatus === 'BALANCED'
                  ? 'bg-neutral-700 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              Balanced ({summary.balancedSkus})
            </button>
          </div>

          {/* Batch Quick Buttons */}
          <div className="flex items-center space-x-2">
            <button
              onClick={markAllUncountedAsExpected}
              title="Set all uncounted items to match baseline book stock"
              className="px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            >
              Match Uncounted to Expected
            </button>
            <button
              onClick={() => {
                if (window.confirm('Set physical count of all uncounted items to 0?')) {
                  markAllUncountedAsZero();
                }
              }}
              title="Set all uncounted items to 0 (assume shrinkage write-off)"
              className="px-2.5 py-1.5 bg-neutral-100 hover:bg-rose-50 hover:text-rose-700 text-neutral-700 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            >
              Set Uncounted to 0
            </button>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-neutral-100">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by product name, SKU, or barcode..."
              className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-md text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-neutral-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2.5 py-1.5 bg-neutral-50 border border-neutral-200 rounded-md text-xs font-medium text-neutral-700 focus:outline-hidden"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Stocktake Variance & Counting Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-neutral-100 text-neutral-700 font-semibold border-b border-neutral-200">
              <tr>
                <th className="px-4 py-3">Product / SKU</th>
                <th className="px-3 py-3 text-right">Cost Price</th>
                <th className="px-3 py-3 text-right">Book Expected</th>
                <th className="px-4 py-3 text-center min-w-[220px]">Physical Count Input</th>
                <th className="px-3 py-3 text-right">Variance Qty</th>
                <th className="px-3 py-3 text-right">Valuation Impact</th>
                <th className="px-4 py-3 min-w-[180px]">Variance Reason & Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                    No items match the selected filter criteria.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isCounted = item.isCounted && item.countedStock !== undefined;
                  const varianceQty = isCounted ? item.varianceQty : 0;
                  const varianceVal = isCounted ? item.varianceValuation : 0;

                  return (
                    <tr
                      key={item.productId}
                      className={`hover:bg-neutral-50/80 transition-colors ${
                        !isCounted
                          ? 'bg-amber-50/20'
                          : varianceQty < 0
                          ? 'bg-rose-50/20'
                          : varianceQty > 0
                          ? 'bg-emerald-50/20'
                          : ''
                      }`}
                    >
                      {/* Product details */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-neutral-900">{item.productName}</div>
                        <div className="flex items-center space-x-2 text-[10px] text-neutral-500 font-mono mt-0.5">
                          <span>SKU: {item.sku}</span>
                          <span>&bull;</span>
                          <span>Barcode: {item.barcode}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 mt-1">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-neutral-100 text-neutral-600 font-medium">
                            {item.category}
                          </span>
                          {item.packSize && item.packSize > 1 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 font-medium border border-blue-200">
                              Pack of {item.packSize}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cost Price */}
                      <td className="px-3 py-3 text-right font-mono text-neutral-700 font-medium">
                        ${item.costPrice.toFixed(2)}
                      </td>

                      {/* Expected Book Stock */}
                      <td className="px-3 py-3 text-right font-mono text-neutral-800 font-bold">
                        {item.expectedStock}{' '}
                        <span className="text-[10px] font-normal text-neutral-500">
                          {item.unit}s
                        </span>
                      </td>

                      {/* Physical Count Input Control */}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center space-x-1">
                          {/* Decrement */}
                          <button
                            type="button"
                            onClick={() => {
                              const cur = item.countedStock ?? item.expectedStock;
                              updateStocktakeCount(item.productId, Math.max(0, cur - 1));
                            }}
                            className="w-7 h-7 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                          >
                            <Minus className="w-3 h-3" />
                          </button>

                          {/* Manual Input */}
                          <input
                            type="number"
                            min={0}
                            value={item.countedStock ?? ''}
                            placeholder="Count..."
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '') {
                                updateStocktakeCount(item.productId, 0);
                              } else {
                                updateStocktakeCount(item.productId, Math.max(0, parseInt(val) || 0));
                              }
                            }}
                            className={`w-20 px-2 py-1 text-center font-mono font-bold text-xs rounded border transition-colors ${
                              !isCounted
                                ? 'bg-white border-amber-300 text-neutral-500 placeholder-amber-400'
                                : varianceQty === 0
                                ? 'bg-white border-neutral-300 text-neutral-900'
                                : varianceQty < 0
                                ? 'bg-rose-50 border-rose-300 text-rose-800'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            }`}
                          />

                          {/* Increment */}
                          <button
                            type="button"
                            onClick={() => {
                              const cur = item.countedStock ?? item.expectedStock;
                              updateStocktakeCount(item.productId, cur + 1);
                            }}
                            className="w-7 h-7 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>

                          {/* Pack Size Increment button if packSize > 1 */}
                          {item.packSize && item.packSize > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const cur = item.countedStock ?? item.expectedStock;
                                updateStocktakeCount(item.productId, cur + (item.packSize || 1));
                              }}
                              title={`Add 1 pack (+${item.packSize} units)`}
                              className="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold cursor-pointer"
                            >
                              +{item.packSize}
                            </button>
                          )}

                          {/* Match button */}
                          <button
                            type="button"
                            onClick={() => updateStocktakeCount(item.productId, item.expectedStock)}
                            title="Set physical count equal to expected book stock"
                            className="px-2 py-1 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-600 text-[10px] font-semibold cursor-pointer"
                          >
                            Match
                          </button>
                        </div>

                        <div className="text-center mt-1">
                          {!isCounted ? (
                            <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                              Uncounted
                            </span>
                          ) : (
                            <span className="text-[10px] text-neutral-400">
                              Audited {item.countedAt ? new Date(item.countedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Variance Quantity */}
                      <td className="px-3 py-3 text-right font-mono font-bold">
                        {!isCounted ? (
                          <span className="text-neutral-400">&mdash;</span>
                        ) : varianceQty === 0 ? (
                          <span className="text-neutral-500">0</span>
                        ) : varianceQty < 0 ? (
                          <span className="text-rose-600">{varianceQty}</span>
                        ) : (
                          <span className="text-emerald-600">+{varianceQty}</span>
                        )}
                      </td>

                      {/* Valuation Impact */}
                      <td className="px-3 py-3 text-right font-mono font-bold">
                        {!isCounted ? (
                          <span className="text-neutral-400">&mdash;</span>
                        ) : varianceVal === 0 ? (
                          <span className="text-neutral-500">$0.00</span>
                        ) : varianceVal < 0 ? (
                          <span className="text-rose-600">-${Math.abs(varianceVal).toFixed(2)}</span>
                        ) : (
                          <span className="text-emerald-600">+${varianceVal.toFixed(2)}</span>
                        )}
                      </td>

                      {/* Variance Reason & Notes */}
                      <td className="px-4 py-3 space-y-1">
                        {isCounted && varianceQty !== 0 ? (
                          <>
                            <select
                              value={item.varianceReason || (varianceQty < 0 ? 'THEFT_SHRINKAGE' : 'SURPLUS_FOUND')}
                              onChange={(e) =>
                                updateStocktakeCount(
                                  item.productId,
                                  item.countedStock ?? item.expectedStock,
                                  e.target.value as VarianceReason,
                                  item.notes
                                )
                              }
                              className="w-full px-2 py-1 bg-white border border-neutral-300 rounded text-[11px] font-medium text-neutral-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                            >
                              <option value="THEFT_SHRINKAGE">Theft / Shrinkage</option>
                              <option value="DAMAGE_SPOILAGE">Damage / Spoilage</option>
                              <option value="RECEIVING_DISCREPANCY">Receiving Discrepancy</option>
                              <option value="ADMINISTRATIVE_MISCOUNT">Admin Miscount</option>
                              <option value="SURPLUS_FOUND">Surplus Found</option>
                              <option value="OTHER">Other Reason</option>
                            </select>

                            <input
                              type="text"
                              value={item.notes || ''}
                              placeholder="Auditor notes..."
                              onChange={(e) =>
                                updateStocktakeCount(
                                  item.productId,
                                  item.countedStock ?? item.expectedStock,
                                  item.varianceReason,
                                  e.target.value
                                )
                              }
                              className="w-full px-2 py-1 bg-white border border-neutral-200 rounded text-[10px] text-neutral-700 placeholder-neutral-400 focus:outline-hidden"
                            />
                          </>
                        ) : (
                          <span className="text-[11px] text-neutral-400 italic">
                            {isCounted ? 'Zero discrepancy' : 'Pending count'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info bar */}
        <div className="p-4 bg-neutral-50 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-600">
          <div>
            Showing <strong className="text-neutral-900">{filteredItems.length}</strong> of{' '}
            <strong className="text-neutral-900">{rawItems.length}</strong> items in current audit session
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={onOpenFinaliseModal}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer transition-colors shadow-xs flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Finalise Stocktake</span>
            </button>
          </div>
        </div>
      </div>

      <CancelStocktakeModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        activeStocktake={activeStocktake}
        onConfirmCancel={(reason) => {
          cancelStocktake(reason);
          setIsCancelModalOpen(false);
        }}
      />
    </div>
  );
};
