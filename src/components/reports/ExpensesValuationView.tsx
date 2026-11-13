import React, { useState, useMemo } from 'react';
import {
  PieChart,
  Download,
  Printer,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Tag,
  Building,
  Zap,
  Users,
  Package,
  Layers,
  Wrench,
  Megaphone,
  Truck,
  AlertTriangle,
  Receipt,
  FileCheck2,
  Search,
  Filter,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Expense, ExpenseCategory, ExpensePaymentMethod } from '../../types';
import { exportExpensesValuationToExcel, ExpenseGroupSummary } from '../../utils/financialExport';

// Category metadata definitions
interface CategoryMeta {
  label: string;
  typeNature: 'OPERATING_OVERHEAD' | 'INVENTORY_COST' | 'LOSS_SHRINKAGE' | 'ADMINISTRATIVE';
  natureLabel: string;
  color: string;
  badgeBg: string;
  icon: React.FC<{ className?: string }>;
  description: string;
}

export const CATEGORY_DEFINITIONS: Record<string, CategoryMeta> = {
  RENT_LEASE: {
    label: 'Rent & Facility Lease',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Fixed Overhead',
    color: 'bg-indigo-500',
    badgeBg: 'bg-indigo-950 text-indigo-300 border-indigo-800',
    icon: Building,
    description: 'Physical shop space, warehouse and storage leases',
  },
  UTILITIES: {
    label: 'Utilities (Power, Water, Net)',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Operating Overhead',
    color: 'bg-amber-500',
    badgeBg: 'bg-amber-950 text-amber-300 border-amber-800',
    icon: Zap,
    description: 'Electricity bills, generator fuel, water, and broadband internet',
  },
  PAYROLL_WAGES: {
    label: 'Payroll & Staff Wages',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Labor Overhead',
    color: 'bg-blue-500',
    badgeBg: 'bg-blue-950 text-blue-300 border-blue-800',
    icon: Users,
    description: 'Cashier salaries, shift allowances, and store staff commissions',
  },
  PACKAGING_SUPPLIES: {
    label: 'Packaging & Bags',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Direct Store Cost',
    color: 'bg-teal-500',
    badgeBg: 'bg-teal-950 text-teal-300 border-teal-800',
    icon: Package,
    description: 'Shopping bags, receipt rolls, barcode labels & boxes',
  },
  STORE_SUPPLIES: {
    label: 'Store Supplies & Sundries',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Store Supplies',
    color: 'bg-cyan-500',
    badgeBg: 'bg-cyan-950 text-cyan-300 border-cyan-800',
    icon: Package,
    description: 'Cleaning materials, office supplies, and display stationery',
  },
  SOFTWARE_SUBSCRIPTIONS: {
    label: 'Software & Subscriptions',
    typeNature: 'ADMINISTRATIVE',
    natureLabel: 'Technology Overhead',
    color: 'bg-violet-500',
    badgeBg: 'bg-violet-950 text-violet-300 border-violet-800',
    icon: Layers,
    description: 'POS cloud subscriptions, accounting tools, and communication',
  },
  SOFTWARE_SUBSCRIPTION: {
    label: 'Software Subscriptions',
    typeNature: 'ADMINISTRATIVE',
    natureLabel: 'Technology Overhead',
    color: 'bg-violet-500',
    badgeBg: 'bg-violet-950 text-violet-300 border-violet-800',
    icon: Layers,
    description: 'Cloud systems and software tools',
  },
  MAINTENANCE_REPAIRS: {
    label: 'Maintenance & Repairs',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Facility Upkeep',
    color: 'bg-orange-500',
    badgeBg: 'bg-orange-950 text-orange-300 border-orange-800',
    icon: Wrench,
    description: 'Air conditioning, shelving fixes, refrigeration & equipment service',
  },
  MARKETING_ADS: {
    label: 'Marketing & Advertising',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Promotion Overhead',
    color: 'bg-pink-500',
    badgeBg: 'bg-pink-950 text-pink-300 border-pink-800',
    icon: Megaphone,
    description: 'Social media ads, flyers, banners, and promotional campaigns',
  },
  LOGISTICS_FREIGHT: {
    label: 'Logistics & Freight',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Inward Transport',
    color: 'bg-sky-500',
    badgeBg: 'bg-sky-950 text-sky-300 border-sky-800',
    icon: Truck,
    description: 'Courier delivery, stock carriage inward, and transport hire',
  },
  SHIPPING_FREIGHT: {
    label: 'Shipping & Freight',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'Inward Transport',
    color: 'bg-sky-500',
    badgeBg: 'bg-sky-950 text-sky-300 border-sky-800',
    icon: Truck,
    description: 'Freight, cross-border shipping, and clearing charges',
  },
  DAMAGED_GOODS_WRITE_OFF: {
    label: 'Damaged Goods & Shrinkage',
    typeNature: 'LOSS_SHRINKAGE',
    natureLabel: 'Inventory Loss',
    color: 'bg-rose-500',
    badgeBg: 'bg-rose-950 text-rose-300 border-rose-800',
    icon: AlertTriangle,
    description: 'Broken merchandise, expired items, and physical audit shrinkage',
  },
  SUPPLIER_INVENTORY_PAYMENT: {
    label: 'Supplier Stock Disbursements',
    typeNature: 'INVENTORY_COST',
    natureLabel: 'Inventory Acquisition',
    color: 'bg-emerald-500',
    badgeBg: 'bg-emerald-950 text-emerald-300 border-emerald-800',
    icon: Receipt,
    description: 'Direct payments against Goods Received Vouchers (GRVs)',
  },
  TAXES_LICENSES: {
    label: 'Taxes & Municipal Licenses',
    typeNature: 'ADMINISTRATIVE',
    natureLabel: 'Statutory Obligation',
    color: 'bg-yellow-500',
    badgeBg: 'bg-yellow-950 text-yellow-300 border-yellow-800',
    icon: FileCheck2,
    description: 'Shop operating permits, city council licenses, and tax filings',
  },
  MISCELLANEOUS: {
    label: 'Miscellaneous Overheads',
    typeNature: 'OPERATING_OVERHEAD',
    natureLabel: 'General Sundry',
    color: 'bg-neutral-500',
    badgeBg: 'bg-neutral-800 text-neutral-300 border-neutral-700',
    icon: Tag,
    description: 'Uncategorized shop expenditures and petty cash outflows',
  },
};

