import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  LoanApplication,
  CashflowTransaction,
  LendingConfig,
  CollateralItem,
  ProfitMetrics,
  LoanStatus,
  Borrower,
  InterestType,
  RepaymentFrequency,
} from '../types';
import {
  initialLoans,
  initialCashflows,
  initialLendingConfig,
} from '../data/mockLoans';
import {
  generateSchedule,
  calculateCollateralMetrics,
  calculateRiskRating,
  refreshLoanDues,
  applyLoanPayment,
  calculatePortfolioProfits,
  formatDateIso,
} from '../utils/loanCalculations';

interface LendingContextType {
  loans: LoanApplication[];
  cashflows: CashflowTransaction[];
  config: LendingConfig;
  simulatedDate: string;
  profitMetrics: ProfitMetrics;
  treasuryAvailableCash: number;
  totalPledgedCollateral: number;
  portfolioWeightedLtv: number;
  selectedLoan: LoanApplication | null;
  setSelectedLoanId: (id: string | null) => void;
  setSimulatedDate: (date: string) => void;

  // Actions
  createLoanApplication: (data: {
    borrower: Borrower;
    purpose: string;
    requestedAmount: number;
    interestRateAnnual: number;
    interestType: InterestType;
    tenureMonths: number;
    frequency: RepaymentFrequency;
    originationFeeRate: number;
    latePenaltyRate: number;
    gracePeriodDays: number;
    collateralList: CollateralItem[];
    notes?: string;
  }) => LoanApplication;

  updateLoanStatus: (loanId: string, status: LoanStatus) => void;
  disburseLoan: (loanId: string) => void;
  recordPayment: (
    loanId: string,
    amount: number,
    paymentMethod: 'Bank Transfer' | 'Wire / ACH' | 'Debit Card' | 'Cheque' | 'Cash',
    reference: string,
    notes?: string
  ) => { allocatedPrincipal: number; allocatedInterest: number; allocatedLateFee: number };

  addCollateralToLoan: (loanId: string, item: Omit<CollateralItem, 'id' | 'loanId'>) => void;
  updateCollateralItem: (collateralId: string, updates: Partial<CollateralItem>) => void;
  addCashflowEntry: (entry: Omit<CashflowTransaction, 'id'>) => void;
  updateConfig: (updates: Partial<LendingConfig>) => void;
  resetDemoData: () => void;
}

const STORAGE_KEYS = {
  LOANS: 'credence_loans_v1',
  CASHFLOWS: 'credence_cashflows_v1',
  CONFIG: 'credence_config_v1',
  SIM_DATE: 'credence_sim_date_v1',
};

const LendingContext = createContext<LendingContextType | undefined>(undefined);

