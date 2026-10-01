import React, { useState, useMemo } from 'react';
import { InterestType, RepaymentFrequency } from '../../types';
import { generateSchedule, formatCurrency } from '../../utils/loanCalculations';
import {
  Calculator,
  Shield,
  ArrowRight,
  TrendingDown,
  Layers,
  Coins,
  CheckCircle2,
} from 'lucide-react';

interface LoanCalculatorToolProps {
  onApplyQuote: (principal: number, rate: number, tenure: number) => void;
}

export const LoanCalculatorTool: React.FC<LoanCalculatorToolProps> = ({ onApplyQuote }) => {
  const [principal, setPrincipal] = useState<number>(60000);
  const [annualRate, setAnnualRate] = useState<number>(14.5);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [frequency, setFrequency] = useState<RepaymentFrequency>('monthly');
  const [interestType, setInterestType] = useState<InterestType>('amortized_reducing');
  const [collateralValue, setCollateralValue] = useState<number>(90000);

  // Amortized schedule
  const currentSchedule = useMemo(() => {
    return generateSchedule(principal, annualRate, tenureMonths, interestType, frequency);
  }, [principal, annualRate, tenureMonths, interestType, frequency]);

  // Comparison schedules across 3 methods
  const amortizedSched = useMemo(() => {
    return generateSchedule(principal, annualRate, tenureMonths, 'amortized_reducing', frequency);
  }, [principal, annualRate, tenureMonths, frequency]);

  const flatSched = useMemo(() => {
    return generateSchedule(principal, annualRate, tenureMonths, 'flat_rate', frequency);
  }, [principal, annualRate, tenureMonths, frequency]);

  const balloonSched = useMemo(() => {
    return generateSchedule(principal, annualRate, tenureMonths, 'interest_only_balloon', frequency);
  }, [principal, annualRate, tenureMonths, frequency]);

  const currentTotalInterest = currentSchedule.reduce((a, b) => a + b.interestDue, 0);
  const currentPeriodicPay = currentSchedule[0]?.totalDue || 0;
  const currentTotalRepay = principal + currentTotalInterest;

  // LTV calculation
  const ltv = collateralValue > 0 ? (principal / collateralValue) * 100 : 0;
  const requiredCollateralFor70Ltv = Math.round(principal / 0.7);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Loan Pricing &amp; Collateral Calculator</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Model loan interest structures, calculate repayment schedules, check collateral LTV buffers, and convert quotes to applications.
          </p>
        </div>
        <button
          onClick={() => onApplyQuote(principal, annualRate, tenureMonths)}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <span>Create Application from Quote</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Main Grid: Controls (5 cols) + Comparison & Schedule (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Calculator className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Loan &amp; Collateral Parameters
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            {/* Principal */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-400">Principal Loan Amount ($)</span>
                <span className="font-mono font-bold text-white text-sm">
                  {formatCurrency(principal)}
                </span>
              </div>
              <input
                type="range"
                min="5000"
                max="500000"
                step="2500"
                value={principal}
                onChange={(e) => setPrincipal(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                <span>$5,000</span>
                <span>$250,000</span>
                <span>$500,000</span>
              </div>
            </div>

            {/* Interest Rate */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-400">Annual Interest Rate (APR %)</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  {annualRate}%
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="36"
                step="0.25"
                value={annualRate}
                onChange={(e) => setAnnualRate(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                <span>5% (Prime)</span>
                <span>18%</span>
                <span>36% (Microcredit)</span>
              </div>
            </div>

            {/* Tenure */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-400">Tenure Duration (Months)</span>
                <span className="font-mono font-bold text-white text-sm">
                  {tenureMonths} Months
                </span>
              </div>
              <input
                type="range"
                min="3"
                max="60"
                step="1"
                value={tenureMonths}
                onChange={(e) => setTenureMonths(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                <span>3m</span>
                <span>12m</span>
                <span>24m</span>
                <span>36m</span>
                <span>60m</span>
              </div>
            </div>

            {/* Structure & Frequency */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-slate-400 mb-1">Interest Method</label>
                <select
                  value={interestType}
                  onChange={(e) => setInterestType(e.target.value as InterestType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="amortized_reducing">Amortized Reducing (EMI)</option>
                  <option value="flat_rate">Flat Simple Rate</option>
                  <option value="fixed_principal">Fixed Principal + Interest</option>
                  <option value="interest_only_balloon">Interest-Only Balloon</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Repayment Frequency</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RepaymentFrequency)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="monthly">Monthly</option>
                  <option value="biweekly">Bi-Weekly</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
            </div>

            {/* Collateral Input */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex justify-between text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  Estimated Collateral Value ($)
                </span>
                <span className="font-mono font-bold text-white">
                  {formatCurrency(collateralValue)}
                </span>
              </div>
              <input
                type="number"
                step="5000"
                value={collateralValue}
                onChange={(e) => setCollateralValue(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 font-mono text-sm"
              />

              {/* LTV Meter */}
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Loan-To-Value (LTV):</span>
                  <span className={`font-mono font-bold ${ltv <= 65 ? 'text-emerald-400' : ltv <= 80 ? 'text-amber-400' : 'text-rose-400'}`}>
                    {Math.round(ltv)}%
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full ${ltv <= 65 ? 'bg-emerald-500' : ltv <= 80 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.min(100, ltv)}%` }}
                  />
                </div>
                <span className="text-[11px] text-slate-500 block">
                  Required collateral for 70% safe LTV: {formatCurrency(requiredCollateralFor70Ltv)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Results & Side-by-Side Comparison (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Main Result Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
              Estimated Repayment Terms
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-slate-400 text-xs block">Periodic Installment:</span>
                <span className="text-xl font-bold text-emerald-400 font-mono mt-1 block">
                  {formatCurrency(currentPeriodicPay)}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">per {frequency}</span>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-slate-400 text-xs block">Total Lifetime Interest:</span>
                <span className="text-xl font-bold text-white font-mono mt-1 block">
                  {formatCurrency(currentTotalInterest)}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">Profit to Lender</span>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-slate-400 text-xs block">Total Repayment:</span>
                <span className="text-xl font-bold text-slate-200 font-mono mt-1 block">
                  {formatCurrency(currentTotalRepay)}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">Principal + Interest</span>
              </div>
            </div>
          </div>

          {/* Side-by-Side Interest Comparison */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Interest Calculation Comparison (Same Principal &amp; Rate)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {/* Amortized */}
              <div className={`p-3 rounded-lg border ${interestType === 'amortized_reducing' ? 'bg-emerald-950/20 border-emerald-800' : 'bg-slate-950 border-slate-800'}`}>
                <div className="font-semibold text-slate-200">Amortized Reducing (EMI)</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Monthly: {formatCurrency(amortizedSched[0]?.totalDue || 0)}
                </div>
                <div className="text-xs font-mono font-bold text-emerald-400 mt-2">
                  Total Int: {formatCurrency(amortizedSched.reduce((a, b) => a + b.interestDue, 0))}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Interest charged only on remaining unpaid balance.</div>
              </div>

              {/* Flat Rate */}
              <div className={`p-3 rounded-lg border ${interestType === 'flat_rate' ? 'bg-emerald-950/20 border-emerald-800' : 'bg-slate-950 border-slate-800'}`}>
                <div className="font-semibold text-slate-200">Flat Simple Rate</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Monthly: {formatCurrency(flatSched[0]?.totalDue || 0)}
                </div>
                <div className="text-xs font-mono font-bold text-amber-400 mt-2">
                  Total Int: {formatCurrency(flatSched.reduce((a, b) => a + b.interestDue, 0))}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Interest calculated on whole initial principal across full tenure.</div>
              </div>

              {/* Balloon */}
              <div className={`p-3 rounded-lg border ${interestType === 'interest_only_balloon' ? 'bg-emerald-950/20 border-emerald-800' : 'bg-slate-950 border-slate-800'}`}>
                <div className="font-semibold text-slate-200">Interest-Only Balloon</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Monthly: {formatCurrency(balloonSched[0]?.totalDue || 0)}
                </div>
                <div className="text-xs font-mono font-bold text-cyan-400 mt-2">
                  Total Int: {formatCurrency(balloonSched.reduce((a, b) => a + b.interestDue, 0))}
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Low monthly service payment; full principal due at maturity.</div>
              </div>
            </div>
          </div>

          {/* Quick Schedule Preview (First 5 Months) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
              Sample Schedule (First 5 Installments)
            </span>
            <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-950">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800 font-sans">
                  <tr>
                    <th className="py-1.5 px-3">#</th>
                    <th className="py-1.5 px-3">Principal</th>
                    <th className="py-1.5 px-3">Interest</th>
                    <th className="py-1.5 px-3">Total Due</th>
                    <th className="py-1.5 px-3 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {currentSchedule.slice(0, 5).map((s) => (
                    <tr key={s.installmentNumber}>
                      <td className="py-1.5 px-3">{s.installmentNumber}</td>
                      <td className="py-1.5 px-3">{formatCurrency(s.principalDue)}</td>
                      <td className="py-1.5 px-3 text-emerald-400">{formatCurrency(s.interestDue)}</td>
                      <td className="py-1.5 px-3 text-white font-medium">{formatCurrency(s.totalDue)}</td>
                      <td className="py-1.5 px-3 text-right text-slate-400">{formatCurrency(s.balanceRemaining)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
