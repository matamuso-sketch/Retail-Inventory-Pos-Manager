import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { StocktakeSession, SUBSCRIPTION_PLANS, StocktakeItem } from '../../types';
import {
  exportStockwalkToExcel,
  exportAllStockwalkReportsToExcel,
  exportStockwalkLedgerReportToExcel,
  StockwalkLedgerExportConfig,
  StockwalkLedgerLineRow,
  printStocktakeVariances,
} from '../../utils/excelExport';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';
import {
  Scale,
  Play,
  CheckCircle2,
  Lock,
  Crown,
  FileCheck,
  Search,
  ScanBarcode,
  Printer,
  X,
  ArrowRight,
  FileSpreadsheet,
  Download,
  ClipboardPaste,
  Layers,
  Check,
  Table,
  Power,
  Eye,
} from 'lucide-react';
import { playSuccessChime, playScannerBeep } from '../../utils/audio';

interface StocktakeManagerViewProps {
  onOpenUpgradeModal: () => void;
  onOpenQuickScan: () => void;
  onOpenPinSwitch?: () => void;
}

type ExcelFilter = 'ALL' | 'DISCREPANCIES' | 'MATCHES' | 'SHORTAGES' | 'SURPLUS';
type LedgerReportKey =
  | 'OPENING_STOCK'
  | 'PURCHASES_GRV'
  | 'SALES_AT_COST'
  | 'STOCK_ADJUSTMENTS'
  | 'STOCKTAKE_VARIANCES'
  | 'CLOSING_STOCK'
  | 'SALES_SELLING_PRICE'
  | 'GROSS_PROFIT';

