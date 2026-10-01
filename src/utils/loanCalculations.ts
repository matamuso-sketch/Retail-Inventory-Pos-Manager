import {
  LoanApplication,
  LoanScheduleItem,
  InterestType,
  RepaymentFrequency,
  Borrower,
  CollateralItem,
  ProfitMetrics,
  LendingConfig,
  CashflowTransaction,
} from '../types';

export function getPaymentsPerYear(frequency: RepaymentFrequency): number {
  switch (frequency) {
    case 'weekly':
      return 52;
    case 'biweekly':
      return 26;
    case 'monthly':
    default:
      return 12;
  }
}

export function getTotalInstallments(tenureMonths: number, frequency: RepaymentFrequency): number {
  const monthsInPeriod = frequency === 'weekly' ? 12 / 52 : frequency === 'biweekly' ? 12 / 26 : 1;
  return Math.round(tenureMonths / monthsInPeriod);
}

export function addPeriodToDate(baseDate: Date, index: number, frequency: RepaymentFrequency): Date {
  const d = new Date(baseDate.getTime());
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + index * 7);
  } else if (frequency === 'biweekly') {
    d.setDate(d.getDate() + index * 14);
  } else {
    // monthly
    d.setMonth(d.getMonth() + index);
  }
  return d;
}

export function formatDateIso(d: Date): string {
  return d.toISOString().split('T')[0];
}

/**
 * Generate full loan amortization schedule
 */
export function generateSchedule(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number,
  interestType: InterestType,
  frequency: RepaymentFrequency,
  startDateStr: string = new Date().toISOString().split('T')[0]
): LoanScheduleItem[] {
  const periods = getTotalInstallments(tenureMonths, frequency);
  const paymentsPerYear = getPaymentsPerYear(frequency);
  const periodicRate = annualInterestRate / 100 / paymentsPerYear;
  const startDate = new Date(startDateStr);

  const schedule: LoanScheduleItem[] = [];
  let remainingBalance = principal;

  if (periods <= 0 || principal <= 0) return [];

  if (interestType === 'amortized_reducing') {
    // Equal Monthly Installment (EMI) Formula
    const emi =
      periodicRate === 0
        ? principal / periods
        : (principal * periodicRate * Math.pow(1 + periodicRate, periods)) /
          (Math.pow(1 + periodicRate, periods) - 1);

    for (let i = 1; i <= periods; i++) {
      const interestDue = remainingBalance * periodicRate;
      let principalDue = emi - interestDue;

      // Adjust last installment rounding
      if (i === periods || principalDue > remainingBalance) {
        principalDue = remainingBalance;
      }

      const totalDue = principalDue + interestDue;
      remainingBalance = Math.max(0, remainingBalance - principalDue);

      const dueDate = formatDateIso(addPeriodToDate(startDate, i, frequency));

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: Math.round(principalDue * 100) / 100,
        interestDue: Math.round(interestDue * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        balanceRemaining: Math.round(remainingBalance * 100) / 100,
        status: 'upcoming',
        paidAmount: 0,
        latePenaltyAccrued: 0,
        daysOverdue: 0,
      });
    }
  } else if (interestType === 'flat_rate') {
    // Simple Interest across entire tenure
    const totalInterest = principal * (annualInterestRate / 100) * (tenureMonths / 12);
    const periodicPrincipal = principal / periods;
    const periodicInterest = totalInterest / periods;
    const periodicTotal = periodicPrincipal + periodicInterest;

    for (let i = 1; i <= periods; i++) {
      remainingBalance = Math.max(0, remainingBalance - periodicPrincipal);
      const dueDate = formatDateIso(addPeriodToDate(startDate, i, frequency));

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: Math.round(periodicPrincipal * 100) / 100,
        interestDue: Math.round(periodicInterest * 100) / 100,
        totalDue: Math.round(periodicTotal * 100) / 100,
        balanceRemaining: Math.round(remainingBalance * 100) / 100,
        status: 'upcoming',
        paidAmount: 0,
        latePenaltyAccrued: 0,
        daysOverdue: 0,
      });
    }
  } else if (interestType === 'fixed_principal') {
    // Equal principal installments, interest decreases as balance decreases
    const periodicPrincipal = principal / periods;

    for (let i = 1; i <= periods; i++) {
      const interestDue = remainingBalance * periodicRate;
      let principalDue = periodicPrincipal;
      if (i === periods || principalDue > remainingBalance) {
        principalDue = remainingBalance;
      }
      const totalDue = principalDue + interestDue;
      remainingBalance = Math.max(0, remainingBalance - principalDue);
      const dueDate = formatDateIso(addPeriodToDate(startDate, i, frequency));

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: Math.round(principalDue * 100) / 100,
        interestDue: Math.round(interestDue * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        balanceRemaining: Math.round(remainingBalance * 100) / 100,
        status: 'upcoming',
        paidAmount: 0,
        latePenaltyAccrued: 0,
        daysOverdue: 0,
      });
    }
  } else {
    // interest_only_balloon
    const periodicInterest = principal * periodicRate;

    for (let i = 1; i <= periods; i++) {
      const isLast = i === periods;
      const principalDue = isLast ? remainingBalance : 0;
      const totalDue = principalDue + periodicInterest;
      if (isLast) remainingBalance = 0;
      const dueDate = formatDateIso(addPeriodToDate(startDate, i, frequency));

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: Math.round(principalDue * 100) / 100,
        interestDue: Math.round(periodicInterest * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        balanceRemaining: Math.round(remainingBalance * 100) / 100,
        status: 'upcoming',
        paidAmount: 0,
        latePenaltyAccrued: 0,
        daysOverdue: 0,
      });
    }
  }

  return schedule;
}

