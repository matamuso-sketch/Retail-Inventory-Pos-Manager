export type CreditTier = 'Tier A (750+)' | 'Tier B (670-749)' | 'Tier C (580-669)' | 'Tier D (<580)';

export type CollateralAssetType =
  | 'real_estate'
  | 'vehicle'
  | 'equipment'
  | 'gold_metals'
  | 'securities'
  | 'inventory'
  | 'accounts_receivable';

export type CollateralStatus = 'pledged' | 'in_custody' | 'released' | 'liquidated';

export interface CollateralItem {
  id: string;
  loanId?: string;
  assetType: CollateralAssetType;
  title: string;
  description: string;
  marketValue: number;
  liquidationValue: number; // Forced-sale value (typically 65-80% of market)
  titleReference: string; // Deed, VIN, Serial, Account number
  status: CollateralStatus;
  valuationDate: string;
  condition: 'excellent' | 'good' | 'fair';
  documentUrl?: string;
  locationOrStorage?: string;
}

export type InterestType =
  | 'amortized_reducing' // Standard EMI (Equal Monthly Installments)
  | 'flat_rate' // Flat simple interest on total principal
  | 'fixed_principal' // Fixed principal each month + reducing interest
  | 'interest_only_balloon'; // Pay only interest, principal due at maturity

export type RepaymentFrequency = 'monthly' | 'biweekly' | 'weekly';

export type LoanStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'active'
  | 'paid_off'
  | 'defaulted'
  | 'rejected';

export type PaymentScheduleStatus = 'upcoming' | 'due' | 'paid' | 'overdue' | 'grace_period';

export interface LoanScheduleItem {
  installmentNumber: number;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  balanceRemaining: number;
  status: PaymentScheduleStatus;
  paidAmount: number;
  paidDate?: string;
  latePenaltyAccrued: number;
  daysOverdue: number;
}

export interface Borrower {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  nationalId: string;
  businessName?: string;
  employmentType: 'Employed' | 'Self-Employed' | 'Business Owner' | 'Contractor';
  monthlyIncome: number;
  creditScore: number;
  creditTier: CreditTier;
  existingDebtMonthly: number;
  address: string;
}

export interface LoanApplication {
  id: string;
  applicationNumber: string;
  borrower: Borrower;
  purpose: string;
  requestedAmount: number;
  approvedAmount: number;
  interestRateAnnual: number; // e.g. 14.5%
  interestType: InterestType;
  tenureMonths: number;
  frequency: RepaymentFrequency;
  originationFeeRate: number; // e.g. 2%
  originationFeeAmount: number;
  latePenaltyRate: number; // e.g. 5% annual or flat penalty
  gracePeriodDays: number; // e.g. 5 days
  status: LoanStatus;
  applicationDate: string;
  approvalDate?: string;
  disbursementDate?: string;
  maturityDate: string;

  // Collateral Details
  collateralList: CollateralItem[];
  totalCollateralMarketValue: number;
  totalCollateralLiquidationValue: number;
  ltvRatio: number; // (Principal / Market Value) * 100
  liquidationLtvRatio: number; // (Principal / Liquidation Value) * 100

  // Risk Rating
  riskRating: 'Low' | 'Moderate' | 'Elevated' | 'High';
  riskScore: number; // 0 - 100

  // Servicing & Balances
  schedule: LoanScheduleItem[];
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  totalLateFeesPaid: number;
  remainingBalance: number;
  totalInterestProjected: number;
  totalRepaymentProjected: number;

  // Real-time Current Dues
  currentInterestDue: number;
  currentPrincipalDue: number;
  currentPenaltyDue: number;
  totalCurrentDue: number;
  nextPaymentDueDate: string;
  nextPaymentDueAmount: number;
  daysPastDue: number;

  notes?: string;
}

export interface PaymentRecord {
  id: string;
  loanId: string;
  borrowerName: string;
  paymentDate: string;
  amount: number;
  allocatedPrincipal: number;
  allocatedInterest: number;
  allocatedLateFee: number;
  paymentMethod: 'Bank Transfer' | 'Wire / ACH' | 'Debit Card' | 'Cheque' | 'Cash';
  referenceNumber: string;
  notes?: string;
}

export type CashflowType = 'inflow' | 'outflow';

export type CashflowCategory =
  | 'loan_disbursement' // Outflow
  | 'principal_repayment' // Inflow
  | 'interest_collected' // Inflow
  | 'origination_fee' // Inflow
  | 'late_penalty' // Inflow
  | 'cost_of_funds' // Outflow (cost to borrow lending capital)
  | 'operational_expense' // Outflow (salaries, rent, credit bureaus, legal)
  | 'capital_injection' // Inflow (treasury equity deposit)
  | 'collateral_recovery'; // Inflow (auction of seized collateral)

export interface CashflowTransaction {
  id: string;
  date: string;
  type: CashflowType;
  category: CashflowCategory;
  amount: number;
  loanId?: string;
  borrowerName?: string;
  description: string;
  reference: string;
}

export interface LendingConfig {
  initialCapitalPool: number; // Total treasury pool
  costOfFundsAnnualRate: number; // % annual interest paid to capital providers (e.g. 4.5%)
  defaultRiskReserveRate: number; // % allocated for loan loss provision (e.g. 1.5%)
  monthlyOperatingOverhead: number; // Monthly operating cost
  maxAcceptableLtv: number; // Warning threshold e.g. 80%
  currencySymbol: string;
}

export interface ProfitMetrics {
  grossInterestEarned: number;
  originationFeesEarned: number;
  latePenaltiesEarned: number;
  totalGrossRevenue: number;

  costOfCapital: number;
  operatingExpenses: number;
  creditLossProvision: number;
  totalCosts: number;

  netProfit: number;
  netInterestMargin: number; // (Interest Earned - Cost of Capital) / Active Principal %
  portfolioYieldAnnualized: number; // (Total Revenue / Active Principal) Annualized %
  returnOnEquity: number; // Net Profit / Capital Pool %
  activePrincipalOutstanding: number;
  totalDisbursedLifetime: number;
}
