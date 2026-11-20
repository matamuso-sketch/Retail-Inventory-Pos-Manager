import {
  Customer,
  CustomerTransaction,
  GrnRecord,
  Sale,
  Supplier,
  SupplierTransaction,
} from '../types/retail';
import { round2 } from './packUtils';
import { toLocalDateKey } from './stockReport';

export type BalancesEntityType = 'CUSTOMER' | 'SUPPLIER';
export type BalancesViewMode = 'INDIVIDUAL' | 'SUMMARISED';

export interface BalanceLedgerLine {
  id: string;
  date: string;
  type: string;
  reference: string;
  description: string;
  inAmount: number;
  outAmount: number;
  runningBalance: number;
}

export interface IndividualBalanceReport {
  entityType: BalancesEntityType;
  entityId: string;
  entityName: string;
  entityPhone: string;
  dateFrom: string;
  dateTo: string;
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  closingBalance: number;
  lines: BalanceLedgerLine[];
}

export interface SummarisedBalanceRow {
  entityId: string;
  entityName: string;
  phone: string;
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  closingBalance: number;
}

export interface SummarisedBalanceReport {
  entityType: BalancesEntityType;
  dateFrom: string;
  dateTo: string;
  rows: SummarisedBalanceRow[];
  totals: {
    openingBalance: number;
    totalIn: number;
    totalOut: number;
    closingBalance: number;
  };
}

interface RawLedgerEvent {
  id: string;
  createdAt: string;
  dateKey: string;
  type: string;
  reference: string;
  description: string;
  inAmount: number;
  outAmount: number;
}

function buildCustomerEvents(
  customer: Customer,
  sales: Sale[],
  customerTransactions: CustomerTransaction[]
): RawLedgerEvent[] {
  const events: RawLedgerEvent[] = [];
  const custSales = sales.filter((s) => s.customerId === customer.id);
  const saleReceiptRefs = new Set(custSales.map((s) => s.receiptNumber));

  custSales.forEach((s) => {
    const total = round2(Number(s.totalUsd) || 0);
    const credit = round2(Number(s.creditChargedUsd) || 0);
    const depUsed = round2(Number(s.depositUsedUsd) || 0);
    const cashPaidAtSale = round2(Math.max(0, total - credit - depUsed));

    events.push({
      id: `sale-${s.id}`,
      createdAt: s.createdAt,
      dateKey: toLocalDateKey(s.createdAt),
      type: credit > 0 ? 'Credit Sale / Invoice' : 'Sale / Invoice',
      reference: s.receiptNumber,
      description: `${s.items.length} item(s) · ${s.cashierName}`,
      inAmount: total,
      outAmount: cashPaidAtSale,
    });
  });

  customerTransactions
    .filter((tx) => tx.customerId === customer.id)
    .forEach((tx) => {
      // CREDIT_SALE and DEPOSIT_USE are already reflected inside the Sale row above unless orphan
      if (
        (tx.type === 'CREDIT_SALE' || tx.type === 'DEPOSIT_USE') &&
        tx.reference &&
        saleReceiptRefs.has(tx.reference)
      ) {
        return;
      }

      if (tx.type === 'DEBT_PAYMENT') {
        events.push({
          id: `ctx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Payment Received',
          reference: tx.reference || tx.method,
          description: tx.note || `Debt payment (${tx.method})`,
          inAmount: 0,
          outAmount: round2(Number(tx.amountUsd) || 0),
        });
      } else if (tx.type === 'DEPOSIT_TOPUP') {
        events.push({
          id: `ctx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Advance Deposit',
          reference: tx.reference || tx.method,
          description: tx.note || `Deposit top-up (${tx.method})`,
          inAmount: 0,
          outAmount: round2(Number(tx.amountUsd) || 0),
        });
      } else if (tx.type === 'CREDIT_SALE') {
        events.push({
          id: `ctx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Invoice / Credit',
          reference: tx.reference || tx.method,
          description: tx.note || 'Credit charge',
          inAmount: round2(Number(tx.amountUsd) || 0),
          outAmount: 0,
        });
      } else if (tx.type === 'DEPOSIT_USE') {
        events.push({
          id: `ctx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Deposit Applied',
          reference: tx.reference || tx.method,
          description: tx.note || 'Advance deposit used',
          inAmount: round2(Number(tx.amountUsd) || 0),
          outAmount: 0,
        });
      }
    });

  events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return events;
}

