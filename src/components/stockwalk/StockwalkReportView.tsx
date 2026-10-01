import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { StockwalkItem, StockwalkSummary } from '../../types';
import { StockwalkReconcileModal } from './StockwalkReconcileModal';
import { playScannerBeep, playSuccessChime } from '../../utils/audio';
import {
  Scale,
  Search,
  Filter,
  Download,
  Printer,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Boxes,
  DollarSign,
  ScanBarcode,
  Calendar,
  Layers,
  ArrowRight,
  ShieldAlert,
  SlidersHorizontal,
  Check,
  FileSpreadsheet,
  ChevronDown,
  X,
} from 'lucide-react';

interface StockwalkReportViewProps {
  onNavigateToInventory?: () => void;
  onNavigateToStocktake?: () => void;
  onOpenQuickScan?: () => void;
}

type TimeframeOption = 'ALL' | 'TODAY' | '7DAYS' | '30DAYS';
type VarianceFilterOption = 'ALL' | 'DISCREPANCIES' | 'SHORTAGE' | 'OVERAGE' | 'BALANCED';

export const StockwalkReportView: React.FC<StockwalkReportViewProps> = ({
  onNavigateToInventory,
  onNavigateToStocktake,
  onOpenQuickScan,
}) => {
  const { products, stockMovements, reconcileStockwalk } = useRetail();

  // Filters & State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [varianceFilter, setVarianceFilter] = useState<VarianceFilterOption>('ALL');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('ALL');
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [quickBarcodeInput, setQuickBarcodeInput] = useState('');
  const [lastScannedSku, setLastScannedSku] = useState<string | null>(null);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [exportNotification, setExportNotification] = useState<{
    filename: string;
    count: number;
    mode: 'ALL' | 'FILTERED';
  } | null>(null);

  // Physical count state: map of productId -> physicalCount
  // Seed with realistic physical counts so variances are demonstrated immediately
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    products.forEach((p) => {
      if (p.id === 'prod-1') {
        // Espresso beans: 6 physical count vs 7 expected (-1 shortage)
        initial[p.id] = 6;
      } else if (p.id === 'prod-3') {
        // USB-C cable: 19 physical count vs 18 expected (+1 overage)
        initial[p.id] = 19;
      } else if (p.id === 'prod-8') {
        // Soy candle: 13 physical count vs 14 expected (-1 shortage)
        initial[p.id] = 13;
      } else {
        initial[p.id] = p.stock;
      }
    });
    return initial;
  });

  // Calculate cutoff timestamp for timeframe
  const timeframeCutoff = useMemo(() => {
    const now = new Date();
    if (timeframe === 'TODAY') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return startOfDay.toISOString();
    }
    if (timeframe === '7DAYS') {
      const past = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return past.toISOString();
    }
    if (timeframe === '30DAYS') {
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return past.toISOString();
    }
    return null; // ALL
  }, [timeframe]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.category));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  // Compile Stockwalk data per product
  const stockwalkItems: StockwalkItem[] = useMemo(() => {
    return products.map((product) => {
      // Filter movements related to this product within timeframe
      const itemMovements = stockMovements.filter((m) => {
        if (m.productId !== product.id) return false;
        if (!timeframeCutoff) return true;
        return new Date(m.timestamp) >= new Date(timeframeCutoff);
      });

      // Stock Added: GRN_RECEIPT or BARCODE_QUICK_IN
      let stockAdded = 0;
      // Sales: SALE (stored with negative quantityChange)
      let salesQty = 0;
      // Adjustments: DAMAGE_WASTE, MANUAL_ADJUSTMENT, RETURN, BARCODE_QUICK_OUT, STOCKWALK_RECONCILIATION
      let adjustmentsQty = 0;

      let lastMovementDate: string | undefined;

      itemMovements.forEach((m) => {
        if (!lastMovementDate || new Date(m.timestamp) > new Date(lastMovementDate)) {
          lastMovementDate = m.timestamp;
        }

        if (m.type === 'GRN_RECEIPT' || m.type === 'BARCODE_QUICK_IN') {
          stockAdded += Math.max(0, m.quantityChange);
        } else if (m.type === 'SALE') {
          salesQty += Math.abs(m.quantityChange);
        } else {
          adjustmentsQty += m.quantityChange;
        }
      });

      // Expected Closing Stock = current book stock in system
      const expectedStock = product.stock;

      // Mathematical derivation:
      // Expected = Opening + Added - Sales + Adjustments
      // Therefore Opening = Expected - Added + Sales - Adjustments
      let openingStock = expectedStock - stockAdded + salesQty - adjustmentsQty;
      if (openingStock < 0) openingStock = 0;

      // Physical Count: check state or default to expected
      const physicalCount =
        physicalCounts[product.id] !== undefined ? physicalCounts[product.id] : expectedStock;

      const varianceQty = physicalCount - expectedStock;
      const varianceValuation = varianceQty * product.costPrice;
      const variancePercent =
        expectedStock > 0 ? (varianceQty / expectedStock) * 100 : varianceQty === 0 ? 0 : 100;

      let status: 'BALANCED' | 'SHORTAGE' | 'OVERAGE' = 'BALANCED';
      if (varianceQty < 0) status = 'SHORTAGE';
      else if (varianceQty > 0) status = 'OVERAGE';

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        barcode: product.barcode,
        category: product.category,
        unit: product.unit,
        costPrice: product.costPrice,
        sellingPrice: product.sellingPrice,
        openingStock,
        openingValuation: openingStock * product.costPrice,
        stockAdded,
        stockAddedValuation: stockAdded * product.costPrice,
        salesQty,
        salesValuation: salesQty * product.costPrice,
        adjustmentsQty,
        adjustmentsValuation: adjustmentsQty * product.costPrice,
        expectedStock,
        expectedValuation: expectedStock * product.costPrice,
        physicalCount,
        physicalValuation: physicalCount * product.costPrice,
        varianceQty,
        varianceValuation,
        variancePercent,
        status,
        lastMovementDate,
      };
    });
  }, [products, stockMovements, timeframeCutoff, physicalCounts]);

  // Overall Report Summary
  const summary: StockwalkSummary = useMemo(() => {
    let openingValuation = 0;
    let stockAddedValuation = 0;
    let salesValuation = 0;
    let adjustmentsValuation = 0;
    let expectedValuation = 0;
    let physicalValuation = 0;
    let netVarianceValuation = 0;
    let totalShortageValuation = 0;
    let totalOverageValuation = 0;
    let balancedSkus = 0;
    let shortageSkus = 0;
    let overageSkus = 0;

    stockwalkItems.forEach((item) => {
      openingValuation += item.openingValuation;
      stockAddedValuation += item.stockAddedValuation;
      salesValuation += item.salesValuation;
      adjustmentsValuation += item.adjustmentsValuation;
      expectedValuation += item.expectedValuation;
      physicalValuation += item.physicalValuation;
      netVarianceValuation += item.varianceValuation;

      if (item.varianceQty === 0) {
        balancedSkus++;
      } else if (item.varianceQty < 0) {
        shortageSkus++;
        totalShortageValuation += Math.abs(item.varianceValuation);
      } else {
        overageSkus++;
        totalOverageValuation += item.varianceValuation;
      }
    });

    return {
      totalSkus: stockwalkItems.length,
      openingValuation,
      stockAddedValuation,
      salesValuation,
      adjustmentsValuation,
      expectedValuation,
      physicalValuation,
      netVarianceValuation,
      totalShortageValuation,
      totalOverageValuation,
      balancedSkus,
      shortageSkus,
      overageSkus,
    };
  }, [stockwalkItems]);

  // Filtered items for display
  const filteredItems = useMemo(() => {
    return stockwalkItems.filter((item) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.includes(q);

      const matchesCat = selectedCategory === 'ALL' || item.category === selectedCategory;

      let matchesVariance = true;
      if (varianceFilter === 'DISCREPANCIES') matchesVariance = item.varianceQty !== 0;
      else if (varianceFilter === 'SHORTAGE') matchesVariance = item.varianceQty < 0;
      else if (varianceFilter === 'OVERAGE') matchesVariance = item.varianceQty > 0;
      else if (varianceFilter === 'BALANCED') matchesVariance = item.varianceQty === 0;

      return matchesSearch && matchesCat && matchesVariance;
    });
  }, [stockwalkItems, searchQuery, selectedCategory, varianceFilter]);

  // Handlers for Physical Count manipulation
  const handleUpdateCount = (productId: string, value: number) => {
    const cleanVal = Math.max(0, isNaN(value) ? 0 : value);
    setPhysicalCounts((prev) => ({
      ...prev,
      [productId]: cleanVal,
    }));
  };

  const handleStepCount = (productId: string, delta: number) => {
    const current = physicalCounts[productId] ?? products.find((p) => p.id === productId)?.stock ?? 0;
    const newVal = Math.max(0, current + delta);
    handleUpdateCount(productId, newVal);
    playScannerBeep();
  };

  const handleMatchExpected = (productId: string, expected: number) => {
    handleUpdateCount(productId, expected);
    playScannerBeep();
  };

  const handleFillAllWithExpected = () => {
    const matched: Record<string, number> = {};
    products.forEach((p) => {
      matched[p.id] = p.stock;
    });
    setPhysicalCounts(matched);
    playSuccessChime();
  };

  const handleResetCountsToZero = () => {
    const cleared: Record<string, number> = {};
    products.forEach((p) => {
      cleared[p.id] = 0;
    });
    setPhysicalCounts(cleared);
  };

  // Quick Barcode Scan to Count
  const handleQuickBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const barcode = quickBarcodeInput.trim();
    if (!barcode) return;

    const matchedProduct = products.find(
      (p) => p.barcode === barcode || p.sku.toLowerCase() === barcode.toLowerCase()
    );

    if (matchedProduct) {
      const current = physicalCounts[matchedProduct.id] ?? matchedProduct.stock;
      handleUpdateCount(matchedProduct.id, current + 1);
      setLastScannedSku(matchedProduct.sku);
      playScannerBeep();
      setQuickBarcodeInput('');
    } else {
      alert(`Barcode or SKU "${barcode}" not found in catalog.`);
    }
  };

  // Helper for CSV escaping
  const escapeCsv = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  // CSV Export for Stockwalk Reconciliation Report
  const handleExportCsv = (mode: 'ALL' | 'FILTERED' = 'ALL') => {
    const itemsToExport = mode === 'FILTERED' ? filteredItems : stockwalkItems;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().split(' ')[0];

    // Executive Summary & Audit Metadata Block
    const metadataLines = [
      ['STOCKWALK RECONCILIATION AUDIT REPORT'],
      ['Report Generated Date', `${dateStr} ${timeStr}`],
      ['Timeframe Scope', timeframe === 'ALL' ? 'All Ledger Movements' : timeframe === 'TODAY' ? "Today's Shift" : timeframe === '7DAYS' ? 'Past 7 Days' : 'Past 30 Days'],
      ['Category Filter', selectedCategory],
      ['Variance Filter', varianceFilter],
      ['Search Query', searchQuery ? `"${searchQuery}"` : 'None'],
      ['Export Scope', mode === 'FILTERED' ? `Filtered View (${itemsToExport.length} Products)` : `Complete Inventory (${itemsToExport.length} Products)`],
      [],
      ['EXECUTIVE FINANCIAL RECONCILIATION SUMMARY'],
      ['Total Products / SKUs Audited', itemsToExport.length],
      ['Opening Stock Valuation ($)', summary.openingValuation.toFixed(2)],
      ['Stock Added Valuation (GRN Receipts) ($)', summary.stockAddedValuation.toFixed(2)],
      ['Sales Cost of Goods Sold ($)', (-summary.salesValuation).toFixed(2)],
      ['Net Adjustments Valuation ($)', summary.adjustmentsValuation.toFixed(2)],
      ['Expected Closing Book Valuation ($)', summary.expectedValuation.toFixed(2)],
      ['Physical Audit Count Valuation ($)', summary.physicalValuation.toFixed(2)],
      ['Net Variance Valuation / Shrinkage ($)', summary.netVarianceValuation.toFixed(2)],
      ['Shortage SKUs (Shrinkage Loss)', `${summary.shortageSkus} SKUs (-$${summary.totalShortageValuation.toFixed(2)})`],
      ['Overage SKUs (Surplus Gain)', `${summary.overageSkus} SKUs (+$${summary.totalOverageValuation.toFixed(2)})`],
      ['Balanced SKUs', `${summary.balancedSkus} SKUs`],
      [],
      ['DETAILED RECONCILIATION LEDGER'],
    ];

    const headers = [
      'SKU',
      'Product Name',
      'Barcode',
      'Category',
      'Unit',
      'Cost Price ($)',
      'Selling Price ($)',
      'Opening Stock Qty',
      'Opening Valuation @ Cost ($)',
      'Stock Added (GRN) Qty',
      'Stock Added Valuation @ Cost ($)',
      'Sales Qty',
      'Cost of Sales ($)',
      'Adjustments Qty',
      'Adjustments Valuation ($)',
      'Expected Closing Stock Qty',
      'Expected Closing Valuation @ Cost ($)',
      'Physical Counted Stock Qty',
      'Physical Valuation @ Cost ($)',
      'Variance Qty',
      'Variance Valuation @ Cost ($)',
      'Variance %',
      'Variance Status',
      'Last Movement Date',
    ];

    const rows = itemsToExport.map((item) => [
      item.sku,
      item.productName,
      item.barcode,
      item.category,
      item.unit,
      item.costPrice.toFixed(2),
      item.sellingPrice.toFixed(2),
      item.openingStock,
      item.openingValuation.toFixed(2),
      item.stockAdded,
      item.stockAddedValuation.toFixed(2),
      item.salesQty,
      item.salesValuation.toFixed(2),
      item.adjustmentsQty,
      item.adjustmentsValuation.toFixed(2),
      item.expectedStock,
      item.expectedValuation.toFixed(2),
      item.physicalCount,
      item.physicalValuation.toFixed(2),
      item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty,
      item.varianceValuation.toFixed(2),
      item.expectedStock > 0 ? `${item.variancePercent.toFixed(1)}%` : '0.0%',
      item.status,
      item.lastMovementDate || 'N/A',
    ]);

    const csvLines = [
      ...metadataLines.map((row) => row.map(escapeCsv).join(',')),
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ];

    const csvContent = csvLines.join('\r\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const filename = `Stockwalk_Reconciliation_${mode === 'FILTERED' ? 'Filtered_' : 'Complete_'}${dateStr}.csv`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    playSuccessChime();
    setExportNotification({
      filename,
      count: itemsToExport.length,
      mode,
    });
    setTimeout(() => {
      setExportNotification(null);
    }, 4500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* CSV Export Success Banner */}
      {exportNotification && (
        <div
          id="stockwalk-csv-export-alert"
          className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl shadow-xs animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <div className="text-xs">
              <span className="font-bold">CSV Report Exported: </span>
              <span className="font-mono text-emerald-800">{exportNotification.filename}</span>
              <span className="text-neutral-600 ml-1.5">
                ({exportNotification.count} products exported in {exportNotification.mode === 'FILTERED' ? 'filtered view' : 'complete ledger'})
              </span>
            </div>
          </div>
          <button
            onClick={() => setExportNotification(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1 rounded transition-colors cursor-pointer"
            title="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header & Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-neutral-900 flex items-center justify-center text-emerald-400 shadow-xs">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
                Stockwalk Reconciliation Report
              </h1>
              <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                Live Audit
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              Opening stock at cost &bull; Stock added (GRN) &bull; POS sales &bull; Adjustments &bull; Closing expected &bull; Physical count variances
            </p>
          </div>
        </div>

        {/* Global Stockwalk Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToStocktake && (
            <button
              onClick={onNavigateToStocktake}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-emerald-400 rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs border border-neutral-700"
              title="Switch to formal Stocktake Mode session"
            >
              <Scale className="w-3.5 h-3.5 text-emerald-400" />
              <span>Stocktake Mode</span>
            </button>
          )}

          <button
            onClick={handleFillAllWithExpected}
            className="inline-flex items-center space-x-1.5 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            title="Pre-populate all physical counts to match expected book stock"
          >
            <Check className="w-3.5 h-3.5 text-neutral-500" />
            <span>Match Expected</span>
          </button>

          {/* Export CSV Dropdown & Button */}
          <div className="relative">
            <div className="inline-flex rounded-lg shadow-2xs">
              <button
                id="btn-export-stockwalk-csv"
                onClick={() => handleExportCsv(filteredItems.length !== stockwalkItems.length ? 'FILTERED' : 'ALL')}
                className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 rounded-l-lg text-xs font-semibold transition-colors cursor-pointer"
                title="Download CSV spreadsheet reconciliation report"
              >
                <Download className="w-3.5 h-3.5 text-neutral-500" />
                <span>Export CSV</span>
              </button>
              <button
                id="btn-export-stockwalk-csv-menu"
                onClick={() => setShowExportDropdown((prev) => !prev)}
                className="px-2 py-2 bg-white border-y border-r border-neutral-300 hover:bg-neutral-50 text-neutral-600 rounded-r-lg text-xs transition-colors cursor-pointer"
                title="CSV Export options"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {showExportDropdown && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white border border-neutral-200 rounded-xl shadow-lg z-30 py-1 text-xs">
                <div className="px-3 py-1.5 border-b border-neutral-100 font-semibold text-neutral-500 text-[10px] uppercase tracking-wider">
                  Reconciliation CSV Exports
                </div>
                <button
                  id="btn-export-csv-all"
                  onClick={() => {
                    handleExportCsv('ALL');
                    setShowExportDropdown(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-neutral-50 flex items-center justify-between text-neutral-700 cursor-pointer"
                >
                  <div className="flex items-center space-x-2">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <div>
                      <div className="font-semibold">Complete Inventory Audit</div>
                      <div className="text-[10px] text-neutral-400">All {stockwalkItems.length} store items & ledger</div>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-neutral-400" />
                </button>
                <button
                  id="btn-export-csv-filtered"
                  onClick={() => {
                    handleExportCsv('FILTERED');
                    setShowExportDropdown(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-neutral-50 flex items-center justify-between text-neutral-700 cursor-pointer"
                >
                  <div className="flex items-center space-x-2">
                    <Filter className="w-3.5 h-3.5 text-sky-600" />
                    <div>
                      <div className="font-semibold">Current Filtered View</div>
                      <div className="text-[10px] text-neutral-400">
                        {filteredItems.length} items matching active filters
                      </div>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-neutral-400" />
                </button>
              </div>
            )}
          </div>

          <button
            onClick={handlePrint}
            className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            title="Print formal stockwalk audit document"
          >
            <Printer className="w-3.5 h-3.5 text-neutral-500" />
            <span>Print Sheet</span>
          </button>

          <button
            id="btn-reconcile-stockwalk"
            onClick={() => setIsReconcileModalOpen(true)}
            disabled={summary.shortageSkus === 0 && summary.overageSkus === 0}
            className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
            title="Post physical counts and record inventory variance adjustments"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Reconcile ({summary.shortageSkus + summary.overageSkus} Variances)</span>
          </button>
        </div>
      </div>

      {/* KPI Financial & Stock Metrics Row (7 Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {/* 1. Opening Stock Valuation */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-neutral-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Opening Stock</span>
            <Boxes className="w-3.5 h-3.5 text-neutral-400" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-neutral-900 font-mono">
            ${summary.openingValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-neutral-400 block mt-0.5">
            Valuation at cost price
          </span>
        </div>

        {/* 2. Stock Added */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-sky-700 text-[11px] font-semibold uppercase tracking-wider">
            <span>Stock Added (+)</span>
            <TrendingUp className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-sky-700 font-mono">
            +${summary.stockAddedValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-sky-600 block mt-0.5">
            GRN goods receipts
          </span>
        </div>

        {/* 3. Sales (COGS) */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-amber-700 text-[11px] font-semibold uppercase tracking-wider">
            <span>Sales (-)</span>
            <TrendingDown className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-amber-700 font-mono">
            -${summary.salesValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-amber-600 block mt-0.5">
            Cost of goods sold
          </span>
        </div>

        {/* 4. Adjustments */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-neutral-600 text-[11px] font-semibold uppercase tracking-wider">
            <span>Adjustments (&plusmn;)</span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400" />
          </div>
          <div
            className={`mt-1.5 text-lg font-bold font-mono ${
              summary.adjustmentsValuation < 0
                ? 'text-rose-600'
                : summary.adjustmentsValuation > 0
                ? 'text-sky-600'
                : 'text-neutral-900'
            }`}
          >
            {summary.adjustmentsValuation < 0 ? '-' : summary.adjustmentsValuation > 0 ? '+' : ''}$
            {Math.abs(summary.adjustmentsValuation).toFixed(2)}
          </div>
          <span className="text-[10px] text-neutral-400 block mt-0.5">
            Damages & corrections
          </span>
        </div>

        {/* 5. Expected Closing Stock */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-neutral-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Expected Book</span>
            <Layers className="w-3.5 h-3.5 text-neutral-400" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-neutral-900 font-mono">
            ${summary.expectedValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-neutral-400 block mt-0.5">
            Formula book stock @ cost
          </span>
        </div>

        {/* 6. Physical Counted Stock */}
        <div className="bg-white p-3.5 rounded-xl border border-neutral-200 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-700 text-[11px] font-semibold uppercase tracking-wider">
            <span>Physical Count</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-emerald-700 font-mono">
            ${summary.physicalValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-emerald-600 block mt-0.5">
            Aisle verified stock @ cost
          </span>
        </div>

        {/* 7. Variance & Shrinkage */}
        <div
          className={`p-3.5 rounded-xl border shadow-2xs col-span-2 md:col-span-4 lg:col-span-1 ${
            summary.netVarianceValuation < 0
              ? 'bg-rose-50 border-rose-200/80'
              : summary.netVarianceValuation > 0
              ? 'bg-sky-50 border-sky-200/80'
              : 'bg-emerald-50 border-emerald-200/80'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
            <span
              className={
                summary.netVarianceValuation < 0
                  ? 'text-rose-800'
                  : summary.netVarianceValuation > 0
                  ? 'text-sky-800'
                  : 'text-emerald-800'
              }
            >
              Net Variance
            </span>
            <ShieldAlert
              className={`w-3.5 h-3.5 ${
                summary.netVarianceValuation < 0
                  ? 'text-rose-600'
                  : summary.netVarianceValuation > 0
                  ? 'text-sky-600'
                  : 'text-emerald-600'
              }`}
            />
          </div>
          <div
            className={`mt-1.5 text-lg font-bold font-mono ${
              summary.netVarianceValuation < 0
                ? 'text-rose-700'
                : summary.netVarianceValuation > 0
                ? 'text-sky-700'
                : 'text-emerald-700'
            }`}
          >
            {summary.netVarianceValuation < 0 ? '-' : summary.netVarianceValuation > 0 ? '+' : ''}$
            {Math.abs(summary.netVarianceValuation).toFixed(2)}
          </div>
          <div className="text-[10px] mt-0.5 flex items-center justify-between">
            <span className="text-rose-700 font-medium">
              -{summary.shortageSkus} short (${summary.totalShortageValuation.toFixed(0)})
            </span>
            <span className="text-sky-700 font-medium">
              +{summary.overageSkus} over
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Barcode Station / Fast Scan-to-Count Bar */}
      <div className="bg-neutral-900 text-white p-4 rounded-xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center space-x-3 w-full md:w-auto">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white flex-shrink-0">
            <ScanBarcode className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center space-x-2">
              <span>Fast Scan-to-Count Station</span>
              <span className="bg-neutral-800 text-emerald-400 text-[10px] px-2 py-0.5 rounded font-mono">
                +1 on Scan
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Scan barcode or enter SKU during physical aisle walk to instantly increment counted units
            </p>
          </div>
        </div>

        <form onSubmit={handleQuickBarcodeSubmit} className="flex items-center space-x-2 w-full md:w-auto">
          <div className="relative w-full md:w-72">
            <input
              type="text"
              placeholder="Scan barcode or type SKU..."
              value={quickBarcodeInput}
              onChange={(e) => setQuickBarcodeInput(e.target.value)}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex-shrink-0 cursor-pointer shadow-xs"
          >
            Count Item
          </button>
          {lastScannedSku && (
            <span className="text-[11px] text-emerald-400 font-mono hidden lg:inline">
              Updated {lastScannedSku} &check;
            </span>
          )}
        </form>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search products by name, SKU, or barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-neutral-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* Timeframe & Category selects */}
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
            <div className="flex items-center space-x-1.5 text-xs text-neutral-600 bg-neutral-100 px-2.5 py-1.5 rounded-lg">
              <Calendar className="w-3.5 h-3.5 text-neutral-500" />
              <span>Timeframe:</span>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as TimeframeOption)}
                className="bg-transparent font-semibold text-neutral-900 focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">All Ledger Movements</option>
                <option value="TODAY">Today's Shift</option>
                <option value="7DAYS">Past 7 Days</option>
                <option value="30DAYS">Past 30 Days</option>
              </select>
            </div>

            <div className="flex items-center space-x-1.5 text-xs text-neutral-600 bg-neutral-100 px-2.5 py-1.5 rounded-lg">
              <Filter className="w-3.5 h-3.5 text-neutral-500" />
              <span>Category:</span>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-transparent font-semibold text-neutral-900 focus:outline-hidden cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Variance Status Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-xs">
          <div className="flex items-center space-x-1 bg-neutral-100 p-1 rounded-lg">
            <button
              onClick={() => setVarianceFilter('ALL')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                varianceFilter === 'ALL'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              All Items ({stockwalkItems.length})
            </button>

            <button
              onClick={() => setVarianceFilter('DISCREPANCIES')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center space-x-1 ${
                varianceFilter === 'DISCREPANCIES'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <AlertTriangle className="w-3 h-3 text-amber-500" />
              <span>Variances Only ({summary.shortageSkus + summary.overageSkus})</span>
            </button>

            <button
              onClick={() => setVarianceFilter('SHORTAGE')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center space-x-1 ${
                varianceFilter === 'SHORTAGE'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <TrendingDown className="w-3 h-3 text-rose-500" />
              <span>Shortage / Shrinkage ({summary.shortageSkus})</span>
            </button>

            <button
              onClick={() => setVarianceFilter('OVERAGE')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center space-x-1 ${
                varianceFilter === 'OVERAGE'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <TrendingUp className="w-3 h-3 text-sky-500" />
              <span>Overage / Surplus ({summary.overageSkus})</span>
            </button>

            <button
              onClick={() => setVarianceFilter('BALANCED')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center space-x-1 ${
                varianceFilter === 'BALANCED'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              <span>Balanced ({summary.balancedSkus})</span>
            </button>
          </div>

          <div className="flex items-center space-x-3 text-[11px] text-neutral-500">
            <span>
              Showing <span className="font-semibold text-neutral-900">{filteredItems.length}</span> of{' '}
              {stockwalkItems.length} products
            </span>
            <button
              id="btn-export-filtered-csv"
              onClick={() => handleExportCsv('FILTERED')}
              className="inline-flex items-center space-x-1 text-emerald-700 hover:text-emerald-800 font-semibold px-2 py-0.5 rounded hover:bg-emerald-50 transition-colors cursor-pointer"
              title="Export these filtered items to CSV"
            >
              <Download className="w-3 h-3" />
              <span>Export CSV ({filteredItems.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Stockwalk Reconciliation Ledger Table */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-900 text-neutral-200 border-b border-neutral-800 select-none">
                <th className="py-3.5 px-4 font-semibold text-white">Product / SKU</th>
                <th className="py-3.5 px-3 font-semibold text-right text-neutral-300">Cost Price</th>
                <th className="py-3.5 px-3 font-semibold text-right bg-neutral-800/40 text-neutral-200">
                  Opening Stock
                  <span className="block text-[10px] font-normal text-neutral-400">Qty &bull; @ Cost</span>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right text-sky-300">
                  Stock Added (+)
                  <span className="block text-[10px] font-normal text-sky-400">GRN Receipts</span>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right text-amber-300">
                  Sales (-)
                  <span className="block text-[10px] font-normal text-amber-400">POS Qty &bull; COGS</span>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right text-neutral-300">
                  Adjustments (&plusmn;)
                  <span className="block text-[10px] font-normal text-neutral-400">Damages & Corr.</span>
                </th>
                <th className="py-3.5 px-3 font-semibold text-right bg-neutral-800/60 text-emerald-300">
                  Expected Closing
                  <span className="block text-[10px] font-normal text-emerald-400">Book Qty &bull; @ Cost</span>
                </th>
                <th className="py-3.5 px-4 font-semibold text-center bg-emerald-950/60 text-white border-l border-r border-emerald-800/50">
                  Physical Count
                  <span className="block text-[10px] font-normal text-emerald-300">Aisle Walk Qty</span>
                </th>
                <th className="py-3.5 px-4 font-semibold text-right text-white">
                  Variance & Value
                  <span className="block text-[10px] font-normal text-neutral-400">Diff &bull; Cost Impact</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-neutral-400">
                    <Scale className="w-8 h-8 mx-auto text-neutral-300 mb-2" />
                    <p className="text-sm font-semibold text-neutral-600">No products matched the filter.</p>
                    <p className="text-xs text-neutral-400 mt-1">Try adjusting the search query or status filter.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isShortage = item.varianceQty < 0;
                  const isOverage = item.varianceQty > 0;
                  const isBalanced = item.varianceQty === 0;

                  return (
                    <tr
                      key={item.productId}
                      className={`hover:bg-neutral-50/80 transition-colors ${
                        isShortage
                          ? 'bg-rose-50/20'
                          : isOverage
                          ? 'bg-sky-50/20'
                          : ''
                      }`}
                    >
                      {/* Product Name & SKU */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-neutral-900 leading-tight">
                          {item.productName}
                        </div>
                        <div className="flex items-center space-x-2 text-[11px] text-neutral-500 font-mono mt-0.5">
                          <span className="bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-700">
                            {item.sku}
                          </span>
                          <span>{item.barcode}</span>
                          <span className="text-neutral-400">&bull; {item.category}</span>
                        </div>
                      </td>

                      {/* Cost Price */}
                      <td className="py-3 px-3 text-right font-mono font-medium text-neutral-700">
                        ${item.costPrice.toFixed(2)}
                        <span className="block text-[10px] text-neutral-400 font-sans">
                          /{item.unit}
                        </span>
                      </td>

                      {/* Opening Stock (Qty & Cost Valuation) */}
                      <td className="py-3 px-3 text-right bg-neutral-50/50 font-mono">
                        <div className="font-bold text-neutral-900">
                          {item.openingStock}{' '}
                          <span className="text-[10px] font-normal text-neutral-500 font-sans">
                            {item.unit}s
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-600">
                          ${item.openingValuation.toFixed(2)}
                        </div>
                      </td>

                      {/* Stock Added (GRN Receipts) */}
                      <td className="py-3 px-3 text-right font-mono">
                        {item.stockAdded > 0 ? (
                          <>
                            <div className="font-bold text-sky-700">
                              +{item.stockAdded}{' '}
                              <span className="text-[10px] font-normal text-sky-600 font-sans">
                                {item.unit}s
                              </span>
                            </div>
                            <div className="text-[11px] text-sky-600">
                              +${item.stockAddedValuation.toFixed(2)}
                            </div>
                          </>
                        ) : (
                          <span className="text-neutral-300">&mdash;</span>
                        )}
                      </td>

                      {/* Sales (COGS) */}
                      <td className="py-3 px-3 text-right font-mono">
                        {item.salesQty > 0 ? (
                          <>
                            <div className="font-bold text-amber-700">
                              -{item.salesQty}{' '}
                              <span className="text-[10px] font-normal text-amber-600 font-sans">
                                {item.unit}s
                              </span>
                            </div>
                            <div className="text-[11px] text-amber-600" title="Cost of Goods Sold">
                              -${item.salesValuation.toFixed(2)}
                            </div>
                          </>
                        ) : (
                          <span className="text-neutral-300">&mdash;</span>
                        )}
                      </td>

                      {/* Adjustments (Damages & Manual) */}
                      <td className="py-3 px-3 text-right font-mono">
                        {item.adjustmentsQty !== 0 ? (
                          <>
                            <div
                              className={`font-bold ${
                                item.adjustmentsQty < 0 ? 'text-rose-700' : 'text-sky-700'
                              }`}
                            >
                              {item.adjustmentsQty > 0 ? `+${item.adjustmentsQty}` : item.adjustmentsQty}{' '}
                              <span className="text-[10px] font-normal text-neutral-500 font-sans">
                                {item.unit}s
                              </span>
                            </div>
                            <div
                              className={`text-[11px] ${
                                item.adjustmentsQty < 0 ? 'text-rose-600' : 'text-sky-600'
                              }`}
                            >
                              {item.adjustmentsValuation > 0 ? `+` : ''}$
                              {item.adjustmentsValuation.toFixed(2)}
                            </div>
                          </>
                        ) : (
                          <span className="text-neutral-300">&mdash;</span>
                        )}
                      </td>

                      {/* Expected Closing Stock (Book stock) */}
                      <td className="py-3 px-3 text-right bg-neutral-50/80 font-mono">
                        <div className="font-bold text-neutral-900">
                          {item.expectedStock}{' '}
                          <span className="text-[10px] font-normal text-neutral-500 font-sans">
                            {item.unit}s
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-600 font-semibold">
                          ${item.expectedValuation.toFixed(2)}
                        </div>
                      </td>

                      {/* Physical Counted Closing Stock (Interactive Input) */}
                      <td className="py-2.5 px-3 bg-emerald-50/30 border-l border-r border-emerald-100">
                        <div className="flex items-center justify-center space-x-1.5">
                          <button
                            onClick={() => handleStepCount(item.productId, -1)}
                            className="w-6 h-6 rounded bg-white border border-neutral-300 hover:bg-neutral-100 flex items-center justify-center text-neutral-700 font-bold text-xs cursor-pointer shadow-2xs"
                            title="Decrease count"
                          >
                            -
                          </button>

                          <input
                            type="number"
                            min="0"
                            value={item.physicalCount}
                            onChange={(e) =>
                              handleUpdateCount(item.productId, parseInt(e.target.value, 10))
                            }
                            className={`w-16 text-center py-1 rounded-md border font-mono font-bold text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden ${
                              isShortage
                                ? 'border-rose-300 bg-rose-50/50 text-rose-900'
                                : isOverage
                                ? 'border-sky-300 bg-sky-50/50 text-sky-900'
                                : 'border-neutral-300 bg-white text-neutral-900'
                            }`}
                          />

                          <button
                            onClick={() => handleStepCount(item.productId, 1)}
                            className="w-6 h-6 rounded bg-white border border-neutral-300 hover:bg-neutral-100 flex items-center justify-center text-neutral-700 font-bold text-xs cursor-pointer shadow-2xs"
                            title="Increase count"
                          >
                            +
                          </button>
                        </div>
                        <div className="text-[10px] text-center text-neutral-500 font-mono mt-1">
                          Val: ${item.physicalValuation.toFixed(2)}
                        </div>
                      </td>

                      {/* Variance & Valuation Result */}
                      <td className="py-3 px-4 text-right">
                        {isBalanced ? (
                          <div className="inline-flex items-center space-x-1 bg-emerald-100/70 text-emerald-800 px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>0 units ($0.00)</span>
                          </div>
                        ) : isShortage ? (
                          <div>
                            <div className="inline-flex items-center space-x-1 bg-rose-100 text-rose-800 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold">
                              <TrendingDown className="w-3 h-3 text-rose-600" />
                              <span>{item.varianceQty} {item.unit}s</span>
                            </div>
                            <div className="text-[11px] text-rose-700 font-bold font-mono mt-0.5">
                              -${Math.abs(item.varianceValuation).toFixed(2)}
                            </div>
                            <span className="text-[9px] uppercase tracking-wider text-rose-600 font-semibold block">
                              Shrinkage
                            </span>
                          </div>
                        ) : (
                          <div>
                            <div className="inline-flex items-center space-x-1 bg-sky-100 text-sky-800 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold">
                              <TrendingUp className="w-3 h-3 text-sky-600" />
                              <span>+{item.varianceQty} {item.unit}s</span>
                            </div>
                            <div className="text-[11px] text-sky-700 font-bold font-mono mt-0.5">
                              +${item.varianceValuation.toFixed(2)}
                            </div>
                            <span className="text-[9px] uppercase tracking-wider text-sky-600 font-semibold block">
                              Overage
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Table Footer Totals */}
            <tfoot className="bg-neutral-900 text-white font-mono text-xs border-t-2 border-neutral-800 font-bold">
              <tr>
                <td className="py-3.5 px-4 font-sans font-bold">
                  TOTALS ({filteredItems.length} SKUs)
                </td>
                <td className="py-3.5 px-3 text-right text-neutral-400 font-sans text-[11px]">
                  Weighted
                </td>
                <td className="py-3.5 px-3 text-right text-neutral-200">
                  ${filteredItems.reduce((s, i) => s + i.openingValuation, 0).toFixed(2)}
                </td>
                <td className="py-3.5 px-3 text-right text-sky-300">
                  +${filteredItems.reduce((s, i) => s + i.stockAddedValuation, 0).toFixed(2)}
                </td>
                <td className="py-3.5 px-3 text-right text-amber-300">
                  -${filteredItems.reduce((s, i) => s + i.salesValuation, 0).toFixed(2)}
                </td>
                <td className="py-3.5 px-3 text-right text-neutral-200">
                  {filteredItems.reduce((s, i) => s + i.adjustmentsValuation, 0) < 0 ? '-' : '+'}$
                  {Math.abs(filteredItems.reduce((s, i) => s + i.adjustmentsValuation, 0)).toFixed(2)}
                </td>
                <td className="py-3.5 px-3 text-right text-emerald-300">
                  ${filteredItems.reduce((s, i) => s + i.expectedValuation, 0).toFixed(2)}
                </td>
                <td className="py-3.5 px-3 text-center text-emerald-300 bg-emerald-950/80">
                  ${filteredItems.reduce((s, i) => s + i.physicalValuation, 0).toFixed(2)}
                </td>
                <td
                  className={`py-3.5 px-4 text-right ${
                    summary.netVarianceValuation < 0
                      ? 'text-rose-300'
                      : summary.netVarianceValuation > 0
                      ? 'text-sky-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {summary.netVarianceValuation < 0 ? '-' : summary.netVarianceValuation > 0 ? '+' : ''}$
                  {Math.abs(summary.netVarianceValuation).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Formal Audit Sign-Off Section (Included on print and visible at footer) */}
      <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
        <div className="flex items-center space-x-2 text-neutral-900 font-bold text-sm">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          <span>Audit Verification & Store Certification</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-neutral-600">
          <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
            <div className="font-semibold text-neutral-800">Physical Stock Count Auditor</div>
            <div className="space-y-1 text-neutral-500 text-[11px]">
              <p>Auditor: Marcus Sterling (Inventory Lead)</p>
              <p>Count Method: Physical Shelf Walk & Barcode Verification</p>
              <p>Status: Completed with {summary.shortageSkus + summary.overageSkus} reported variance(s)</p>
            </div>
            <div className="pt-4 border-t border-neutral-200">
              <div className="h-6 border-b border-dashed border-neutral-400"></div>
              <span className="text-[10px] text-neutral-400 mt-1 block">Auditor Signature & Date</span>
            </div>
          </div>

          <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
            <div className="font-semibold text-neutral-800">Store Manager Sign-Off</div>
            <div className="space-y-1 text-neutral-500 text-[11px]">
              <p>Branch: Flagship Retail Store #01</p>
              <p>Variance Threshold Policy: Standard &plusmn;0% Strict Audit</p>
              <p>Action: Write-off / Adjust inventory upon reconciliation confirmation</p>
            </div>
            <div className="pt-4 border-t border-neutral-200">
              <div className="h-6 border-b border-dashed border-neutral-400"></div>
              <span className="text-[10px] text-neutral-400 mt-1 block">Store Manager Signature & Date</span>
            </div>
          </div>

          <div className="border border-neutral-200 rounded-xl p-4 space-y-2 bg-neutral-50">
            <div className="font-semibold text-neutral-800">Reconciliation Rules & Governance</div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              In accordance with retail audit standards:
              Expected Closing Stock is calculated as <strong>Opening Stock + Goods Received - Sales + Adjustments</strong>.
              Any negative variance constitutes shrinkage / unrecorded shrinkage, while positive variance constitutes unrecorded receipts.
              Reconciliation permanently updates live inventory levels.
            </p>
          </div>
        </div>
      </div>

      {/* Post Reconciliation Modal */}
      <StockwalkReconcileModal
        isOpen={isReconcileModalOpen}
        onClose={() => setIsReconcileModalOpen(false)}
        variances={stockwalkItems}
        onConfirmReconciliation={(variances, auditor) => {
          reconcileStockwalk(variances, auditor);
        }}
      />
    </div>
  );
};