/**
 * Calculate Collateral LTV metrics
 */
export function calculateCollateralMetrics(
  loanAmount: number,
  collateralItems: CollateralItem[]
): {
  totalMarketValue: number;
  totalLiquidationValue: number;
  ltvRatio: number;
  liquidationLtvRatio: number;
  coverageMultiplier: number;
} {
  const totalMarketValue = collateralItems.reduce((acc, c) => acc + (c.marketValue || 0), 0);
  const totalLiquidationValue = collateralItems.reduce(
    (acc, c) => acc + (c.liquidationValue || c.marketValue * 0.75),
    0
  );

  const ltvRatio = totalMarketValue > 0 ? (loanAmount / totalMarketValue) * 100 : 999;
  const liquidationLtvRatio =
    totalLiquidationValue > 0 ? (loanAmount / totalLiquidationValue) * 100 : 999;
  const coverageMultiplier = loanAmount > 0 ? totalMarketValue / loanAmount : 0;

  return {
    totalMarketValue: Math.round(totalMarketValue * 100) / 100,
    totalLiquidationValue: Math.round(totalLiquidationValue * 100) / 100,
    ltvRatio: Math.round(ltvRatio * 10) / 10,
    liquidationLtvRatio: Math.round(liquidationLtvRatio * 10) / 10,
    coverageMultiplier: Math.round(coverageMultiplier * 100) / 100,
  };
}

/**
 * Calculate Underwriting Risk Rating
 */