interface ExpensesValuationViewProps {
  onOpenRecordModal: (category?: ExpenseCategory) => void;
}

export const ExpensesValuationView: React.FC<ExpensesValuationViewProps> = ({
  onOpenRecordModal,
}) => {
  const { expenses, deleteExpense } = useRetail();

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  // Calculate Group Valuation Summaries
  const { groupSummaries, totalExpensesValuation, topCategory } = useMemo(() => {
    const totalValuation = expenses.reduce((sum, e) => sum + e.amount, 0);

    const groupMap = new Map<
      string,
      {
        totalAmount: number;
        count: number;
      }
    >();

    expenses.forEach((e) => {
      const cat = e.category || 'MISCELLANEOUS';
      const existing = groupMap.get(cat) || { totalAmount: 0, count: 0 };
      groupMap.set(cat, {
        totalAmount: existing.totalAmount + e.amount,
        count: existing.count + 1,
      });
    });

    const summaries: ExpenseGroupSummary[] = Array.from(groupMap.entries())
      .map(([cat, val]) => {
        const meta = CATEGORY_DEFINITIONS[cat] || {
          label: cat.replace(/_/g, ' '),
          typeNature: 'OPERATING_OVERHEAD',
          natureLabel: 'General Overhead',
          color: 'bg-neutral-500',
          badgeBg: 'bg-neutral-800 text-neutral-300 border-neutral-700',
          icon: Tag,
          description: '',
        };

        const percent = totalValuation > 0 ? (val.totalAmount / totalValuation) * 100 : 0;
        const avg = val.count > 0 ? val.totalAmount / val.count : 0;

        return {
          category: cat,
          categoryLabel: meta.label,
          typeNature: meta.natureLabel,
          totalAmount: +val.totalAmount.toFixed(2),
          percentOfTotal: +percent.toFixed(1),
          count: val.count,
          averageAmount: +avg.toFixed(2),
        };
      })
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const top = summaries.length > 0 ? summaries[0] : null;

    return {
      groupSummaries: summaries,
      totalExpensesValuation: +totalValuation.toFixed(2),
      topCategory: top,
    };
  }, [expenses]);

  // Filtered expense entries for the ledger table
  const filteredExpensesList = useMemo(() => {
    return expenses.filter((e) => {
      const matchesCat = selectedCategory === 'ALL' || e.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.notes && e.notes.toLowerCase().includes(q)) ||
        e.paidTo.toLowerCase().includes(q) ||
        e.expenseNumber.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [expenses, selectedCategory, searchQuery]);

  const handleExport = () => {
    const listForExport = filteredExpensesList.map((e) => ({
      id: e.id,
      expenseNumber: e.expenseNumber,
      date: e.date,
      title: e.title,
      categoryLabel: CATEGORY_DEFINITIONS[e.category]?.label || e.category,
      paymentMethod: e.paymentMethod,
      paidTo: e.paidTo,
      amount: e.amount,
    }));

    exportExpensesValuationToExcel(groupSummaries, totalExpensesValuation, listForExport);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <PieChart className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Expenses Valuation by Group / Type</h3>
            <span className="bg-neutral-800 text-emerald-400 border border-emerald-800/60 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
              {groupSummaries.length} Active Categories
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Categorical cost valuation, overhead distribution ratios, and transaction counts across all expense groups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onOpenRecordModal()}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>

          <button
            onClick={handleExport}
            className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
            title="Download Excel spreadsheet"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-semibold transition-colors flex items-center space-x-1.5 cursor-pointer"
            title="Print or Save as PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Expenses Valuation
          </span>
          <div className="text-2xl font-black text-rose-400 font-mono mt-1">
            ${totalExpensesValuation.toFixed(2)}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Cumulative store expenditures recorded
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Expense Vouchers Recorded
          </span>
          <div className="text-2xl font-black text-white font-mono mt-1">
            {expenses.length}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Across {groupSummaries.length} different expense groups
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Highest Expense Group
          </span>
          <div className="text-lg font-black text-amber-300 font-mono mt-1 truncate">
            {topCategory ? topCategory.categoryLabel : 'None'}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            {topCategory
              ? `$${topCategory.totalAmount.toFixed(2)} (${topCategory.percentOfTotal}% of total)`
              : 'No entries'}
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Average Expense per Voucher
          </span>
          <div className="text-2xl font-black text-neutral-200 font-mono mt-1">
            ${expenses.length > 0 ? (totalExpensesValuation / expenses.length).toFixed(2) : '0.00'}
          </div>
          <p className="text-[10px] text-neutral-400 mt-1">
            Mean transaction outflow
          </p>
        </div>
      </div>

      {/* Visual Allocation Distribution Meter */}
      {groupSummaries.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">
              Expense Group Valuation Distribution
            </span>
            <span className="text-xs text-neutral-400 font-mono">
              Total: ${totalExpensesValuation.toFixed(2)}
            </span>
          </div>

          {/* Segmented Progress Bar */}
          <div className="w-full h-3.5 bg-neutral-950 rounded-full overflow-hidden flex shadow-inner border border-neutral-800">
            {groupSummaries.map((s) => {
              const meta = CATEGORY_DEFINITIONS[s.category];
              const barColor = meta ? meta.color : 'bg-neutral-600';
              return (
                <div
                  key={s.category}
                  style={{ width: `${Math.max(s.percentOfTotal, 1)}%` }}
                  className={`${barColor} h-full transition-all hover:opacity-90 cursor-pointer`}
                  title={`${s.categoryLabel}: $${s.totalAmount.toFixed(2)} (${s.percentOfTotal}%)`}
                  onClick={() => setSelectedCategory(s.category)}
                />
              );
            })}
          </div>

          {/* Legend Strip */}
          <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
            {groupSummaries.slice(0, 6).map((s) => {
              const meta = CATEGORY_DEFINITIONS[s.category];
              const barColor = meta ? meta.color : 'bg-neutral-600';
              return (
                <button
                  key={s.category}
                  onClick={() => setSelectedCategory(selectedCategory === s.category ? 'ALL' : s.category)}
                  className={`flex items-center space-x-1.5 px-2 py-0.5 rounded-lg border text-neutral-300 transition-colors cursor-pointer ${
                    selectedCategory === s.category
                      ? 'bg-neutral-800 border-neutral-600 text-white font-bold'
                      : 'border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${barColor}`}></span>
                  <span>{s.categoryLabel}</span>
                  <span className="font-mono text-neutral-400 font-bold">{s.percentOfTotal}%</span>
                </button>
              );
            })}
            {groupSummaries.length > 6 && (
              <span className="text-neutral-500 self-center text-[10px]">
                +{groupSummaries.length - 6} more categories
              </span>
            )}
          </div>
        </div>
      )}

      {/* Categorical Valuation Summary Cards & Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Tag className="w-4 h-4 text-emerald-400" />
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Categorical Valuation Breakdown by Group / Type
            </h4>
          </div>
          <span className="text-[11px] text-neutral-400 font-mono">
            Ranked by Expenditure
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950/80 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-5 py-3">Expense Group / Type</th>
                <th className="px-4 py-3">Classification</th>
                <th className="px-4 py-3 text-right">Valuation ($)</th>
                <th className="px-4 py-3 text-right">% of Total</th>
                <th className="px-4 py-3 text-right">Vouchers</th>
                <th className="px-4 py-3 text-right">Avg / Entry</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {groupSummaries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-neutral-500">
                    No expense records found. Click &quot;Record Expense&quot; above to log store outflows.
                  </td>
                </tr>
              ) : (
                groupSummaries.map((s) => {
                  const meta = CATEGORY_DEFINITIONS[s.category] || {
                    label: s.categoryLabel,
                    typeNature: 'OPERATING_OVERHEAD',
                    natureLabel: 'General Overhead',
                    color: 'bg-neutral-500',
                    badgeBg: 'bg-neutral-800 text-neutral-300 border-neutral-700',
                    icon: Tag,
                    description: '',
                  };
                  const IconComponent = meta.icon;

                  return (
                    <tr
                      key={s.category}
                      className={`hover:bg-neutral-850/60 transition-colors ${
                        selectedCategory === s.category ? 'bg-neutral-850/80' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center space-x-3">
                          <div className={`p-1.5 rounded-lg ${meta.badgeBg} border`}>
                            <IconComponent className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-white block">{s.categoryLabel}</span>
                            <span className="text-[10px] text-neutral-400">{meta.description}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeBg}`}>
                          {s.typeNature}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono font-bold text-rose-400">
                        ${s.totalAmount.toFixed(2)}
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono">
                        <div className="flex items-center justify-end space-x-2">
                          <span className="text-white font-bold">{s.percentOfTotal}%</span>
                          <div className="w-12 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${s.percentOfTotal}%` }}
                              className={`h-full ${meta.color}`}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono text-neutral-300">
                        {s.count}
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono text-neutral-300">
                        ${s.averageAmount.toFixed(2)}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() =>
                              setSelectedCategory(selectedCategory === s.category ? 'ALL' : s.category)
                            }
                            className={`px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                              selectedCategory === s.category
                                ? 'bg-neutral-700 text-white'
                                : 'bg-neutral-800 hover:bg-neutral-750 text-neutral-300'
                            }`}
                          >
                            {selectedCategory === s.category ? 'Filtering' : 'View Ledger'}
                          </button>

                          <button
                            onClick={() => onOpenRecordModal(s.category as ExpenseCategory)}
                            className="p-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 transition-colors cursor-pointer"
                            title={`Log new expense in ${s.categoryLabel}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Itemized Expenses Ledger with Category Filter and Search */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <Receipt className="w-4 h-4 text-emerald-400" />
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Expense Voucher Ledger ({filteredExpensesList.length} Entries)
            </h4>
            {selectedCategory !== 'ALL' && (
              <span className="bg-emerald-950 text-emerald-300 border border-emerald-800/80 text-[10px] font-bold px-2 py-0.5 rounded-full">
                Filtered: {CATEGORY_DEFINITIONS[selectedCategory]?.label || selectedCategory}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Category Filter Dropdown */}
            <div className="relative">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs text-white cursor-pointer focus:outline-hidden"
              >
                <option value="ALL">All Expense Groups ({expenses.length})</option>
                {groupSummaries.map((s) => (
                  <option key={s.category} value={s.category}>
                    {s.categoryLabel} ({s.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 md:w-48">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search vouchers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">Expense #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Group / Category</th>
                <th className="px-4 py-3">Title &amp; Notes</th>
                <th className="px-4 py-3">Payment Method</th>
                <th className="px-4 py-3">Paid To</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {filteredExpensesList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-neutral-500 font-sans">
                    No expense vouchers match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredExpensesList.map((exp) => {
                  const meta = CATEGORY_DEFINITIONS[exp.category];
                  return (
                    <tr key={exp.id} className="hover:bg-neutral-850/60 transition-colors">
                      <td className="px-4 py-3 text-neutral-400">{exp.expenseNumber}</td>
                      <td className="px-4 py-3 text-neutral-400">
                        {new Date(exp.date).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            meta?.badgeBg || 'bg-neutral-800 text-neutral-300 border-neutral-700'
                          }`}
                        >
                          {meta?.label || exp.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-sans text-white">
                        <div className="font-semibold">{exp.title}</div>
                        {exp.notes && <div className="text-[10px] text-neutral-400">{exp.notes}</div>}
                      </td>
                      <td className="px-4 py-3 font-sans text-neutral-300">{exp.paymentMethod}</td>
                      <td className="px-4 py-3 font-sans text-neutral-300">{exp.paidTo}</td>
                      <td className="px-4 py-3 text-right font-bold text-rose-400">
                        -${exp.amount.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-sans">
                        <button
                          onClick={() => deleteExpense(exp.id)}
                          className="p-1 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete expense entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
