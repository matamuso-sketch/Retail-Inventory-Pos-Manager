import React, { useState } from 'react';
import { CashFlowReportView } from './CashFlowReportView';
import { StockwalkReportView } from '../stockwalk/StockwalkReportView';
import { TrendingUp, Scale, BarChart3, ArrowRight } from 'lucide-react';

export type ReportsSubTab = 'cashflow' | 'stockwalk';

interface ReportsHubProps {
  initialSubTab?: ReportsSubTab;
  onNavigateToInventory?: () => void;
  onNavigateToStocktake?: () => void;
  onOpenQuickScan?: () => void;
  onNavigateToPos?: () => void;
  onNavigateToOrders?: () => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  initialSubTab = 'cashflow',
  onNavigateToInventory,
  onNavigateToStocktake,
  onOpenQuickScan,
  onNavigateToPos,
  onNavigateToOrders,
}) => {
  const [activeReport, setActiveReport] = useState<ReportsSubTab>(initialSubTab);

  return (
    <div className="space-y-4">
      {/* Top Report Switcher Bar */}
      <div className="bg-white rounded-xl shadow-xs border border-neutral-200 p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-1.5">
          <button
            id="tab-report-cashflow"
            onClick={() => setActiveReport('cashflow')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeReport === 'cashflow'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span>Cash Flow &amp; Financials (Sales, Purchases, Expenses)</span>
          </button>

          <button
            id="tab-report-stockwalk"
            onClick={() => setActiveReport('stockwalk')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeReport === 'stockwalk'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <Scale className="w-4 h-4 text-sky-400" />
            <span>Stockwalk Reconciliation Audit</span>
          </button>
        </div>

        <div className="text-[11px] text-neutral-400 font-medium px-2 hidden sm:block">
          {activeReport === 'cashflow'
            ? 'Tracking operational cash flow, sales revenue, inventory restock, and store expenses'
            : 'Perpetual cost-price audit and physical stockwalk variance reconciliation'}
        </div>
      </div>

      {/* Render Active Report */}
      {activeReport === 'cashflow' ? (
        <CashFlowReportView
          onNavigateToStockwalk={() => setActiveReport('stockwalk')}
          onNavigateToPos={onNavigateToPos}
          onNavigateToOrders={onNavigateToOrders}
        />
      ) : (
        <StockwalkReportView
          onNavigateToInventory={onNavigateToInventory}
          onNavigateToStocktake={onNavigateToStocktake}
          onOpenQuickScan={onOpenQuickScan}
        />
      )}
    </div>
  );
};