export function calculateRiskRating(
  borrower: Borrower,
  ltvRatio: number,
  loanAmount: number
): { riskRating: 'Low' | 'Moderate' | 'Elevated' | 'High'; score: number; recommendations: string[] } {
  let score = 100;
  const recommendations: string[] = [];

  // Credit Score Factor
  if (borrower.creditScore >= 750) {
    // Great
  } else if (borrower.creditScore >= 670) {
    score -= 10;
  } else if (borrower.creditScore >= 580) {
    score -= 25;
    recommendations.push('Borrower credit score is sub-prime; consider adding co-guarantor or higher rate.');
  } else {
    score -= 40;
    recommendations.push('High credit risk: strict collateral pledge required.');
  }

  // Debt to Income Ratio
  const totalMonthlyCommitment = borrower.existingDebtMonthly + loanAmount * 0.05; // estimated monthly payment
  const dti = borrower.monthlyIncome > 0 ? (totalMonthlyCommitment / borrower.monthlyIncome) * 100 : 100;

  if (dti > 50) {
    score -= 20;
    recommendations.push(`High Debt-to-Income (${Math.round(dti)}%). Income coverage is tight.`);
  } else if (dti > 40) {
    score -= 10;
  }

  // Collateral LTV Factor
  if (ltvRatio > 100) {
    score -= 35;
    recommendations.push('Under-collateralized: Loan exceeds market value of pledged assets.');
  } else if (ltvRatio > 80) {
    score -= 20;
    recommendations.push('LTV is high (>80%). Additional collateral buffer recommended.');
  } else if (ltvRatio <= 60) {
    score += 10; // well secured
  }

  score = Math.max(10, Math.min(100, score));

  let riskRating: 'Low' | 'Moderate' | 'Elevated' | 'High' = 'Moderate';
  if (score >= 80) riskRating = 'Low';
  else if (score >= 65) riskRating = 'Moderate';
  else if (score >= 50) riskRating = 'Elevated';
  else riskRating = 'High';

  return { riskRating, score, recommendations };
}

/**
 * Updates an active loan's schedule statuses, accrued penalties, and current due amounts against today's date
 */
export function refreshLoanDues(loan: LoanApplication, referenceDateStr?: string): LoanApplication {
  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date();
  refDate.setHours(23, 59, 59, 999);

  let currentPrincipalDue = 0;
  let currentInterestDue = 0;
  let currentPenaltyDue = 0;
  let nextDueDate = '';
  let nextDueAmount = 0;
  let daysPastDue = 0;

  const updatedSchedule = loan.schedule.map((item) => {
    const itemDue = new Date(item.dueDate);
    itemDue.setHours(23, 59, 59, 999);

    const diffTime = refDate.getTime() - itemDue.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    let status = item.status;
    let latePenalty = item.latePenaltyAccrued || 0;
    let daysOverdue = 0;

    if (item.status !== 'paid') {
      if (diffDays <= 0) {
        status = 'upcoming';
      } else if (diffDays <= loan.gracePeriodDays) {
        status = 'grace_period';
        daysOverdue = diffDays;
      } else {
        status = 'overdue';
        daysOverdue = diffDays;
        // Calculate penalty when overdue: daily late penalty rate
        const dailyPenaltyRate = (loan.latePenaltyRate / 100) / 365;
        const unpaidAmount = Math.max(0, item.totalDue - item.paidAmount);
        latePenalty = Math.round(unpaidAmount * dailyPenaltyRate * (diffDays - loan.gracePeriodDays) * 100) / 100;
        // minimum late fee threshold if past grace period
        if (latePenalty < 15 && diffDays > loan.gracePeriodDays) {
          latePenalty = 15;
        }
      }

      if (status === 'overdue' || status === 'grace_period' || diffDays === 0) {
        const remainingItemPrincipal = Math.max(0, item.principalDue - Math.min(item.paidAmount, item.principalDue));
        const remainingItemInterest = Math.max(0, item.interestDue - Math.max(0, item.paidAmount - item.principalDue));
        currentPrincipalDue += remainingItemPrincipal;
        currentInterestDue += remainingItemInterest;
        currentPenaltyDue += latePenalty;
        if (daysOverdue > daysPastDue) {
          daysPastDue = daysOverdue;
        }
      }

      // Next due date tracking
      if (!nextDueDate && (diffDays <= 0 || status === 'overdue' || status === 'grace_period')) {
        nextDueDate = item.dueDate;
        nextDueAmount = item.totalDue + latePenalty - item.paidAmount;
      }
    }

    return {
      ...item,
      status,
      daysOverdue: Math.max(0, daysOverdue),
      latePenaltyAccrued: latePenalty,
    };
  });

  const totalCurrentDue = Math.round((currentPrincipalDue + currentInterestDue + currentPenaltyDue) * 100) / 100;

  return {
    ...loan,
    schedule: updatedSchedule,
    currentPrincipalDue: Math.round(currentPrincipalDue * 100) / 100,
    currentInterestDue: Math.round(currentInterestDue * 100) / 100,
    currentPenaltyDue: Math.round(currentPenaltyDue * 100) / 100,
    totalCurrentDue,
    nextPaymentDueDate: nextDueDate || loan.maturityDate,
    nextPaymentDueAmount: Math.round(nextDueAmount * 100) / 100,
    daysPastDue,
  };
}

