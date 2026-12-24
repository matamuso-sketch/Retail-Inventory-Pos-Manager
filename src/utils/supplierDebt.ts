import { GrnRecord, Supplier, SupplierTransaction } from '../types/retail';
import { round2 } from './packUtils';

export interface SupplierDebtSummary {
  supplier: Supplier;
  totalGrnBilledUsd: number;
  totalPaidAtGrnUsd: number;
  totalGrnCreditUsd: number;
  totalDebtPaymentsUsd: number;
  totalAdjustmentsUsd: number;
  outstandingDebtUsd: number;
  grnCount: number;
}

export function computeSupplierDebtSummaries(
  suppliers: Supplier[],
  grns: GrnRecord[],
  transactions: SupplierTransaction[]
): SupplierDebtSummary[] {
  return suppliers.map((supplier) => {
    const supplierGrns = grns.filter((g) => g.supplierId === supplier.id);
    const supplierTxs = transactions.filter((t) => t.supplierId === supplier.id);

    const totalGrnBilledUsd = round2(
      supplierGrns.reduce((sum, g) => sum + (Number(g.totalCostUsd) || 0), 0)
    );
    const totalPaidAtGrnUsd = round2(
      supplierGrns.reduce((sum, g) => sum + (Number(g.paidUsd) || 0), 0)
    );
    const totalGrnCreditUsd = round2(
      supplierGrns.reduce((sum, g) => sum + (Number(g.creditBalanceUsd) || 0), 0)
    );
    const totalDebtPaymentsUsd = round2(
      supplierTxs
        .filter((t) => t.type === 'DEBT_PAYMENT')
        .reduce((sum, t) => sum + (Number(t.amountUsd) || 0), 0)
    );
    const totalAdjustmentsUsd = round2(
      supplierTxs
        .filter((t) => t.type === 'ADJUSTMENT')
        .reduce((sum, t) => sum + (Number(t.amountUsd) || 0), 0)
    );

    const outstandingDebtUsd = round2(
      Math.max(0, totalGrnCreditUsd - totalDebtPaymentsUsd + totalAdjustmentsUsd)
    );

    return {
      supplier,
      totalGrnBilledUsd,
      totalPaidAtGrnUsd,
      totalGrnCreditUsd,
      totalDebtPaymentsUsd,
      totalAdjustmentsUsd,
      outstandingDebtUsd,
      grnCount: supplierGrns.length,
    };
  });
}

export function formatSupplierBalanceLabel(name: string, debtUsd: number): string {
  const normalized = round2(Number.isFinite(debtUsd) ? debtUsd : 0);
  if (Math.abs(normalized) < 0.005) {
    return `${name} - Owe $0`;
  }
  return `${name} - Owe $${normalized.toFixed(2)}`;
}

