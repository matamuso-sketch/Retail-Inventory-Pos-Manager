import React, { useState, useMemo } from 'react';
import { useLending } from '../../context/LendingContext';
import {
  Borrower,
  CollateralItem,
  InterestType,
  RepaymentFrequency,
  CollateralAssetType,
  CreditTier,
} from '../../types';
import {
  generateSchedule,
  calculateCollateralMetrics,
  calculateRiskRating,
  formatCurrency,
} from '../../utils/loanCalculations';
import {
  X,
  Plus,
  Trash2,
  ShieldCheck,
  Calculator,
  User,
  Building,
  CheckCircle2,
  AlertTriangle,
  Coins,
} from 'lucide-react';

interface LoanApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrincipal?: number;
  initialRate?: number;
  initialTenure?: number;
}

export const LoanApplicationModal: React.FC<LoanApplicationModalProps> = ({
  isOpen,
  onClose,
  initialPrincipal = 50000,
  initialRate = 15.0,
  initialTenure = 12,
}) => {
  const { createLoanApplication, disburseLoan, simulatedDate } = useLending();

  // Borrower state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [employmentType, setEmploymentType] = useState<Borrower['employmentType']>('Business Owner');
  const [monthlyIncome, setMonthlyIncome] = useState<number>(12000);
  const [creditScore, setCreditScore] = useState<number>(720);
  const [existingDebtMonthly, setExistingDebtMonthly] = useState<number>(1500);
  const [address, setAddress] = useState('');

  // Loan Terms
  const [requestedAmount, setRequestedAmount] = useState<number>(initialPrincipal);
  const [interestRateAnnual, setInterestRateAnnual] = useState<number>(initialRate);
  const [interestType, setInterestType] = useState<InterestType>('amortized_reducing');
  const [tenureMonths, setTenureMonths] = useState<number>(initialTenure);
  const [frequency, setFrequency] = useState<RepaymentFrequency>('monthly');
  const [originationFeeRate, setOriginationFeeRate] = useState<number>(2.5);
  const [latePenaltyRate, setLatePenaltyRate] = useState<number>(6.0);
  const [gracePeriodDays, setGracePeriodDays] = useState<number>(5);
  const [purpose, setPurpose] = useState('Commercial Growth & Inventory Expansion');
  const [notes, setNotes] = useState('');

  // Collateral Items
  const [collateralList, setCollateralList] = useState<Omit<CollateralItem, 'id' | 'loanId'>[]>([
    {
      assetType: 'real_estate',
      title: 'Commercial Property Equity',
      description: 'Strata titled commercial unit with registered first legal mortgage.',
      marketValue: 80000,
      liquidationValue: 60000,
      titleReference: 'DEED-REG-2026-X99',
      status: 'pledged',
      valuationDate: simulatedDate,
      condition: 'excellent',
      locationOrStorage: 'Central Registry of Deeds',
    },
  ]);

  // New Collateral Form mini-state
  const [newAssetType, setNewAssetType] = useState<CollateralAssetType>('vehicle');
  const [newAssetTitle, setNewAssetTitle] = useState('');
  const [newAssetDesc, setNewAssetDesc] = useState('');
  const [newAssetMarket, setNewAssetMarket] = useState<number>(30000);
  const [newAssetLiquidation, setNewAssetLiquidation] = useState<number>(22500);
  const [newAssetTitleRef, setNewAssetTitleRef] = useState('');
  const [showAddCollateral, setShowAddCollateral] = useState(false);

  // Credit tier derived
  const creditTier: CreditTier = useMemo(() => {
    if (creditScore >= 750) return 'Tier A (750+)';
    if (creditScore >= 670) return 'Tier B (670-749)';
    if (creditScore >= 580) return 'Tier C (580-669)';
    return 'Tier D (<580)';
  }, [creditScore]);

  // Live Calculations
  const previewSchedule = useMemo(() => {
    if (requestedAmount <= 0 || interestRateAnnual < 0 || tenureMonths <= 0) return [];
    return generateSchedule(
      requestedAmount,
      interestRateAnnual,
      tenureMonths,
      interestType,
      frequency,
      simulatedDate
    );
  }, [requestedAmount, interestRateAnnual, tenureMonths, interestType, frequency, simulatedDate]);

  const collateralMetrics = useMemo(() => {
    const fullItems: CollateralItem[] = collateralList.map((c, i) => ({
      ...c,
      id: `preview-${i}`,
    }));
    return calculateCollateralMetrics(requestedAmount, fullItems);
  }, [requestedAmount, collateralList]);

  const currentBorrower: Borrower = useMemo(() => {
    return {
      id: 'preview-borrower',
      fullName: fullName || 'Applicant',
      email,
      phone,
      nationalId,
      businessName,
      employmentType,
      monthlyIncome,
      creditScore,
      creditTier,
      existingDebtMonthly,
      address,
    };
  }, [fullName, email, phone, nationalId, businessName, employmentType, monthlyIncome, creditScore, creditTier, existingDebtMonthly, address]);

  const riskAssessment = useMemo(() => {
    return calculateRiskRating(currentBorrower, collateralMetrics.ltvRatio, requestedAmount);
  }, [currentBorrower, collateralMetrics.ltvRatio, requestedAmount]);

  const totalInterest = useMemo(() => {
    return previewSchedule.reduce((sum, s) => sum + s.interestDue, 0);
  }, [previewSchedule]);

  const periodicPayment = useMemo(() => {
    if (previewSchedule.length === 0) return 0;
    return previewSchedule[0].totalDue;
  }, [previewSchedule]);

  const originationFeeAmount = useMemo(() => {
    return (requestedAmount * originationFeeRate) / 100;
  }, [requestedAmount, originationFeeRate]);

  if (!isOpen) return null;

  const handleAddCollateral = () => {
    if (!newAssetTitle) return;
    setCollateralList((prev) => [
      ...prev,
      {
        assetType: newAssetType,
        title: newAssetTitle,
        description: newAssetDesc,
        marketValue: Number(newAssetMarket) || 0,
        liquidationValue: Number(newAssetLiquidation) || (Number(newAssetMarket) * 0.75),
        titleReference: newAssetTitleRef || 'PENDING-REG',
        status: 'pledged',
        valuationDate: simulatedDate,
        condition: 'good',
      },
    ]);
    setNewAssetTitle('');
    setNewAssetDesc('');
    setNewAssetTitleRef('');
    setShowAddCollateral(false);
  };

  const handleRemoveCollateral = (index: number) => {
    setCollateralList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (autoDisburse: boolean = false) => {
    if (!fullName.trim()) {
      alert('Please enter applicant full name');
      return;
    }
    if (requestedAmount <= 0) {
      alert('Requested amount must be greater than 0');
      return;
    }

    const newLoan = createLoanApplication({
      borrower: {
        id: `BRW-${Date.now()}`,
        fullName,
        email,
        phone,
        nationalId: nationalId || 'ID-VERIFIED',
        businessName,
        employmentType,
        monthlyIncome: Number(monthlyIncome) || 0,
        creditScore: Number(creditScore) || 700,
        creditTier,
        existingDebtMonthly: Number(existingDebtMonthly) || 0,
        address,
      },
      purpose,
      requestedAmount: Number(requestedAmount),
      interestRateAnnual: Number(interestRateAnnual),
      interestType,
      tenureMonths: Number(tenureMonths),
      frequency,
      originationFeeRate: Number(originationFeeRate),
      latePenaltyRate: Number(latePenaltyRate),
      gracePeriodDays: Number(gracePeriodDays),
      collateralList: collateralList.map((c, i) => ({
        ...c,
        id: `COL-${Date.now()}-${i}`,
      })),
      notes,
    });

    if (autoDisburse) {
      disburseLoan(newLoan.id);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col text-slate-100 overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">New Loan Application &amp; Underwriting</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Enter applicant credentials, loan terms, and collateral backing to evaluate live LTV &amp; interest schedule.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body - 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* Left Column: Form Fields (7 cols) */}
          <div className="lg:col-span-7 p-6 space-y-6 overflow-y-auto">
            {/* Section 1: Borrower Profile */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <User className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Borrower Credentials
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Full Legal Name *</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Sarah Jenkins"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Business / Company Name</label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Jenkins Logistics Corp"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="s.jenkins@example.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Tax ID / SSN / EIN</label>
                  <input
                    type="text"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    placeholder="EIN: 99-8877665"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Employment / Business Type</label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Business Owner">Business Owner</option>
                    <option value="Self-Employed">Self-Employed</option>
                    <option value="Employed">Employed / Salaried</option>
                    <option value="Contractor">Independent Contractor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Monthly Verifiable Income ($)</label>
                  <input
                    type="number"
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Credit Score (FICO)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={creditScore}
                      min="300"
                      max="850"
                      onChange={(e) => setCreditScore(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                    <span className="text-[11px] text-emerald-400 whitespace-nowrap font-medium">
                      {creditTier}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Loan Terms */}
            <div className="pt-4 border-t border-slate-800">
              <div className="flex items-center gap-2 mb-3">
                <Coins className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Loan Terms &amp; Interest Structure
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Principal Requested ($)</label>
                  <input
                    type="number"
                    step="1000"
                    value={requestedAmount}
                    onChange={(e) => setRequestedAmount(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Annual Interest Rate (%)</label>
                  <input
                    type="number"
                    step="0.25"
                    value={interestRateAnnual}
                    onChange={(e) => setInterestRateAnnual(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Interest Calculation Method</label>
                  <select
                    value={interestType}
                    onChange={(e) => setInterestType(e.target.value as InterestType)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="amortized_reducing">Amortized Reducing (Standard EMI)</option>
                    <option value="flat_rate">Flat Rate (Simple Total Interest)</option>
                    <option value="fixed_principal">Fixed Principal + Reducing Interest</option>
                    <option value="interest_only_balloon">Interest-Only + Balloon at Maturity</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Tenure (Months)</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Repayment Frequency</label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RepaymentFrequency)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="biweekly">Bi-Weekly</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Origination Fee (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={originationFeeRate}
                    onChange={(e) => setOriginationFeeRate(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Grace Period (Days)</label>
                  <input
                    type="number"
                    value={gracePeriodDays}
                    onChange={(e) => setGracePeriodDays(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Late Penalty Rate (% / yr)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={latePenaltyRate}
                    onChange={(e) => setLatePenaltyRate(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Collateral Assets */}
            <div className="pt-4 border-t border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                    Collateral Assets Pledged
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddCollateral(true)}
                  className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Collateral Asset</span>
                </button>
              </div>

              {/* Collateral List */}
              <div className="space-y-2">
                {collateralList.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-950 border border-slate-800/80 rounded-lg p-3 text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-slate-200 flex items-center gap-2">
                        <span>{item.title}</span>
                        <span className="text-slate-500 font-normal">
                          · {item.assetType.replace('_', ' ').toUpperCase()}
                        </span>
                      </div>
                      <p className="text-slate-400 text-[11px] mt-0.5">{item.description}</p>
                      <div className="flex items-center gap-3 text-slate-400 text-[11px] mt-1 font-mono">
                        <span>Ref: {item.titleReference}</span>
                        <span>·</span>
                        <span>Market: {formatCurrency(item.marketValue)}</span>
                        <span>·</span>
                        <span>Liquidation: {formatCurrency(item.liquidationValue)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCollateral(idx)}
                      className="p-1.5 text-slate-500 hover:text-rose-400 transition"
                      title="Remove asset"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                {collateralList.length === 0 && (
                  <div className="bg-amber-950/20 border border-amber-900/40 rounded-lg p-3 text-xs text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>
                      No collateral currently attached! Unsecured loans have strict credit requirements and higher default risk.
                    </span>
                  </div>
                )}
              </div>

              {/* Add Collateral Sub-form */}
              {showAddCollateral && (
                <div className="mt-3 p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-3">
                  <div className="font-medium text-slate-300 flex items-center justify-between">
                    <span>New Collateral Asset Details</span>
                    <button
                      type="button"
                      onClick={() => setShowAddCollateral(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Asset Type</label>
                      <select
                        value={newAssetType}
                        onChange={(e) => setNewAssetType(e.target.value as CollateralAssetType)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
                      >
                        <option value="real_estate">Real Estate / Property</option>
                        <option value="vehicle">Commercial Vehicle / Fleet</option>
                        <option value="equipment">Machinery &amp; Equipment</option>
                        <option value="securities">Securities / Stocks / Bonds</option>
                        <option value="inventory">Wholesale Bonded Inventory</option>
                        <option value="gold_metals">Gold / Precious Metals</option>
                        <option value="accounts_receivable">Accounts Receivable / Invoices</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Asset Title / Make</label>
                      <input
                        type="text"
                        placeholder="e.g. 2024 Peterbilt 579"
                        value={newAssetTitle}
                        onChange={(e) => setNewAssetTitle(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Appraised Market Value ($)</label>
                      <input
                        type="number"
                        value={newAssetMarket}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setNewAssetMarket(val);
                          setNewAssetLiquidation(Math.round(val * 0.75));
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Forced Liquidation Value ($)</label>
                      <input
                        type="number"
                        value={newAssetLiquidation}
                        onChange={(e) => setNewAssetLiquidation(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-slate-400 mb-1">Title Registry / Deed / Serial Ref</label>
                      <input
                        type="text"
                        placeholder="e.g. VIN: 1FTFW1ED4MFA12345 or Deed #883910"
                        value={newAssetTitleRef}
                        onChange={(e) => setNewAssetTitleRef(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-slate-400 mb-1">Description / Location</label>
                      <input
                        type="text"
                        placeholder="Condition, lien verification notes, storage address"
                        value={newAssetDesc}
                        onChange={(e) => setNewAssetDesc(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCollateral}
                    className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium transition text-xs"
                  >
                    Confirm &amp; Add Collateral
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Underwriting Assessment & Schedule Preview (5 cols) */}
          <div className="lg:col-span-5 p-6 bg-slate-950 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Calculator className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                    Live Underwriting Summary
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Calculated based on {tenureMonths} months tenure at {interestRateAnnual}% APR.
                </p>
              </div>

              {/* Payment Summary Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="text-xs text-slate-400">Periodic Payment Due:</span>
                  <span className="text-lg font-bold text-emerald-400 font-mono">
                    {formatCurrency(periodicPayment)}
                    <span className="text-xs text-slate-500 font-normal"> /{frequency}</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Total Interest:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(totalInterest)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Total Repayment:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(requestedAmount + totalInterest)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Upfront Origination Fee:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(originationFeeAmount)} ({originationFeeRate}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Net Disbursed Cash:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(requestedAmount - originationFeeAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Collateral & LTV Analysis */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Loan-To-Value (LTV) Ratio</span>
                  <span
                    className={`text-xs font-bold font-mono ${
                      collateralMetrics.ltvRatio <= 65
                        ? 'text-emerald-400'
                        : collateralMetrics.ltvRatio <= 80
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {collateralMetrics.ltvRatio > 500 ? 'Uncollateralized' : `${collateralMetrics.ltvRatio}%`}
                  </span>
                </div>

                {/* Progress bar gauge */}
                <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      collateralMetrics.ltvRatio <= 65
                        ? 'bg-emerald-500'
                        : collateralMetrics.ltvRatio <= 80
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, collateralMetrics.ltvRatio)}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-800/80">
                  <div>
                    <span className="text-slate-400 block">Total Collateral Market:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(collateralMetrics.totalMarketValue)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Forced Liquidation Value:</span>
                    <span className="font-semibold text-slate-200 font-mono">
                      {formatCurrency(collateralMetrics.totalLiquidationValue)}
                    </span>
                  </div>
                </div>

                {/* Risk Score */}
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Risk Assessment:</span>
                  <span
                    className={`font-semibold ${
                      riskAssessment.riskRating === 'Low'
                        ? 'text-emerald-400'
                        : riskAssessment.riskRating === 'Moderate'
                        ? 'text-cyan-400'
                        : riskAssessment.riskRating === 'Elevated'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {riskAssessment.riskRating} Risk ({riskAssessment.score}/100)
                  </span>
                </div>

                {riskAssessment.recommendations.length > 0 && (
                  <div className="text-[11px] text-amber-400/90 bg-amber-950/20 p-2 rounded border border-amber-900/30">
                    {riskAssessment.recommendations[0]}
                  </div>
                )}
              </div>

              {/* Schedule Snapshot */}
              <div>
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                  First 3 Installments Preview
                </span>
                <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden text-[11px]">
                  <table className="w-full text-left">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 font-medium">
                      <tr>
                        <th className="py-1.5 px-3">#</th>
                        <th className="py-1.5 px-3">Due Date</th>
                        <th className="py-1.5 px-3">Principal</th>
                        <th className="py-1.5 px-3">Interest</th>
                        <th className="py-1.5 px-3 text-right">Total Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {previewSchedule.slice(0, 3).map((item) => (
                        <tr key={item.installmentNumber} className="text-slate-300">
                          <td className="py-1.5 px-3">{item.installmentNumber}</td>
                          <td className="py-1.5 px-3">{item.dueDate}</td>
                          <td className="py-1.5 px-3">{formatCurrency(item.principalDue)}</td>
                          <td className="py-1.5 px-3 text-emerald-400">{formatCurrency(item.interestDue)}</td>
                          <td className="py-1.5 px-3 text-right font-medium text-white">
                            {formatCurrency(item.totalDue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium text-xs shadow-sm transition active:scale-[0.99] flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Submit Application for Review</span>
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg font-medium text-xs transition border border-slate-700 active:scale-[0.99]"
              >
                Approve &amp; Disburse Immediately
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
