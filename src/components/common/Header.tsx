import React from 'react';
import { useLending } from '../../context/LendingContext';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  Landmark,
  PlusCircle,
  RotateCcw,
  Calendar,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenNewApplication: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  onOpenNewApplication,
}) => {
  const {
    treasuryAvailableCash,
    profitMetrics,
    totalPledgedCollateral,
    portfolioWeightedLtv,
    simulatedDate,
    setSimulatedDate,
    resetDemoData,
  } = useLending();

  const handleAdvanceDays = (days: number) => {
    const current = new Date(simulatedDate);
    current.setDate(current.getDate() + days);
    setSimulatedDate(current.toISOString().split('T')[0]);
  };

  const navItems = [
    { id: 'dashboard', label: 'Executive Overview' },
    { id: 'loans', label: 'Loan Applications' },
    { id: 'collateral', label: 'Collateral Vault' },
    { id: 'cashflow', label: 'Cashflow & Treasury' },
    { id: 'profitability', label: 'Profit Engine' },
    { id: 'calculator', label: 'Loan Calculator' },
  ];

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-slate-100 sticky top-0 z-40 shadow-sm">
      {/* Top Banner with Core Financials & Date Simulator */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 font-semibold text-slate-100 text-sm tracking-tight">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-base text-white tracking-tight">Credence</span>
              <span className="text-emerald-400 text-xs ml-1.5 font-medium">CAPITAL &amp; LENDING</span>
            </div>
          </div>

          {/* Quick Metrics Bar without static pills */}
          <div className="hidden lg:flex items-center gap-6 text-slate-400 pl-4 border-l border-slate-800">
            <div className="flex items-center gap-2">
              <Wallet className="w-3.5 h-3.5 text-slate-500" />
              <span>Treasury Cash:</span>
              <span className="font-semibold text-slate-200">
                {formatCurrency(treasuryAvailableCash)}
              </span>
            </div>
            <span className="text-slate-700">|</span>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5 text-slate-500" />
              <span>Active Deployed:</span>
              <span className="font-semibold text-slate-200">
                {formatCurrency(profitMetrics.activePrincipalOutstanding)}
              </span>
            </div>
            <span className="text-slate-700">|</span>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Collateral Pledged:</span>
              <span className="font-semibold text-slate-200">
                {formatCurrency(totalPledgedCollateral)}
              </span>
              <span className="text-slate-500 text-[11px]">({portfolioWeightedLtv}% LTV)</span>
            </div>
          </div>
        </div>

        {/* Date Simulator Controls */}
        <div className="flex items-center gap-3 bg-slate-950/70 border border-slate-800 px-3 py-1.5 rounded-lg">
          <div className="flex items-center gap-2 text-slate-400">
            <Calendar className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-300 font-medium">System Date:</span>
            <input
              type="date"
              value={simulatedDate}
              onChange={(e) => e.target.value && setSimulatedDate(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs px-2 py-0.5 rounded focus:outline-none focus:border-emerald-500 font-mono"
            />
          </div>

          <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
            <button
              onClick={() => handleAdvanceDays(15)}
              title="Advance time 15 days to test interest accrual & dues"
              className="px-2 py-0.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition"
            >
              +15d
            </button>
            <button
              onClick={() => handleAdvanceDays(30)}
              title="Advance time 30 days to test overdue dues & late penalties"
              className="px-2 py-0.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition"
            >
              +30d
            </button>
            <button
              onClick={resetDemoData}
              title="Reset portfolio to initial demo state"
              className="p-1 text-slate-400 hover:text-rose-400 rounded transition ml-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-14">
        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentTab(item.id)}
                className={`px-3 py-2 text-sm font-medium transition-colors border-b-2 ${
                  isActive
                    ? 'border-emerald-400 text-white font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* CTA Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenNewApplication}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium shadow-sm transition active:scale-[0.98]"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Loan Application</span>
          </button>
        </div>
      </div>
    </header>
  );
};
