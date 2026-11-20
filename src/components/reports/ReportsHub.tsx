import React, { useEffect, useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Sale } from '../../types/retail';
import { formatUsd, round2 } from '../../utils/packUtils';
import { ExpenseCodesView } from '../expenses/ExpenseCodesView';
import { ExpensesView } from '../expenses/ExpensesView';
import { ReceiptModal } from '../pos/ReceiptModal';
import { BalanceSheetView } from './BalanceSheetView';
import { BalancesReportView } from './BalancesReportView';
import { PnlReportView } from './PnlReportView';

export type ReportsHubTab =
  | 'RECONCILIATION'
  | 'BALANCES'
  | 'PNL'
  | 'BALANCE'
  | 'EXPENSES'
  | 'EXPENSE_CODES';

interface ReportsHubProps {
  initialTab?: ReportsHubTab;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({ initialTab = 'RECONCILIATION' }) => {
  const { sales, staffUsers, shopProfile } = useRetail();

  const [tab, setTab] = useState<ReportsHubTab>(initialTab);
  const [filterUserId, setFilterUserId] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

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

  return (
    <div className="space-y-3">
      <div className="print:hidden">
        <h1 className="text-[18px] font-bold text-white">Reports &amp; Reconciliation</h1>
        <p className="text-[12px] text-neutral-400">
          Receipts, Balances, Profit &amp; Loss, Balance Sheet, Expenses
        </p>
      </div>

      <div className="print:hidden grid grid-cols-2 sm:grid-cols-5 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        {(
          [
            ['RECONCILIATION', 'Receipts'],
            ['BALANCES', 'Balances'],
            ['PNL', 'Profit & Loss'],
            ['BALANCE', 'Balance Sheet'],
            ['EXPENSES', 'Expenses'],
          ] as const
        ).map(([key, label]) => {
          const isActive =
            tab === key || (key === 'EXPENSES' && tab === 'EXPENSE_CODES');
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[36px] rounded-lg text-[11px] font-bold cursor-pointer ${
                isActive ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'BALANCES' && <BalancesReportView embedded />}
      {tab === 'PNL' && <PnlReportView embedded />}
      {tab === 'BALANCE' && <BalanceSheetView embedded />}
      {tab === 'EXPENSES' && (
        <ExpensesView embedded onOpenCodesPage={() => setTab('EXPENSE_CODES')} />
      )}
      {tab === 'EXPENSE_CODES' && (
        <ExpenseCodesView embedded onBackToExpenses={() => setTab('EXPENSES')} />
      )}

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

      <ReceiptModal
        sale={selectedSale}
        shopProfile={shopProfile}
        onClose={() => setSelectedSale(null)}
      />
    </div>
  );
};
