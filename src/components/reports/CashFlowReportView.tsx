import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Expense, ExpenseCategory, ExpensePaymentMethod, Transaction, PurchaseOrder, GoodsReceivedNote } from '../../types';
import { ExpenseModal } from './ExpenseModal';
import { playScannerBeep, playSuccessChime } from '../../utils/audio';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Filter,
  Download,
  Printer,
  Plus,
  Search,
  ShoppingCart,
  Receipt,
  ClipboardList,
  FileCheck2,
  Wallet,
  Building,
  CreditCard,
  ChevronDown,
  Layers,
  ArrowRight,
  FileSpreadsheet,
  CheckCircle2,
  Trash2,
  Edit2,
  X,
  PieChart,
  BarChart3,
  Scale,
  RefreshCw,
} from 'lucide-react';

type CashFlowTab = 'overview' | 'sales' | 'purchases' | 'expenses';
type TimeframeOption = 'TODAY' | '7DAYS' | '30DAYS' | 'THIS_MONTH' | 'ALL' | 'CUSTOM';

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT_LEASE: 'Rent & Lease',
  UTILITIES: 'Utilities & Power',
  PAYROLL_WAGES: 'Payroll & Wages',
  PACKAGING_SUPPLIES: 'Packaging & Supplies',
  MAINTENANCE_REPAIRS: 'Maintenance & Repairs',
  MARKETING_ADS: 'Marketing & Ads',
  INSURANCE_FEES: 'Insurance & Permits',
  SHIPPING_FREIGHT: 'Logistics & Freight',
  SOFTWARE_SUBSCRIPTION: 'Software & Cloud',
  MISCELLANEOUS: 'Miscellaneous',
};

const PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  CASH: 'Cash Drawer',
  BANK_TRANSFER: 'Bank Transfer',
  CARD: 'Credit / Debit Card',
  DIRECT_DEBIT: 'Direct Debit',
};

