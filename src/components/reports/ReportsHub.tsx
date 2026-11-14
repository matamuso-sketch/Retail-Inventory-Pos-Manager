import React, { useMemo, useState } from 'react';
import { BarChart3, Plus, Receipt } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { PaymentMethod, Sale } from '../../types/retail';
import { formatUsd, round2 } from '../../utils/packUtils';
import { computeSupplierDebtSummaries } from '../../utils/supplierDebt';
import { ReceiptModal } from '../pos/ReceiptModal';

export const ReportsHub: React.FC = () => {
  const {
    sales,
    products,
    customers,
    suppliers,
    grns,
    supplierTransactions,
    expenses,
    staffUsers,
    shopProfile,
    addExpense,
  } = useRetail();

  const [tab, setTab] = useState<'RECONCILIATION' | 'PNL' | 'BALANCE' | 'EXPENSES'>(
    'RECONCILIATION'
  );
  const [filterUserId, setFilterUserId] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Rent & Utilities');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Cash');

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (filterUserId !== 'ALL' && s.cashierId !== filterUserId) return false;
      if (filterDate && s.createdAt.slice(0, 10) !== filterDate) return false;
      return true;
    });
  }, [sales, filterUserId, filterDate]);

  // Totals per user & per receipt prefix
  const totalsByUser = useMemo(() => {
    const map = new Map<
      string,
      { cashierName: string; prefix: string; count: number; totalUsd: number }
    >();
    filteredSales.forEach((s) => {
      const key = `${s.cashierId}:${s.receiptPrefix}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalUsd = round2(existing.totalUsd + s.totalUsd);
      } else {
        map.set(key, {
          cashierName: s.cashierName,
          prefix: s.receiptPrefix,
          count: 1,
          totalUsd: s.totalUsd,
        });
      }
    });
    return Array.from(map.values());
  }, [filteredSales]);

  // P&L calculations
  const totalSalesRevenue = round2(sales.reduce((s, x) => s + x.totalUsd, 0));
  const totalGrossProfit = round2(sales.reduce((s, x) => s + x.profitUsd, 0));
  const totalCogs = round2(totalSalesRevenue - totalGrossProfit);
  const totalExpenses = round2(expenses.reduce((s, e) => s + e.amountUsd, 0));
  const netProfit = round2(totalGrossProfit - totalExpenses);

  // Balance Sheet calculations
  const stockAssetValue = round2(
    products.reduce((s, p) => s + p.stockUnits * p.unitCost, 0)
  );
  const customerReceivables = round2(
    customers.reduce((s, c) => s + c.balanceOwedUsd, 0)
  );
  const supplierPayables = round2(
    computeSupplierDebtSummaries(suppliers, grns, supplierTransactions).reduce(
      (s, x) => s + x.outstandingDebtUsd,
      0
    )
  );

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !Number(expAmount)) return;
    addExpense({
      title: expTitle.trim(),
      category: expCategory,
      amountUsd: Number(expAmount),
      paymentMethod: expMethod,
    });
    setExpTitle('');
    setExpAmount('');
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-[18px] font-bold text-white">Reports &amp; Reconciliation</h1>
        <p className="text-[12px] text-neutral-400">
          Receipt reconciliation by User &amp; Prefix, Trading P&amp;L, Balance Sheet, Expenses
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        {(
          [
            ['RECONCILIATION', 'Receipts'],
            ['PNL', 'P & L'],
            ['BALANCE', 'Balance'],
            ['EXPENSES', 'Expenses'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[36px] rounded-lg text-[11px] font-bold cursor-pointer ${
              tab === key ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* RECONCILIATION BY USER, DATE, RECEIPT PREFIX */}
      {tab === 'RECONCILIATION' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <select
              value={filterUserId}
              onChange={(e) => setFilterUserId(e.target.value)}
              className="min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 text-white"
            >
              <option value="ALL">All Staff Users</option>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName} ({u.initials})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 text-white font-mono"
            />
          </div>

          {totalsByUser.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {totalsByUser.map((u) => (
                <div
                  key={`${u.cashierName}-${u.prefix}`}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between text-[12px]"
                >
                  <div>
                    <div className="font-bold text-white">{u.cashierName}</div>
                    <div className="text-neutral-400 font-mono">
                      Prefix: {u.prefix}-xxxx · {u.count} receipts
                    </div>
                  </div>
                  <div className="font-mono font-extrabold text-emerald-400 text-[15px]">
                    {formatUsd(u.totalUsd)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            {filteredSales.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                <Receipt className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
                No receipts match your filter.
              </div>
            ) : (
              filteredSales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSale(s)}
                  className="w-full text-left bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2 text-[12px] cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-bold text-white">
                      {s.receiptNumber}{' '}
                      <span className="font-sans font-normal text-neutral-400">
                        · {s.cashierName}
                      </span>
                    </div>
                    <div className="text-neutral-500">
                      {new Date(s.createdAt).toLocaleString()} · {s.items.length} items
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-400 text-[14px]">
                    {formatUsd(s.totalUsd)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* TRADING P&L */}
      {tab === 'PNL' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-2.5 text-[13px]">
          <div className="flex items-center gap-2 font-bold text-white">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span>Trading Profit &amp; Loss Summary</span>
          </div>
          <div className="space-y-2 border-t border-neutral-800 pt-2.5 font-mono">
            <div className="flex justify-between">
              <span className="text-neutral-400 font-sans">Sales Revenue</span>
              <span className="text-white font-bold">{formatUsd(totalSalesRevenue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400 font-sans">Cost of Goods Sold</span>
              <span className="text-neutral-300">-{formatUsd(totalCogs)}</span>
            </div>
            <div className="flex justify-between border-t border-neutral-800 pt-1.5">
              <span className="text-neutral-300 font-sans font-semibold">Gross Profit</span>
              <span className="text-emerald-400 font-bold">{formatUsd(totalGrossProfit)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400 font-sans">Operating Expenses</span>
              <span className="text-rose-400">-{formatUsd(totalExpenses)}</span>
            </div>
            <div className="flex justify-between border-t border-neutral-800 pt-2 text-[15px]">
              <span className="text-white font-sans font-extrabold">Net Profit</span>
              <span className={netProfit >= 0 ? 'text-emerald-400 font-extrabold' : 'text-rose-400 font-extrabold'}>
                {formatUsd(netProfit)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* BALANCE SHEET */}
      {tab === 'BALANCE' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-2.5 text-[13px] font-mono">
          <h2 className="font-sans font-bold text-white">Shop Financial Position</h2>
          <div className="flex justify-between">
            <span className="text-neutral-400 font-sans">Inventory Stock Value (Cost)</span>
            <span className="text-white font-bold">{formatUsd(stockAssetValue)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-400 font-sans">Customer Receivables (Owed)</span>
            <span className="text-emerald-400 font-bold">{formatUsd(customerReceivables)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-400 font-sans">Supplier Payables (Debt)</span>
            <span className="text-amber-400 font-bold">-{formatUsd(supplierPayables)}</span>
          </div>
          <div className="flex justify-between border-t border-neutral-800 pt-2 text-[15px]">
            <span className="text-white font-sans font-extrabold">Net Working Assets</span>
            <span className="text-emerald-400 font-extrabold">
              {formatUsd(stockAssetValue + customerReceivables - supplierPayables)}
            </span>
          </div>
        </div>
      )}

      {/* EXPENSES */}
      {tab === 'EXPENSES' && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddExpense}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[13px]"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Expense title (e.g. ZESA / Rent)"
                className="sm:col-span-2 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount USD"
                className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white"
              >
                <option value="Cash">Cash</option>
                <option value="EcoCash">EcoCash</option>
                <option value="Bank Transfer">Bank</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                placeholder="Category"
                className="flex-1 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white text-[12px]"
              />
              <button
                type="submit"
                className="min-h-[38px] px-4 bg-emerald-600 text-white rounded-xl text-[12px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Expense</span>
              </button>
            </div>
          </form>

          {expenses.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
              0 expenses recorded yet.
            </div>
          ) : (
            expenses.map((e) => (
              <div
                key={e.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between text-[12px]"
              >
                <div>
                  <div className="font-bold text-white">{e.title}</div>
                  <div className="text-neutral-400">
                    {e.category} · {e.paymentMethod} · {e.recordedBy}
                  </div>
                </div>
                <span className="font-mono font-bold text-rose-400">
                  -{formatUsd(e.amountUsd)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      <ReceiptModal
        sale={selectedSale}
        shopProfile={shopProfile}
        onClose={() => setSelectedSale(null)}
      />
    </div>
  );
};
