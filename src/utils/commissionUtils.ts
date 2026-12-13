import {
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
  CommissionDispatchLine,
  ShopProfile,
} from '../types/retail';
import { formatUsd, normalizeUomDisplay, round2 } from './packUtils';

function round3(n: number): number {
  return Math.round((Number(n) || 0 + Number.EPSILON) * 1000) / 1000;
}

export function generateNextDispatchNumber(existing: CommissionDispatch[]): string {
  let maxNum = 0;
  existing.forEach((d) => {
    const match = /^DSP-(\d+)$/i.exec((d.dispatchNumber || '').trim());
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  return `DSP-${String(maxNum + 1).padStart(4, '0')}`;
}

export function getDispatchLineRemainingQty(line: CommissionDispatchLine): number {
  return Math.max(
    0,
    round3((Number(line.qtyDispatched) || 0) - (Number(line.qtyReturned) || 0) - (Number(line.qtySold) || 0))
  );
}

export function getDispatchLineRemainingUnits(line: CommissionDispatchLine): number {
  return Math.max(
    0,
    round3(
      (Number(line.qtyUnitsDispatched) || 0) -
        (Number(line.qtyReturnedUnits) || 0) -
        (Number(line.qtySoldUnits) || 0)
    )
  );
}

export function getDispatchOutstandingValueUsd(dispatch: CommissionDispatch): number {
  if (dispatch.status === 'CLOSED') return 0;
  return round2(
    dispatch.items.reduce(
      (sum, line) => sum + getDispatchLineRemainingQty(line) * (Number(line.sellingPriceAtDispatch) || 0),
      0
    )
  );
}

export interface BalanceComputeLineInput {
  remainingQty: number;
  returnedQty: number;
  soldQty: number;
  sellingPrice: number;
}

export interface CommissionBalanceComputation {
  totalDispatchedValueUsd: number;
  totalReturnedValueUsd: number;
  totalSoldValueUsd: number;
  totalStillOutValueUsd: number;
  cashReceivedUsd: number;
  ecocashReceivedUsd: number;
  totalReceivedUsd: number;
  rawShortageUsd: number;
  effectiveShortageUsd: number;
  overpaymentUsd: number;
  commissionPct: number;
  commissionEarnedUsd: number;
  previousBalanceUsd: number;
  dispatchNetUsd: number;
  netPayUsd: number;
  paidToSellerNowUsd: number;
  balanceAfterUsd: number;
}

export function computeCommissionBalanceSummary(params: {
  lines: BalanceComputeLineInput[];
  cashReceivedUsd: number;
  ecocashReceivedUsd: number;
  commissionPct: number;
  shortageForgiven?: boolean;
  previousBalanceUsd?: number;
  payToSellerNow?: boolean;
}): CommissionBalanceComputation {
  let totalDispatchedValueUsd = 0;
  let totalReturnedValueUsd = 0;
  let totalSoldValueUsd = 0;
  let totalStillOutValueUsd = 0;

  params.lines.forEach((l) => {
    const rem = Math.max(0, Number(l.remainingQty) || 0);
    const ret = Math.max(0, Math.min(rem, Number(l.returnedQty) || 0));
    const sold = Math.max(0, Math.min(rem - ret, Number(l.soldQty) || 0));
    const stillOut = Math.max(0, rem - ret - sold);
    const price = Math.max(0, Number(l.sellingPrice) || 0);

    totalDispatchedValueUsd += rem * price;
    totalReturnedValueUsd += ret * price;
    totalSoldValueUsd += sold * price;
    totalStillOutValueUsd += stillOut * price;
  });

  totalDispatchedValueUsd = round2(totalDispatchedValueUsd);
  totalReturnedValueUsd = round2(totalReturnedValueUsd);
  totalSoldValueUsd = round2(totalSoldValueUsd);
  totalStillOutValueUsd = round2(totalStillOutValueUsd);

  const cashReceivedUsd = round2(Math.max(0, Number(params.cashReceivedUsd) || 0));
  const ecocashReceivedUsd = round2(Math.max(0, Number(params.ecocashReceivedUsd) || 0));
  const totalReceivedUsd = round2(cashReceivedUsd + ecocashReceivedUsd);

  const rawShortageUsd = round2(Math.max(0, totalSoldValueUsd - totalReceivedUsd));
  const overpaymentUsd = round2(Math.max(0, totalReceivedUsd - totalSoldValueUsd));
  const effectiveShortageUsd = params.shortageForgiven ? 0 : rawShortageUsd;

  const commissionPct = Math.max(0, Math.min(100, Number(params.commissionPct) || 0));
  const commissionEarnedUsd = round2((totalSoldValueUsd * commissionPct) / 100);
  const previousBalanceUsd = round2(Number(params.previousBalanceUsd) || 0);

  const dispatchNetUsd = round2(commissionEarnedUsd - effectiveShortageUsd + overpaymentUsd);
  const netPayUsd = round2(dispatchNetUsd + previousBalanceUsd);

  const paidToSellerNowUsd =
    params.payToSellerNow && netPayUsd > 0 ? round2(netPayUsd) : 0;
  const balanceAfterUsd = round2(netPayUsd - paidToSellerNowUsd);

  return {
    totalDispatchedValueUsd,
    totalReturnedValueUsd,
    totalSoldValueUsd,
    totalStillOutValueUsd,
    cashReceivedUsd,
    ecocashReceivedUsd,
    totalReceivedUsd,
    rawShortageUsd,
    effectiveShortageUsd,
    overpaymentUsd,
    commissionPct,
    commissionEarnedUsd,
    previousBalanceUsd,
    dispatchNetUsd,
    netPayUsd,
    paidToSellerNowUsd,
    balanceAfterUsd,
  };
}

export function formatSellerBalanceStatus(balanceOwedUsd: number): {
  label: string;
  shortLabel: string;
  tone: 'red' | 'green' | 'neutral';
} {
  const val = round2(Number(balanceOwedUsd) || 0);
  if (val < -0.005) {
    const abs = formatUsd(Math.abs(val));
    return {
      label: `Owes You ${abs}`,
      shortLabel: `-${abs}`,
      tone: 'red',
    };
  }
  if (val > 0.005) {
    const abs = formatUsd(val);
    return {
      label: `You Owe Seller ${abs}`,
      shortLabel: `+${abs}`,
      tone: 'green',
    };
  }
  return {
    label: 'Settled $0.00',
    shortLabel: '$0.00',
    tone: 'neutral',
  };
}

export function normalizeWhatsAppPhone(rawPhone: string): string {
  const stripped = (rawPhone || '').replace(/[^\d+]/g, '');
  if (!stripped) return '';
  if (stripped.startsWith('+')) {
    return stripped.slice(1);
  }
  if (stripped.startsWith('00')) {
    return stripped.slice(2);
  }
  if (stripped.startsWith('0') && stripped.length === 10) {
    return `263${stripped.slice(1)}`;
  }
  return stripped;
}

export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(text);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildCommissionDispatchWhatsAppText(
  dispatch: CommissionDispatch,
  shopProfile: ShopProfile
): string {
  const shopName = shopProfile.shopName?.trim() || 'MUSO POS';
  const expectedComm = round2((dispatch.totalValueUsd * dispatch.commissionPct) / 100);
  const lines = dispatch.items.map(
    (it) =>
      `- ${it.productName}: ${it.qtyDispatched} ${normalizeUomDisplay(it.unitName)} x ${formatUsd(
        it.sellingPriceAtDispatch
      )} = ${formatUsd(it.lineTotalUsd)}`
  );

  return [
    `${shopName.toUpperCase()}`,
    `DISPATCH NOTE - COMMISSION`,
    `No: ${dispatch.dispatchNumber}`,
    `Date: ${new Date(dispatch.createdAt).toLocaleString()}`,
    `Seller: ${dispatch.sellerName} (${dispatch.sellerPhone})`,
    `Commission: ${dispatch.commissionPct}%`,
    `--------------------------------`,
    ...lines,
    `--------------------------------`,
    `TOTAL ITEMS: ${dispatch.totalQty}`,
    `TOTAL VALUE TO ACCOUNT: ${formatUsd(dispatch.totalValueUsd)}`,
    `Expected Commission (if all sold): ${formatUsd(expectedComm)}`,
    ``,
    `Seller must return unsold stock + cash for sold stock. Shortage will be deducted from commission.`,
    `Issued by: ${dispatch.issuedBy}`,
  ].join('\n');
}

export function buildCommissionBalanceWhatsAppText(
  record: CommissionDispatchBalanceRecord,
  shopProfile: ShopProfile
): string {
  const shopName = shopProfile.shopName?.trim() || 'MUSO POS';
  const netOutcome =
    record.netPayUsd > 0.005
      ? record.paidToSellerNowUsd > 0
        ? `PAID TO SELLER: ${formatUsd(record.paidToSellerNowUsd)}`
        : `PAY TO SELLER: ${formatUsd(record.netPayUsd)}`
      : record.netPayUsd < -0.005
      ? `SELLER OWES YOU: ${formatUsd(Math.abs(record.netPayUsd))}`
      : `SETTLED: $0.00`;

  const carriedLine =
    record.balanceAfterUsd < -0.005
      ? `Seller Owes You ${formatUsd(Math.abs(record.balanceAfterUsd))}`
      : record.balanceAfterUsd > 0.005
      ? `You Owe Seller ${formatUsd(record.balanceAfterUsd)}`
      : `$0.00`;

  const rows: string[] = [
    `${shopName.toUpperCase()}`,
    `COMMISSION BALANCE`,
    `Dispatch No: ${record.dispatchNumber}`,
    `Date: ${new Date(record.balancedAt).toLocaleString()}`,
    `Seller: ${record.sellerName} (${record.sellerPhone})`,
    `--------------------------------`,
    `Dispatched Value: ${formatUsd(record.totalDispatchedValueUsd)}`,
    `Returned Value: ${formatUsd(record.totalReturnedValueUsd)}`,
    `Sold Value: ${formatUsd(record.totalSoldValueUsd)}`,
    `Cash Received: ${formatUsd(record.cashReceivedUsd)}`,
    `EcoCash Received: ${formatUsd(record.ecocashReceivedUsd)}`,
    `Total Received: ${formatUsd(record.totalReceivedUsd)}`,
  ];

  if (record.shortageUsd > 0) {
    rows.push(
      `Shortage: ${formatUsd(record.shortageUsd)}${
        record.shortageForgiven
          ? ` (FORGIVEN by ${record.forgivenByAdminName || 'Owner'})`
          : ''
      }`
    );
  } else if (record.overpaymentUsd > 0) {
    rows.push(`Overpayment: ${formatUsd(record.overpaymentUsd)}`);
  } else {
    rows.push(`Shortage: $0.00`);
  }

  rows.push(
    `--------------------------------`,
    `Commission (${record.commissionPct}%): ${formatUsd(record.commissionEarnedUsd)}`
  );
  if (!record.shortageForgiven && record.shortageUsd > 0) {
    rows.push(`Less Shortage: -${formatUsd(record.shortageUsd)}`);
  }
  if (Math.abs(record.previousBalanceUsd) > 0.005) {
    rows.push(
      `Previous Balance: ${
        record.previousBalanceUsd < 0
          ? `-${formatUsd(Math.abs(record.previousBalanceUsd))}`
          : `+${formatUsd(record.previousBalanceUsd)}`
      }`
    );
  }
  rows.push(netOutcome);
  rows.push(`Balance carried forward: ${carriedLine}`);
  rows.push(`Balanced by: ${record.balancedBy}`);

  return rows.join('\n');
}