export const LendingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loans, setLoans] = useState<LoanApplication[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.LOANS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved loans', e);
      }
    }
    return initialLoans;
  });

  const [cashflows, setCashflows] = useState<CashflowTransaction[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CASHFLOWS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved cashflows', e);
      }
    }
    return initialCashflows;
  });

  const [config, setConfig] = useState<LendingConfig>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CONFIG);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved config', e);
      }
    }
    return initialLendingConfig;
  });

  const [simulatedDate, setSimulatedDateState] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEYS.SIM_DATE) || '2026-10-01';
  });

  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.LOANS, JSON.stringify(loans));
  }, [loans]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CASHFLOWS, JSON.stringify(cashflows));
  }, [cashflows]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SIM_DATE, simulatedDate);
  }, [simulatedDate]);

  // Handle Simulated Date change: recalculate dues on active loans
  const setSimulatedDate = (newDate: string) => {
    setSimulatedDateState(newDate);
    setLoans((prev) => prev.map((l) => refreshLoanDues(l, newDate)));
  };

  // Derived Metrics
  const profitMetrics = useMemo(() => {
    return calculatePortfolioProfits(loans, cashflows, config);
  }, [loans, cashflows, config]);

  // Available Cash in Treasury = Inflows - Outflows
  const treasuryAvailableCash = useMemo(() => {
    const totalInflows = cashflows
      .filter((c) => c.type === 'inflow')
      .reduce((sum, c) => sum + c.amount, 0);
    const totalOutflows = cashflows
      .filter((c) => c.type === 'outflow')
      .reduce((sum, c) => sum + c.amount, 0);
    return Math.round((totalInflows - totalOutflows) * 100) / 100;
  }, [cashflows]);

  // Collateral Summary
  const { totalPledgedCollateral, portfolioWeightedLtv } = useMemo(() => {
    let totalCollateral = 0;
    let totalActivePrincipal = 0;

    loans.forEach((loan) => {
      const activeOrPledged = loan.status === 'active' || loan.status === 'approved' || loan.status === 'pending_approval';
      if (activeOrPledged) {
        totalCollateral += loan.totalCollateralMarketValue;
        if (loan.status === 'active') {
          totalActivePrincipal += loan.remainingBalance;
        }
      }
    });

    const weightedLtv = totalCollateral > 0 ? (totalActivePrincipal / totalCollateral) * 100 : 0;
    return {
      totalPledgedCollateral: Math.round(totalCollateral * 100) / 100,
      portfolioWeightedLtv: Math.round(weightedLtv * 10) / 10,
    };
  }, [loans]);

  const selectedLoan = useMemo(() => {
    return loans.find((l) => l.id === selectedLoanId) || null;
  }, [loans, selectedLoanId]);

  // Create Application
  const createLoanApplication = (data: {
    borrower: Borrower;
    purpose: string;
    requestedAmount: number;
    interestRateAnnual: number;
    interestType: InterestType;
    tenureMonths: number;
    frequency: RepaymentFrequency;
    originationFeeRate: number;
    latePenaltyRate: number;
    gracePeriodDays: number;
    collateralList: CollateralItem[];
    notes?: string;
  }): LoanApplication => {
    const newId = `LN-2026-${String(loans.length + 85).padStart(3, '0')}`;
    const appNum = `APP-2026-${String(loans.length + 85).padStart(3, '0')}`;
    const startDate = simulatedDate;

    // Attach loanId to collateral items
    const linkedCollateral = data.collateralList.map((c, i) => ({
      ...c,
      id: c.id || `COL-${Date.now()}-${i + 1}`,
      loanId: newId,
    }));

    const collateralMetrics = calculateCollateralMetrics(data.requestedAmount, linkedCollateral);
    const risk = calculateRiskRating(data.borrower, collateralMetrics.ltvRatio, data.requestedAmount);

    const schedule = generateSchedule(
      data.requestedAmount,
      data.interestRateAnnual,
      data.tenureMonths,
      data.interestType,
      data.frequency,
      startDate
    );

    const maturityDate = schedule.length > 0 ? schedule[schedule.length - 1].dueDate : startDate;
    const originationFeeAmount =
      Math.round(((data.requestedAmount * data.originationFeeRate) / 100) * 100) / 100;

    const totalInterestProjected =
      Math.round(schedule.reduce((acc, s) => acc + s.interestDue, 0) * 100) / 100;
    const totalRepaymentProjected =
      Math.round(schedule.reduce((acc, s) => acc + s.totalDue, 0) * 100) / 100;

    const newLoan: LoanApplication = {
      id: newId,
      applicationNumber: appNum,
      borrower: data.borrower,
      purpose: data.purpose,
      requestedAmount: data.requestedAmount,
      approvedAmount: data.requestedAmount,
      interestRateAnnual: data.interestRateAnnual,
      interestType: data.interestType,
      tenureMonths: data.tenureMonths,
      frequency: data.frequency,
      originationFeeRate: data.originationFeeRate,
      originationFeeAmount,
      latePenaltyRate: data.latePenaltyRate,
      gracePeriodDays: data.gracePeriodDays,
      status: 'pending_approval',
      applicationDate: simulatedDate,
      maturityDate,
      collateralList: linkedCollateral,
      totalCollateralMarketValue: collateralMetrics.totalMarketValue,
      totalCollateralLiquidationValue: collateralMetrics.totalLiquidationValue,
      ltvRatio: collateralMetrics.ltvRatio,
      liquidationLtvRatio: collateralMetrics.liquidationLtvRatio,
      riskRating: risk.riskRating,
      riskScore: risk.score,
      schedule,
      totalPrincipalPaid: 0,
      totalInterestPaid: 0,
      totalLateFeesPaid: 0,
      remainingBalance: data.requestedAmount,
      totalInterestProjected,
      totalRepaymentProjected,
      currentPrincipalDue: 0,
      currentInterestDue: 0,
      currentPenaltyDue: 0,
      totalCurrentDue: 0,
      nextPaymentDueDate: schedule[0]?.dueDate || maturityDate,
      nextPaymentDueAmount: schedule[0]?.totalDue || 0,
      daysPastDue: 0,
      notes: data.notes || '',
    };

    const finalLoan = refreshLoanDues(newLoan, simulatedDate);
    setLoans((prev) => [finalLoan, ...prev]);
    return finalLoan;
  };

  // Update Status
  const updateLoanStatus = (loanId: string, status: LoanStatus) => {
    setLoans((prev) =>
      prev.map((l) => {
        if (l.id !== loanId) return l;
        const updates: Partial<LoanApplication> = { status };
        if (status === 'approved') {
          updates.approvalDate = simulatedDate;
        }
        return { ...l, ...updates };
      })
    );
  };

  // Disburse Loan (transitions approved -> active, generates cashflows)
  const disburseLoan = (loanId: string) => {
    const loan = loans.find((l) => l.id === loanId);
    if (!loan) return;

    // Outflow: disbursement amount
    const disbTx: CashflowTransaction = {
      id: `CF-${Date.now()}-DISB`,
      date: simulatedDate,
      type: 'outflow',
      category: 'loan_disbursement',
      amount: loan.approvedAmount,
      loanId: loan.id,
      borrowerName: loan.borrower.fullName,
      description: `Disbursement for ${loan.id} (${loan.borrower.fullName})`,
      reference: `DISB-${loan.applicationNumber}`,
    };

    // Inflow: upfront origination fee retained
    const feeTx: CashflowTransaction = {
      id: `CF-${Date.now()}-FEE`,
      date: simulatedDate,
      type: 'inflow',
      category: 'origination_fee',
      amount: loan.originationFeeAmount,
      loanId: loan.id,
      borrowerName: loan.borrower.fullName,
      description: `Origination Fee (${loan.originationFeeRate}%) for ${loan.id}`,
      reference: `FEE-${loan.applicationNumber}`,
    };

    setCashflows((prev) => [disbTx, feeTx, ...prev]);

    setLoans((prev) =>
      prev.map((l) => {
        if (l.id !== loanId) return l;
        const updated: LoanApplication = {
          ...l,
          status: 'active',
          disbursementDate: simulatedDate,
          approvalDate: l.approvalDate || simulatedDate,
        };
        return refreshLoanDues(updated, simulatedDate);
      })
    );
  };

  // Record Payment
  const recordPayment = (
    loanId: string,
    amount: number,
    paymentMethod: 'Bank Transfer' | 'Wire / ACH' | 'Debit Card' | 'Cheque' | 'Cash',
    reference: string,
    notes?: string
  ) => {
    const loan = loans.find((l) => l.id === loanId);
    if (!loan) return { allocatedPrincipal: 0, allocatedInterest: 0, allocatedLateFee: 0 };

    const { updatedLoan, allocatedPrincipal, allocatedInterest, allocatedLateFee } = applyLoanPayment(
      loan,
      amount,
      simulatedDate
    );

    // Create cashflow entries for each portion
    const newTxs: CashflowTransaction[] = [];
    if (allocatedPrincipal > 0) {
      newTxs.push({
        id: `CF-${Date.now()}-PRN`,
        date: simulatedDate,
        type: 'inflow',
        category: 'principal_repayment',
        amount: allocatedPrincipal,
        loanId: loan.id,
        borrowerName: loan.borrower.fullName,
        description: `Principal Repayment for ${loan.id}`,
        reference: `${reference}-PRN`,
      });
    }

    if (allocatedInterest > 0) {
      newTxs.push({
        id: `CF-${Date.now()}-INT`,
        date: simulatedDate,
        type: 'inflow',
        category: 'interest_collected',
        amount: allocatedInterest,
        loanId: loan.id,
        borrowerName: loan.borrower.fullName,
        description: `Interest Collection for ${loan.id}`,
        reference: `${reference}-INT`,
      });
    }

    if (allocatedLateFee > 0) {
      newTxs.push({
        id: `CF-${Date.now()}-FEE`,
        date: simulatedDate,
        type: 'inflow',
        category: 'late_penalty',
        amount: allocatedLateFee,
        loanId: loan.id,
        borrowerName: loan.borrower.fullName,
        description: `Late Penalty Collection for ${loan.id}`,
        reference: `${reference}-PEN`,
      });
    }

    setCashflows((prev) => [...newTxs, ...prev]);

    setLoans((prev) =>
      prev.map((l) => (l.id === loanId ? updatedLoan : l))
    );

    return { allocatedPrincipal, allocatedInterest, allocatedLateFee };
  };

  // Add Collateral to existing loan
  const addCollateralToLoan = (loanId: string, item: Omit<CollateralItem, 'id' | 'loanId'>) => {
    setLoans((prev) =>
      prev.map((l) => {
        if (l.id !== loanId) return l;
        const newItem: CollateralItem = {
          ...item,
          id: `COL-${Date.now()}`,
          loanId: l.id,
        };
        const updatedList = [...l.collateralList, newItem];
        const metrics = calculateCollateralMetrics(l.approvedAmount || l.requestedAmount, updatedList);
        const risk = calculateRiskRating(l.borrower, metrics.ltvRatio, l.approvedAmount);

        return {
          ...l,
          collateralList: updatedList,
          totalCollateralMarketValue: metrics.totalMarketValue,
          totalCollateralLiquidationValue: metrics.totalLiquidationValue,
          ltvRatio: metrics.ltvRatio,
          liquidationLtvRatio: metrics.liquidationLtvRatio,
          riskRating: risk.riskRating,
          riskScore: risk.score,
        };
      })
    );
  };

  // Update Collateral Item
  const updateCollateralItem = (collateralId: string, updates: Partial<CollateralItem>) => {
    setLoans((prev) =>
      prev.map((l) => {
        const itemIdx = l.collateralList.findIndex((c) => c.id === collateralId);
        if (itemIdx === -1) return l;

        const updatedList = l.collateralList.map((c) => (c.id === collateralId ? { ...c, ...updates } : c));
        const metrics = calculateCollateralMetrics(l.approvedAmount || l.requestedAmount, updatedList);
        const risk = calculateRiskRating(l.borrower, metrics.ltvRatio, l.approvedAmount);

        return {
          ...l,
          collateralList: updatedList,
          totalCollateralMarketValue: metrics.totalMarketValue,
          totalCollateralLiquidationValue: metrics.totalLiquidationValue,
          ltvRatio: metrics.ltvRatio,
          liquidationLtvRatio: metrics.liquidationLtvRatio,
          riskRating: risk.riskRating,
          riskScore: risk.score,
        };
      })
    );
  };

  // Add Cashflow Entry
  const addCashflowEntry = (entry: Omit<CashflowTransaction, 'id'>) => {
    const newTx: CashflowTransaction = {
      ...entry,
      id: `CF-${Date.now()}`,
    };
    setCashflows((prev) => [newTx, ...prev]);
  };

  // Update Config
  const updateConfig = (updates: Partial<LendingConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  };

  // Reset Demo Data
  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEYS.LOANS);
    localStorage.removeItem(STORAGE_KEYS.CASHFLOWS);
    localStorage.removeItem(STORAGE_KEYS.CONFIG);
    localStorage.removeItem(STORAGE_KEYS.SIM_DATE);
    setLoans(initialLoans);
    setCashflows(initialCashflows);
    setConfig(initialLendingConfig);
    setSimulatedDateState('2026-10-01');
    setSelectedLoanId(null);
  };

  return (
    <LendingContext.Provider
      value={{
        loans,
        cashflows,
        config,
        simulatedDate,
        profitMetrics,
        treasuryAvailableCash,
        totalPledgedCollateral,
        portfolioWeightedLtv,
        selectedLoan,
        setSelectedLoanId,
        setSimulatedDate,
        createLoanApplication,
        updateLoanStatus,
        disburseLoan,
        recordPayment,
        addCollateralToLoan,
        updateCollateralItem,
        addCashflowEntry,
        updateConfig,
        resetDemoData,
      }}
    >
      {children}
    </LendingContext.Provider>
  );
};

export const useLending = () => {
  const context = useContext(LendingContext);
  if (!context) {
    throw new Error('useLending must be used within a LendingProvider');
  }
  return context;
};
