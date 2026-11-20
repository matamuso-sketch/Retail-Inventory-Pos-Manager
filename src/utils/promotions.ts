import { Product, Promotion, PromotionStatus } from '../types/retail';
import { round2 } from './packUtils';
import { toLocalDateKey } from './stockReport';

export function resolveEffectivePromoStatus(
  promo: Promotion,
  todayKey = toLocalDateKey(new Date().toISOString())
): PromotionStatus {
  if (promo.status === 'REJECTED') return 'REJECTED';
  if (promo.dateTo && promo.dateTo < todayKey) return 'EXPIRED';
  return promo.status;
}

export function isPromoActiveOnDate(
  promo: Promotion,
  todayKey = toLocalDateKey(new Date().toISOString())
): boolean {
  if (promo.status !== 'APPROVED') return false;
  if (promo.dateFrom && todayKey < promo.dateFrom) return false;
  if (promo.dateTo && todayKey > promo.dateTo) return false;
  return true;
}

export function findActivePromoForProduct(
  product: Product,
  promotions: Promotion[],
  todayKey = toLocalDateKey(new Date().toISOString())
): Promotion | null {
  for (const promo of promotions) {
    if (!isPromoActiveOnDate(promo, todayKey)) continue;
    if (promo.productIds && promo.productIds.includes(product.id)) {
      return promo;
    }
    if (
      (!promo.productIds || promo.productIds.length === 0) &&
      promo.departmentFilter &&
      promo.departmentFilter !== 'ALL' &&
      (product.category || '').trim().toLowerCase() === promo.departmentFilter.trim().toLowerCase()
    ) {
      if (
        !promo.subDepartmentFilter ||
        promo.subDepartmentFilter === 'ALL' ||
        (product.subCategory || '').trim().toLowerCase() ===
          promo.subDepartmentFilter.trim().toLowerCase()
      ) {
        return promo;
      }
    }
  }
  return null;
}

export interface PromoLinePricing {
  hasActivePromo: boolean;
  promo: Promotion | null;
  originalUnitPrice: number;
  effectiveUnitPrice: number;
  lineTotalBeforeManualDiscount: number;
  promoLabel: string;
}

export function computePromoLinePricing({
  product,
  unitSellingPrice,
  qtyInSelectedUnit,
  conversionFactor,
  promotions,
  todayKey = toLocalDateKey(new Date().toISOString()),
}: {
  product: Product;
  unitSellingPrice: number;
  qtyInSelectedUnit: number;
  conversionFactor: number;
  promotions: Promotion[];
  todayKey?: string;
}): PromoLinePricing {
  const safeBaseUnitPrice = Math.max(0, round2(Number(unitSellingPrice) || 0));
  const qty = Math.max(0, Number(qtyInSelectedUnit) || 0);
  const promo = findActivePromoForProduct(product, promotions, todayKey);

  if (!promo) {
    return {
      hasActivePromo: false,
      promo: null,
      originalUnitPrice: safeBaseUnitPrice,
      effectiveUnitPrice: safeBaseUnitPrice,
      lineTotalBeforeManualDiscount: round2(qty * safeBaseUnitPrice),
      promoLabel: '',
    };
  }

  if (promo.type === 'PERCENT_DISCOUNT') {
    const pct = Math.min(100, Math.max(0, Number(promo.discountValue) || 0));
    const effective = round2(safeBaseUnitPrice * (1 - pct / 100));
    return {
      hasActivePromo: true,
      promo,
      originalUnitPrice: safeBaseUnitPrice,
      effectiveUnitPrice: effective,
      lineTotalBeforeManualDiscount: round2(qty * effective),
      promoLabel: `PROMO -${pct}%`,
    };
  }

  if (promo.type === 'FIXED_PRICE') {
    const fixedBasePrice = Math.max(0, round2(Number(promo.discountValue) || 0));
    // If selling a non-base unit (e.g., Pack of 12), scale fixed promo price proportionally or by factor
    const promoRatio =
      product.sellingPrice > 0 ? fixedBasePrice / product.sellingPrice : 1;
    const effective =
      conversionFactor === 1
        ? fixedBasePrice
        : round2(Math.min(fixedBasePrice * conversionFactor, safeBaseUnitPrice * promoRatio));
    return {
      hasActivePromo: true,
      promo,
      originalUnitPrice: safeBaseUnitPrice,
      effectiveUnitPrice: effective,
      lineTotalBeforeManualDiscount: round2(qty * effective),
      promoLabel: 'PROMO',
    };
  }

  // BUY_X_GET_Y
  const buyQty = Math.max(1, Math.floor(Number(promo.buyQty) || 1));
  const getQty = Math.max(1, Math.floor(Number(promo.getQty) || 1));
  const cycle = buyQty + getQty;
  const fullCycles = Math.floor(qty / cycle);
  const rem = Math.max(0, qty - fullCycles * cycle);
  const paidCount = fullCycles * buyQty + Math.min(rem, buyQty);
  const lineTotal = round2(paidCount * safeBaseUnitPrice);
  const effectiveUnitPrice = qty > 0 ? round2(lineTotal / qty) : safeBaseUnitPrice;

  return {
    hasActivePromo: true,
    promo,
    originalUnitPrice: safeBaseUnitPrice,
    effectiveUnitPrice,
    lineTotalBeforeManualDiscount: lineTotal,
    promoLabel: `PROMO Buy ${buyQty} Get ${getQty}`,
  };
}
