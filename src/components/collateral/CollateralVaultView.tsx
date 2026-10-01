import React, { useState, useMemo } from 'react';
import { useLending } from '../../context/LendingContext';
import { CollateralAssetType, CollateralItem } from '../../types';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  ShieldCheck,
  Building2,
  Truck,
  Wrench,
  TrendingUp,
  Boxes,
  Coins,
  FileText,
  Search,
  Plus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Scale,
} from 'lucide-react';

export const CollateralVaultView: React.FC = () => {
  const {
    loans,
    updateCollateralItem,
    addCollateralToLoan,
    totalPledgedCollateral,
    portfolioWeightedLtv,
    simulatedDate,
  } = useLending();

  const [assetTypeFilter, setAssetTypeFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Editing state
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [newMarketVal, setNewMarketVal] = useState<number>(0);
  const [newLiquidationVal, setNewLiquidationVal] = useState<number>(0);

  // New Collateral modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [targetLoanId, setTargetLoanId] = useState<string>(loans[0]?.id || '');
  const [newAssetType, setNewAssetType] = useState<CollateralAssetType>('real_estate');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMarket, setNewMarket] = useState<number>(50000);
  const [newRef, setNewRef] = useState('');

  // Distress Liquidation Simulator state
  const [simulatedLoanId, setSimulatedLoanId] = useState<string>(loans[0]?.id || '');

  // Flatten all collateral items with loan reference
  const allCollaterals = useMemo(() => {
    const list: (CollateralItem & { borrowerName: string; loanStatus: string; loanBalance: number })[] = [];
    loans.forEach((loan) => {
      loan.collateralList.forEach((c) => {
        list.push({
          ...c,
          borrowerName: loan.borrower.fullName,
          loanStatus: loan.status,
          loanBalance: loan.remainingBalance,
        });
      });
    });
    return list;
  }, [loans]);

  // Aggregate stats
  const totalLiquidationValue = useMemo(() => {
    return allCollaterals.reduce((sum, c) => sum + (c.liquidationValue || c.marketValue * 0.75), 0);
  }, [allCollaterals]);

  const activeLoanPrincipal = useMemo(() => {
    return loans
      .filter((l) => l.status === 'active')
      .reduce((sum, l) => sum + l.remainingBalance, 0);
  }, [loans]);

  const collateralCoverageRatio = useMemo(() => {
    return activeLoanPrincipal > 0 ? totalPledgedCollateral / activeLoanPrincipal : 0;
  }, [totalPledgedCollateral, activeLoanPrincipal]);

  // Filtered list
  const filteredCollaterals = useMemo(() => {
    return allCollaterals.filter((item) => {
      const matchesType = assetTypeFilter === 'all' ? true : item.assetType === assetTypeFilter;
      const matchesSearch =
        item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.borrowerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.titleReference.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [allCollaterals, assetTypeFilter, searchTerm]);

  const getAssetIcon = (type: CollateralAssetType) => {
    switch (type) {
      case 'real_estate':
        return <Building2 className="w-4 h-4 text-emerald-400" />;
      case 'vehicle':
        return <Truck className="w-4 h-4 text-cyan-400" />;
      case 'equipment':
        return <Wrench className="w-4 h-4 text-amber-400" />;
      case 'securities':
        return <TrendingUp className="w-4 h-4 text-indigo-400" />;
      case 'inventory':
        return <Boxes className="w-4 h-4 text-purple-400" />;
      default:
        return <Coins className="w-4 h-4 text-slate-400" />;
    }
  };

  const handleStartEdit = (item: CollateralItem) => {
    setEditingAssetId(item.id);
    setNewMarketVal(item.marketValue);
    setNewLiquidationVal(item.liquidationValue);
  };

  const handleSaveEdit = (collateralId: string) => {
    updateCollateralItem(collateralId, {
      marketValue: newMarketVal,
      liquidationValue: newLiquidationVal,
      valuationDate: simulatedDate,
    });
    setEditingAssetId(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetLoanId || !newTitle) return;

    addCollateralToLoan(targetLoanId, {
      assetType: newAssetType,
      title: newTitle,
      description: newDesc || 'Pledged collateral asset',
      marketValue: Number(newMarket),
      liquidationValue: Math.round(Number(newMarket) * 0.75),
      titleReference: newRef || 'REF-REG-NEW',
      status: 'pledged',
      valuationDate: simulatedDate,
      condition: 'good',
    });

    setShowAddModal(false);
    setNewTitle('');
    setNewDesc('');
    setNewRef('');
  };

  // Distress Liquidation calculation for selected loan
  const simLoan = loans.find((l) => l.id === simulatedLoanId) || loans[0];
  const simCollateralTotalLiq = simLoan
    ? simLoan.collateralList.reduce((acc, c) => acc + c.liquidationValue, 0)
    : 0;
  const simShortfallOrSurplus = simCollateralTotalLiq - (simLoan ? simLoan.remainingBalance : 0);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Collateral Vault &amp; Asset Valuation</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Pledged real estate, commercial fleets, machinery, securities, and inventory backing active credit lines.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-medium shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Pledge New Collateral Asset</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider block">
            Appraised Market Value
          </span>
          <div className="text-2xl font-bold text-white font-mono mt-2">
            {formatCurrency(totalPledgedCollateral)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Across {allCollaterals.length} pledged security assets
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider block">
            Forced Liquidation Value
          </span>
          <div className="text-2xl font-bold text-slate-200 font-mono mt-2">
            {formatCurrency(totalLiquidationValue)}
          </div>
          <span className="text-xs text-emerald-400 block mt-1">
            ~75% conservative recovery floor
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider block">
            Weighted Portfolio LTV
          </span>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-2">
            {portfolioWeightedLtv}%
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Threshold limit: &lt;80% (Safe buffer)
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider block">
            Coverage Multiplier
          </span>
          <div className="text-2xl font-bold text-white font-mono mt-2">
            {collateralCoverageRatio.toFixed(2)}x
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Pledged assets vs. deployed principal
          </span>
        </div>
      </div>

      {/* Distress Liquidation Stress-Test Simulator Banner */}
      {simLoan && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-white">Distress Liquidation &amp; Recovery Simulator</h3>
                <p className="text-xs text-slate-400">
                  Simulate forced-sale liquidation of pledged collateral if borrower defaults.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Select Loan:</span>
              <select
                value={simulatedLoanId}
                onChange={(e) => setSimulatedLoanId(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-slate-200"
              >
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.borrower.fullName} ({l.id}) - {formatCurrency(l.remainingBalance)} Bal
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-800 text-xs">
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
              <span className="text-slate-400 block">Remaining Loan Obligation:</span>
              <span className="text-base font-bold text-white font-mono">
                {formatCurrency(simLoan.remainingBalance)}
              </span>
            </div>
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
              <span className="text-slate-400 block">Forced Liquidation Proceeds:</span>
              <span className="text-base font-bold text-slate-200 font-mono">
                {formatCurrency(simCollateralTotalLiq)}
              </span>
            </div>
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
              <span className="text-slate-400 block">Net Recovery Margin:</span>
              <span
                className={`text-base font-bold font-mono ${
                  simShortfallOrSurplus >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {simShortfallOrSurplus >= 0 ? '+' : ''}
                {formatCurrency(simShortfallOrSurplus)}
              </span>
            </div>
            <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80 flex items-center">
              <span className="text-[11px] text-slate-400 leading-tight">
                {simShortfallOrSurplus >= 0 ? (
                  <span className="text-emerald-300">
                    &bull; 100% principal and interest recovery secured by physical collateral with surplus equity.
                  </span>
                ) : (
                  <span className="text-rose-300">
                    &bull; Shortfall detected! Require borrower to pledge additional assets immediately.
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {['all', 'real_estate', 'vehicle', 'equipment', 'securities', 'inventory'].map((type) => (
            <button
              key={type}
              onClick={() => setAssetTypeFilter(type)}
              className={`px-3 py-1.5 rounded-lg font-medium transition ${
                assetTypeFilter === type
                  ? 'bg-slate-800 text-white border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {type === 'all' ? 'All Asset Classes' : type.replace('_', ' ').toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search asset, borrower, deed ref..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Collateral Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCollaterals.map((item) => (
          <div
            key={item.id}
            className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between hover:border-slate-700 transition"
          >
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded bg-slate-950 border border-slate-800 flex items-center justify-center">
                    {getAssetIcon(item.assetType)}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider block">
                      {item.assetType.replace('_', ' ')}
                    </span>
                    <span className="text-xs font-semibold text-white truncate max-w-[180px] block">
                      {item.title}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleStartEdit(item)}
                  className="p-1 text-slate-400 hover:text-emerald-400 rounded transition"
                  title="Revalue collateral"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-xs text-slate-400 mt-3 line-clamp-2">{item.description}</p>

              {/* Title & Storage details */}
              <div className="mt-3 bg-slate-950 p-2.5 rounded border border-slate-800/80 text-[11px] font-mono space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Ref:</span>
                  <span className="text-slate-200">{item.titleReference}</span>
                </div>
                <div className="flex justify-between text-slate-400 font-sans">
                  <span>Borrower:</span>
                  <span className="text-slate-200 font-medium">{item.borrowerName}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Appraised:</span>
                  <span className="text-slate-200">{item.valuationDate}</span>
                </div>
              </div>
            </div>

            {/* Valuation & Actions */}
            <div className="mt-4 pt-3 border-t border-slate-800">
              {editingAssetId === item.id ? (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-0.5">Updated Market Value ($)</label>
                    <input
                      type="number"
                      value={newMarketVal}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setNewMarketVal(val);
                        setNewLiquidationVal(Math.round(val * 0.75));
                      }}
                      className="w-full bg-slate-950 border border-slate-700 px-2 py-1 rounded text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-0.5">Liquidation Floor ($)</label>
                    <input
                      type="number"
                      value={newLiquidationVal}
                      onChange={(e) => setNewLiquidationVal(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-700 px-2 py-1 rounded text-white font-mono"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleSaveEdit(item.id)}
                      className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs"
                    >
                      Save Valuation
                    </button>
                    <button
                      onClick={() => setEditingAssetId(null)}
                      className="px-2 py-1 text-slate-400 hover:text-white text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Market Valuation:</span>
                    <span className="text-sm font-bold text-white font-mono">
                      {formatCurrency(item.marketValue)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Liquidation Value:</span>
                    <span className="text-sm font-bold text-slate-300 font-mono">
                      {formatCurrency(item.liquidationValue)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Collateral Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 text-slate-100 space-y-4">
            <h3 className="text-base font-bold text-white">Pledge New Collateral Asset</h3>
            <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Assign to Active Loan</label>
                <select
                  value={targetLoanId}
                  onChange={(e) => setTargetLoanId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  required
                >
                  {loans.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.borrower.fullName} - {l.id} ({formatCurrency(l.remainingBalance)} Bal)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Asset Class</label>
                <select
                  value={newAssetType}
                  onChange={(e) => setNewAssetType(e.target.value as CollateralAssetType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="real_estate">Real Estate / Property Deed</option>
                  <option value="vehicle">Commercial Vehicle / Fleet</option>
                  <option value="equipment">Machinery &amp; Equipment</option>
                  <option value="securities">Securities / Escrow Assets</option>
                  <option value="inventory">Wholesale Bonded Inventory</option>
                  <option value="gold_metals">Gold / Precious Metals</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Asset Title / Identifier</label>
                <input
                  type="text"
                  placeholder="e.g. 2024 Kenworth T680 Semi-Truck"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Appraised Market Value ($)</label>
                  <input
                    type="number"
                    value={newMarket}
                    onChange={(e) => setNewMarket(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Deed / VIN / Serial Ref</label>
                  <input
                    type="text"
                    placeholder="e.g. VIN: 3AKJHC..."
                    value={newRef}
                    onChange={(e) => setNewRef(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description / Custody Location</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={2}
                  placeholder="Lien registration details, insurer, condition notes"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs transition"
                >
                  Pledge &amp; Update LTV
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-2 text-slate-400 hover:text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