export const StocktakeManagerView: React.FC<StocktakeManagerViewProps> = ({
  onOpenUpgradeModal,
  onOpenQuickScan,
  onOpenPinSwitch,
}) => {
  const {
    stocktakeSessions,
    activeStocktake,
    startStocktake,
    recordStocktakeCount,
    finaliseStocktake,
    cancelStocktake,
    subscriptionLevel,
    products,
    grns,
    transactions,
    stockMovements,
    expenses,
    hasPermission,
    activeStoreUser,
  } = useRetail();

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const canAccessStockwalk = hasPermission('accessStockwalkExcel');
  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  // 1. Sales at Selling Price (Retail Sales Revenue)
  const salesAtSellingPrice = useMemo(() => {
    return +(transactions.reduce((sum, tx) => sum + (tx.total || 0), 0)).toFixed(2);
  }, [transactions]);

  // 2. Sales at Cost Price (Cost of Goods Sold / COGS)
  const salesAtCostPrice = useMemo(() => {
    const productCostMap = new Map<string, number>();
    products.forEach((p) => productCostMap.set(p.id, p.costPrice || 0));

    const totalCost = transactions.reduce((sum, tx) => {
      const txCost = tx.items.reduce((itemSum, item) => {
        const unitCost = productCostMap.get(item.productId) ?? 0;
        return itemSum + unitCost * item.quantity;
      }, 0);
      return sum + txCost;
    }, 0);

    return +totalCost.toFixed(2);
  }, [transactions, products]);

  // 3. Gross Profit & Margin %
  const grossProfit = +(salesAtSellingPrice - salesAtCostPrice).toFixed(2);
  const grossProfitMargin =
    salesAtSellingPrice > 0 ? +((grossProfit / salesAtSellingPrice) * 100).toFixed(1) : 0;

  // 4. Purchases (GRV / Goods Received Vouchers at Cost)
  const totalPurchases = useMemo(() => {
    const total = grns
      .filter((g) => g.status === 'APPROVED' || g.status === 'PENDING_INSPECTION')
      .reduce((sum, g) => sum + (g.totalAcceptedValue || 0), 0);
    return +total.toFixed(2);
  }, [grns]);

  // 5. Stock Adjustments (Damage write-offs, shrinkage, or manual adjustments at cost)
  const totalStockAdjustments = useMemo(() => {
    const productCostMap = new Map<string, number>();
    products.forEach((p) => productCostMap.set(p.id, p.costPrice || 0));

    const fromMovements = stockMovements
      .filter((m) => m.type === 'DAMAGE_WRITE_OFF' || m.type === 'ADJUSTMENT_SUB')
      .reduce((sum, m) => {
        const cost = productCostMap.get(m.productId) || 0;
        return sum + Math.abs(m.quantityChange) * cost;
      }, 0);

    const fromExpenses = expenses
      .filter((e) => e.category === 'DAMAGED_GOODS_WRITE_OFF')
      .reduce((sum, e) => sum + e.amount, 0);

    return +(Math.max(fromMovements, fromExpenses)).toFixed(2);
  }, [stockMovements, expenses, products]);

  // 6. Stocktake Variances (at Cost)
  const stocktakeVarianceValue = useMemo(() => {
    if (activeStocktake) {
      return +activeStocktake.totalVarianceValue.toFixed(2);
    }
    const pastVariances = stocktakeSessions.reduce((sum, s) => sum + s.totalVarianceValue, 0);
    return +pastVariances.toFixed(2);
  }, [activeStocktake, stocktakeSessions]);

  // 7. Closing Stock Value (at Cost)
  // In an active stocktake, Closing Stock Value = sum of (item.countedStock * item.unitCost)
  // If no active session, it equals the current physical inventory stock valuation: sum(p.stock * p.costPrice)
  const closingStockValue = useMemo(() => {
    if (activeStocktake) {
      const sum = activeStocktake.items.reduce((s, it) => s + it.countedStock * it.unitCost, 0);
      return +sum.toFixed(2);
    }
    const sum = products.reduce((s, p) => s + p.stock * p.costPrice, 0);
    return +sum.toFixed(2);
  }, [activeStocktake, products]);

  // 8. Opening Stock (at Cost)
  // Formula: Closing Stock = Opening Stock + Purchases - Sales at Cost - Stock Adjustments + Stocktake Variances
  // Therefore: Opening Stock = Closing Stock - Purchases + Sales at Cost + Stock Adjustments - Stocktake Variances
  const openingStockValue = useMemo(() => {
    const calc =
      closingStockValue - totalPurchases + salesAtCostPrice + totalStockAdjustments - stocktakeVarianceValue;
    return +Math.max(0, calc).toFixed(2);
  }, [closingStockValue, totalPurchases, salesAtCostPrice, totalStockAdjustments, stocktakeVarianceValue]);

  // Combined Financial Totals for Excel export and Ledger views
  const financialTotals = useMemo(
    () => ({
      openingStock: openingStockValue,
      purchases: totalPurchases,
      salesAtCost: salesAtCostPrice,
      stockAdjustments: totalStockAdjustments,
      stocktakeVariances: stocktakeVarianceValue,
      closingStock: closingStockValue,
      salesAtSellingPrice,
      grossProfit,
      grossProfitMargin,
    }),
    [
      openingStockValue,
      totalPurchases,
      salesAtCostPrice,
      totalStockAdjustments,
      stocktakeVarianceValue,
      closingStockValue,
      salesAtSellingPrice,
      grossProfit,
      grossProfitMargin,
    ]
  );

  // Stocktake Mode On/Off state (persisted, synced with activeStocktake)
  const [isStocktakeModeOn, setIsStocktakeModeOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('retailos_stocktake_mode');
      if (saved !== null) return saved === 'true';
    } catch {
      // fallback
    }
    return Boolean(activeStocktake);
  });
  const stocktakeModeActive = isStocktakeModeOn && Boolean(activeStocktake);

  // View Mode: Defaults to EXCEL spreadsheet view as requested by user!
  const [viewMode, setViewMode] = useState<'EXCEL' | 'CARDS'>('EXCEL');
  const [excelFilter, setExcelFilter] = useState<ExcelFilter>('ALL');

  // Start modal state
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('Store Floor Physical Stockwalk Audit');
  const [auditorName, setAuditorName] = useState(activeStoreUser.displayName || 'Alex Rivera');
  const [scope, setScope] = useState('ALL_STORE');

  // Inline confirm states (no window.confirm)
  const [confirmFinalizeId, setConfirmFinalizeId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Search, barcode floor scan & active cell in spreadsheet
  const [itemSearch, setItemSearch] = useState('');
  const [quickScanCode, setQuickScanCode] = useState('');
  const [quickScanMsg, setQuickScanMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [activeCellRef, setActiveCellRef] = useState<string>('G1');
  const [activeFormula, setActiveFormula] = useState<string>('=COUNTED_QTY - SYSTEM_QTY');

  // Modal to inspect past audit session (with line details search & filter)
  const [viewingSession, setViewingSession] = useState<StocktakeSession | null>(null);
  const [sessionDetailSearch, setSessionDetailSearch] = useState('');
  const [sessionDetailFilter, setSessionDetailFilter] = useState<ExcelFilter>('ALL');

  // Modal to inspect line details of any Stockwalk Valuation & Trading Ledger report
  const [activeLedgerReportKey, setActiveLedgerReportKey] = useState<LedgerReportKey | null>(null);
  const [ledgerDetailSearch, setLedgerDetailSearch] = useState('');

  // Paste from Excel / CSV modal
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteDataText, setPasteDataText] = useState('');
  const [pasteSuccessMsg, setPasteSuccessMsg] = useState('');

  // Live snapshot session so current catalog Stockwalk can always be exported even if Stocktake Mode is OFF
  const liveSnapshotSession: StocktakeSession = useMemo(() => {
    if (activeStocktake) return activeStocktake;
    return {
      id: 'live-stockwalk-snapshot',
      sessionNumber: `LIVE-${new Date().toISOString().split('T')[0]}`,
      title: 'Live Store Inventory Stockwalk Snapshot',
      startedAt: new Date().toISOString(),
      status: 'COMPLETED',
      auditorName: activeStoreUser.displayName || 'Store Auditor',
      scope: 'ALL_STORE',
      totalVarianceCount: 0,
      totalVarianceValue: 0,
      items: products.map((p) => ({
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        barcode: p.barcode,
        systemStock: p.stock,
        countedStock: p.stock,
        varianceQty: 0,
        unitCost: p.costPrice,
        varianceValue: 0,
      })),
    };
  }, [activeStocktake, products, activeStoreUser.displayName]);

  // Product-level line detail datasets for all 8 Stockwalk Ledger reports
  const ledgerReportConfigs = useMemo<Record<LedgerReportKey, StockwalkLedgerExportConfig>>(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));

    // 1. Opening Stock (per product implied opening inventory)
    const purchasedQtyByProd = new Map<string, number>();
    grns
      .filter((g) => g.status === 'APPROVED' || g.status === 'PENDING_INSPECTION')
      .forEach((g) => {
        g.items.forEach((it) => {
          purchasedQtyByProd.set(it.productId, (purchasedQtyByProd.get(it.productId) || 0) + (it.acceptedQty || 0));
        });
      });

    const soldQtyByProd = new Map<string, number>();
    transactions.forEach((tx) => {
      tx.items.forEach((it) => {
        soldQtyByProd.set(it.productId, (soldQtyByProd.get(it.productId) || 0) + (it.quantity || 0));
      });
    });

    const adjQtyByProd = new Map<string, number>();
    stockMovements
      .filter((m) => m.type === 'DAMAGE_WRITE_OFF' || m.type === 'ADJUSTMENT_SUB')
      .forEach((m) => {
        adjQtyByProd.set(m.productId, (adjQtyByProd.get(m.productId) || 0) + Math.abs(m.quantityChange || 0));
      });

    const openingRows: StockwalkLedgerLineRow[] = products.map((p) => {
      const closingQty = activeStocktake
        ? (activeStocktake.items.find((i) => i.productId === p.id)?.countedStock ?? p.stock)
        : p.stock;
      const bought = purchasedQtyByProd.get(p.id) || 0;
      const sold = soldQtyByProd.get(p.id) || 0;
      const adj = adjQtyByProd.get(p.id) || 0;
      const impliedOpeningQty = Math.max(0, closingQty - bought + sold + adj);
      const lineValue = +(impliedOpeningQty * (p.costPrice || 0)).toFixed(2);
      return {
        reference: 'BASE_STOCK',
        date: p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : '-',
        productName: p.name,
        category: p.category,
        sku: p.sku,
        barcode: p.barcode,
        qty: impliedOpeningQty,
        secondaryQty: closingQty,
        unitCost: p.costPrice,
        unitPrice: p.sellingPrice,
        lineValue,
        status: impliedOpeningQty > 0 ? 'OPENING_BALANCE' : 'ZERO_OPENING',
        notes: `Closing ${closingQty} - GRV ${bought} + Sold ${sold} + Adj ${adj}`,
      };
    });

    // 2. Purchases (GRV)
    const purchaseRows: StockwalkLedgerLineRow[] = [];
    grns
      .filter((g) => g.status === 'APPROVED' || g.status === 'PENDING_INSPECTION')
      .forEach((g) => {
        g.items.forEach((it) => {
          const prod = productMap.get(it.productId);
          purchaseRows.push({
            reference: g.grnNumber,
            date: new Date(g.receivedDate).toLocaleDateString(),
            productName: it.productName,
            category: prod?.category || 'Inventory',
            sku: it.sku,
            barcode: prod?.barcode || '-',
            qty: it.acceptedQty,
            secondaryQty: it.rejectedQty,
            unitCost: it.unitCost,
            unitPrice: prod?.sellingPrice,
            lineValue: +(it.totalCost || it.acceptedQty * it.unitCost).toFixed(2),
            status: g.status,
            notes: `Supplier: ${g.supplierName}${g.supplierInvoiceNumber ? ` (Inv #${g.supplierInvoiceNumber})` : ''}`,
          });
        });
      });

    // 3. Sales @ Cost (COGS) & 7. Sales @ Selling Price
    const salesCostRows: StockwalkLedgerLineRow[] = [];
    const salesSellingRows: StockwalkLedgerLineRow[] = [];
    transactions.forEach((tx) => {
      tx.items.forEach((it) => {
        const prod = productMap.get(it.productId);
        const unitCost = prod?.costPrice ?? 0;
        const cogsVal = +(unitCost * it.quantity).toFixed(2);
        const revVal = +(it.total || it.unitPrice * it.quantity).toFixed(2);
        const txDate = new Date(tx.timestamp).toLocaleDateString();

        salesCostRows.push({
          reference: tx.receiptNumber,
          date: txDate,
          productName: it.productName,
          category: prod?.category || 'Retail',
          sku: prod?.sku || '-',
          barcode: prod?.barcode || '-',
          qty: it.quantity,
          unitCost,
          unitPrice: it.unitPrice,
          lineValue: cogsVal,
          secondaryValue: revVal,
          status: tx.type === 'REFUND' ? 'REFUND' : 'SOLD',
          notes: `Cashier: ${tx.cashierName} (${tx.paymentMethod})`,
        });

        salesSellingRows.push({
          reference: tx.receiptNumber,
          date: txDate,
          productName: it.productName,
          category: prod?.category || 'Retail',
          sku: prod?.sku || '-',
          barcode: prod?.barcode || '-',
          qty: it.quantity,
          unitCost,
          unitPrice: it.unitPrice,
          lineValue: revVal,
          secondaryValue: cogsVal,
          status: tx.paymentMethod,
          notes: `Cashier: ${tx.cashierName}${tx.customerName ? ` • Customer: ${tx.customerName}` : ''}`,
        });
      });
    });

    // 4. Stock Adjustments & Damage Write-offs
    const adjustmentRows: StockwalkLedgerLineRow[] = stockMovements
      .filter((m) => m.type === 'DAMAGE_WRITE_OFF' || m.type === 'ADJUSTMENT_SUB')
      .map((m) => {
        const prod = productMap.get(m.productId);
        const unitCost = prod?.costPrice || 0;
        const absQty = Math.abs(m.quantityChange || 0);
        return {
          reference: m.referenceId || m.type,
          date: new Date(m.timestamp).toLocaleDateString(),
          productName: m.productName,
          category: prod?.category || 'Inventory',
          sku: m.sku,
          barcode: m.barcode,
          qty: absQty,
          unitCost,
          unitPrice: prod?.sellingPrice,
          lineValue: +(absQty * unitCost).toFixed(2),
          status: m.type,
          notes: m.notes || `Stock ${m.previousStock} → ${m.newStock} (${m.user})`,
        };
      });

    // 5. Stocktake Variances
    const varianceSessions = activeStocktake ? [activeStocktake] : stocktakeSessions;
    const varianceRows: StockwalkLedgerLineRow[] = [];
    varianceSessions.forEach((sess) => {
      sess.items
        .filter((it) => it.varianceQty !== 0)
        .forEach((it) => {
          const prod = productMap.get(it.productId);
          varianceRows.push({
            reference: sess.sessionNumber,
            date: new Date(sess.startedAt).toLocaleDateString(),
            productName: it.productName,
            category: prod?.category || 'Inventory',
            sku: it.sku,
            barcode: it.barcode,
            qty: it.varianceQty,
            secondaryQty: it.countedStock,
            unitCost: it.unitCost,
            unitPrice: prod?.sellingPrice,
            lineValue: +it.varianceValue.toFixed(2),
            status: it.varianceQty > 0 ? 'SURPLUS (+)' : 'SHORTAGE (-)',
            notes: `System: ${it.systemStock} | Counted: ${it.countedStock} | Auditor: ${sess.auditorName}`,
          });
        });
    });

    // 6. Closing Stock (Audited / Current Floor Valuation)
    const closingRows: StockwalkLedgerLineRow[] = activeStocktake
      ? activeStocktake.items.map((it) => {
          const prod = productMap.get(it.productId);
          const costVal = +(it.countedStock * it.unitCost).toFixed(2);
          const retailVal = +(it.countedStock * (prod?.sellingPrice || 0)).toFixed(2);
          return {
            reference: activeStocktake.sessionNumber,
            date: new Date(activeStocktake.startedAt).toLocaleDateString(),
            productName: it.productName,
            category: prod?.category || 'Inventory',
            sku: it.sku,
            barcode: it.barcode,
            qty: it.countedStock,
            secondaryQty: it.systemStock,
            unitCost: it.unitCost,
            unitPrice: prod?.sellingPrice || 0,
            lineValue: costVal,
            secondaryValue: retailVal,
            status: it.countedStock <= (prod?.minThreshold || 0) ? 'LOW_STOCK' : 'IN_STOCK',
            notes: `System Qty: ${it.systemStock} | Variance: ${it.varianceQty}`,
          };
        })
      : products.map((p) => {
          const costVal = +(p.stock * p.costPrice).toFixed(2);
          const retailVal = +(p.stock * p.sellingPrice).toFixed(2);
          return {
            reference: 'CURRENT_CATALOG',
            date: p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : '-',
            productName: p.name,
            category: p.category,
            sku: p.sku,
            barcode: p.barcode,
            qty: p.stock,
            unitCost: p.costPrice,
            unitPrice: p.sellingPrice,
            lineValue: costVal,
            secondaryValue: retailVal,
            status: p.stock <= p.minThreshold ? 'LOW_STOCK' : 'IN_STOCK',
            notes: p.supplierName ? `Supplier: ${p.supplierName}` : '',
          };
        });

    // 8. Gross Profit by Product
    const profitAgg = new Map<
      string,
      {
        productName: string;
        category: string;
        sku: string;
        barcode: string;
        qty: number;
        revenue: number;
        cogs: number;
        unitCost: number;
        unitPrice: number;
        receipts: number;
      }
    >();

    transactions.forEach((tx) => {
      tx.items.forEach((it) => {
        const prod = productMap.get(it.productId);
        const unitCost = prod?.costPrice ?? 0;
        const rev = it.total || it.unitPrice * it.quantity;
        const cogs = unitCost * it.quantity;
        const existing = profitAgg.get(it.productId);
        if (existing) {
          existing.qty += it.quantity;
          existing.revenue += rev;
          existing.cogs += cogs;
          existing.receipts += 1;
        } else {
          profitAgg.set(it.productId, {
            productName: it.productName,
            category: prod?.category || 'Retail',
            sku: prod?.sku || '-',
            barcode: prod?.barcode || '-',
            qty: it.quantity,
            revenue: rev,
            cogs,
            unitCost,
            unitPrice: it.unitPrice,
            receipts: 1,
          });
        }
      });
    });

    const grossProfitRows: StockwalkLedgerLineRow[] = Array.from(profitAgg.values())
      .map((entry) => {
        const gp = +(entry.revenue - entry.cogs).toFixed(2);
        const marginPct = entry.revenue > 0 ? (gp / entry.revenue) * 100 : 0;
        return {
          reference: `${entry.receipts} receipt(s)`,
          date: '-',
          productName: entry.productName,
          category: entry.category,
          sku: entry.sku,
          barcode: entry.barcode,
          qty: entry.qty,
          unitCost: entry.unitCost,
          unitPrice: entry.unitPrice,
          lineValue: gp,
          secondaryValue: +entry.revenue.toFixed(2),
          status: `${marginPct.toFixed(1)}% Margin`,
          notes: `Sales: $${entry.revenue.toFixed(2)} | COGS: $${entry.cogs.toFixed(2)}`,
        };
      })
      .sort((a, b) => b.lineValue - a.lineValue);

    return {
      OPENING_STOCK: {
        reportKey: 'OPENING_STOCK',
        reportTitle: '1. Opening Stock Report',
        subtitle: 'Product-by-product base inventory cost breakdown',
        formula: '=CLOSING_STOCK - PURCHASES + SALES_COST + ADJUSTMENTS - VARIANCE',
        qtyHeader: 'Opening Qty',
        secondaryQtyHeader: 'Current Qty',
        valueHeader: 'Opening Value',
        totalValue: openingStockValue,
        totalQty: openingRows.reduce((s, r) => s + r.qty, 0),
        rows: openingRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      PURCHASES_GRV: {
        reportKey: 'PURCHASES_GRV',
        reportTitle: '2. Purchases (GRV) Inbound Report',
        subtitle: 'All accepted supplier product deliveries (Goods Received Vouchers)',
        formula: '=SUM(APPROVED_GRV_ACCEPTED_VALUES)',
        qtyHeader: 'Accepted Qty',
        secondaryQtyHeader: 'Rejected Qty',
        valueHeader: 'GRV Cost Value',
        totalValue: totalPurchases,
        totalQty: purchaseRows.reduce((s, r) => s + r.qty, 0),
        rows: purchaseRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      SALES_AT_COST: {
        reportKey: 'SALES_AT_COST',
        reportTitle: '3. Sales @ Cost (COGS) Report',
        subtitle: 'Line-item Cost of Goods Sold across all POS receipts',
        formula: '=SUM(ITEMS_SOLD * UNIT_COST)',
        qtyHeader: 'Units Sold',
        valueHeader: 'Cost (COGS)',
        secondaryValueHeader: 'Sales Revenue',
        totalValue: salesAtCostPrice,
        totalQty: salesCostRows.reduce((s, r) => s + r.qty, 0),
        rows: salesCostRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      STOCK_ADJUSTMENTS: {
        reportKey: 'STOCK_ADJUSTMENTS',
        reportTitle: '4. Stock Adjustments & Write-Offs Report',
        subtitle: 'Damaged goods write-offs and negative stock adjustments per product',
        formula: '=SUM(DAMAGE_WRITE_OFFS_AND_ADJUSTMENTS)',
        qtyHeader: 'Adjusted Qty',
        valueHeader: 'Adjustment Cost',
        totalValue: totalStockAdjustments,
        totalQty: adjustmentRows.reduce((s, r) => s + r.qty, 0),
        rows: adjustmentRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      STOCKTAKE_VARIANCES: {
        reportKey: 'STOCKTAKE_VARIANCES',
        reportTitle: '5. Stocktake Variances Report',
        subtitle: activeStocktake
          ? `Live discrepancies for ${activeStocktake.sessionNumber}`
          : 'Product discrepancy lines across Stockwalk audit sessions',
        formula: '=SUM(COUNTED_QTY - SYSTEM_QTY) * UNIT_COST',
        qtyHeader: 'Variance Qty',
        secondaryQtyHeader: 'Counted Qty',
        valueHeader: 'Variance Value',
        totalValue: stocktakeVarianceValue,
        totalQty: varianceRows.reduce((s, r) => s + r.qty, 0),
        rows: varianceRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      CLOSING_STOCK: {
        reportKey: 'CLOSING_STOCK',
        reportTitle: '6. Closing Stock Valuation Report',
        subtitle: activeStocktake
          ? `Audited floor stock valuation (${activeStocktake.sessionNumber})`
          : 'Current physical catalog inventory valuation by product',
        formula: '=OPENING + PURCHASES - SALES_COST - ADJUSTMENTS + VARIANCES',
        qtyHeader: 'Closing Qty',
        valueHeader: 'Cost Valuation',
        secondaryValueHeader: 'Retail Value',
        totalValue: closingStockValue,
        totalQty: closingRows.reduce((s, r) => s + r.qty, 0),
        rows: closingRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
      SALES_SELLING_PRICE: {
        reportKey: 'SALES_SELLING_PRICE',
        reportTitle: '7. Sales @ Selling Price Report',
        subtitle: 'Product-level retail turnover across all POS transactions',
        formula: '=SUM(ITEMS_SOLD * SELLING_PRICE)',
        qtyHeader: 'Units Sold',
        valueHeader: 'Line Revenue',
        totalValue: salesAtSellingPrice,
        totalQty: salesSellingRows.reduce((s, r) => s + r.qty, 0),
        rows: salesSellingRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: false,
      },
      GROSS_PROFIT: {
        reportKey: 'GROSS_PROFIT',
        reportTitle: '8. Gross Profit by Product Report',
        subtitle: 'Product profitability ranking (Sales Revenue vs. COGS)',
        formula: '=SALES_SELLING_PRICE - SALES_COST_PRICE',
        qtyHeader: 'Units Sold',
        valueHeader: 'Gross Profit',
        secondaryValueHeader: 'Sales Revenue',
        totalValue: grossProfit,
        totalQty: grossProfitRows.reduce((s, r) => s + r.qty, 0),
        rows: grossProfitRows,
        hideCosts: !canSeeCostProfit,
        isCostSensitive: true,
      },
    };
  }, [
    products,
    grns,
    transactions,
    stockMovements,
    activeStocktake,
    stocktakeSessions,
    openingStockValue,
    totalPurchases,
    salesAtCostPrice,
    totalStockAdjustments,
    stocktakeVarianceValue,
    closingStockValue,
    salesAtSellingPrice,
    grossProfit,
    canSeeCostProfit,
  ]);

  const activeLedgerReport = activeLedgerReportKey ? ledgerReportConfigs[activeLedgerReportKey] : null;
  const filteredLedgerRows = useMemo(() => {
    if (!activeLedgerReport) return [];
    const q = ledgerDetailSearch.toLowerCase().trim();
    if (!q) return activeLedgerReport.rows;
    return activeLedgerReport.rows.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.barcode.toLowerCase().includes(q) ||
        (r.reference || '').toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
    );
  }, [activeLedgerReport, ledgerDetailSearch]);

  const filteredViewingSessionItems = useMemo(() => {
    if (!viewingSession) return [];
    const q = sessionDetailSearch.toLowerCase().trim();
    return viewingSession.items.filter((it) => {
      const matchSearch =
        !q ||
        it.productName.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        it.barcode.toLowerCase().includes(q);
      const matchFilter =
        sessionDetailFilter === 'ALL' ||
        (sessionDetailFilter === 'DISCREPANCIES' && it.varianceQty !== 0) ||
        (sessionDetailFilter === 'MATCHES' && it.varianceQty === 0) ||
        (sessionDetailFilter === 'SHORTAGES' && it.varianceQty < 0) ||
        (sessionDetailFilter === 'SURPLUS' && it.varianceQty > 0);
      return matchSearch && matchFilter;
    });
  }, [viewingSession, sessionDetailSearch, sessionDetailFilter]);

  // Filter items in active session (declared unconditionally before early returns)
  const filteredActiveItems = useMemo(() => {
    if (!activeStocktake) return [];
    return activeStocktake.items.filter((it) => {
      const q = itemSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        it.productName.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        it.barcode.toLowerCase().includes(q);

      const matchFilter =
        excelFilter === 'ALL' ||
        (excelFilter === 'DISCREPANCIES' && it.varianceQty !== 0) ||
        (excelFilter === 'MATCHES' && it.varianceQty === 0) ||
        (excelFilter === 'SHORTAGES' && it.varianceQty < 0) ||
        (excelFilter === 'SURPLUS' && it.varianceQty > 0);

      return matchSearch && matchFilter;
    });
  }, [activeStocktake, itemSearch, excelFilter]);

  // Aggregate spreadsheet calculations
  const spreadsheetMetrics = useMemo(() => {
    if (!activeStocktake) return { totalExpected: 0, totalCounted: 0, totalVariance: 0, totalValueVariance: 0 };
    const totalExpected = activeStocktake.items.reduce((s, it) => s + it.systemStock, 0);
    const totalCounted = activeStocktake.items.reduce((s, it) => s + it.countedStock, 0);
    const totalVariance = activeStocktake.items.reduce((s, it) => s + it.varianceQty, 0);
    const totalValueVariance = activeStocktake.items.reduce((s, it) => s + it.varianceValue, 0);
    return { totalExpected, totalCounted, totalVariance, totalValueVariance };
  }, [activeStocktake]);

  // Enforce RBAC permission first
  if (!canAccessStockwalk) {
    return (
      <AccessDeniedCard
        screenName="Stockwalk & Excel Export"
        requiredPermissionLabel="Access Stockwalk Excel Export"
        onOpenPinSwitch={onOpenPinSwitch || (() => {})}
      />
    );
  }

  // If Level 1 Free Tier, Stocktake is Locked!
  if (!currentPlan.stocktakeEnabled) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-xl space-y-6 animate-in fade-in duration-200">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-950/80 border border-amber-800/80 text-amber-300 text-xs font-mono font-bold">
            <Crown className="w-3.5 h-3.5" />
            <span>LEVEL 2+ EXCLUSIVE FEATURE</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Physical Stockwalk &amp; Excel Audit Option Locked
          </h2>
          <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
            Level 1 (Free) includes basic catalog operations. Full Excel-formatted stock walk audits, barcode reconciliation counts, and variance sheets require{' '}
            <strong className="text-white">Level 2 ($5.00/month)</strong> or higher.
          </p>
        </div>

        {/* Comparison Box */}
        <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 text-xs text-left max-w-md mx-auto space-y-2">
          <h4 className="font-bold text-white flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Included in Level 2 ($5.00/month):</span>
          </h4>
          <ul className="space-y-1 text-neutral-300 text-[11px] list-disc list-inside">
            <li>Interactive Excel Spreadsheet view with formula auto-calculations</li>
            <li>One-click Export to Excel (.csv / .xlsx compatible)</li>
            <li>Direct copy &amp; paste bulk counts from Excel sheets</li>
            <li>Barcode handheld scanner counting &amp; variance tracking</li>
            <li>Automatic catalog stock reconciliation upon completion</li>
            <li>Removes all pop-up advertisements permanently</li>
            <li>Increases catalog limit to 500 products</li>
          </ul>
        </div>

        <div className="pt-2">
          <button
            onClick={onOpenUpgradeModal}
            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center space-x-2 cursor-pointer"
          >
            <span>Upgrade to Level 2 for $5.00/mo</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const toggleStocktakeMode = (nextOn?: boolean) => {
    const target = nextOn !== undefined ? nextOn : !isStocktakeModeOn;
    setIsStocktakeModeOn(target);
    try {
      localStorage.setItem('retailos_stocktake_mode', String(target));
    } catch {
      // ignore storage errors
    }
    if (target) {
      if (!activeStocktake) {
        startStocktake(
          'Floor Stocktake Audit',
          activeStoreUser.displayName || 'Store Auditor',
          'ALL_STORE'
        );
      }
      playSuccessChime();
    }
  };

  const handleQuickBarcodeCount = (e: React.FormEvent) => {
    e.preventDefault();
    const code = quickScanCode.trim().toLowerCase();
    if (!code || !activeStocktake) return;

    const matched = activeStocktake.items.find(
      (it) => it.barcode.toLowerCase() === code || it.sku.toLowerCase() === code
    );
    if (matched) {
      const nextQty = matched.countedStock + 1;
      recordStocktakeCount(matched.productId, nextQty);
      playScannerBeep();
      setQuickScanMsg({
        text: `+1 Counted: ${matched.productName} (Now ${nextQty}, Sys ${matched.systemStock})`,
        ok: true,
      });
      setQuickScanCode('');
    } else {
      setQuickScanMsg({
        text: `No item matched barcode/SKU "${quickScanCode.trim()}"`,
        ok: false,
      });
    }
    setTimeout(() => setQuickScanMsg(null), 2800);
  };

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim() || !auditorName.trim()) return;

    startStocktake(sessionTitle.trim(), auditorName.trim(), scope);
    setIsStocktakeModeOn(true);
    try {
      localStorage.setItem('retailos_stocktake_mode', 'true');
    } catch {
      // ignore
    }
    playSuccessChime();
    setIsStartModalOpen(false);
  };

  const handleFinalize = (sessionId: string) => {
    const finalised = finaliseStocktake(sessionId);
    setConfirmFinalizeId(null);
    setIsStocktakeModeOn(false);
    try {
      localStorage.setItem('retailos_stocktake_mode', 'false');
    } catch {
      // ignore
    }
    setViewingSession(finalised);
  };

  // Handle batch paste from Excel
  const handleProcessExcelPaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStocktake || !pasteDataText.trim()) return;

    const lines = pasteDataText.trim().split(/\r?\n/);
    let updatedCount = 0;

    lines.forEach((line) => {
      // Split by tab (Excel copy) or comma (CSV)
      const parts = line.includes('\t') ? line.split('\t') : line.split(',');
      if (parts.length >= 2) {
        const identifier = parts[0].trim().toLowerCase();
        const count = parseInt(parts[1].trim(), 10);

        if (!isNaN(count)) {
          const matched = activeStocktake.items.find(
            (it) => it.sku.toLowerCase() === identifier || it.barcode.toLowerCase() === identifier
          );
          if (matched) {
            recordStocktakeCount(matched.productId, count);
            updatedCount++;
          }
        }
      }
    });

    playSuccessChime();
    setPasteSuccessMsg(`Successfully imported ${updatedCount} counts from Excel!`);
    setTimeout(() => {
      setIsPasteModalOpen(false);
      setPasteSuccessMsg('');
      setPasteDataText('');
    }, 1500);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-white">Stockwalk &amp; Physical Inventory Audit</h2>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono font-medium">
                  Excel View Mode
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Conduct on-floor physical stockwalks in Excel spreadsheet format with auto-calculating variance formulas &amp; 1-click export.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {/* STOCKTAKE MODE ON / OFF SWITCH */}
          <button
            type="button"
            role="switch"
            aria-checked={stocktakeModeActive}
            onClick={() => toggleStocktakeMode(!stocktakeModeActive)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shadow-xs flex items-center space-x-2 cursor-pointer ${
              stocktakeModeActive
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400'
                : 'bg-neutral-850 hover:bg-neutral-800 text-neutral-300 border-neutral-700'
            }`}
            title="Turn Stocktake Mode ON or OFF"
          >
            <Power className={`w-4 h-4 ${stocktakeModeActive ? 'text-white' : 'text-neutral-400'}`} />
            <span>Stocktake Mode: {stocktakeModeActive ? 'ON' : 'OFF'}</span>
            <span
              className={`w-2 h-2 rounded-full ${
                stocktakeModeActive ? 'bg-white animate-pulse' : 'bg-neutral-600'
              }`}
            />
          </button>

          {/* PRINTABLE VARIANCES BUTTON (WHEN IN STOCKTAKE MODE) */}
          {stocktakeModeActive && activeStocktake && (
            <button
              type="button"
              onClick={() =>
                printStocktakeVariances(activeStocktake, {
                  hideCosts: !canSeeCostProfit,
                })
              }
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-neutral-950 border border-amber-400 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
              title="Print live Stocktake Variances report (Shortages & Surpluses)"
            >
              <Printer className="w-4 h-4" />
              <span>
                Print Variances ({activeStocktake.items.filter((i) => i.varianceQty !== 0).length})
              </span>
            </button>
          )}

          {/* Export to Excel Button (Always Available for Live or Active Stockwalk) */}
          <button
            type="button"
            onClick={() =>
              exportStockwalkToExcel(
                liveSnapshotSession,
                products,
                canSeeCostProfit ? financialTotals : undefined,
                { hideCosts: !canSeeCostProfit }
              )
            }
            className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-600 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
            title="Download Stockwalk audit spreadsheet in Excel (.csv) format"
          >
            <Download className="w-4 h-4 text-emerald-200" />
            <span>{stocktakeModeActive && activeStocktake ? 'Export Excel' : 'Download Stockwalk Excel'}</span>
          </button>

          {!activeStocktake ? (
            <button
              onClick={() => setIsStartModalOpen(true)}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4 text-emerald-400" />
              <span>Custom Session</span>
            </button>
          ) : isStocktakeModeOn ? (
            confirmFinalizeId === activeStocktake.id ? (
              <div className="flex items-center space-x-1.5 bg-indigo-950/90 border border-indigo-700 rounded-xl px-2.5 py-1.5 text-xs">
                <span className="text-indigo-200 font-semibold">Reconcile stock?</span>
                <button
                  onClick={() => handleFinalize(activeStocktake.id)}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmFinalizeId(null)}
                  className="px-2 py-1 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmFinalizeId(activeStocktake.id)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Finalize &amp; Reconcile</span>
              </button>
            )
          ) : null}
        </div>
      </div>

      {/* INVENTORY VALUATION & TRADING RECONCILIATION SUMMARY (TOTALS ONLY) */}
      {canSeeCostProfit ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-800/80 pb-3">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-950 border border-emerald-800 flex items-center justify-center text-emerald-400">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-sm font-bold text-white">Stockwalk Inventory Valuation &amp; Trading Ledger</h3>
                  <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800/80 px-2 py-0.5 rounded font-mono font-medium">
                    Totals Only
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400">
                  Opening Stock + Purchases &minus; Sales @ Cost &minus; Adjustments &plusmn; Stocktake Variances = Closing Stock Value
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-800 text-emerald-300 font-bold">
                Gross Profit: ${grossProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })} ({grossProfitMargin}%)
              </span>
              <button
                type="button"
                onClick={() =>
                  exportStockwalkToExcel(
                    liveSnapshotSession,
                    products,
                    financialTotals,
                    { hideCosts: !canSeeCostProfit }
                  )
                }
                className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-600 rounded-lg text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer"
                title="Download Store Valuation & Stockwalk Catalog to Excel"
              >
                <Download className="w-3.5 h-3.5 text-emerald-200" />
                <span>Download Excel</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-neutral-400">
            Click any Stockwalk report card below to inspect product line details or download its Excel sheet directly.
          </p>

          {/* 8 Accounting Columns - Clickable for Product Line Details & Direct Excel Download */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono">
            {/* Column 1: Opening Stock */}
            <div
              onClick={() => {
                setActiveCellRef('OPENING_STOCK');
                setActiveFormula('=CLOSING_STOCK - PURCHASES + SALES_COST + ADJUSTMENTS - VARIANCE');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('OPENING_STOCK');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-emerald-500/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-neutral-400 uppercase font-sans font-semibold truncate group-hover:text-white">
                  1. Opening Stock
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.OPENING_STOCK);
                  }}
                  className="text-neutral-500 hover:text-emerald-400 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 1. Opening Stock Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-bold text-white mt-1">
                ${openingStockValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>Base Inventory Cost</span>
                <span className="text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 2: Add: Purchases */}
            <div
              onClick={() => {
                setActiveCellRef('PURCHASES_GRV');
                setActiveFormula('=SUM(APPROVED_GRV_ACCEPTED_VALUES)');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('PURCHASES_GRV');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-emerald-600/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-emerald-400 uppercase font-sans font-semibold truncate flex items-center space-x-0.5 group-hover:text-emerald-300">
                  <span className="font-bold">+</span>
                  <span>2. Purchases (GRV)</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.PURCHASES_GRV);
                  }}
                  className="text-neutral-500 hover:text-emerald-400 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 2. Purchases (GRV) Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-bold text-emerald-300 mt-1">
                +${totalPurchases.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>Inbound at Cost</span>
                <span className="text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 3: Less: Sales at Cost */}
            <div
              onClick={() => {
                setActiveCellRef('SALES_AT_COST');
                setActiveFormula('=SUM(ITEMS_SOLD * UNIT_COST)');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('SALES_AT_COST');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-amber-600/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-amber-400 uppercase font-sans font-semibold truncate flex items-center space-x-0.5 group-hover:text-amber-300">
                  <span className="font-bold">&minus;</span>
                  <span>3. Sales @ Cost</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.SALES_AT_COST);
                  }}
                  className="text-neutral-500 hover:text-amber-300 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 3. Sales @ Cost Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-bold text-amber-300 mt-1">
                &minus;${salesAtCostPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>Cost of Goods (COGS)</span>
                <span className="text-amber-300 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 4: Less: Stock Adjustments */}
            <div
              onClick={() => {
                setActiveCellRef('STOCK_ADJUSTMENTS');
                setActiveFormula('=SUM(DAMAGE_WRITE_OFFS_AND_ADJUSTMENTS)');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('STOCK_ADJUSTMENTS');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-rose-600/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-rose-400 uppercase font-sans font-semibold truncate flex items-center space-x-0.5 group-hover:text-rose-300">
                  <span className="font-bold">&minus;</span>
                  <span>4. Adjustments</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.STOCK_ADJUSTMENTS);
                  }}
                  className="text-neutral-500 hover:text-rose-300 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 4. Adjustments Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-bold text-rose-300 mt-1">
                &minus;${totalStockAdjustments.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>Damages &amp; Write-offs</span>
                <span className="text-rose-300 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 5: Stocktake Variances */}
            <div
              onClick={() => {
                setActiveCellRef('STOCKTAKE_VARIANCES');
                setActiveFormula('=SUM(COUNTED_QTY - SYSTEM_QTY) * UNIT_COST');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('STOCKTAKE_VARIANCES');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-sky-600/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-sky-400 uppercase font-sans font-semibold truncate flex items-center space-x-0.5 group-hover:text-sky-300">
                  <span className="font-bold">&plusmn;</span>
                  <span>5. Variances</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.STOCKTAKE_VARIANCES);
                  }}
                  className="text-neutral-500 hover:text-sky-300 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 5. Stocktake Variances Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div
                className={`text-sm font-bold mt-1 ${
                  stocktakeVarianceValue === 0
                    ? 'text-neutral-300'
                    : stocktakeVarianceValue > 0
                    ? 'text-sky-300'
                    : 'text-rose-300'
                }`}
              >
                {stocktakeVarianceValue >= 0 ? `+$${stocktakeVarianceValue.toFixed(2)}` : `-$${Math.abs(stocktakeVarianceValue).toFixed(2)}`}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>{activeStocktake ? 'Active Audit Delta' : 'Audit Net Delta'}</span>
                <span className="text-sky-300 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 6: Closing Stock Value */}
            <div
              onClick={() => {
                setActiveCellRef('CLOSING_STOCK');
                setActiveFormula('=OPENING + PURCHASES - SALES_COST - ADJUSTMENTS + VARIANCES');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('CLOSING_STOCK');
              }}
              className="bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-600/80 hover:border-emerald-400 transition-colors cursor-pointer shadow-xs group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-emerald-300 uppercase font-sans font-bold truncate flex items-center space-x-0.5 group-hover:text-emerald-200">
                  <span className="font-bold">=</span>
                  <span>6. Closing Stock</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.CLOSING_STOCK);
                  }}
                  className="text-emerald-400 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 6. Closing Stock Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-black text-emerald-200 mt-1">
                ${closingStockValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-emerald-400/80 font-sans mt-0.5 flex items-center justify-between">
                <span>Audited Floor Asset</span>
                <span className="text-emerald-200 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 7: Sales at Selling Price */}
            <div
              onClick={() => {
                setActiveCellRef('SALES_SELLING_PRICE');
                setActiveFormula('=SUM(ITEMS_SOLD * SELLING_PRICE)');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('SALES_SELLING_PRICE');
              }}
              className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 hover:border-emerald-500/60 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-neutral-300 uppercase font-sans font-semibold truncate group-hover:text-white">
                  7. Sales @ Selling
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.SALES_SELLING_PRICE);
                  }}
                  className="text-neutral-500 hover:text-emerald-400 p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 7. Sales @ Selling Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-bold text-white mt-1">
                ${salesAtSellingPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-neutral-500 font-sans mt-0.5 flex items-center justify-between">
                <span>Retail Turnover</span>
                <span className="text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>

            {/* Column 8: Gross Profit */}
            <div
              onClick={() => {
                setActiveCellRef('GROSS_PROFIT');
                setActiveFormula('=SALES_SELLING_PRICE - SALES_COST_PRICE');
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('GROSS_PROFIT');
              }}
              className="bg-emerald-900/30 p-2.5 rounded-xl border border-emerald-700/60 hover:border-emerald-400 transition-colors cursor-pointer group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="text-[10px] text-emerald-300 uppercase font-sans font-semibold truncate group-hover:text-emerald-200">
                  8. Gross Profit
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportStockwalkLedgerReportToExcel(ledgerReportConfigs.GROSS_PROFIT);
                  }}
                  className="text-emerald-400 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
                  title="Download 8. Gross Profit Report to Excel"
                >
                  <Download className="w-3 h-3" />
                </button>
              </div>
              <div className="text-sm font-black text-emerald-400 mt-1">
                ${grossProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[9px] text-emerald-400 font-sans mt-0.5 flex items-center justify-between">
                <span>Margin: {grossProfitMargin}%</span>
                <span className="text-emerald-200 opacity-0 group-hover:opacity-100 transition-opacity">Lines &rarr;</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2 text-neutral-400">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Stockwalk Cost Valuation &amp; Gross Profit columns are hidden because <strong className="text-white">Can See Cost Price/Profit</strong> is off for your account.
            </span>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLedgerDetailSearch('');
                setActiveLedgerReportKey('SALES_SELLING_PRICE');
              }}
              className="px-3 py-1.5 bg-neutral-850 hover:bg-neutral-800 border border-neutral-700 rounded-lg font-mono text-white font-bold cursor-pointer"
            >
              Sales @ Selling: ${salesAtSellingPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} &rarr;
            </button>
            <button
              type="button"
              onClick={() => exportStockwalkLedgerReportToExcel(ledgerReportConfigs.SALES_SELLING_PRICE)}
              className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE STOCKWALK AUDIT SESSION (ONLY SHOWN WHEN STOCKTAKE MODE IS ON) */}
      {isStocktakeModeOn && activeStocktake ? (
        <div className="bg-neutral-900 border border-emerald-800/80 rounded-2xl shadow-xl overflow-hidden space-y-0">
          {/* EXCEL RIBBON & SESSION METADATA BAR */}
          <div className="bg-neutral-950 border-b border-neutral-800 p-4">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-700 flex items-center justify-center text-white font-bold text-xs shadow-xs">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <h3 className="text-sm font-bold text-white">{activeStocktake.title}</h3>
                    <span className="text-xs font-mono text-emerald-400 font-bold">
                      [{activeStocktake.sessionNumber}.xlsx]
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    Lead Auditor: <strong className="text-neutral-200">{activeStocktake.auditorName}</strong> &bull; Started:{' '}
                    {new Date(activeStocktake.startedAt).toLocaleString()}
                  </p>
                </div>
              </div>

              {/* View Mode Toggle & Excel Quick Tools */}
              <div className="flex items-center space-x-2">
                {/* Excel View / Card View Toggle */}
                <div className="bg-neutral-900 p-1 rounded-xl border border-neutral-800 flex items-center space-x-1 text-xs">
                  <button
                    onClick={() => setViewMode('EXCEL')}
                    className={`px-3 py-1 rounded-lg font-bold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                      viewMode === 'EXCEL'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" />
                    <span>Excel Grid</span>
                  </button>

                  <button
                    onClick={() => setViewMode('CARDS')}
                    className={`px-3 py-1 rounded-lg font-bold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                      viewMode === 'CARDS'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Card View</span>
                  </button>
                </div>

                {/* Paste from Excel Button */}
                <button
                  onClick={() => setIsPasteModalOpen(true)}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-750 text-neutral-200 border border-neutral-700 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                  title="Paste counts copied from an external Excel file or handheld scanner"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Paste from Excel</span>
                </button>

                {/* Cancel Session */}
                {confirmCancelId === activeStocktake.id ? (
                  <div className="flex items-center space-x-1 bg-rose-950/90 border border-rose-800 rounded-lg px-2 py-1 text-[10px]">
                    <button
                      onClick={() => {
                        cancelStocktake(activeStocktake.id);
                        setConfirmCancelId(null);
                        setIsStocktakeModeOn(false);
                        try {
                          localStorage.setItem('retailos_stocktake_mode', 'false');
                        } catch {
                          // ignore
                        }
                      }}
                      className="text-rose-300 font-bold hover:text-white cursor-pointer"
                    >
                      Cancel Audit
                    </button>
                    <button
                      onClick={() => setConfirmCancelId(null)}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmCancelId(activeStocktake.id)}
                    className="px-2.5 py-1.5 text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 rounded-lg text-xs transition-colors cursor-pointer"
                    title="Cancel session"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* EXCEL FORMULA BAR */}
            <div className="mt-3 pt-3 border-t border-neutral-850 flex items-center space-x-3 text-xs">
              <div className="bg-neutral-900 border border-neutral-750 rounded-lg px-2.5 py-1 font-mono font-bold text-emerald-400 shrink-0">
                {activeCellRef}
              </div>
              <div className="text-neutral-500 font-mono font-bold italic shrink-0">fx</div>
              <div className="flex-1 bg-neutral-900 border border-neutral-750 rounded-lg px-3 py-1 font-mono text-neutral-300 text-[11px] truncate">
                {activeFormula}
              </div>
            </div>
          </div>

          {/* EXCEL SEARCH, FLOOR BARCODE COUNT & FILTER CONTROLS */}
          <div className="bg-neutral-900/90 px-4 py-2.5 border-b border-neutral-800 space-y-2.5 text-xs">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Filter row (Product, SKU, barcode)..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                  />
                </div>

                {/* Barcode Quick Floor Count */}
                <form onSubmit={handleQuickBarcodeCount} className="relative flex-1 sm:max-w-xs flex items-center space-x-1.5">
                  <div className="relative flex-1">
                    <ScanBarcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={quickScanCode}
                      onChange={(e) => setQuickScanCode(e.target.value)}
                      placeholder="Scan barcode/SKU (+1 count)..."
                      className="w-full bg-neutral-950 border border-emerald-800/80 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white font-mono placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
                  >
                    +1
                  </button>
                </form>
              </div>

              {/* Filter buttons */}
              <div className="flex items-center space-x-1.5 w-full lg:w-auto overflow-x-auto text-[11px]">
                <button
                  onClick={() => setExcelFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                    excelFilter === 'ALL'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-neutral-850 text-neutral-400 hover:text-white'
                  }`}
                >
                  All Rows ({activeStocktake.items.length})
                </button>

                <button
                  onClick={() => setExcelFilter('DISCREPANCIES')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                    excelFilter === 'DISCREPANCIES'
                      ? 'bg-amber-600 text-white'
                      : 'bg-neutral-850 text-neutral-400 hover:text-white'
                  }`}
                >
                  Variances ({activeStocktake.items.filter((i) => i.varianceQty !== 0).length})
                </button>

                <button
                  onClick={() => setExcelFilter('MATCHES')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                    excelFilter === 'MATCHES'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-neutral-850 text-neutral-400 hover:text-white'
                  }`}
                >
                  Matches ({activeStocktake.items.filter((i) => i.varianceQty === 0).length})
                </button>

                <button
                  onClick={() => setExcelFilter('SHORTAGES')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                    excelFilter === 'SHORTAGES'
                      ? 'bg-rose-700 text-white'
                      : 'bg-neutral-850 text-neutral-400 hover:text-white'
                  }`}
                >
                  Shortages ({activeStocktake.items.filter((i) => i.varianceQty < 0).length})
                </button>

                <button
                  onClick={() => setExcelFilter('SURPLUS')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                    excelFilter === 'SURPLUS'
                      ? 'bg-sky-700 text-white'
                      : 'bg-neutral-850 text-neutral-400 hover:text-white'
                  }`}
                >
                  Surplus ({activeStocktake.items.filter((i) => i.varianceQty > 0).length})
                </button>
              </div>
            </div>

            {quickScanMsg && (
              <div
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center space-x-2 border ${
                  quickScanMsg.ok
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                    : 'bg-rose-950/60 border-rose-700 text-rose-300'
                }`}
              >
                <ScanBarcode className="w-3.5 h-3.5 shrink-0" />
                <span>{quickScanMsg.text}</span>
              </div>
            )}
          </div>

          {/* VIEW MODE 1: EXCEL SPREADSHEET GRID */}
          {viewMode === 'EXCEL' ? (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto font-mono text-xs select-none">
              <table className="w-full text-left border-collapse">
                {/* Excel Column Letters Header */}
                <thead className="bg-neutral-950 text-neutral-400 text-[10px] font-bold sticky top-0 z-20 border-b border-neutral-800">
                  <tr className="bg-neutral-950">
                    <th className="w-12 px-2 py-2 text-center border-r border-neutral-800 text-neutral-500 bg-neutral-950">
                      #
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800">
                      <div className="text-[9px] text-neutral-500">A</div>
                      <span>Product Name</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800">
                      <div className="text-[9px] text-neutral-500">B</div>
                      <span>SKU</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800">
                      <div className="text-[9px] text-neutral-500">C</div>
                      <span>Barcode</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800 text-right">
                      <div className="text-[9px] text-neutral-500">D</div>
                      <span>Unit Cost ($)</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800 text-right bg-neutral-950/80">
                      <div className="text-[9px] text-neutral-500">E</div>
                      <span>System Qty</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800 text-center bg-emerald-950/40 text-emerald-300">
                      <div className="text-[9px] text-emerald-500">F [INPUT]</div>
                      <span>Physical Count</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800 text-right">
                      <div className="text-[9px] text-neutral-500">G = F - E</div>
                      <span>Variance Qty</span>
                    </th>
                    <th className="px-3 py-2 border-r border-neutral-800 text-right">
                      <div className="text-[9px] text-neutral-500">H = G * D</div>
                      <span>Variance Value</span>
                    </th>
                    <th className="px-3 py-2 text-center">
                      <div className="text-[9px] text-neutral-500">I</div>
                      <span>Status</span>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-neutral-800/80">
                  {filteredActiveItems.map((item, idx) => {
                    const isMatch = item.varianceQty === 0;
                    const isShort = item.varianceQty < 0;
                    const isSurplus = item.varianceQty > 0;
                    const rowNumber = idx + 1;

                    return (
                      <tr
                        key={item.productId}
                        onClick={() => {
                          setActiveCellRef(`F${rowNumber}`);
                          setActiveFormula(`=COUNTED_QTY(${item.countedStock}) - SYSTEM_QTY(${item.systemStock})`);
                        }}
                        className={`hover:bg-neutral-850/80 transition-colors ${
                          isShort
                            ? 'bg-rose-950/10'
                            : isSurplus
                            ? 'bg-sky-950/10'
                            : ''
                        }`}
                      >
                        {/* Excel Row Index */}
                        <td className="px-2 py-2 text-center border-r border-neutral-800 text-neutral-500 bg-neutral-950/60 font-bold text-[11px]">
                          {rowNumber}
                        </td>

                        {/* [A] Product Name */}
                        <td className="px-3 py-2 border-r border-neutral-800 font-sans font-semibold text-white truncate max-w-[200px]">
                          {item.productName}
                        </td>

                        {/* [B] SKU */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-neutral-400 text-[11px]">
                          {item.sku}
                        </td>

                        {/* [C] Barcode */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-neutral-400 text-[11px]">
                          {item.barcode}
                        </td>

                        {/* [D] Unit Cost */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-right text-neutral-300">
                          {canSeeCostProfit ? `$${item.unitCost.toFixed(2)}` : '••••'}
                        </td>

                        {/* [E] System Qty */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-right font-bold text-neutral-200">
                          {item.systemStock}
                        </td>

                        {/* [F] Physical Count [Editable Excel Cell] */}
                        <td className="px-3 py-1.5 border-r border-neutral-800 text-center bg-neutral-950/40">
                          <div className="flex items-center justify-center space-x-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                recordStocktakeCount(item.productId, Math.max(0, item.countedStock - 1));
                                setActiveCellRef(`F${rowNumber}`);
                              }}
                              className="w-5 h-5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center text-xs font-bold cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="0"
                              value={item.countedStock}
                              onFocus={() => {
                                setActiveCellRef(`F${rowNumber}`);
                                setActiveFormula(`=PHYSICAL_COUNT (${item.productName})`);
                              }}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                recordStocktakeCount(item.productId, isNaN(val) ? 0 : val);
                              }}
                              className="w-16 bg-neutral-900 border border-emerald-600/80 rounded px-1.5 py-1 text-center font-bold text-white text-xs focus:ring-1 focus:ring-emerald-400 focus:outline-hidden"
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                recordStocktakeCount(item.productId, item.countedStock + 1);
                                setActiveCellRef(`F${rowNumber}`);
                              }}
                              className="w-5 h-5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center text-xs font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </td>

                        {/* [G] Variance Qty */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-right font-bold">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] ${
                              isMatch
                                ? 'text-emerald-400 bg-emerald-950/60'
                                : isSurplus
                                ? 'text-sky-400 bg-sky-950/60'
                                : 'text-rose-400 bg-rose-950/60'
                            }`}
                          >
                            {isSurplus ? `+${item.varianceQty}` : item.varianceQty}
                          </span>
                        </td>

                        {/* [H] Variance Value */}
                        <td className="px-3 py-2 border-r border-neutral-800 text-right font-bold">
                          {canSeeCostProfit ? (
                            <span
                              className={
                                isMatch
                                  ? 'text-neutral-500'
                                  : isSurplus
                                  ? 'text-sky-400'
                                  : 'text-rose-400'
                              }
                            >
                              {item.varianceValue >= 0 ? `+$${item.varianceValue.toFixed(2)}` : `-$${Math.abs(item.varianceValue).toFixed(2)}`}
                            </span>
                          ) : (
                            <span className="text-neutral-600">••••</span>
                          )}
                        </td>

                        {/* [I] Status */}
                        <td className="px-3 py-2 text-center font-sans">
                          {isMatch ? (
                            <span className="text-[10px] font-bold text-emerald-400 flex items-center justify-center space-x-1">
                              <Check className="w-3 h-3" />
                              <span>Verified</span>
                            </span>
                          ) : isShort ? (
                            <span className="text-[10px] font-bold text-rose-400 uppercase">
                              Shortage ({item.varianceQty})
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-sky-400 uppercase">
                              Surplus (+{item.varianceQty})
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* EXCEL AUTOSUM FOOTER ROW */}
                <tfoot className="bg-neutral-950 text-neutral-200 text-xs font-bold sticky bottom-0 z-20 border-t-2 border-neutral-700 shadow-md">
                  <tr>
                    <td className="px-2 py-2.5 text-center text-neutral-500 border-r border-neutral-800">
                      &Sigma;
                    </td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 font-sans">
                      =SUM ({filteredActiveItems.length} Products)
                    </td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-neutral-500">—</td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-neutral-500">—</td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-neutral-500">—</td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-right text-neutral-200">
                      {spreadsheetMetrics.totalExpected}
                    </td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-center text-emerald-400">
                      {spreadsheetMetrics.totalCounted}
                    </td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-right font-black">
                      <span
                        className={
                          spreadsheetMetrics.totalVariance === 0
                            ? 'text-emerald-400'
                            : spreadsheetMetrics.totalVariance > 0
                            ? 'text-sky-400'
                            : 'text-rose-400'
                        }
                      >
                        {spreadsheetMetrics.totalVariance > 0 ? `+${spreadsheetMetrics.totalVariance}` : spreadsheetMetrics.totalVariance}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 border-r border-neutral-800 text-right font-black">
                      {canSeeCostProfit ? (
                        <span
                          className={
                            spreadsheetMetrics.totalValueVariance >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          {spreadsheetMetrics.totalValueVariance >= 0
                            ? `+$${spreadsheetMetrics.totalValueVariance.toFixed(2)}`
                            : `-$${Math.abs(spreadsheetMetrics.totalValueVariance).toFixed(2)}`}
                        </span>
                      ) : (
                        <span className="text-neutral-600">••••</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center font-sans text-[10px] text-neutral-400">
                      {activeStocktake.items.filter((i) => i.varianceQty !== 0).length === 0
                        ? 'Zero Discrepancies'
                        : `${activeStocktake.items.filter((i) => i.varianceQty !== 0).length} Discrepancies`}
                    </td>
                  </tr>

                  {/* TRADING & STOCK VALUATION EQUATION ROW (TOTALS ONLY) */}
                  {canSeeCostProfit && (
                    <tr className="bg-neutral-900 border-t border-neutral-800 text-[11px] font-sans">
                      <td colSpan={10} className="p-3">
                        <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3">
                          <div className="flex items-center space-x-2 shrink-0">
                            <span className="text-[10px] font-bold uppercase bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono">
                              Trading Totals
                            </span>
                            <span className="text-xs font-bold text-white">
                              Floor Stockwalk Valuation &amp; Gross Profit
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-neutral-500 mr-1 text-[10px] font-sans block sm:inline">1. Opening:</span>
                              <span className="font-bold text-white">${openingStockValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-500 font-bold">+</span>
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-emerald-500 mr-1 text-[10px] font-sans block sm:inline">2. Purchases:</span>
                              <span className="font-bold text-emerald-300">+${totalPurchases.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-500 font-bold">&minus;</span>
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-amber-500 mr-1 text-[10px] font-sans block sm:inline">3. Sales @ Cost:</span>
                              <span className="font-bold text-amber-300">&minus;${salesAtCostPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-500 font-bold">&minus;</span>
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-rose-500 mr-1 text-[10px] font-sans block sm:inline">4. Adjustments:</span>
                              <span className="font-bold text-rose-300">&minus;${totalStockAdjustments.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-500 font-bold">&plusmn;</span>
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-sky-500 mr-1 text-[10px] font-sans block sm:inline">5. Variances:</span>
                              <span className={`font-bold ${stocktakeVarianceValue >= 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                                {stocktakeVarianceValue >= 0 ? `+$${stocktakeVarianceValue.toFixed(2)}` : `-$${Math.abs(stocktakeVarianceValue).toFixed(2)}`}
                              </span>
                            </div>
                            <span className="text-neutral-500 font-bold">=</span>
                            <div className="bg-emerald-950 px-2.5 py-1 rounded-lg border border-emerald-700/80 shadow-xs">
                              <span className="text-emerald-300 mr-1 text-[10px] font-sans font-bold block sm:inline">6. Closing Stock:</span>
                              <span className="font-black text-emerald-200">${closingStockValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-600 font-bold">|</span>
                            <div className="bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800">
                              <span className="text-neutral-400 mr-1 text-[10px] font-sans block sm:inline">7. Sales @ Selling:</span>
                              <span className="font-bold text-white">${salesAtSellingPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                            </div>
                            <span className="text-neutral-500 font-bold">&rarr;</span>
                            <div className="bg-emerald-900/40 px-2.5 py-1 rounded-lg border border-emerald-600/80">
                              <span className="text-emerald-300 mr-1 text-[10px] font-sans font-bold block sm:inline">8. Gross Profit:</span>
                              <span className="font-black text-emerald-400">${grossProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })} ({grossProfitMargin}%)</span>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          ) : (
            /* VIEW MODE 2: CARDS GRID VIEW */
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto">
              {filteredActiveItems.map((item) => {
                const isMatch = item.varianceQty === 0;

                return (
                  <div
                    key={item.productId}
                    className="bg-neutral-850 p-3.5 rounded-xl border border-neutral-800 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <span className="text-[10px] font-mono text-neutral-400">{item.sku}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                            isMatch
                              ? 'bg-emerald-950 text-emerald-400'
                              : item.varianceQty > 0
                              ? 'bg-sky-950 text-sky-400'
                              : 'bg-rose-950 text-rose-400'
                          }`}
                        >
                          {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-white line-clamp-2">{item.productName}</h4>
                      <p className="text-[10px] text-neutral-500 font-mono mt-1">Barcode: {item.barcode}</p>
                    </div>

                    <div className="pt-2 border-t border-neutral-800 flex items-center justify-between">
                      <div className="text-[11px] font-mono">
                        <span className="text-neutral-500 block text-[10px]">System:</span>
                        <span className="font-bold text-neutral-200">{item.systemStock}</span>
                      </div>

                      <div className="flex items-center space-x-1">
                        <button
                          onClick={() =>
                            recordStocktakeCount(item.productId, Math.max(0, item.countedStock - 1))
                          }
                          className="w-7 h-7 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-white font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          value={item.countedStock}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            recordStocktakeCount(item.productId, isNaN(val) ? 0 : val);
                          }}
                          className="w-14 bg-neutral-900 border border-neutral-700 rounded-lg py-1 text-center font-bold text-white font-mono text-xs"
                        />
                        <button
                          onClick={() => recordStocktakeCount(item.productId, item.countedStock + 1)}
                          className="w-7 h-7 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-white font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* EXCEL BOTTOM BAR WITH 1-CLICK PRINT VARIANCES & EXPORT */}
          <div className="bg-neutral-950 p-3 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-3 text-neutral-400 text-[11px]">
              <span className="flex items-center space-x-1 text-emerald-400 font-bold">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Stocktake Mode Active</span>
              </span>
              <span>&bull;</span>
              <span>{activeStocktake.items.length} Total Inventory Lines</span>
              <span>&bull;</span>
              <span className="text-neutral-300">
                Variances: <strong>{activeStocktake.items.filter((i) => i.varianceQty !== 0).length} lines</strong>{' '}
                {canSeeCostProfit ? `($${activeStocktake.totalVarianceValue.toFixed(2)})` : '(••••)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  printStocktakeVariances(activeStocktake, {
                    hideCosts: !canSeeCostProfit,
                  })
                }
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-neutral-950 rounded-lg text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Variances</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  printStocktakeVariances(activeStocktake, {
                    hideCosts: !canSeeCostProfit,
                    includeMatches: true,
                  })
                }
                className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Full Sheet</span>
              </button>

              <button
                onClick={() =>
                  exportStockwalkToExcel(
                    activeStocktake,
                    products,
                    canSeeCostProfit ? financialTotals : undefined,
                    { hideCosts: !canSeeCostProfit }
                  )
                }
                className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export to Excel (.csv)</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-xl bg-neutral-850 border border-neutral-700 flex items-center justify-center text-neutral-400 shrink-0">
              <Power className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white">Stocktake Mode is OFF</h3>
                {activeStocktake && (
                  <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded font-mono font-bold">
                    Paused: {activeStocktake.sessionNumber} ({activeStocktake.items.filter((i) => i.varianceQty !== 0).length} variances)
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {activeStocktake
                  ? 'Your in-progress physical count is saved. Turn Stocktake Mode ON to resume counting, scan barcodes, and print variances.'
                  : 'Turn Stocktake Mode ON to unlock live floor counting, barcode increments, variance filtering, and printable variance reports.'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {activeStocktake && (
              <button
                type="button"
                onClick={() =>
                  printStocktakeVariances(activeStocktake, {
                    hideCosts: !canSeeCostProfit,
                  })
                }
                className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Saved Variances</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleStocktakeMode(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
            >
              <Power className="w-4 h-4" />
              <span>{activeStocktake ? 'Resume Stocktake Mode' : 'Turn Stocktake Mode ON'}</span>
            </button>
          </div>
        </div>
      )}

      {/* HISTORICAL STOCKWALK AUDIT SESSIONS TABLE */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Stockwalk Audit Archive ({stocktakeSessions.length} Reports)
            </h3>
            <p className="text-[11px] text-neutral-400">
              Click any Stockwalk report row to inspect full product line details, or download any report to Excel.
            </p>
          </div>

          {stocktakeSessions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportAllStockwalkReportsToExcel(
                  stocktakeSessions,
                  products,
                  canSeeCostProfit ? financialTotals : undefined,
                  { hideCosts: !canSeeCostProfit }
                )
              }
              className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-600 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shrink-0 shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-200" />
              <span>Download All Reports to Excel</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">Session #</th>
                <th className="px-4 py-3">Audit Title</th>
                <th className="px-4 py-3">Lead Auditor</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 font-mono">Products</th>
                <th className="px-4 py-3 font-mono">Discrepancies</th>
                <th className="px-4 py-3 font-mono">Variance Value</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Line Details &amp; Excel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {stocktakeSessions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-neutral-500 font-sans">
                    No physical audit reports on file yet. Turn Stocktake Mode ON or click Download Stockwalk Excel above.
                  </td>
                </tr>
              ) : (
                stocktakeSessions.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => {
                      setSessionDetailSearch('');
                      setSessionDetailFilter('ALL');
                      setViewingSession(s);
                    }}
                    className="hover:bg-neutral-850/80 transition-colors cursor-pointer group"
                    title="Click to view line details of the products in this Stockwalk report"
                  >
                    <td className="px-4 py-3 font-bold text-white group-hover:text-emerald-300 transition-colors">
                      {s.sessionNumber}
                    </td>
                    <td className="px-4 py-3 font-sans text-neutral-200 font-medium">{s.title}</td>
                    <td className="px-4 py-3 font-sans text-neutral-300">{s.auditorName}</td>
                    <td className="px-4 py-3 text-neutral-400 text-[11px]">
                      {new Date(s.startedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-neutral-300">{s.items.length}</td>
                    <td className="px-4 py-3 text-neutral-200">{s.totalVarianceCount} items</td>
                    <td className="px-4 py-3">
                      {canSeeCostProfit ? (
                        <span
                          className={
                            s.totalVarianceValue >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          ${s.totalVarianceValue.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-neutral-500">Restricted</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          s.status === 'COMPLETED'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : s.status === 'IN_PROGRESS'
                            ? 'bg-amber-950 text-amber-300 border border-amber-800'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-sans" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSessionDetailSearch('');
                            setSessionDetailFilter('ALL');
                            setViewingSession(s);
                          }}
                          className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center space-x-1"
                          title="Inspect product line details"
                        >
                          <Eye className="w-3 h-3 text-emerald-400" />
                          <span>Line Details</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            printStocktakeVariances(s, {
                              hideCosts: !canSeeCostProfit,
                            })
                          }
                          className="px-2 py-1 bg-amber-950/60 hover:bg-amber-900 text-amber-300 border border-amber-700/60 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center space-x-1"
                          title="Print Stocktake Variances report"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Variances</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            exportStockwalkToExcel(
                              s,
                              products,
                              canSeeCostProfit ? financialTotals : undefined,
                              { hideCosts: !canSeeCostProfit }
                            )
                          }
                          className="px-2.5 py-1 bg-emerald-900/60 hover:bg-emerald-800 text-emerald-300 border border-emerald-700/60 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center space-x-1"
                          title="Download Excel spreadsheet"
                        >
                          <Download className="w-3 h-3" />
                          <span>Excel</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* START STOCKWALK MODAL */}
      {isStartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">Start Physical Stockwalk Audit</h4>
              </div>
              <button
                onClick={() => setIsStartModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStartSession} className="p-6 space-y-4 text-xs font-sans">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Session Title</label>
                <input
                  type="text"
                  required
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="e.g. End of Month Full Store Audit"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Lead Auditor / Stockwalker Name</label>
                <input
                  type="text"
                  required
                  value={auditorName}
                  onChange={(e) => setAuditorName(e.target.value)}
                  placeholder="e.g. Alex Rivera"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Audit Scope</label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="ALL_STORE">All Store Catalog ({products.length} Products)</option>
                  <option value="BEVERAGES_DAIRY">Beverages &amp; Dairy Aisles</option>
                  <option value="PANTRY_SNACKS">Pantry &amp; Snacks Aisles</option>
                  <option value="HIGH_VALUE">High Value Shrinkage Audit</option>
                </select>
              </div>

              <div className="p-3 bg-emerald-950/40 border border-emerald-800/80 rounded-xl text-[11px] text-emerald-300 space-y-1">
                <div className="font-bold flex items-center space-x-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Excel View Pre-configured</span>
                </div>
                <p className="text-neutral-300">
                  You can walk the store with a laptop or tablet, enter physical counts directly into the Excel spreadsheet grid, and download the `.csv` file anytime.
                </p>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsStartModalOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Launch Stockwalk</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PASTE FROM EXCEL MODAL */}
      {isPasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-lg w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ClipboardPaste className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">Paste Physical Counts from Excel</h4>
              </div>
              <button
                onClick={() => setIsPasteModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProcessExcelPaste} className="p-6 space-y-4 text-xs font-sans">
              <p className="text-neutral-400 text-[11px]">
                Copy 2 columns from your Excel spreadsheet (Column 1: <strong>SKU or Barcode</strong>, Column 2: <strong>Counted Qty</strong>) and paste them below:
              </p>

              <textarea
                rows={8}
                required
                value={pasteDataText}
                onChange={(e) => setPasteDataText(e.target.value)}
                placeholder={`BEV-ESP-1KG\t45\nDAI-WMLK-1G\t8\nBAK-SRD-750\t22\n793573192045\t30`}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl p-3 font-mono text-xs text-white resize-none focus:ring-1 focus:ring-emerald-500"
              />

              {pasteSuccessMsg && (
                <div className="p-3 bg-emerald-950/80 border border-emerald-800 rounded-xl text-emerald-300 font-bold text-xs flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{pasteSuccessMsg}</span>
                </div>
              )}

              <div className="pt-2 flex justify-between items-center">
                <span className="text-[10px] text-neutral-500 font-mono">
                  Format: SKU/Barcode [Tab/Comma] Quantity
                </span>

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsPasteModalOpen(false)}
                    className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    Apply Counts to Audit
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW STOCKWALK REPORT LINE DETAILS MODAL (AUDIT SESSION) */}
      {viewingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl max-w-5xl w-full text-neutral-100 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div className="flex items-center space-x-2.5">
                <FileCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Stockwalk Report Line Details: {viewingSession.sessionNumber} &middot; {viewingSession.title}
                  </h4>
                  <p className="text-[11px] text-neutral-400 font-mono">
                    Auditor: {viewingSession.auditorName} &middot; Started: {new Date(viewingSession.startedAt).toLocaleString()} &middot; Completed:{' '}
                    {viewingSession.completedAt ? new Date(viewingSession.completedAt).toLocaleString() : 'In Progress'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingSession(null)}
                className="text-neutral-400 hover:text-white p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs font-sans">
              <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Total Product Lines</span>
                  <span className="text-base font-bold text-white">{viewingSession.items.length}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Discrepancy Lines</span>
                  <span className="text-base font-bold text-amber-400">{viewingSession.totalVarianceCount}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Net Variance Value</span>
                  {canSeeCostProfit ? (
                    <span
                      className={`text-base font-bold ${
                        viewingSession.totalVarianceValue >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {viewingSession.totalVarianceValue >= 0
                        ? `+$${viewingSession.totalVarianceValue.toFixed(2)}`
                        : `-$${Math.abs(viewingSession.totalVarianceValue).toFixed(2)}`}
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-neutral-500">Restricted</span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Closing Stock Cost</span>
                  {canSeeCostProfit ? (
                    <span className="text-base font-bold text-emerald-300">
                      ${viewingSession.items.reduce((s, it) => s + it.countedStock * it.unitCost, 0).toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-neutral-500">Restricted</span>
                  )}
                </div>
              </div>

              {/* Search & Line Filter Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sessionDetailSearch}
                    onChange={(e) => setSessionDetailSearch(e.target.value)}
                    placeholder="Filter product lines (Name, SKU, Barcode)..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                  />
                </div>

                <div className="flex items-center space-x-1.5 overflow-x-auto text-[11px]">
                  {(
                    [
                      ['ALL', `All Lines (${viewingSession.items.length})`],
                      ['DISCREPANCIES', `Variances (${viewingSession.items.filter((i) => i.varianceQty !== 0).length})`],
                      ['SHORTAGES', `Shortages (${viewingSession.items.filter((i) => i.varianceQty < 0).length})`],
                      ['SURPLUS', `Surplus (${viewingSession.items.filter((i) => i.varianceQty > 0).length})`],
                      ['MATCHES', `Matches (${viewingSession.items.filter((i) => i.varianceQty === 0).length})`],
                    ] as [ExcelFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSessionDetailFilter(key)}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                        sessionDetailFilter === key
                          ? 'bg-emerald-600 text-white'
                          : 'bg-neutral-850 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Complete Product Line Details Table */}
              <div className="border border-neutral-800 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto font-mono text-[11px]">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-neutral-950 text-neutral-400 text-[10px] uppercase border-b border-neutral-800 sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2 text-center">#</th>
                      <th className="px-3 py-2">Product Name</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Barcode</th>
                      {canSeeCostProfit && <th className="px-3 py-2 text-right">Unit Cost</th>}
                      <th className="px-3 py-2 text-right">System Qty</th>
                      <th className="px-3 py-2 text-right">Counted Qty</th>
                      <th className="px-3 py-2 text-right">Variance Qty</th>
                      {canSeeCostProfit && <th className="px-3 py-2 text-right">Variance Value</th>}
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {filteredViewingSessionItems.length === 0 ? (
                      <tr>
                        <td colSpan={canSeeCostProfit ? 11 : 9} className="text-center py-8 text-neutral-500 font-sans">
                          No product lines match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredViewingSessionItems.map((it, idx) => {
                        const category = products.find((p) => p.id === it.productId)?.category || 'Inventory';
                        return (
                          <tr key={it.productId} className="hover:bg-neutral-850">
                            <td className="px-3 py-2 text-center text-neutral-500">{idx + 1}</td>
                            <td className="px-3 py-2 font-sans font-semibold text-white">{it.productName}</td>
                            <td className="px-3 py-2 font-sans text-neutral-400">{category}</td>
                            <td className="px-3 py-2 text-neutral-400">{it.sku}</td>
                            <td className="px-3 py-2 text-neutral-400">{it.barcode}</td>
                            {canSeeCostProfit && (
                              <td className="px-3 py-2 text-right text-neutral-300">${it.unitCost.toFixed(2)}</td>
                            )}
                            <td className="px-3 py-2 text-right text-neutral-200">{it.systemStock}</td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-400">{it.countedStock}</td>
                            <td className="px-3 py-2 text-right font-bold">
                              <span
                                className={
                                  it.varianceQty === 0
                                    ? 'text-neutral-500'
                                    : it.varianceQty > 0
                                    ? 'text-sky-400'
                                    : 'text-rose-400'
                                }
                              >
                                {it.varianceQty > 0 ? `+${it.varianceQty}` : it.varianceQty}
                              </span>
                            </td>
                            {canSeeCostProfit && (
                              <td className="px-3 py-2 text-right font-bold">
                                <span
                                  className={
                                    it.varianceValue === 0
                                      ? 'text-neutral-500'
                                      : it.varianceValue > 0
                                      ? 'text-sky-400'
                                      : 'text-rose-400'
                                  }
                                >
                                  {it.varianceValue >= 0
                                    ? `+$${it.varianceValue.toFixed(2)}`
                                    : `-$${Math.abs(it.varianceValue).toFixed(2)}`}
                                </span>
                              </td>
                            )}
                            <td className="px-3 py-2 text-center font-sans text-[10px] font-bold">
                              {it.varianceQty === 0 ? (
                                <span className="text-emerald-400">MATCH</span>
                              ) : it.varianceQty > 0 ? (
                                <span className="text-sky-400">SURPLUS</span>
                              ) : (
                                <span className="text-rose-400">SHORTAGE</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot className="bg-neutral-950 text-neutral-200 font-bold sticky bottom-0 border-t border-neutral-700">
                    <tr>
                      <td colSpan={canSeeCostProfit ? 6 : 5} className="px-3 py-2 font-sans">
                        TOTALS ({filteredViewingSessionItems.length} Lines)
                      </td>
                      <td className="px-3 py-2 text-right">
                        {filteredViewingSessionItems.reduce((s, i) => s + i.systemStock, 0)}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-400">
                        {filteredViewingSessionItems.reduce((s, i) => s + i.countedStock, 0)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {(() => {
                          const totalVar = filteredViewingSessionItems.reduce((s, i) => s + i.varianceQty, 0);
                          return totalVar > 0 ? `+${totalVar}` : totalVar;
                        })()}
                      </td>
                      {canSeeCostProfit && (
                        <td className="px-3 py-2 text-right">
                          {(() => {
                            const totalVal = filteredViewingSessionItems.reduce((s, i) => s + i.varianceValue, 0);
                            return totalVal >= 0 ? `+$${totalVal.toFixed(2)}` : `-$${Math.abs(totalVal).toFixed(2)}`;
                          })()}
                        </td>
                      )}
                      <td className="px-3 py-2 text-center font-sans text-[10px] text-neutral-400">
                        {filteredViewingSessionItems.filter((i) => i.varianceQty !== 0).length} Variances
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex flex-wrap justify-between items-center gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportStockwalkToExcel(
                      viewingSession,
                      products,
                      canSeeCostProfit ? financialTotals : undefined,
                      { hideCosts: !canSeeCostProfit }
                    )
                  }
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Excel (.csv)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    printStocktakeVariances(viewingSession, {
                      hideCosts: !canSeeCostProfit,
                    })
                  }
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-neutral-950 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Variances</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    printStocktakeVariances(viewingSession, {
                      hideCosts: !canSeeCostProfit,
                      includeMatches: true,
                    })
                  }
                  className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Full Sheet</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewingSession(null)}
                className="px-5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW STOCKWALK LEDGER REPORT LINE DETAILS MODAL (8 VALUATION/TRADING REPORTS) */}
      {activeLedgerReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl max-w-5xl w-full text-neutral-100 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div className="flex items-center space-x-2.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-white">{activeLedgerReport.reportTitle}</h4>
                  <p className="text-[11px] text-neutral-400">
                    {activeLedgerReport.subtitle} &middot; <span className="font-mono text-emerald-400">{activeLedgerReport.formula}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveLedgerReportKey(null)}
                className="text-neutral-400 hover:text-white p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs font-sans">
              <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Product Line Items</span>
                  <span className="text-base font-bold text-white">{filteredLedgerRows.length}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Total {activeLedgerReport.qtyHeader}</span>
                  <span className="text-base font-bold text-emerald-400">
                    {filteredLedgerRows.reduce((s, r) => s + r.qty, 0)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase block font-sans">Total {activeLedgerReport.valueHeader}</span>
                  {activeLedgerReport.isCostSensitive && !canSeeCostProfit ? (
                    <span className="text-sm font-bold text-neutral-500">Restricted</span>
                  ) : (
                    <span className="text-base font-bold text-white">
                      ${filteredLedgerRows.reduce((s, r) => s + r.lineValue, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                </div>
              </div>

              <div className="relative sm:max-w-sm">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerDetailSearch}
                  onChange={(e) => setLedgerDetailSearch(e.target.value)}
                  placeholder="Filter product lines (Name, SKU, Barcode, Ref#)..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                />
              </div>

              <div className="border border-neutral-800 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto font-mono text-[11px]">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-neutral-950 text-neutral-400 text-[10px] uppercase border-b border-neutral-800 sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2 text-center">#</th>
                      <th className="px-3 py-2">Ref #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Product Name</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Barcode</th>
                      <th className="px-3 py-2 text-right">{activeLedgerReport.qtyHeader}</th>
                      {canSeeCostProfit && <th className="px-3 py-2 text-right">Unit Cost</th>}
                      <th className="px-3 py-2 text-right">Selling Price</th>
                      <th className="px-3 py-2 text-right">{activeLedgerReport.valueHeader}</th>
                      {activeLedgerReport.secondaryValueHeader && (
                        <th className="px-3 py-2 text-right">{activeLedgerReport.secondaryValueHeader}</th>
                      )}
                      <th className="px-3 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {filteredLedgerRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={activeLedgerReport.secondaryValueHeader ? 12 : 11}
                          className="text-center py-8 text-neutral-500 font-sans"
                        >
                          No product lines recorded for this report yet.
                        </td>
                      </tr>
                    ) : (
                      filteredLedgerRows.map((row, idx) => (
                        <tr key={`${row.reference}-${row.sku}-${idx}`} className="hover:bg-neutral-850">
                          <td className="px-3 py-2 text-center text-neutral-500">{idx + 1}</td>
                          <td className="px-3 py-2 text-neutral-400">{row.reference || '-'}</td>
                          <td className="px-3 py-2 text-neutral-400">{row.date || '-'}</td>
                          <td className="px-3 py-2 font-sans font-semibold text-white">{row.productName}</td>
                          <td className="px-3 py-2 text-neutral-400">{row.sku}</td>
                          <td className="px-3 py-2 text-neutral-400">{row.barcode}</td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-400">{row.qty}</td>
                          {canSeeCostProfit && (
                            <td className="px-3 py-2 text-right text-neutral-300">
                              {row.unitCost !== undefined ? `$${row.unitCost.toFixed(2)}` : '-'}
                            </td>
                          )}
                          <td className="px-3 py-2 text-right text-neutral-300">
                            {row.unitPrice !== undefined ? `$${row.unitPrice.toFixed(2)}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-white">
                            {activeLedgerReport.isCostSensitive && !canSeeCostProfit
                              ? '••••'
                              : row.lineValue < 0
                              ? `-$${Math.abs(row.lineValue).toFixed(2)}`
                              : `$${row.lineValue.toFixed(2)}`}
                          </td>
                          {activeLedgerReport.secondaryValueHeader && (
                            <td className="px-3 py-2 text-right text-neutral-300">
                              ${(row.secondaryValue ?? 0).toFixed(2)}
                            </td>
                          )}
                          <td className="px-3 py-2 font-sans text-[10px] text-neutral-400">
                            <span className="font-semibold text-neutral-300">{row.status}</span>
                            {row.notes ? ` · ${row.notes}` : ''}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot className="bg-neutral-950 text-neutral-200 font-bold sticky bottom-0 border-t border-neutral-700">
                    <tr>
                      <td colSpan={6} className="px-3 py-2 font-sans">
                        TOTALS ({filteredLedgerRows.length} Lines)
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-400">
                        {filteredLedgerRows.reduce((s, r) => s + r.qty, 0)}
                      </td>
                      {canSeeCostProfit && <td className="px-3 py-2 text-right text-neutral-500">—</td>}
                      <td className="px-3 py-2 text-right text-neutral-500">—</td>
                      <td className="px-3 py-2 text-right font-black text-emerald-300">
                        {activeLedgerReport.isCostSensitive && !canSeeCostProfit
                          ? 'RESTRICTED'
                          : `$${filteredLedgerRows.reduce((s, r) => s + r.lineValue, 0).toFixed(2)}`}
                      </td>
                      {activeLedgerReport.secondaryValueHeader && (
                        <td className="px-3 py-2 text-right text-white">
                          ${filteredLedgerRows.reduce((s, r) => s + (r.secondaryValue ?? 0), 0).toFixed(2)}
                        </td>
                      )}
                      <td className="px-3 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex flex-wrap justify-between items-center gap-2">
              <button
                type="button"
                onClick={() => exportStockwalkLedgerReportToExcel(activeLedgerReport)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Report to Excel (.csv)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveLedgerReportKey(null)}
                className="px-5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