export const CashFlowReportView: React.FC<{
  onNavigateToStockwalk?: () => void;
  onNavigateToPos?: () => void;
  onNavigateToOrders?: () => void;
}> = ({ onNavigateToStockwalk, onNavigateToPos, onNavigateToOrders }) => {
  const {
    transactions,
    purchaseOrders,
    grns,
    expenses,
    products,
    suppliers,
    addExpense,
    updateExpense,
    deleteExpense,
  } = useRetail();

  // Active view tab & filters
  const [activeSubTab, setActiveSubTab] = useState<CashFlowTab>('overview');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('30DAYS');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().substring(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState(() => {
    return new Date().toISOString().substring(0, 10);
  });

  // Expense modal state
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Filters within sub-tabs
  const [expenseSearchQuery, setExpenseSearchQuery] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('ALL');
  const [salesSearchQuery, setSalesSearchQuery] = useState('');
  const [salesPaymentFilter, setSalesPaymentFilter] = useState<string>('ALL');
  const [purchasesSupplierFilter, setPurchasesSupplierFilter] = useState<string>('ALL');

  // Receipt inspection modal
  const [selectedReceipt, setSelectedReceipt] = useState<Transaction | null>(null);

  // CSV Export dropdown & toast state
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [exportNotification, setExportNotification] = useState<string | null>(null);

  // Print mode
  const [isPrintMode, setIsPrintMode] = useState(false);

  // Calculate Date Boundaries
  const { startDate, endDate, dateRangeLabel } = useMemo(() => {
    const now = new Date();
    let start = new Date(0);
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (timeframe === 'TODAY') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    } else if (timeframe === '7DAYS') {
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
    } else if (timeframe === '30DAYS') {
      start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
    } else if (timeframe === 'THIS_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    } else if (timeframe === 'CUSTOM') {
      if (customStartDate) start = new Date(customStartDate + 'T00:00:00Z');
      if (customEndDate) end = new Date(customEndDate + 'T23:59:59Z');
    }

    const label =
      timeframe === 'ALL'
        ? 'All Recorded History'
        : `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    return { startDate: start, endDate: end, dateRangeLabel: label };
  }, [timeframe, customStartDate, customEndDate]);

  // Product cost map for COGS calculation
  const productCostMap = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => map.set(p.id, p.costPrice));
    return map;
  }, [products]);

  // Filter Transactions in range
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const tTime = new Date(t.timestamp).getTime();
      return tTime >= startDate.getTime() && tTime <= endDate.getTime();
    });
  }, [transactions, startDate, endDate]);

  // Filter Expenses in range
  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const eTime = new Date(e.date).getTime();
      return eTime >= startDate.getTime() && eTime <= endDate.getTime();
    });
  }, [expenses, startDate, endDate]);

  // Filter Purchase Orders in range (fulfilled or issued)
  const filteredPOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      const poTime = new Date(po.orderDate).getTime();
      return poTime >= startDate.getTime() && poTime <= endDate.getTime();
    });
  }, [purchaseOrders, startDate, endDate]);

  // Filter GRNs in range
  const filteredGRNs = useMemo(() => {
    return grns.filter((grn) => {
      const grnTime = new Date(grn.receivedDate).getTime();
      return grnTime >= startDate.getTime() && grnTime <= endDate.getTime();
    });
  }, [grns, startDate, endDate]);

  // Financial Metrics Calculations
  const metrics = useMemo(() => {
    // 1. Sales & Inflow
    let totalSalesRevenue = 0;
    let cashSales = 0;
    let cardSales = 0;
    let mobileSales = 0;
    let totalTaxCollected = 0;
    let totalDiscounts = 0;
    let cogs = 0;

    filteredTransactions.forEach((t) => {
      totalSalesRevenue += t.total;
      totalTaxCollected += t.tax || 0;
      totalDiscounts += t.discount || 0;

      if (t.paymentMethod === 'CASH') {
        cashSales += t.total;
      } else if (t.paymentMethod === 'CARD') {
        cardSales += t.total;
      } else if (t.paymentMethod === 'MOBILE_PAY') {
        mobileSales += t.total;
      } else {
        cardSales += t.total;
      }

      // Calculate COGS
      t.items.forEach((item) => {
        const unitCost = productCostMap.get(item.productId) || item.unitPrice * 0.6;
        cogs += unitCost * item.quantity;
      });
    });

    const grossProfit = totalSalesRevenue - cogs;
    const grossMarginPercent = totalSalesRevenue > 0 ? (grossProfit / totalSalesRevenue) * 100 : 0;
    const averageOrderValue =
      filteredTransactions.length > 0 ? totalSalesRevenue / filteredTransactions.length : 0;

    // 2. Purchases & Procurement Outflow
    // We treat actual GRN deliveries & fulfilled PO purchases as stock procurement payments
    let purchasesOutflow = 0;
    filteredGRNs.forEach((g) => {
      purchasesOutflow += g.totalAcceptedValue;
    });

    // Also account for fulfilled POs that might not have an explicit GRN in this mock data
    const grnPoIds = new Set(filteredGRNs.map((g) => g.poId).filter(Boolean));
    filteredPOs.forEach((po) => {
      if ((po.status === 'FULFILLED' || po.status === 'PARTIALLY_RECEIVED') && !grnPoIds.has(po.id)) {
        purchasesOutflow += po.totalCost;
      }
    });

    // Pending PO commitment
    const pendingPurchasesCommitment = filteredPOs
      .filter((p) => p.status === 'ISSUED')
      .reduce((sum, p) => sum + p.totalCost, 0);

    // 3. Operating Expenses Outflow
    let totalOperatingExpenses = 0;
    let cashExpenses = 0;
    let nonCashExpenses = 0;
    let taxDeductibleExpenses = 0;
    const expensesByCategory: Record<string, number> = {};

    filteredExpenses.forEach((e) => {
      totalOperatingExpenses += e.amount;
      if (e.taxDeductible) taxDeductibleExpenses += e.amount;

      if (e.paymentMethod === 'CASH') {
        cashExpenses += e.amount;
      } else {
        nonCashExpenses += e.amount;
      }

      expensesByCategory[e.category] = (expensesByCategory[e.category] || 0) + e.amount;
    });

    // 4. Net Cash Flow Position
    const totalCashInflow = totalSalesRevenue;
    const totalCashOutflow = purchasesOutflow + totalOperatingExpenses;
    const netCashFlow = totalCashInflow - totalCashOutflow;
    const netCashMarginPercent =
      totalCashInflow > 0 ? (netCashFlow / totalCashInflow) * 100 : totalCashOutflow > 0 ? -100 : 0;

    // 5. Pure Physical Cash Drawer Flow
    const physicalCashInflow = cashSales;
    const physicalCashOutflow = cashExpenses; // Register drawer payouts
    const netPhysicalCashDrawer = physicalCashInflow - physicalCashOutflow;

    // 6. Net Operating Profit (P&L: Gross Profit - Expenses)
    const netOperatingProfit = grossProfit - totalOperatingExpenses;
    const netOperatingMarginPercent =
      totalSalesRevenue > 0 ? (netOperatingProfit / totalSalesRevenue) * 100 : 0;

    return {
      totalSalesRevenue,
      cashSales,
      cardSales,
      mobileSales,
      totalTaxCollected,
      totalDiscounts,
      cogs,
      grossProfit,
      grossMarginPercent,
      averageOrderValue,
      purchasesOutflow,
      pendingPurchasesCommitment,
      totalOperatingExpenses,
      cashExpenses,
      nonCashExpenses,
      taxDeductibleExpenses,
      expensesByCategory,
      totalCashInflow,
      totalCashOutflow,
      netCashFlow,
      netCashMarginPercent,
      physicalCashInflow,
      physicalCashOutflow,
      netPhysicalCashDrawer,
      netOperatingProfit,
      netOperatingMarginPercent,
    };
  }, [filteredTransactions, filteredExpenses, filteredGRNs, filteredPOs, productCostMap]);

  // Daily Timeline aggregates for Waterfall / Schedule
  const dailyTimeline = useMemo(() => {
    const daysMap = new Map<
      string,
      {
        date: string;
        timestamp: number;
        inflow: number;
        purchases: number;
        expenses: number;
        outflow: number;
        net: number;
      }
    >();

    const getDayKey = (isoStr: string) => isoStr.substring(0, 10);

    // Sales
    filteredTransactions.forEach((t) => {
      const key = getDayKey(t.timestamp);
      const entry = daysMap.get(key) || {
        date: key,
        timestamp: new Date(key).getTime(),
        inflow: 0,
        purchases: 0,
        expenses: 0,
        outflow: 0,
        net: 0,
      };
      entry.inflow += t.total;
      daysMap.set(key, entry);
    });

    // Purchases (GRN)
    filteredGRNs.forEach((g) => {
      const key = getDayKey(g.receivedDate);
      const entry = daysMap.get(key) || {
        date: key,
        timestamp: new Date(key).getTime(),
        inflow: 0,
        purchases: 0,
        expenses: 0,
        outflow: 0,
        net: 0,
      };
      entry.purchases += g.totalAcceptedValue;
      daysMap.set(key, entry);
    });

    // Expenses
    filteredExpenses.forEach((e) => {
      const key = getDayKey(e.date);
      const entry = daysMap.get(key) || {
        date: key,
        timestamp: new Date(key).getTime(),
        inflow: 0,
        purchases: 0,
        expenses: 0,
        outflow: 0,
        net: 0,
      };
      entry.expenses += e.amount;
      daysMap.set(key, entry);
    });

    // Calculate outflow, net, and sort chronological
    const sorted = Array.from(daysMap.values()).map((day) => {
      const outflow = day.purchases + day.expenses;
      return {
        ...day,
        outflow,
        net: day.inflow - outflow,
      };
    });

    sorted.sort((a, b) => b.timestamp - a.timestamp); // latest first
    return sorted;
  }, [filteredTransactions, filteredGRNs, filteredExpenses]);

  // Product sales performance ranking
  const topSellingProducts = useMemo(() => {
    const productStats = new Map<
      string,
      {
        id: string;
        name: string;
        sku: string;
        category: string;
        unitsSold: number;
        revenue: number;
        cogs: number;
        profit: number;
      }
    >();

    filteredTransactions.forEach((t) => {
      t.items.forEach((item) => {
        const current = productStats.get(item.productId) || {
          id: item.productId,
          name: item.productName,
          sku: item.sku,
          category: 'General',
          unitsSold: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
        };

        const prod = products.find((p) => p.id === item.productId);
        if (prod) current.category = prod.category;

        const unitCost = productCostMap.get(item.productId) || item.unitPrice * 0.6;
        current.unitsSold += item.quantity;
        current.revenue += item.total;
        current.cogs += unitCost * item.quantity;
        current.profit = current.revenue - current.cogs;

        productStats.set(item.productId, current);
      });
    });

    return Array.from(productStats.values()).sort((a, b) => b.revenue - a.revenue);
  }, [filteredTransactions, products, productCostMap]);

  // Supplier spend ranking
  const supplierSpendRanking = useMemo(() => {
    const spendMap = new Map<string, { id: string; name: string; spend: number; poCount: number; grnCount: number }>();

    suppliers.forEach((s) => {
      spendMap.set(s.id, { id: s.id, name: s.name, spend: 0, poCount: 0, grnCount: 0 });
    });

    filteredGRNs.forEach((g) => {
      const entry = spendMap.get(g.supplierId) || {
        id: g.supplierId,
        name: g.supplierName,
        spend: 0,
        poCount: 0,
        grnCount: 0,
      };
      entry.spend += g.totalAcceptedValue;
      entry.grnCount += 1;
      spendMap.set(g.supplierId, entry);
    });

    filteredPOs.forEach((po) => {
      const entry = spendMap.get(po.supplierId) || {
        id: po.supplierId,
        name: po.supplierName,
        spend: 0,
        poCount: 0,
        grnCount: 0,
      };
      entry.poCount += 1;
      spendMap.set(po.supplierId, entry);
    });

    return Array.from(spendMap.values()).filter((s) => s.spend > 0 || s.poCount > 0);
  }, [suppliers, filteredGRNs, filteredPOs]);

  // Filtered Expense items for table
  const displayedExpenses = useMemo(() => {
    return filteredExpenses.filter((e) => {
      const matchesSearch =
        expenseSearchQuery === '' ||
        e.title.toLowerCase().includes(expenseSearchQuery.toLowerCase()) ||
        e.expenseNumber.toLowerCase().includes(expenseSearchQuery.toLowerCase()) ||
        (e.paidTo && e.paidTo.toLowerCase().includes(expenseSearchQuery.toLowerCase())) ||
        (e.referenceNumber && e.referenceNumber.toLowerCase().includes(expenseSearchQuery.toLowerCase()));

      const matchesCat = expenseCategoryFilter === 'ALL' || e.category === expenseCategoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [filteredExpenses, expenseSearchQuery, expenseCategoryFilter]);

  // Filtered Transactions for table
  const displayedTransactions = useMemo(() => {
    return filteredTransactions.filter((t) => {
      const matchesSearch =
        salesSearchQuery === '' ||
        t.receiptNumber.toLowerCase().includes(salesSearchQuery.toLowerCase()) ||
        t.cashier.toLowerCase().includes(salesSearchQuery.toLowerCase()) ||
        t.items.some((i) => i.productName.toLowerCase().includes(salesSearchQuery.toLowerCase()));

      const matchesMethod = salesPaymentFilter === 'ALL' || t.paymentMethod === salesPaymentFilter;
      return matchesSearch && matchesMethod;
    });
  }, [filteredTransactions, salesSearchQuery, salesPaymentFilter]);

  // Helper for CSV cell escaping
  const escapeCsv = (val: string | number | boolean | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  // CSV Export Handlers
  const handleExportCsv = (mode: 'cashflow' | 'sales' | 'purchases' | 'expenses') => {
    let csvContent = '\ufeff'; // UTF-8 BOM
    let filename = '';

    if (mode === 'cashflow') {
      filename = `RetailOS_Cash_Flow_Summary_${timeframe}_${new Date().toISOString().substring(0, 10)}.csv`;
      const lines = [
        'RETAIL OPERATING SYSTEM - CASH FLOW STATEMENT & FINANCIAL REPORT',
        `Reporting Period,${escapeCsv(dateRangeLabel)}`,
        `Generated At,${escapeCsv(new Date().toLocaleString())}`,
        '',
        '=== EXECUTIVE CASH FLOW SUMMARY ===',
        `Gross Sales Revenue (Total Inflow),${metrics.totalCashInflow.toFixed(2)}`,
        `  - Cash Sales Tendered,${metrics.cashSales.toFixed(2)}`,
        `  - Credit / Debit Card Sales,${metrics.cardSales.toFixed(2)}`,
        `  - Mobile Pay Sales,${metrics.mobileSales.toFixed(2)}`,
        `Total Cash Outflow,${metrics.totalCashOutflow.toFixed(2)}`,
        `  - Stock Purchases (GRN & Fulfilled PO),${metrics.purchasesOutflow.toFixed(2)}`,
        `  - Store Operating Expenses (OPEX),${metrics.totalOperatingExpenses.toFixed(2)}`,
        `Net Cash Flow (Surplus / Deficit),${metrics.netCashFlow.toFixed(2)}`,
        `Cash Flow Operating Margin,${metrics.netCashMarginPercent.toFixed(1)}%`,
        '',
        '=== PHYSICAL REGISTER DRAWER CASH POSITION ===',
        `Physical Cash Inflow (POS Drawer),${metrics.physicalCashInflow.toFixed(2)}`,
        `Physical Cash Outflow (Cash Expenses Paid),${metrics.physicalCashOutflow.toFixed(2)}`,
        `Net Physical Cash in Drawer,${metrics.netPhysicalCashDrawer.toFixed(2)}`,
        '',
        '=== PROFITABILITY (P&L) ===',
        `Gross Sales Revenue,${metrics.totalSalesRevenue.toFixed(2)}`,
        `Cost of Goods Sold (COGS),${metrics.cogs.toFixed(2)}`,
        `Gross Profit,${metrics.grossProfit.toFixed(2)}`,
        `Gross Margin %,${metrics.grossMarginPercent.toFixed(1)}%`,
        `Operating Expenses,${metrics.totalOperatingExpenses.toFixed(2)}`,
        `Net Operating Profit,${metrics.netOperatingProfit.toFixed(2)}`,
        '',
        '=== DAILY CASH FLOW SCHEDULE ===',
        'Date,Inflow ($),Purchases ($),Expenses ($),Total Outflow ($),Net Cash ($)',
        ...dailyTimeline.map((d) =>
          [
            escapeCsv(d.date),
            d.inflow.toFixed(2),
            d.purchases.toFixed(2),
            d.expenses.toFixed(2),
            d.outflow.toFixed(2),
            d.net.toFixed(2),
          ].join(',')
        ),
      ];
      csvContent += lines.join('\r\n');
    } else if (mode === 'sales') {
      filename = `RetailOS_Sales_Report_${timeframe}_${new Date().toISOString().substring(0, 10)}.csv`;
      const lines = [
        'RETAIL OPERATING SYSTEM - SALES TRANSACTION AUDIT REPORT',
        `Reporting Window,${escapeCsv(dateRangeLabel)}`,
        `Total Sales Count,${filteredTransactions.length}`,
        `Total Sales Revenue,${metrics.totalSalesRevenue.toFixed(2)}`,
        `Total Tax Collected,${metrics.totalTaxCollected.toFixed(2)}`,
        '',
        'Receipt #,Timestamp,Cashier,Payment Method,Subtotal ($),Tax ($),Discount ($),Total ($),Items Count,Line Items',
        ...filteredTransactions.map((t) => {
          const itemSummary = t.items.map((i) => `${i.productName} (x${i.quantity})`).join('; ');
          return [
            escapeCsv(t.receiptNumber),
            escapeCsv(t.timestamp),
            escapeCsv(t.cashier),
            escapeCsv(t.paymentMethod),
            t.subtotal.toFixed(2),
            t.tax.toFixed(2),
            t.discount.toFixed(2),
            t.total.toFixed(2),
            t.items.reduce((s, i) => s + i.quantity, 0),
            escapeCsv(itemSummary),
          ].join(',');
        }),
      ];
      csvContent += lines.join('\r\n');
    } else if (mode === 'purchases') {
      filename = `RetailOS_Purchases_Report_${timeframe}_${new Date().toISOString().substring(0, 10)}.csv`;
      const lines = [
        'RETAIL OPERATING SYSTEM - PURCHASES & PROCUREMENT REPORT',
        `Reporting Window,${escapeCsv(dateRangeLabel)}`,
        `Total Received Purchases ($),${metrics.purchasesOutflow.toFixed(2)}`,
        `Pending Commitments ($),${metrics.pendingPurchasesCommitment.toFixed(2)}`,
        '',
        '=== GOODS RECEIVED NOTES (GRN) ===',
        'GRN #,PO Reference,Supplier,Received Date,Supplier Invoice #,Accepted Value ($),Status,Received By',
        ...filteredGRNs.map((g) =>
          [
            escapeCsv(g.grnNumber),
            escapeCsv(g.poNumber || 'N/A'),
            escapeCsv(g.supplierName),
            escapeCsv(g.receivedDate),
            escapeCsv(g.supplierInvoiceNumber),
            g.totalAcceptedValue.toFixed(2),
            escapeCsv(g.status),
            escapeCsv(g.receivedBy),
          ].join(',')
        ),
        '',
        '=== PURCHASE ORDERS (PO) ===',
        'PO #,Supplier,Order Date,Expected Date,Status,Total Cost ($)',
        ...filteredPOs.map((p) =>
          [
            escapeCsv(p.poNumber),
            escapeCsv(p.supplierName),
            escapeCsv(p.orderDate),
            escapeCsv(p.expectedDeliveryDate),
            escapeCsv(p.status),
            p.totalCost.toFixed(2),
          ].join(',')
        ),
      ];
      csvContent += lines.join('\r\n');
    } else if (mode === 'expenses') {
      filename = `RetailOS_Operating_Expenses_${timeframe}_${new Date().toISOString().substring(0, 10)}.csv`;
      const lines = [
        'RETAIL OPERATING SYSTEM - STORE OPERATING EXPENSES REGISTER',
        `Reporting Window,${escapeCsv(dateRangeLabel)}`,
        `Total Expenses,${metrics.totalOperatingExpenses.toFixed(2)}`,
        `Tax Deductible Total,${metrics.taxDeductibleExpenses.toFixed(2)}`,
        '',
        'Expense #,Date,Title,Category,Amount ($),Payment Method,Paid To,Invoice/Receipt #,Tax Deductible,Notes,Recorded By',
        ...filteredExpenses.map((e) =>
          [
            escapeCsv(e.expenseNumber),
            escapeCsv(e.date),
            escapeCsv(e.title),
            escapeCsv(CATEGORY_LABELS[e.category] || e.category),
            e.amount.toFixed(2),
            escapeCsv(PAYMENT_METHOD_LABELS[e.paymentMethod] || e.paymentMethod),
            escapeCsv(e.paidTo || 'N/A'),
            escapeCsv(e.referenceNumber || 'N/A'),
            e.taxDeductible ? 'YES' : 'NO',
            escapeCsv(e.notes || ''),
            escapeCsv(e.recordedBy || 'Store Manager'),
          ].join(',')
        ),
      ];
      csvContent += lines.join('\r\n');
    }

    // Trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    playSuccessChime();
    setShowExportDropdown(false);
    setExportNotification(`Downloaded ${filename}`);
    setTimeout(() => setExportNotification(null), 4000);
  };

  const handleSaveExpense = (data: Omit<Expense, 'id' | 'expenseNumber'>) => {
    if (editingExpense) {
      updateExpense(editingExpense.id, data);
      setEditingExpense(null);
    } else {
      addExpense(data);
    }
  };

  const handleDeleteExpense = (id: string, title: string) => {
    if (window.confirm(`Delete expense "${title}"? This will update the cash flow report.`)) {
      deleteExpense(id);
      playScannerBeep();
    }
  };

  return (
    <div className={`space-y-6 ${isPrintMode ? 'bg-white p-6' : ''}`}>
      {/* Toast Notification */}
      {exportNotification && (
        <div className="fixed bottom-6 right-6 z-50 bg-neutral-900 text-white px-4 py-3 rounded-lg shadow-xl border border-neutral-700 flex items-center space-x-2 text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{exportNotification}</span>
        </div>
      )}

      {/* Top Header & Executive Controls */}
      <div className="bg-white rounded-xl shadow-xs border border-neutral-200 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="p-2 rounded-lg bg-emerald-100 text-emerald-800">
                <BarChart3 className="w-5 h-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
                  Financial Reports &amp; Cash Flow Tracking
                </h1>
                <p className="text-xs text-neutral-600">
                  Real-time operational cash flow, sales revenue, inventory procurement &amp; store expenses
                </p>
              </div>
            </div>
          </div>

          {/* Timeframe & Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe Pills */}
            <div className="flex items-center bg-neutral-100 p-1 rounded-lg border border-neutral-200 text-xs font-medium">
              <button
                onClick={() => setTimeframe('TODAY')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === 'TODAY'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Today
              </button>
              <button
                onClick={() => setTimeframe('7DAYS')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === '7DAYS'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                7 Days
              </button>
              <button
                onClick={() => setTimeframe('30DAYS')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === '30DAYS'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setTimeframe('THIS_MONTH')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === 'THIS_MONTH'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                This Month
              </button>
              <button
                onClick={() => setTimeframe('ALL')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === 'ALL'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                All Time
              </button>
              <button
                onClick={() => setTimeframe('CUSTOM')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  timeframe === 'CUSTOM'
                    ? 'bg-white text-neutral-900 shadow-xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Custom
              </button>
            </div>

            {/* Custom Date Pickers */}
            {timeframe === 'CUSTOM' && (
              <div className="flex items-center space-x-1.5 bg-neutral-50 px-2 py-1 rounded-lg border border-neutral-200 text-xs">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="bg-transparent text-neutral-800 text-xs focus:outline-none"
                />
                <span className="text-neutral-400">to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="bg-transparent text-neutral-800 text-xs focus:outline-none"
                />
              </div>
            )}

            {/* Record Expense Button */}
            <button
              onClick={() => {
                setEditingExpense(null);
                setIsExpenseModalOpen(true);
              }}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Expense</span>
            </button>

            {/* Export Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowExportDropdown(!showExportDropdown)}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold border border-neutral-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-neutral-600" />
                <span>Export CSV</span>
                <ChevronDown className="w-3 h-3 text-neutral-500" />
              </button>

              {showExportDropdown && (
                <div className="absolute right-0 mt-1 w-56 bg-white rounded-lg shadow-xl border border-neutral-200 py-1.5 z-40 text-xs">
                  <button
                    onClick={() => handleExportCsv('cashflow')}
                    className="w-full text-left px-3 py-2 text-neutral-700 hover:bg-neutral-100 flex items-center space-x-2"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Cash Flow Statement (CSV)</span>
                  </button>
                  <button
                    onClick={() => handleExportCsv('sales')}
                    className="w-full text-left px-3 py-2 text-neutral-700 hover:bg-neutral-100 flex items-center space-x-2"
                  >
                    <ShoppingCart className="w-4 h-4 text-sky-600" />
                    <span>Sales Ledger (CSV)</span>
                  </button>
                  <button
                    onClick={() => handleExportCsv('purchases')}
                    className="w-full text-left px-3 py-2 text-neutral-700 hover:bg-neutral-100 flex items-center space-x-2"
                  >
                    <ClipboardList className="w-4 h-4 text-amber-600" />
                    <span>Purchases &amp; GRN (CSV)</span>
                  </button>
                  <button
                    onClick={() => handleExportCsv('expenses')}
                    className="w-full text-left px-3 py-2 text-neutral-700 hover:bg-neutral-100 flex items-center space-x-2"
                  >
                    <DollarSign className="w-4 h-4 text-rose-600" />
                    <span>Operating Expenses (CSV)</span>
                  </button>
                </div>
              )}
            </div>

            {/* Print Toggle */}
            <button
              onClick={() => {
                setIsPrintMode(!isPrintMode);
                window.print();
              }}
              className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-neutral-300 text-xs"
              title="Print financial report"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Date Range Subtext */}
        <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
          <div className="flex items-center space-x-2">
            <Calendar className="w-3.5 h-3.5 text-neutral-400" />
            <span>
              Active Period: <strong className="text-neutral-800">{dateRangeLabel}</strong>
            </span>
          </div>
          <div className="text-[11px] text-neutral-400 font-mono">
            {filteredTransactions.length} Sales &bull; {filteredGRNs.length} GRNs &bull; {filteredExpenses.length} Expenses
          </div>
        </div>
      </div>

      {/* Primary Financial Metric Scorecards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Cash Inflow (Sales) */}
        <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Total Cash Inflow
              </span>
              <span className="p-1.5 rounded-md bg-emerald-50 text-emerald-600">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl font-extrabold text-emerald-600 tracking-tight">
              ${metrics.totalCashInflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              From {filteredTransactions.length} completed POS sales transactions
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 text-[11px] text-neutral-600 space-y-1">
            <div className="flex justify-between">
              <span>Cash Register:</span>
              <span className="font-semibold text-neutral-800">${metrics.cashSales.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cards / Digital:</span>
              <span className="font-semibold text-neutral-800">${(metrics.cardSales + metrics.mobileSales).toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Cash Outflow (Purchases + Expenses) */}
        <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Total Cash Outflow
              </span>
              <span className="p-1.5 rounded-md bg-rose-50 text-rose-600">
                <ArrowDownRight className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl font-extrabold text-rose-600 tracking-tight">
              ${metrics.totalCashOutflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Procurement wholesale stock + store operations
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 text-[11px] text-neutral-600 space-y-1">
            <div className="flex justify-between">
              <span>Stock Purchases (GRN):</span>
              <span className="font-semibold text-neutral-800">${metrics.purchasesOutflow.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Operating Expenses (OPEX):</span>
              <span className="font-semibold text-neutral-800">${metrics.totalOperatingExpenses.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Net Cash Flow Position */}
        <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Net Cash Flow
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  metrics.netCashFlow >= 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {metrics.netCashFlow >= 0 ? 'Cash Surplus' : 'Net Drawdown'}
              </span>
            </div>
            <div
              className={`mt-2 text-2xl font-extrabold tracking-tight ${
                metrics.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {metrics.netCashFlow >= 0 ? '+' : ''}$
              {metrics.netCashFlow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Operating cash flow margin: <strong className="text-neutral-800">{metrics.netCashMarginPercent.toFixed(1)}%</strong>
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 text-[11px] text-neutral-600 flex justify-between">
            <span>Inflow vs Outflow:</span>
            <span className="font-mono font-semibold text-neutral-800">
              ${metrics.totalCashInflow.toFixed(0)} / ${metrics.totalCashOutflow.toFixed(0)}
            </span>
          </div>
        </div>

        {/* Card 4: Register Drawer Physical Cash */}
        <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Physical Cash Drawer
              </span>
              <span className="p-1.5 rounded-md bg-amber-50 text-amber-700">
                <Wallet className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl font-extrabold text-neutral-900 tracking-tight">
              ${metrics.netPhysicalCashDrawer.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Physical cash intake minus cash drawer payouts
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-neutral-100 text-[11px] text-neutral-600 space-y-1">
            <div className="flex justify-between">
              <span>Cash Tendered:</span>
              <span className="font-semibold text-emerald-600">+${metrics.physicalCashInflow.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cash Outflows:</span>
              <span className="font-semibold text-rose-600">-${metrics.physicalCashOutflow.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* P&L Snapshot Bar */}
      <div className="bg-neutral-900 text-white rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-2">
          <DollarSign className="w-5 h-5 text-emerald-400" />
          <div>
            <span className="text-xs text-neutral-400 uppercase font-semibold tracking-wider">
              Profit &amp; Loss Snapshot (EBIT)
            </span>
            <div className="text-xs text-neutral-300">
              Gross Sales (${metrics.totalSalesRevenue.toFixed(0)}) &minus; COGS (${metrics.cogs.toFixed(0)}) &minus; OPEX (${metrics.totalOperatingExpenses.toFixed(0)})
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-neutral-400 block text-[10px] uppercase font-bold">COGS</span>
            <span className="font-semibold text-white">${metrics.cogs.toFixed(2)}</span>
          </div>
          <div className="h-6 w-px bg-neutral-800" />
          <div>
            <span className="text-neutral-400 block text-[10px] uppercase font-bold">Gross Profit</span>
            <span className="font-semibold text-emerald-400">
              ${metrics.grossProfit.toFixed(2)} ({metrics.grossMarginPercent.toFixed(1)}%)
            </span>
          </div>
          <div className="h-6 w-px bg-neutral-800" />
          <div>
            <span className="text-neutral-400 block text-[10px] uppercase font-bold">Total OPEX</span>
            <span className="font-semibold text-rose-400">${metrics.totalOperatingExpenses.toFixed(2)}</span>
          </div>
          <div className="h-6 w-px bg-neutral-800" />
          <div>
            <span className="text-neutral-400 block text-[10px] uppercase font-bold">Net Operating Profit</span>
            <span
              className={`font-bold text-sm ${
                metrics.netOperatingProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {metrics.netOperatingProfit >= 0 ? '+' : ''}${metrics.netOperatingProfit.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="border-b border-neutral-200">
        <nav className="flex space-x-6 text-sm font-medium">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`pb-3 border-b-2 flex items-center space-x-2 transition-colors ${
              activeSubTab === 'overview'
                ? 'border-emerald-600 text-emerald-600 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Cash Flow Statement &amp; Schedule</span>
          </button>

          <button
            onClick={() => setActiveSubTab('sales')}
            className={`pb-3 border-b-2 flex items-center space-x-2 transition-colors ${
              activeSubTab === 'sales'
                ? 'border-emerald-600 text-emerald-600 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Sales Tracking ({filteredTransactions.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('purchases')}
            className={`pb-3 border-b-2 flex items-center space-x-2 transition-colors ${
              activeSubTab === 'purchases'
                ? 'border-emerald-600 text-emerald-600 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Purchases &amp; Procurement ({filteredGRNs.length + filteredPOs.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('expenses')}
            className={`pb-3 border-b-2 flex items-center space-x-2 transition-colors ${
              activeSubTab === 'expenses'
                ? 'border-emerald-600 text-emerald-600 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Operating Expenses ({filteredExpenses.length})</span>
          </button>
        </nav>
      </div>

      {/* ===================== SUB-TAB 1: CASH FLOW OVERVIEW & SCHEDULE ===================== */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Waterfall / Inflow vs Outflow Visual Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl p-5 border border-neutral-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-900">
                  Cash Inflow vs Outflow Stream Breakdown
                </h3>
                <span className="text-xs text-neutral-500 font-medium">
                  {dateRangeLabel}
                </span>
              </div>

              {/* Progress Comparison Bars */}
              <div className="space-y-3 pt-2">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-neutral-700 mb-1">
                    <span className="flex items-center space-x-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                      <span>Sales Inflow (POS Revenue)</span>
                    </span>
                    <span className="text-emerald-700 font-bold">${metrics.totalCashInflow.toFixed(2)}</span>
                  </div>
                  <div className="w-full h-3 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          metrics.totalCashInflow + metrics.totalCashOutflow > 0
                            ? (metrics.totalCashInflow / (metrics.totalCashInflow + metrics.totalCashOutflow)) * 100
                            : 50
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-neutral-700 mb-1">
                    <span className="flex items-center space-x-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                      <span>Stock Procurement Outflow (GRN Receipts)</span>
                    </span>
                    <span className="text-neutral-800 font-bold">${metrics.purchasesOutflow.toFixed(2)}</span>
                  </div>
                  <div className="w-full h-3 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          metrics.totalCashOutflow > 0
                            ? (metrics.purchasesOutflow / metrics.totalCashOutflow) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-neutral-700 mb-1">
                    <span className="flex items-center space-x-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                      <span>Store Operating Expenses (OPEX)</span>
                    </span>
                    <span className="text-rose-700 font-bold">${metrics.totalOperatingExpenses.toFixed(2)}</span>
                  </div>
                  <div className="w-full h-3 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          metrics.totalCashOutflow > 0
                            ? (metrics.totalOperatingExpenses / metrics.totalCashOutflow) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Net Position Banner */}
              <div className="p-3.5 bg-neutral-50 rounded-lg border border-neutral-200 flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2">
                  <Scale className="w-4 h-4 text-neutral-600" />
                  <span className="font-semibold text-neutral-700">Net Operational Position:</span>
                  <span
                    className={`font-extrabold ${
                      metrics.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {metrics.netCashFlow >= 0 ? '+$' : '-$'}{Math.abs(metrics.netCashFlow).toFixed(2)}
                  </span>
                </div>
                <div className="text-neutral-500">
                  {metrics.netCashFlow >= 0
                    ? 'Operating comfortably in cash positive territory'
                    : 'Outflows exceed inflows for selected timeframe'}
                </div>
              </div>
            </div>

            {/* Inflow Payment Mix */}
            <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-neutral-900">Payment Collection Mix</h3>
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-100 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <div>
                      <span className="text-xs font-semibold text-neutral-800 block">Physical Cash</span>
                      <span className="text-[10px] text-neutral-500">Immediate drawer liquidity</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-neutral-900">${metrics.cashSales.toFixed(2)}</span>
                    <span className="text-[10px] text-neutral-500 block">
                      {metrics.totalCashInflow > 0
                        ? `${((metrics.cashSales / metrics.totalCashInflow) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-100 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <CreditCard className="w-4 h-4 text-sky-600" />
                    <div>
                      <span className="text-xs font-semibold text-neutral-800 block">Credit &amp; Debit Cards</span>
                      <span className="text-[10px] text-neutral-500">Settled to bank account</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-neutral-900">${metrics.cardSales.toFixed(2)}</span>
                    <span className="text-[10px] text-neutral-500 block">
                      {metrics.totalCashInflow > 0
                        ? `${((metrics.cardSales / metrics.totalCashInflow) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-100 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <DollarSign className="w-4 h-4 text-violet-600" />
                    <div>
                      <span className="text-xs font-semibold text-neutral-800 block">Mobile Payments</span>
                      <span className="text-[10px] text-neutral-500">Apple Pay, Google Pay, QR</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-neutral-900">${metrics.mobileSales.toFixed(2)}</span>
                    <span className="text-[10px] text-neutral-500 block">
                      {metrics.totalCashInflow > 0
                        ? `${((metrics.mobileSales / metrics.totalCashInflow) * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Daily Cash Flow Schedule Table */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">Daily Cash Flow Ledger</h3>
                <p className="text-xs text-neutral-500">
                  Chronological inflow vs outflow tracking across all days with operational activity
                </p>
              </div>
              <button
                onClick={() => handleExportCsv('cashflow')}
                className="flex items-center space-x-1 text-xs text-emerald-700 hover:text-emerald-800 font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Daily Schedule</span>
              </button>
            </div>

            {dailyTimeline.length === 0 ? (
              <div className="p-8 text-center text-neutral-500 text-xs">
                No cash flow transactions recorded in selected timeframe.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Inflow (Sales)</th>
                      <th className="py-3 px-4 text-right">Purchases Outflow</th>
                      <th className="py-3 px-4 text-right">Operating Expenses</th>
                      <th className="py-3 px-4 text-right">Total Outflow</th>
                      <th className="py-3 px-4 text-right">Net Daily Cash</th>
                      <th className="py-3 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {dailyTimeline.map((day) => (
                      <tr key={day.date} className="hover:bg-neutral-50/70 transition-colors">
                        <td className="py-3 px-4 font-medium text-neutral-900">
                          {new Date(day.date + 'T12:00:00Z').toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                          ${day.inflow.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-neutral-700">
                          ${day.purchases.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-rose-600">
                          ${day.expenses.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-neutral-900">
                          ${day.outflow.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            day.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {day.net >= 0 ? '+' : ''}${day.net.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                              day.net >= 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {day.net >= 0 ? 'Surplus' : 'Deficit'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-neutral-100 font-bold border-t border-neutral-200 text-neutral-900">
                    <tr>
                      <td className="py-3 px-4">Period Grand Totals:</td>
                      <td className="py-3 px-4 text-right text-emerald-700">
                        ${metrics.totalCashInflow.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">${metrics.purchasesOutflow.toFixed(2)}</td>
                      <td className="py-3 px-4 text-right text-rose-700">
                        ${metrics.totalOperatingExpenses.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">${metrics.totalCashOutflow.toFixed(2)}</td>
                      <td
                        className={`py-3 px-4 text-right text-sm ${
                          metrics.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {metrics.netCashFlow >= 0 ? '+' : ''}${metrics.netCashFlow.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-[10px] font-bold text-neutral-600">
                          {metrics.netCashMarginPercent.toFixed(1)}% Margin
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 2: SALES TRACKING ===================== */}
      {activeSubTab === 'sales' && (
        <div className="space-y-6">
          {/* Sales KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Gross Sales Revenue</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">${metrics.totalSalesRevenue.toFixed(2)}</div>
              <span className="text-[11px] text-neutral-500">Excluding sales tax</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Transactions Count</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">{filteredTransactions.length}</div>
              <span className="text-[11px] text-neutral-500">Avg ticket: ${metrics.averageOrderValue.toFixed(2)}</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Gross Margin %</span>
              <div className="text-xl font-bold text-emerald-600 mt-1">
                {metrics.grossMarginPercent.toFixed(1)}%
              </div>
              <span className="text-[11px] text-neutral-500">Gross profit: ${metrics.grossProfit.toFixed(2)}</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Sales Tax Collected</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">${metrics.totalTaxCollected.toFixed(2)}</div>
              <span className="text-[11px] text-neutral-500">Held for quarterly remit</span>
            </div>
          </div>

          {/* Top Selling Products Breakdown */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 p-5">
            <h3 className="text-sm font-bold text-neutral-900 mb-3">
              Top Selling Items by Revenue &amp; Margin
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Item / SKU</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Units Sold</th>
                    <th className="py-2.5 px-3 text-right">Total Revenue</th>
                    <th className="py-2.5 px-3 text-right">COGS</th>
                    <th className="py-2.5 px-3 text-right">Profit Contribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {topSellingProducts.slice(0, 5).map((prod) => (
                    <tr key={prod.id} className="hover:bg-neutral-50/50">
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-neutral-900 block">{prod.name}</span>
                        <span className="font-mono text-[10px] text-neutral-400">{prod.sku}</span>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600">{prod.category}</td>
                      <td className="py-2.5 px-3 text-right font-medium">{prod.unitsSold}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-neutral-900">
                        ${prod.revenue.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-neutral-500">${prod.cogs.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                        +${prod.profit.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* POS Sales Ledger Table */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 overflow-hidden">
            <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <Search className="w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Search receipt #, cashier, or product name..."
                  value={salesSearchQuery}
                  onChange={(e) => setSalesSearchQuery(e.target.value)}
                  className="px-2.5 py-1 text-xs bg-neutral-50 border border-neutral-200 rounded-md w-64 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs text-neutral-500">Payment:</span>
                <select
                  value={salesPaymentFilter}
                  onChange={(e) => setSalesPaymentFilter(e.target.value)}
                  className="px-2 py-1 text-xs bg-neutral-50 border border-neutral-200 rounded-md"
                >
                  <option value="ALL">All Methods</option>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Credit / Debit Card</option>
                  <option value="MOBILE_PAY">Mobile Pay</option>
                </select>

                <button
                  onClick={() => handleExportCsv('sales')}
                  className="flex items-center space-x-1 px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-md text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">Receipt #</th>
                    <th className="py-2.5 px-4">Date &amp; Time</th>
                    <th className="py-2.5 px-4">Cashier</th>
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-4 text-right">Items</th>
                    <th className="py-2.5 px-4 text-right">Subtotal</th>
                    <th className="py-2.5 px-4 text-right">Tax</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {displayedTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-neutral-50/60">
                      <td className="py-2.5 px-4 font-mono font-bold text-neutral-900">{t.receiptNumber}</td>
                      <td className="py-2.5 px-4 text-neutral-600">
                        {new Date(t.timestamp).toLocaleDateString()} {new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-4 text-neutral-700">{t.cashier}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-700">
                          {t.paymentMethod}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-neutral-600">
                        {t.items.reduce((s, i) => s + i.quantity, 0)} units
                      </td>
                      <td className="py-2.5 px-4 text-right text-neutral-700">${t.subtotal.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right text-neutral-500">${t.tax.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-emerald-700">${t.total.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-center">
                        <button
                          onClick={() => setSelectedReceipt(t)}
                          className="px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 rounded"
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 3: PURCHASES & PROCUREMENT ===================== */}
      {activeSubTab === 'purchases' && (
        <div className="space-y-6">
          {/* Purchases KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Delivered Stock (GRN)</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">${metrics.purchasesOutflow.toFixed(2)}</div>
              <span className="text-[11px] text-neutral-500">Received &amp; verified into book inventory</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Pending In-Flight POs</span>
              <div className="text-xl font-bold text-amber-600 mt-1">
                ${metrics.pendingPurchasesCommitment.toFixed(2)}
              </div>
              <span className="text-[11px] text-neutral-500">Committed orders awaiting delivery</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Approved GRN Consignments</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">{filteredGRNs.length}</div>
              <span className="text-[11px] text-neutral-500">Inbound wholesale shipments</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Active Suppliers</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">{suppliers.length}</div>
              <span className="text-[11px] text-neutral-500">Approved wholesale distributor partners</span>
            </div>
          </div>

          {/* Supplier Spend Ranking */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 p-5">
            <h3 className="text-sm font-bold text-neutral-900 mb-3">Wholesale Supplier Procurement Spend</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {supplierSpendRanking.map((sup) => (
                <div key={sup.id} className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 flex justify-between items-center">
                  <div>
                    <span className="font-semibold text-xs text-neutral-900 block">{sup.name}</span>
                    <span className="text-[10px] text-neutral-500">
                      {sup.grnCount} GRNs delivered &bull; {sup.poCount} purchase orders
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-extrabold text-sm text-neutral-900">${sup.spend.toFixed(2)}</span>
                    <span className="text-[10px] text-neutral-500 block">
                      {metrics.purchasesOutflow > 0
                        ? `${((sup.spend / metrics.purchasesOutflow) * 100).toFixed(0)}% of wholesale purchases`
                        : '0%'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* GRN Ledger */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">Goods Received Notes (GRN) Inbound Log</h3>
                <p className="text-xs text-neutral-500">Verified warehouse deliveries with accepted cost valuation</p>
              </div>
              <button
                onClick={() => handleExportCsv('purchases')}
                className="flex items-center space-x-1 text-xs text-emerald-700 hover:text-emerald-800 font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Purchases</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">GRN #</th>
                    <th className="py-2.5 px-4">PO Ref</th>
                    <th className="py-2.5 px-4">Supplier</th>
                    <th className="py-2.5 px-4">Invoice #</th>
                    <th className="py-2.5 px-4">Received Date</th>
                    <th className="py-2.5 px-4 text-right">Items Accepted</th>
                    <th className="py-2.5 px-4 text-right">Accepted Value</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredGRNs.map((g) => (
                    <tr key={g.id} className="hover:bg-neutral-50/60">
                      <td className="py-2.5 px-4 font-mono font-bold text-neutral-900">{g.grnNumber}</td>
                      <td className="py-2.5 px-4 font-mono text-neutral-600">{g.poNumber || 'Direct Consignment'}</td>
                      <td className="py-2.5 px-4 font-medium text-neutral-900">{g.supplierName}</td>
                      <td className="py-2.5 px-4 text-neutral-600 font-mono text-[11px]">{g.supplierInvoiceNumber}</td>
                      <td className="py-2.5 px-4 text-neutral-600">{new Date(g.receivedDate).toLocaleDateString()}</td>
                      <td className="py-2.5 px-4 text-right">
                        {g.items.reduce((s, i) => s + i.acceptedQty, 0)} units
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-neutral-900">
                        ${g.totalAcceptedValue.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {g.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 4: OPERATING EXPENSES ===================== */}
      {activeSubTab === 'expenses' && (
        <div className="space-y-6">
          {/* Expenses KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Total OPEX Outflow</span>
              <div className="text-xl font-bold text-rose-600 mt-1">
                ${metrics.totalOperatingExpenses.toFixed(2)}
              </div>
              <span className="text-[11px] text-neutral-500">{filteredExpenses.length} logged expense vouchers</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Tax Deductible Expenses</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">
                ${metrics.taxDeductibleExpenses.toFixed(2)}
              </div>
              <span className="text-[11px] text-neutral-500">
                {metrics.totalOperatingExpenses > 0
                  ? `${((metrics.taxDeductibleExpenses / metrics.totalOperatingExpenses) * 100).toFixed(0)}% of total OPEX`
                  : '0%'}
              </span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Cash Drawer Paid</span>
              <div className="text-xl font-bold text-amber-700 mt-1">${metrics.cashExpenses.toFixed(2)}</div>
              <span className="text-[11px] text-neutral-500">Direct cash payouts from drawer</span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs">
              <span className="text-xs font-semibold text-neutral-500 uppercase">Bank &amp; Card Paid</span>
              <div className="text-xl font-bold text-neutral-900 mt-1">
                ${metrics.nonCashExpenses.toFixed(2)}
              </div>
              <span className="text-[11px] text-neutral-500">Electronic &amp; card settlements</span>
            </div>
          </div>

          {/* Expenses Category Distribution */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-neutral-900">Operating Expenses by Category</h3>
              <button
                onClick={() => {
                  setEditingExpense(null);
                  setIsExpenseModalOpen(true);
                }}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record New Expense</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(metrics.expensesByCategory).map(([cat, amt]) => (
                <div key={cat} className="p-3 rounded-lg bg-neutral-50 border border-neutral-200">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-neutral-800">
                      {CATEGORY_LABELS[cat as ExpenseCategory] || cat}
                    </span>
                    <span className="font-bold text-rose-700">${amt.toFixed(2)}</span>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-200 rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full"
                      style={{
                        width: `${metrics.totalOperatingExpenses > 0 ? (amt / metrics.totalOperatingExpenses) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-[10px] text-neutral-500 mt-1 block text-right">
                    {metrics.totalOperatingExpenses > 0
                      ? `${((amt / metrics.totalOperatingExpenses) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Expenses Ledger Table */}
          <div className="bg-white rounded-xl shadow-xs border border-neutral-200 overflow-hidden">
            <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <Search className="w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Search expense #, title, payee, or ref..."
                  value={expenseSearchQuery}
                  onChange={(e) => setExpenseSearchQuery(e.target.value)}
                  className="px-2.5 py-1 text-xs bg-neutral-50 border border-neutral-200 rounded-md w-64 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center space-x-2">
                <span className="text-xs text-neutral-500">Category:</span>
                <select
                  value={expenseCategoryFilter}
                  onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                  className="px-2 py-1 text-xs bg-neutral-50 border border-neutral-200 rounded-md"
                >
                  <option value="ALL">All Categories</option>
                  {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => handleExportCsv('expenses')}
                  className="flex items-center space-x-1 px-3 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-md text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">Expense #</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Title &amp; Payee</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Payment Method</th>
                    <th className="py-2.5 px-4">Reference #</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {displayedExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-neutral-50/60">
                      <td className="py-2.5 px-4 font-mono font-bold text-neutral-900">{exp.expenseNumber}</td>
                      <td className="py-2.5 px-4 text-neutral-600">
                        {new Date(exp.date).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-neutral-900 block">{exp.title}</span>
                        {exp.paidTo && (
                          <span className="text-[10px] text-neutral-500">Paid to: {exp.paidTo}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-700">
                          {CATEGORY_LABELS[exp.category] || exp.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-neutral-600 font-medium">
                        {PAYMENT_METHOD_LABELS[exp.paymentMethod] || exp.paymentMethod}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-neutral-500">
                        {exp.referenceNumber || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-rose-700">
                        ${exp.amount.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => {
                              setEditingExpense(exp);
                              setIsExpenseModalOpen(true);
                            }}
                            className="p-1 text-neutral-400 hover:text-neutral-800 rounded hover:bg-neutral-100"
                            title="Edit expense"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(exp.id, exp.title)}
                            className="p-1 text-neutral-400 hover:text-rose-600 rounded hover:bg-neutral-100"
                            title="Delete expense"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Expense Modal (Add / Edit) */}
      <ExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        initialExpense={editingExpense}
      />

      {/* Receipt Inspection Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-neutral-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedReceipt.receiptNumber}</h3>
                  <p className="text-[10px] text-neutral-400">
                    {new Date(selectedReceipt.timestamp).toLocaleString()} &bull; Cashier: {selectedReceipt.cashier}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedReceipt(null)}
                className="text-neutral-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="divide-y divide-neutral-100 max-h-60 overflow-y-auto">
                {selectedReceipt.items.map((it, idx) => (
                  <div key={idx} className="py-2 flex justify-between text-xs">
                    <div>
                      <span className="font-semibold text-neutral-900 block">{it.productName}</span>
                      <span className="text-[11px] text-neutral-500">
                        {it.quantity} &times; ${it.unitPrice.toFixed(2)}
                      </span>
                    </div>
                    <span className="font-bold text-neutral-900">${it.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-neutral-200 pt-3 space-y-1.5 text-xs text-neutral-600">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>${selectedReceipt.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Sales Tax:</span>
                  <span>${selectedReceipt.tax.toFixed(2)}</span>
                </div>
                {selectedReceipt.discount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Discount:</span>
                    <span>-${selectedReceipt.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-neutral-900 text-sm pt-2 border-t border-neutral-100">
                  <span>Total Paid:</span>
                  <span className="text-emerald-700">${selectedReceipt.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-neutral-500 pt-1">
                  <span>Payment Method:</span>
                  <span className="font-semibold">{selectedReceipt.paymentMethod}</span>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold"
                >
                  Close Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