function buildSupplierEvents(
  supplier: Supplier,
  grns: GrnRecord[],
  supplierTransactions: SupplierTransaction[]
): RawLedgerEvent[] {
  const events: RawLedgerEvent[] = [];

  grns
    .filter((g) => g.supplierId === supplier.id)
    .forEach((g) => {
      const total = round2(Number(g.totalCostUsd) || 0);
      const paidAtGrn = round2(Number(g.paidUsd) || 0);
      events.push({
        id: `grn-${g.id}`,
        createdAt: g.createdAt,
        dateKey: toLocalDateKey(g.createdAt),
        type: 'GRV / Invoice',
        reference: g.invoiceNumber || g.paymentReference || g.grnNumber,
        description: `${g.grnNumber} (${g.items.length} lines · ${g.paymentType})`,
        inAmount: total,
        outAmount: paidAtGrn,
      });
    });

  supplierTransactions
    .filter((tx) => tx.supplierId === supplier.id)
    .forEach((tx) => {
      if (tx.type === 'GRV_CREDIT') {
        // Already represented inside the GRV event above
        return;
      }
      if (tx.type === 'DEBT_PAYMENT') {
        events.push({
          id: `stx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Supplier Payment',
          reference: tx.reference || tx.method,
          description: tx.note || `Payment (${tx.method})`,
          inAmount: 0,
          outAmount: round2(Number(tx.amountUsd) || 0),
        });
      } else {
        const amt = round2(Number(tx.amountUsd) || 0);
        events.push({
          id: `stx-${tx.id}`,
          createdAt: tx.createdAt,
          dateKey: toLocalDateKey(tx.createdAt),
          type: 'Adjustment',
          reference: tx.reference || tx.method,
          description: tx.note || 'Balance adjustment',
          inAmount: amt >= 0 ? amt : 0,
          outAmount: amt < 0 ? Math.abs(amt) : 0,
        });
      }
    });

  events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return events;
}

function computeEntityPeriod(
  events: RawLedgerEvent[],
  currentLiveBalance: number,
  dateFrom: string,
  dateTo: string
): {
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  closingBalance: number;
  lines: BalanceLedgerLine[];
} {
  const fromKey = dateFrom || '0000-01-01';
  const toKey = dateTo || '9999-12-31';

  // Roll back from live balance for events from dateFrom onward, so opening + period delta = closing
  let netFromStartOfPeriodOnward = 0;
  events.forEach((ev) => {
    if (ev.dateKey >= fromKey) {
      netFromStartOfPeriodOnward += ev.inAmount - ev.outAmount;
    }
  });

  const openingBalance = round2(currentLiveBalance - netFromStartOfPeriodOnward);
  let running = openingBalance;
  let totalIn = 0;
  let totalOut = 0;
  const lines: BalanceLedgerLine[] = [];

  events.forEach((ev) => {
    if (ev.dateKey >= fromKey && ev.dateKey <= toKey) {
      totalIn = round2(totalIn + ev.inAmount);
      totalOut = round2(totalOut + ev.outAmount);
      running = round2(running + ev.inAmount - ev.outAmount);
      lines.push({
        id: ev.id,
        date: ev.createdAt,
        type: ev.type,
        reference: ev.reference,
        description: ev.description,
        inAmount: ev.inAmount,
        outAmount: ev.outAmount,
        runningBalance: running,
      });
    }
  });

  const closingBalance = round2(openingBalance + totalIn - totalOut);

  return {
    openingBalance,
    totalIn,
    totalOut,
    closingBalance,
    lines,
  };
}

export function computeIndividualBalanceReport({
  entityType,
  entityId,
  customers,
  suppliers,
  sales,
  customerTransactions,
  grns,
  supplierTransactions,
  dateFrom,
  dateTo,
}: {
  entityType: BalancesEntityType;
  entityId: string;
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  customerTransactions: CustomerTransaction[];
  grns: GrnRecord[];
  supplierTransactions: SupplierTransaction[];
  dateFrom: string;
  dateTo: string;
}): IndividualBalanceReport | null {
  if (entityType === 'CUSTOMER') {
    const cust = customers.find((c) => c.id === entityId);
    if (!cust) return null;
    const events = buildCustomerEvents(cust, sales, customerTransactions);
    const liveNet = round2(cust.balanceOwedUsd - cust.advanceDepositUsd);
    const res = computeEntityPeriod(events, liveNet, dateFrom, dateTo);
    return {
      entityType,
      entityId: cust.id,
      entityName: cust.name,
      entityPhone: cust.phone,
      dateFrom,
      dateTo,
      ...res,
    };
  }

  const supp = suppliers.find((s) => s.id === entityId);
  if (!supp) return null;
  const events = buildSupplierEvents(supp, grns, supplierTransactions);
  const allNet = round2(events.reduce((sum, ev) => sum + ev.inAmount - ev.outAmount, 0));
  const res = computeEntityPeriod(events, Math.max(0, allNet), dateFrom, dateTo);
  return {
    entityType,
    entityId: supp.id,
    entityName: supp.name,
    entityPhone: supp.phone,
    dateFrom,
    dateTo,
    ...res,
  };
}

export function computeSummarisedBalanceReport({
  entityType,
  customers,
  suppliers,
  sales,
  customerTransactions,
  grns,
  supplierTransactions,
  dateFrom,
  dateTo,
}: {
  entityType: BalancesEntityType;
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  customerTransactions: CustomerTransaction[];
  grns: GrnRecord[];
  supplierTransactions: SupplierTransaction[];
  dateFrom: string;
  dateTo: string;
}): SummarisedBalanceReport {
  const rows: SummarisedBalanceRow[] =
    entityType === 'CUSTOMER'
      ? customers.map((cust) => {
          const events = buildCustomerEvents(cust, sales, customerTransactions);
          const liveNet = round2(cust.balanceOwedUsd - cust.advanceDepositUsd);
          const res = computeEntityPeriod(events, liveNet, dateFrom, dateTo);
          return {
            entityId: cust.id,
            entityName: cust.name,
            phone: cust.phone,
            openingBalance: res.openingBalance,
            totalIn: res.totalIn,
            totalOut: res.totalOut,
            closingBalance: res.closingBalance,
          };
        })
      : suppliers.map((supp) => {
          const events = buildSupplierEvents(supp, grns, supplierTransactions);
          const allNet = round2(
            events.reduce((sum, ev) => sum + ev.inAmount - ev.outAmount, 0)
          );
          const res = computeEntityPeriod(events, Math.max(0, allNet), dateFrom, dateTo);
          return {
            entityId: supp.id,
            entityName: supp.name,
            phone: supp.phone,
            openingBalance: res.openingBalance,
            totalIn: res.totalIn,
            totalOut: res.totalOut,
            closingBalance: res.closingBalance,
          };
        });

  rows.sort((a, b) => a.entityName.localeCompare(b.entityName));

  const totals = {
    openingBalance: round2(rows.reduce((s, r) => s + r.openingBalance, 0)),
    totalIn: round2(rows.reduce((s, r) => s + r.totalIn, 0)),
    totalOut: round2(rows.reduce((s, r) => s + r.totalOut, 0)),
    closingBalance: round2(rows.reduce((s, r) => s + r.closingBalance, 0)),
  };

  return {
    entityType,
    dateFrom,
    dateTo,
    rows,
    totals,
  };
}
