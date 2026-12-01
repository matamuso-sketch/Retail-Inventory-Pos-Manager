import { Sale, SaleLineItem } from '../types/retail';
import { round2 } from './packUtils';

export type DiscountType = 'PERCENT' | 'AMOUNT';

export interface DiscountCalcResult {
  valid: boolean;
  error?: string;
  discountType: DiscountType;
  rawValue: number;
  discountUsd: number;
  discountPct: number;
  netTotal: number;
}

export function computeLineDiscount(
  grossLineTotal: number,
  discountType: DiscountType,
  rawValue: number
): DiscountCalcResult {
  const gross = round2(Math.max(0, Number(grossLineTotal) || 0));
  const val = Number(rawValue);
  if (!Number.isFinite(val) || val < 0) {
    return {
      valid: false,
      error: 'Discount cannot be negative.',
      discountType,
      rawValue: 0,
      discountUsd: 0,
      discountPct: 0,
      netTotal: gross,
    };
  }

  if (discountType === 'PERCENT') {
    if (val > 100) {
      return {
        valid: false,
        error: 'Percentage discount must be between 0% and 100%.',
        discountType,
        rawValue: val,
        discountUsd: 0,
        discountPct: val,
        netTotal: gross,
      };
    }
    const discountUsd = round2(gross * (val / 100));
    const netTotal = round2(Math.max(0, gross - discountUsd));
    return {
      valid: true,
      discountType,
      rawValue: val,
      discountUsd,
      discountPct: round2(val),
      netTotal,
    };
  }

  // AMOUNT ($)
  if (val > gross + 0.0001) {
    return {
      valid: false,
      error: `Discount ($${val.toFixed(2)}) cannot exceed line total ($${gross.toFixed(2)}).`,
      discountType,
      rawValue: val,
      discountUsd: 0,
      discountPct: 0,
      netTotal: gross,
    };
  }

  const discountUsd = round2(val);
  const netTotal = round2(Math.max(0, gross - discountUsd));
  const discountPct = gross > 0 ? round2((discountUsd / gross) * 100) : 0;
  return {
    valid: true,
    discountType,
    rawValue: val,
    discountUsd,
    discountPct,
    netTotal,
  };
}

export function computeTotalDiscount(
  subtotalAfterLineDiscounts: number,
  discountType: DiscountType,
  rawValue: number
): DiscountCalcResult {
  const sub = round2(Math.max(0, Number(subtotalAfterLineDiscounts) || 0));
  const val = Number(rawValue);
  if (!Number.isFinite(val) || val < 0) {
    return {
      valid: false,
      error: 'Total discount cannot be negative.',
      discountType,
      rawValue: 0,
      discountUsd: 0,
      discountPct: 0,
      netTotal: sub,
    };
  }

  if (discountType === 'PERCENT') {
    if (val > 100) {
      return {
        valid: false,
        error: 'Total discount % must be between 0% and 100%.',
        discountType,
        rawValue: val,
        discountUsd: 0,
        discountPct: val,
        netTotal: sub,
      };
    }
    const discountUsd = round2(sub * (val / 100));
    const netTotal = round2(Math.max(0, sub - discountUsd));
    return {
      valid: true,
      discountType,
      rawValue: val,
      discountUsd,
      discountPct: round2(val),
      netTotal,
    };
  }

  // AMOUNT ($)
  if (val > sub + 0.0001) {
    return {
      valid: false,
      error: `Total discount ($${val.toFixed(2)}) cannot exceed subtotal ($${sub.toFixed(2)}).`,
      discountType,
      rawValue: val,
      discountUsd: 0,
      discountPct: 0,
      netTotal: sub,
    };
  }

  const discountUsd = round2(val);
  const netTotal = round2(Math.max(0, sub - discountUsd));
  const discountPct = sub > 0 ? round2((discountUsd / sub) * 100) : 0;
  return {
    valid: true,
    discountType,
    rawValue: val,
    discountUsd,
    discountPct,
    netTotal,
  };
}

export function formatDiscountNumber(n: number): string {
  const rounded = round2(n);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
}

export function formatDiscountTag(
  discountType?: DiscountType,
  discountValue?: number,
  discountUsd?: number
): string {
  const amt = round2(Number(discountUsd) || 0);
  const val = Number(discountValue) || 0;
  if (discountType === 'PERCENT' && val > 0) {
    return `-${formatDiscountNumber(val)}%`;
  }
  if (amt > 0) {
    return `-$${amt.toFixed(2)}`;
  }
  return '';
}

export function getLineGrossTotal(item: SaleLineItem): number {
  const lineTotal = Number(item.lineTotal) || 0;
  const lineDisc = Number(item.lineDiscountUsd) || 0;
  if (lineDisc > 0) {
    return round2(lineTotal + lineDisc);
  }
  const qty = Number(item.displayQty ?? item.qtyUnits) || 0;
  const origUnit = Number(item.originalUnitPrice ?? item.unitPrice) || 0;
  const computed = round2(qty * origUnit);
  return computed > lineTotal ? computed : lineTotal;
}

export function getSaleDiscountBreakdown(sale: Sale): {
  grossBeforeDiscountsUsd: number;
  lineDiscountUsd: number;
  cartDiscountUsd: number;
  totalDiscountUsd: number;
  discountPct: number;
  discountTypeLabel: string;
} {
  const lineDiscountUsd = round2(
    sale.items.reduce((s, it) => s + (Number(it.lineDiscountUsd) || 0), 0)
  );
  const cartDiscountUsd = round2(Number(sale.discountUsd) || 0);
  const totalDiscountUsd = round2(lineDiscountUsd + cartDiscountUsd);
  const subtotalAfterLines = round2(
    Number(sale.subtotalUsd) || sale.items.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0)
  );
  const grossBeforeDiscountsUsd = round2(subtotalAfterLines + lineDiscountUsd);
  const discountPct =
    grossBeforeDiscountsUsd > 0 ? round2((totalDiscountUsd / grossBeforeDiscountsUsd) * 100) : 0;

  let discountTypeLabel = '';
  if (cartDiscountUsd > 0) {
    if (sale.cartDiscountType === 'PERCENT' && Number(sale.cartDiscountValue) > 0) {
      discountTypeLabel = `${formatDiscountNumber(Number(sale.cartDiscountValue))}%`;
    } else {
      discountTypeLabel = `$${cartDiscountUsd.toFixed(2)}`;
    }
  } else if (lineDiscountUsd > 0) {
    discountTypeLabel = `${formatDiscountNumber(discountPct)}% (Line)`;
  }

  return {
    grossBeforeDiscountsUsd,
    lineDiscountUsd,
    cartDiscountUsd,
    totalDiscountUsd,
    discountPct,
    discountTypeLabel,
  };
}