/**
 * Apply payment to loan with waterfall allocation:
 * 1. Overdue late penalties
 * 2. Unpaid accrued interest
 * 3. Principal balance
 */
export function applyLoanPayment(
  loan: LoanApplication,
  paymentAmount: number,
  paymentDateStr: string
): {
  updatedLoan: LoanApplication;
  allocatedPrincipal: number;
  allocatedInterest: number;
  allocatedLateFee: number;
} {
  let unallocated = paymentAmount;
  let totalAllocatedLateFee = 0;
  let totalAllocatedInterest = 0;
  let totalAllocatedPrincipal = 0;

  const newSchedule = loan.schedule.map((item) => ({ ...item }));

  // Phase 1: Clear penalties on overdue/grace items
  for (const item of newSchedule) {
    if (unallocated <= 0) break;
    if (item.status !== 'paid' && item.latePenaltyAccrued > 0) {
      const feeDue = item.latePenaltyAccrued;
      const payFee = Math.min(unallocated, feeDue);
      totalAllocatedLateFee += payFee;
      item.latePenaltyAccrued -= payFee;
      unallocated -= payFee;
    }
  }

  // Phase 2: Pay unpaid interest and principal in chronological order
  for (const item of newSchedule) {
    if (unallocated <= 0) break;
    if (item.status === 'paid') continue;

    const remainingItemDue = item.totalDue - item.paidAmount;
    if (remainingItemDue <= 0) continue;

    // Allocate interest first
    const interestPortion = Math.max(0, item.interestDue - Math.min(item.paidAmount, item.interestDue));
    const payInterest = Math.min(unallocated, interestPortion);
    totalAllocatedInterest += payInterest;
    unallocated -= payInterest;

    // Allocate principal
    const principalPortion = Math.max(0, item.principalDue - Math.max(0, item.paidAmount - item.interestDue));
    const payPrincipal = Math.min(unallocated, principalPortion);
    totalAllocatedPrincipal += payPrincipal;
    unallocated -= payPrincipal;

    item.paidAmount += payInterest + payPrincipal;
    if (item.paidAmount >= item.totalDue - 0.01) {
      item.status = 'paid';
      item.paidDate = paymentDateStr;
      item.paidAmount = item.totalDue;
    }
  }

  // Phase 3: Any leftover excess payment reduces remaining principal directly (prepayment)
  if (unallocated > 0) {
    totalAllocatedPrincipal += unallocated;
    unallocated = 0;
  }

  const newPrincipalPaid = loan.totalPrincipalPaid + totalAllocatedPrincipal;
  const newInterestPaid = loan.totalInterestPaid + totalAllocatedInterest;
  const newLateFeesPaid = loan.totalLateFeesPaid + totalAllocatedLateFee;
  const newRemainingBalance = Math.max(0, loan.approvedAmount - newPrincipalPaid);

  const isAllPaid = newRemainingBalance <= 0 || newSchedule.every((s) => s.status === 'paid');

  const updatedLoan: LoanApplication = {
    ...loan,
    schedule: newSchedule,
    totalPrincipalPaid: Math.round(newPrincipalPaid * 100) / 100,
    totalInterestPaid: Math.round(newInterestPaid * 100) / 100,
    totalLateFeesPaid: Math.round(newLateFeesPaid * 100) / 100,
    remainingBalance: Math.round(newRemainingBalance * 100) / 100,
    status: isAllPaid ? 'paid_off' : loan.status,
  };

  return {
    updatedLoan: refreshLoanDues(updatedLoan),
    allocatedPrincipal: Math.round(totalAllocatedPrincipal * 100) / 100,
    allocatedInterest: Math.round(totalAllocatedInterest * 100) / 100,
    allocatedLateFee: Math.round(totalAllocatedLateFee * 100) / 100,
  };
}

