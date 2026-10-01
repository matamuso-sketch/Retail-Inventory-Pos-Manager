import React, { useState } from 'react';
import { LendingProvider, useLending } from './context/LendingContext';
import { Header } from './components/common/Header';
import { ExecutiveOverview } from './components/dashboard/ExecutiveOverview';
import { LoanPipelineView } from './components/loans/LoanPipelineView';
import { CollateralVaultView } from './components/collateral/CollateralVaultView';
import { CashflowTreasuryView } from './components/cashflow/CashflowTreasuryView';
import { ProfitEngineView } from './components/profitability/ProfitEngineView';
import { LoanCalculatorTool } from './components/calculator/LoanCalculatorTool';
import { LoanApplicationModal } from './components/loans/LoanApplicationModal';
import { LoanServicingModal } from './components/servicing/LoanServicingModal';
import { LoanApplication } from './types';

function LendingWorkspace() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [isApplicationModalOpen, setIsApplicationModalOpen] = useState(false);
  const [servicingLoan, setServicingLoan] = useState<LoanApplication | null>(null);

  // Quote preset if coming from calculator
  const [quotePreset, setQuotePreset] = useState<{
    principal: number;
    rate: number;
    tenure: number;
  }>({
    principal: 50000,
    rate: 15.0,
    tenure: 12,
  });

  const handleApplyQuote = (principal: number, rate: number, tenure: number) => {
    setQuotePreset({ principal, rate, tenure });
    setIsApplicationModalOpen(true);
  };

  const handleOpenServicing = (loan: LoanApplication) => {
    setServicingLoan(loan);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Top Navigation & Status Bar */}
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onOpenNewApplication={() => setIsApplicationModalOpen(true)}
      />

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentTab === 'dashboard' && (
          <ExecutiveOverview
            onOpenServicing={handleOpenServicing}
            onOpenNewApplication={() => setIsApplicationModalOpen(true)}
            onNavigateTab={setCurrentTab}
          />
        )}

        {currentTab === 'loans' && (
          <LoanPipelineView
            onOpenServicing={handleOpenServicing}
            onOpenNewApplication={() => setIsApplicationModalOpen(true)}
          />
        )}

        {currentTab === 'collateral' && <CollateralVaultView />}

        {currentTab === 'cashflow' && <CashflowTreasuryView />}

        {currentTab === 'profitability' && <ProfitEngineView />}

        {currentTab === 'calculator' && (
          <LoanCalculatorTool onApplyQuote={handleApplyQuote} />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-400">Credence Lending Engine</span>
            <span>·</span>
            <span>Secured Credit &amp; Cashflow Treasury</span>
          </div>
          <div className="flex items-center gap-4 text-slate-500 text-[11px]">
            <span>Automated Interest &amp; Dues Waterfall</span>
            <span>·</span>
            <span>Dynamic LTV Risk Gauges</span>
            <span>·</span>
            <span>Realized P&amp;L Margin Tracking</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <LoanApplicationModal
        isOpen={isApplicationModalOpen}
        onClose={() => setIsApplicationModalOpen(false)}
        initialPrincipal={quotePreset.principal}
        initialRate={quotePreset.rate}
        initialTenure={quotePreset.tenure}
      />

      <LoanServicingModal
        loan={servicingLoan}
        onClose={() => setServicingLoan(null)}
      />
    </div>
  );
}

export function App() {
  return (
    <LendingProvider>
      <LendingWorkspace />
    </LendingProvider>
  );
}

export default App;
