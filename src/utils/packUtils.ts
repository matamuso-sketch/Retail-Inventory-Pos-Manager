import { CurrencyCode, Product, UomUnitType } from '../types/retail';

export const UOM_OPTIONS: UomUnitType[] = [
  'Pcs',
  'Kgs',
  'Litres',
  'Grams',
  'Millilitres',
  'Metres',
  'Packs',
  'Boxes',
  'Each',
  'Bottles',
  'Bags',
];

const DECIMAL_UOM_SET = new Set([
  'kg',
  'kgs',
  'kilogram',
  'kilograms',
  'litre',
  'litres',
  'liter',
  'liters',
  'l',
  'ltr',
  'ltrs',
  'gram',
  'grams',
  'g',
  'gm',
  'gms',
  'millilitre',
  'millilitres',
  'milliliter',
  'milliliters',
  'ml',
  'metre',
  'metres',
  'meter',
  'meters',
  'm',
  'mtr',
  'mtrs',
]);

export function normalizeUomDisplay(uom?: string): string {
  const clean = String(uom || '').trim();
  if (!clean || clean.toLowerCase() === 'units') return 'Pcs';
  if (clean.toLowerCase() === 'kg') return 'Kgs';
  return clean;
}

export function isDecimalUom(uom?: string): boolean {
  const clean = String(uom || '').trim().toLowerCase();
  if (!clean) return false;
  return DECIMAL_UOM_SET.has(clean);
}

export function roundQtyForUom(qty: number, uom?: string): number {
  const safe = Math.max(0, Number(qty) || 0);
  if (isDecimalUom(uom)) {
    return Math.round((safe + Number.EPSILON) * 1000) / 1000;
  }
  return Math.round(safe);
}

export function roundSignedQtyForUom(qty: number, uom?: string): number {
  const safe = Number(qty) || 0;
  if (isDecimalUom(uom)) {
    return Math.round((safe + (safe >= 0 ? Number.EPSILON : -Number.EPSILON)) * 1000) / 1000;
  }
  return Math.round(safe);
}

export interface ResolvedSellingUnit {
  id: string;
  unitName: UomUnitType;
  conversionFactor: number;
  sellingPrice: number;
  barcode: string;
  isBase: boolean;
}

export function getProductSellingUnits(product: Product): ResolvedSellingUnit[] {
  const baseUnit: UomUnitType = product.baseUnit || 'Pcs';
  const baseOption: ResolvedSellingUnit = {
    id: 'base',
    unitName: baseUnit,
    conversionFactor: 1,
    sellingPrice: round2(Number(product.sellingPrice) || 0),
    barcode: product.barcode || '',
    isBase: true,
  };

  const extra = (product.sellingUnits || [])
    .filter((u) => Number(u.conversionFactor) > 0)
    .map((u) => ({
      id: u.id,
      unitName: u.unitName,
      conversionFactor: Number(u.conversionFactor) || 1,
      sellingPrice: round2(Number(u.sellingPrice) || 0),
      barcode: u.barcode || '',
      isBase: false,
    }));

  return [baseOption, ...extra];
}

export function getOrderGrvUnitOptions(product: Product): ResolvedSellingUnit[] {
  const base = getProductSellingUnits(product);
  const hasPacks = base.some((u) => u.unitName.toLowerCase() === 'packs');
  if (!hasPacks && (product.packSize || 1) > 1) {
    return [
      {
        id: 'legacy-pack',
        unitName: 'Packs',
        conversionFactor: product.packSize,
        sellingPrice: round2((product.sellingPrice || 0) * product.packSize),
        barcode: '',
        isBase: false,
      },
      ...base,
    ];
  }
  return base;
}

export function findProductAndUnitByQuery(
  products: Product[],
  rawBarcodeOrQuery: string
): { product: Product; unit: ResolvedSellingUnit } | null {
  const q = rawBarcodeOrQuery.trim().toLowerCase();
  if (!q) return null;
  for (const p of products) {
    if ((p.barcode || '').trim().toLowerCase() === q) {
      return { product: p, unit: getProductSellingUnits(p)[0] };
    }
    const extraMatch = (p.sellingUnits || []).find(
      (u) => (u.barcode || '').trim().toLowerCase() === q
    );
    if (extraMatch) {
      return {
        product: p,
        unit: {
          id: extraMatch.id,
          unitName: extraMatch.unitName,
          conversionFactor: Number(extraMatch.conversionFactor) || 1,
          sellingPrice: round2(Number(extraMatch.sellingPrice) || 0),
          barcode: extraMatch.barcode || '',
          isBase: false,
        },
      };
    }
  }
  return null;
}

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 10000) / 10000;
}

