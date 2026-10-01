import React, { useState, useMemo } from 'react';
import { useLending } from '../../context/LendingContext';
import { formatCurrency } from '../../utils/loanCalculations';
import {
  TrendingUp,
  DollarSign,
  PieChart,
  Percent,
  Sliders,
  Sparkles,
  ShieldCheck,
  CheckCircle,
  HelpCircle,
  ArrowRight,
} from 'lucide-react';

export const ProfitEngineView: React.FC = () => {
  const {
    profitMetrics,
    config,
    updateConfig,
    loans,
    simulatedDate,
  } = useLending();

  // Profit Optimizer Simulation Sliders
  const [simCapitalPool, setSimCapitalPool] = useState<number>(config.initialCapitalPool || 500000);
  const [simAvgRate, setSimAvgRate] = useState<number>(15.5);
  const [simOrigFeeRate, setSimOrigFeeRate] = useState<number>(2.5);
  const [simCostOfFunds, setSimCostOfFunds] = useState<number>(config.costOfFundsAnnualRate || 4.5);
  const [simDefaultLossRate, setSimDefaultLossRate] = useState<number>(config.defaultRiskReserveRate || 1.5);
  const [simDeploymentRate, setSimDeploymentRate] = useState<number>(85); // % of capital pool active

  // Simulated Projections
  const simResults = useMemo(() => {
    const deployedPrincipal = (simCapitalPool * simDeploymentRate) / 100;
    const annualInterestRevenue = deployedPrincipal * (simAvgRate / 100);
    // Assuming 12-month average loan turnover
    const annualOriginationFees = deployedPrincipal * (simOrigFeeRate / 100);
    const totalGrossRevenue = annualInterestRevenue + annualOriginationFees;

    const annualCostOfFunds = deployedPrincipal * (simCostOfFunds / 100);
    const annualDefaultProvision = deployedPrincipal * (simDefaultLossRate / 100);
    const annualOperatingCost = config.monthlyOperatingOverhead * 12;
    const totalCosts = annualCostOfFunds + annualDefaultProvision + annualOperatingCost;

    const netAnnualProfit = totalGrossRevenue - totalCosts;
    const netMonthlyProfit = netAnnualProfit / 12;
    const netInterestMargin = deployedPrincipal > 0 ? ((annualInterestRevenue - annualCostOfFunds) / deployedPrincipal) * 100 : 0;
    const returnOnEquity = simCapitalPool > 0 ? (netAnnualProfit / simCapitalPool) * 100 : 0;

    return {
      deployedPrincipal: Math.round(deployedPrincipal),
      annualInterestRevenue: Math.round(annualInterestRevenue),
      annualOriginationFees: Math.round(annualOriginationFees),
      totalGrossRevenue: Math.round(totalGrossRevenue),
      annualCostOfFunds: Math.round(annualCostOfFunds),
      annualDefaultProvision: Math.round(annualDefaultProvision),
      annualOperatingCost: Math.round(annualOperatingCost),
      totalCosts: Math.round(totalCosts),
      netAnnualProfit: Math.round(netAnnualProfit),
      netMonthlyProfit: Math.round(netMonthlyProfit),
      netInterestMargin: Math.round(netInterestMargin * 10) / 10,
      returnOnEquity: Math.round(returnOnEquity * 10) / 10,
    };
  }, [simCapitalPool, simAvgRate, simOrigFeeRate, simCostOfFunds, simDefaultLossRate, simDeploymentRate, config.monthlyOperatingOverhead]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Profit Engine &amp; Margin Optimization</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Realized P&amp;L performance, Net Interest Margin (NIM), fee incomes, and forward profit simulation.
          </p>
        </div>
      </div>

      {/* Top Realized KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Net Realized Profit</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-2">
            {formatCurrency(profitMetrics.netProfit)}
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            After cost of funds &amp; operating expenses
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Net Interest Margin (NIM)</span>
            <Percent className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-400 font-mono mt-2">
            {profitMetrics.netInterestMargin}%
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Interest Spread vs. Capital Cost
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Portfolio Gross Yield</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono mt-2">
            {profitMetrics.portfolioYieldAnnualized}%
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Annualized gross return on active loans
          </span>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Return on Equity (ROE)</span>
            <PieChart className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-indigo-300 font-mono mt-2">
            {profitMetrics.returnOnEquity}%
          </div>
          <span className="text-xs text-slate-500 block mt-1">
            Net return on treasury equity pool
          </span>
        </div>
      </div>

      {/* Main Grid: Comprehensive P&L Statement (6 cols) + Interactive Profit Optimizer (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Comprehensive Profit & Loss Statement */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Portfolio Profit &amp; Loss Statement (P&amp;L)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Comprehensive breakdown of lending revenues, capital financing costs, and net margin.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* Revenue Section */}
            <div className="space-y-2">
              <span className="font-semibold text-emerald-400 uppercase tracking-wider text-[11px] block">
                1. Gross Lending Revenues
              </span>
              <div className="bg-slate-950 rounded-lg p-3 border border-slate-800/80 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-300">Collected Loan Interest</span>
                  <span className="font-mono text-slate-100 font-medium">
                    {formatCurrency(profitMetrics.grossInterestEarned)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Upfront Origination &amp; Processing Fees</span>
                  <span className="font-mono text-slate-100 font-medium">
                    {formatCurrency(profitMetrics.originationFeesEarned)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Late Payment Penalty Incomes</span>
                  <span className="font-mono text-slate-100 font-medium">
                    {formatCurrency(profitMetrics.latePenaltiesEarned)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-800 flex justify-between font-semibold">
                  <span className="text-white">Total Gross Revenue</span>
                  <span className="font-mono text-emerald-400 text-sm">
                    {formatCurrency(profitMetrics.totalGrossRevenue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Expenses & Costs Section */}
            <div className="space-y-2">
              <span className="font-semibold text-rose-400 uppercase tracking-wider text-[11px] block">
                2. Financing &amp; Operating Cost Base
              </span>
              <div className="bg-slate-950 rounded-lg p-3 border border-slate-800/80 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-300">Cost of Lending Capital ({config.costOfFundsAnnualRate}% p.a.)</span>
                  <span className="font-mono text-rose-300 font-medium">
                    -{formatCurrency(profitMetrics.costOfCapital)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Underwriting &amp; Operating Overhead</span>
                  <span className="font-mono text-rose-300 font-medium">
                    -{formatCurrency(profitMetrics.operatingExpenses)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Default Reserve Provision ({config.defaultRiskReserveRate}%)</span>
                  <span className="font-mono text-rose-300 font-medium">
                    -{formatCurrency(profitMetrics.creditLossProvision)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-800 flex justify-between font-semibold">
                  <span className="text-white">Total Deductions</span>
                  <span className="font-mono text-rose-400 text-sm">
                    -{formatCurrency(profitMetrics.totalCosts)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Net Line */}
            <div className="bg-emerald-950/20 border border-emerald-800/60 rounded-lg p-4 flex items-center justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-emerald-400 font-bold block">
                  Net Operating Profit
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  NIM: {profitMetrics.netInterestMargin}% · Realized Yield: {profitMetrics.portfolioYieldAnnualized}%
                </span>
              </div>
              <div className="text-2xl font-bold text-emerald-400 font-mono">
                {formatCurrency(profitMetrics.netProfit)}
              </div>
            </div>
          </div>
        </div>

        {/* Right: "Make Profits" Strategic Optimizer & Simulation Engine */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Profit Maximizer &amp; Rate Optimizer
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Adjust interest rates, collateral requirements, and capital deployment to project annualized net profits.
            </p>
          </div>

          {/* Interactive Sliders */}
          <div className="space-y-3.5 text-xs">
            {/* Slider 1: Capital Pool */}
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Lending Capital Pool:</span>
                <span className="font-mono font-bold text-white">{formatCurrency(simCapitalPool)}</span>
              </div>
              <input
                type="range"
                min="100000"
                max="3000000"
                step="50000"
                value={simCapitalPool}
                onChange={(e) => setSimCapitalPool(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Slider 2: Average Lending Rate */}
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Average Lending Rate (APR %):</span>
                <span className="font-mono font-bold text-emerald-400">{simAvgRate}%</span>
              </div>
              <input
                type="range"
                min="8"
                max="28"
                step="0.5"
                value={simAvgRate}
                onChange={(e) => setSimAvgRate(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Slider 3: Upfront Origination Fee */}
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Origination Fee (% of Loan):</span>
                <span className="font-mono font-bold text-white">{simOrigFeeRate}%</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="5.0"
                step="0.25"
                value={simOrigFeeRate}
                onChange={(e) => setSimOrigFeeRate(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Slider 4: Capital Utilization Rate */}
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Capital Deployment Ratio (% active):</span>
                <span className="font-mono font-bold text-cyan-400">{simDeploymentRate}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="95"
                step="5"
                value={simDeploymentRate}
                onChange={(e) => setSimDeploymentRate(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Simulated Outcomes Box */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold block">
              Projected Annualized Profitability
            </span>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Annual Net Profit:</span>
                <span className="text-lg font-bold text-emerald-400 font-mono">
                  {formatCurrency(simResults.netAnnualProfit)}
                </span>
              </div>
              <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Monthly Net Profit:</span>
                <span className="text-lg font-bold text-white font-mono">
                  {formatCurrency(simResults.netMonthlyProfit)}/mo
                </span>
              </div>
              <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Projected NIM Spread:</span>
                <span className="text-base font-bold text-cyan-400 font-mono">
                  {simResults.netInterestMargin}%
                </span>
              </div>
              <div className="bg-slate-900 p-2.5 rounded border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Projected ROE Yield:</span>
                <span className="text-base font-bold text-indigo-300 font-mono">
                  {simResults.returnOnEquity}%
                </span>
              </div>
            </div>

            {/* Strategic Advice */}
            <div className="bg-emerald-950/20 border border-emerald-900/30 p-2.5 rounded text-[11px] text-emerald-300/90 leading-relaxed">
              <strong>Profit Optimization Tip:</strong> By requiring secured collateral (LTV &le; 70%), you can eliminate high risk loss provisions while maintaining an attractive {simAvgRate}% APR, safely generating {formatCurrency(simResults.netAnnualProfit)} in annual profit.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