/**
 * Calculate aggregate portfolio profitability and lending margins
 */
export function calculatePortfolioProfits(
  loans: LoanApplication[],
  cashflows: CashflowTransaction[],
  config: LendingConfig
): ProfitMetrics {
  // Gross Incomes from cashflows & active servicing
  const grossInterestEarned = cashflows
    .filter((c) => c.category === 'interest_collected')
    .reduce((acc, c) => acc + c.amount, 0);

  const originationFeesEarned = cashflows
    .filter((c) => c.category === 'origination_fee')
    .reduce((acc, c) => acc + c.amount, 0);

  const latePenaltiesEarned = cashflows
    .filter((c) => c.category === 'late_penalty')
    .reduce((acc, c) => acc + c.amount, 0);

  const totalGrossRevenue = grossInterestEarned + originationFeesEarned + latePenaltiesEarned;

  // Active Loan Balances
  const activeLoans = loans.filter((l) => l.status === 'active');
  const activePrincipalOutstanding = activeLoans.reduce((acc, l) => acc + l.remainingBalance, 0);
  const totalDisbursedLifetime = loans
    .filter((l) => l.status === 'active' || l.status === 'paid_off' || l.status === 'defaulted')
    .reduce((acc, l) => acc + l.approvedAmount, 0);

  // Costs
  // 1. Cost of funds: capital cost on active deployed capital
  const costOfCapital = cashflows
    .filter((c) => c.category === 'cost_of_funds')
    .reduce((acc, c) => acc + c.amount, 0);

  // 2. Operational expenses
  const operatingExpenses = cashflows
    .filter((c) => c.category === 'operational_expense')
    .reduce((acc, c) => acc + c.amount, 0);

  // 3. Credit loss provisions (reserves)
  const creditLossProvision = (activePrincipalOutstanding * config.defaultRiskReserveRate) / 100;

  const totalCosts = costOfCapital + operatingExpenses + creditLossProvision;
  const netProfit = totalGrossRevenue - totalCosts;

  // Net Interest Margin % (Annualized: (Interest Income - Cost of Funds) / Active Principal)
  const netInterestSpread =
    activePrincipalOutstanding > 0
      ? ((grossInterestEarned - costOfCapital) / activePrincipalOutstanding) * 100
      : 0;

  // Portfolio Yield Annualized
  const portfolioYieldAnnualized =
    activePrincipalOutstanding > 0 ? (totalGrossRevenue / activePrincipalOutstanding) * 100 : 0;

  // Return on Equity / Capital Pool
  const returnOnEquity = config.initialCapitalPool > 0 ? (netProfit / config.initialCapitalPool) * 100 : 0;

  return {
    grossInterestEarned: Math.round(grossInterestEarned * 100) / 100,
    originationFeesEarned: Math.round(originationFeesEarned * 100) / 100,
    latePenaltiesEarned: Math.round(latePenaltiesEarned * 100) / 100,
    totalGrossRevenue: Math.round(totalGrossRevenue * 100) / 100,

    costOfCapital: Math.round(costOfCapital * 100) / 100,
    operatingExpenses: Math.round(operatingExpenses * 100) / 100,
    creditLossProvision: Math.round(creditLossProvision * 100) / 100,
    totalCosts: Math.round(totalCosts * 100) / 100,

    netProfit: Math.round(netProfit * 100) / 100,
    netInterestMargin: Math.round(netInterestSpread * 10) / 10,
    portfolioYieldAnnualized: Math.round(portfolioYieldAnnualized * 10) / 10,
    returnOnEquity: Math.round(returnOnEquity * 10) / 10,
    activePrincipalOutstanding: Math.round(activePrincipalOutstanding * 100) / 100,
    totalDisbursedLifetime: Math.round(totalDisbursedLifetime * 100) / 100,
  };
}

export function formatCurrency(amount: number, symbol: string = '$'): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
