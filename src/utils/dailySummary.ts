import { ExpenseRecord, Sale, ShiftSession } from '../types/retail';
import { getExpenseDateKey, isExpenseActiveInReports } from './financialReports';
import { round2 } from './packUtils';
import { toLocalDateKey } from './stockReport';

export interface DailyTenderBreakdown {
  method: string;
  amountUsd: number;
  count: number;
}

export interface DailySummaryData {
  date: string;
  salesCount: number;
  itemsSoldUnits: number;
  subtotalUsd: number;
  discountTotalUsd: number;
  grossSalesUsd: number;
  cogsUsd: number;
  grossProfitUsd: number;
  grossProfitPct: number;
  paidSalesUsd: number;
  creditChargedUsd: number;
  depositUsedUsd: number;
  tenderBreakdown: DailyTenderBreakdown[];
  expensesCount: number;
  totalExpensesUsd: number;
  cashExpensesUsd: number;
  shiftsCount: number;
  openingFloatUsd: number;
  expectedCashUsd: number;
  countedCashUsd: number;
  cashVarianceUsd: number;
  netCashFlowUsd: number;
}

export function computeDailySummary({
  date,
  sales,
  expenses,
  shifts,
}: {
  date: string;
  sales: Sale[];
  expenses: ExpenseRecord[];
  shifts: ShiftSession[];
}): DailySummaryData {
  const daySales = sales.filter((s) => toLocalDateKey(s.createdAt) === date);
  const dayExpenses = expenses.filter(
    (e) => getExpenseDateKey(e) === date && isExpenseActiveInReports(e)
  );
  const dayShifts = shifts.filter(
    (sh) =>
      toLocalDateKey(sh.openedAt) === date ||
      (sh.closedAt ? toLocalDateKey(sh.closedAt) === date : false)
  );

  let itemsSoldUnits = 0;
  let subtotalUsd = 0;
  let discountTotalUsd = 0;
  let grossSalesUsd = 0;
  let cogsUsd = 0;
  let paidSalesUsd = 0;
  let creditChargedUsd = 0;
  let depositUsedUsd = 0;
  let cashSalesUsd = 0;

  const tenderMap = new Map<string, { amountUsd: number; count: number }>();

  daySales.forEach((sale) => {
    subtotalUsd += Number(sale.subtotalUsd) || 0;
    discountTotalUsd += Number(sale.discountUsd) || 0;
    grossSalesUsd += Number(sale.totalUsd) || 0;
    paidSalesUsd += Number(sale.paidUsd) || 0;
    creditChargedUsd += Number(sale.creditChargedUsd) || 0;
    depositUsedUsd += Number(sale.depositUsedUsd) || 0;

    sale.items.forEach((it) => {
      itemsSoldUnits += Number(it.qtyUnits) || 0;
      cogsUsd += (Number(it.qtyUnits) || 0) * (Number(it.unitCost) || 0);
    });

    const seenInSale = new Set<string>();
    const changeToDeduct = Number(sale.changeUsd) || 0;
    sale.tenders.forEach((t, idx) => {
      const method = t.method || 'Cash';
      let netUsd = Number(t.amountUsd) || 0;
      if (method === 'Cash' && idx === 0 && changeToDeduct > 0) {
        netUsd = Math.max(0, netUsd - changeToDeduct);
      }
      if (method === 'Cash') {
        cashSalesUsd += netUsd;
      }
      const prev = tenderMap.get(method) || { amountUsd: 0, count: 0 };
      prev.amountUsd = round2(prev.amountUsd + netUsd);
      if (!seenInSale.has(method)) {
        prev.count += 1;
        seenInSale.add(method);
      }
      tenderMap.set(method, prev);
    });
  });

  subtotalUsd = round2(subtotalUsd);
  discountTotalUsd = round2(discountTotalUsd);
  grossSalesUsd = round2(grossSalesUsd);
  cogsUsd = round2(cogsUsd);
  const grossProfitUsd = round2(grossSalesUsd - cogsUsd);
  const grossProfitPct =
    grossSalesUsd > 0 ? round2((grossProfitUsd / grossSalesUsd) * 100) : 0;

  let totalExpensesUsd = 0;
  let cashExpensesUsd = 0;
  dayExpenses.forEach((e) => {
    const amt = Number(e.amountUsd) || 0;
    totalExpensesUsd += amt;
    if (e.isPaid !== false && e.paymentMethod === 'Cash') {
      cashExpensesUsd += amt;
    }
  });
  totalExpensesUsd = round2(totalExpensesUsd);
  cashExpensesUsd = round2(cashExpensesUsd);

  const openingFloatUsd = round2(
    dayShifts.reduce((s, sh) => s + (Number(sh.openingFloatUsd) || 0), 0)
  );
  const closedShifts = dayShifts.filter((sh) => sh.status === 'CLOSED');
  const expectedCashUsd = round2(
    dayShifts.length > 0
      ? dayShifts.reduce((s, sh) => s + (Number(sh.expectedCashUsd) || 0), 0)
      : openingFloatUsd + cashSalesUsd
  );
  const countedCashUsd = round2(
    closedShifts.reduce((s, sh) => s + (Number(sh.closingCountedUsd) || 0), 0)
  );
  const cashVarianceUsd =
    closedShifts.length > 0
      ? round2(
          closedShifts.reduce(
            (s, sh) => s + ((Number(sh.closingCountedUsd) || 0) - (Number(sh.expectedCashUsd) || 0)),
            0
          )
        )
      : 0;

  const tenderBreakdown: DailyTenderBreakdown[] = Array.from(tenderMap.entries())
    .map(([method, data]) => ({
      method,
      amountUsd: round2(data.amountUsd),
      count: data.count,
    }))
    .sort((a, b) => b.amountUsd - a.amountUsd);

  return {
    date,
    salesCount: daySales.length,
    itemsSoldUnits,
    subtotalUsd,
    discountTotalUsd,
    grossSalesUsd,
    cogsUsd,
    grossProfitUsd,
    grossProfitPct,
    paidSalesUsd: round2(paidSalesUsd),
    creditChargedUsd: round2(creditChargedUsd),
    depositUsedUsd: round2(depositUsedUsd),
    tenderBreakdown,
    expensesCount: dayExpenses.length,
    totalExpensesUsd,
    cashExpensesUsd,
    shiftsCount: dayShifts.length,
    openingFloatUsd,
    expectedCashUsd,
    countedCashUsd,
    cashVarianceUsd,
    netCashFlowUsd: round2(cashSalesUsd - cashExpensesUsd),
  };
}
