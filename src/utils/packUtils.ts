import { CurrencyCode } from '../types/retail';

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

export function formatStockUnitsAndPacks(stockUnits: number, packSize: number): string {
  const units = Number(stockUnits) || 0;
  const size = Math.max(1, Number(packSize) || 1);
  if (size <= 1) {
    return `${units} ${units === 1 ? 'unit' : 'units'}`;
  }
  const packs = Math.floor(units / size);
  const remainder = units % size;
  if (remainder === 0) {
    return `${units} units = ${packs} ${packs === 1 ? 'pack' : 'packs'}`;
  }
  return `${units} units = ${packs}p + ${remainder}u`;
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