export function computeUnitCost(packCost: number, packSize: number): number {
  const safeSize = Math.max(1, Number(packSize) || 1);
  const safePackCost = Math.max(0, Number(packCost) || 0);
  return round4(safePackCost / safeSize);
}

export function computeWholePacks(stockUnits: number, packSize: number): number {
  const safeSize = Math.max(1, Number(packSize) || 1);
  return Math.floor((Number(stockUnits) || 0) / safeSize);
}

export function formatStockUnitsAndPacks(
  stockUnits: number,
  packSize: number,
  baseUnit: UomUnitType = 'Pcs'
): string {
  const units = Number(stockUnits) || 0;
  const formattedUnits = isDecimalUom(baseUnit)
    ? (Math.round(units * 100) / 100).toString()
    : String(Math.round(units));
  const label = normalizeUomDisplay(baseUnit);
  const size = Math.max(1, Number(packSize) || 1);
  const isDiscreteCount = !baseUnit || baseUnit === 'Units' || baseUnit === 'Pcs' || baseUnit === 'Each';
  if (size <= 1 || !isDiscreteCount) {
    return `${formattedUnits} ${label}`;
  }
  const packs = units >= 0 ? Math.floor(units / size) : Math.ceil(units / size);
  const remainder = Math.round((units - packs * size) * 100) / 100;
  if (remainder === 0) {
    return `${formattedUnits} ${label} = ${packs} ${packs === 1 ? 'pack' : 'packs'}`;
  }
  const packWord = Math.abs(packs) === 1 ? 'pack' : 'packs';
  return `${packs} ${packWord} + ${remainder} ${label} = ${formattedUnits} ${label}`;
}

export function formatUsd(amountUsd: number): string {
  const num = Number(amountUsd) || 0;
  const sign = num < 0 ? '-' : '';
  return `${sign}$${Math.abs(num).toFixed(2)}`;
}

export function convertFromUsd(
  amountUsd: number,
  currency: CurrencyCode,
  rates: Record<CurrencyCode, number>
): number {
  const rate = Math.max(0.0001, Number(rates[currency]) || 1);
  return round2((Number(amountUsd) || 0) * rate);
}

export function convertToUsd(
  amount: number,
  currency: CurrencyCode,
  rates: Record<CurrencyCode, number>
): number {
  const rate = Math.max(0.0001, Number(rates[currency]) || 1);
  return round2((Number(amount) || 0) / rate);
}

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode,
  rates: Record<CurrencyCode, number>
): string {
  if (currency === 'USD') return formatUsd(amountUsd);
  const val = convertFromUsd(amountUsd, currency, rates);
  return `${currency} ${val.toFixed(2)}`;
}

export function getTrialDaysLeft(trialEndsAt: string): number {
  const end = new Date(trialEndsAt).getTime();
  if (Number.isNaN(end)) return 0;
  const diff = end - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function computeGrossProfitStats(
  unitCost: number,
  sellingPrice: number
): { grossProfitDollar: number; grossProfitPct: number } {
  const safeCost = Math.max(0, Number(unitCost) || 0);
  const safeSelling = Math.max(0, Number(sellingPrice) || 0);
  const grossProfitDollar = round2(safeSelling - safeCost);
  if (safeSelling <= 0) {
    return {
      grossProfitDollar,
      grossProfitPct: safeCost > 0 ? -100 : 0,
    };
  }
  const grossProfitPct = round2(((safeSelling - safeCost) / safeSelling) * 100);
  return {
    grossProfitDollar,
    grossProfitPct,
  };
}

export function computeMarkupPct(unitCost: number, sellingPrice: number): number {
  const safeCost = Math.max(0, Number(unitCost) || 0);
  const safeSelling = Math.max(0, Number(sellingPrice) || 0);
  if (safeCost <= 0) return 0;
  return round2(((safeSelling - safeCost) / safeCost) * 100);
}

export function computeSellingFromMarkup(unitCost: number, markupPct: number): number {
  const safeCost = Math.max(0, Number(unitCost) || 0);
  const pct = Number(markupPct) || 0;
  return round2(Math.max(0, safeCost * (1 + pct / 100)));
}


