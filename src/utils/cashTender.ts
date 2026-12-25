import { CurrencyCode, PaymentMethod, Sale, SaleTender } from '../types/retail';
import { convertFromUsd, convertToUsd, formatUsd, round2 } from './packUtils';

export type CashTenderStatus = 'NONE' | 'EXACT_BLANK' | 'EXACT' | 'CHANGE' | 'SHORT';

export interface CashTenderSummary {
  status: CashTenderStatus;
  currency: CurrencyCode;
  dueUsd: number;
  dueInCurrency: number;
  hasInput: boolean;
  tenderedInCurrency: number;
  tenderedUsd: number;
  changeInCurrency: number;
  changeUsd: number;
  shortByInCurrency: number;
  shortByUsd: number;
  isShortForCash: boolean;
}

export function formatAmountInCurrency(amount: number, currency: CurrencyCode): string {
  const safe = round2(Number(amount) || 0);
  if (currency === 'USD') return formatUsd(safe);
  return `${currency} ${safe.toFixed(2)}`;
}

export function computeCashTenderSummary({
  remainingDueUsd,
  method,
  currency,
  tenderInput,
  rates,
}: {
  remainingDueUsd: number;
  method: PaymentMethod;
  currency: CurrencyCode;
  tenderInput: string;
  rates: Record<CurrencyCode, number>;
}): CashTenderSummary {
  const dueUsd = round2(Math.max(0, Number(remainingDueUsd) || 0));
  const dueInCurrency = convertFromUsd(dueUsd, currency, rates);
  const trimmed = tenderInput.trim();
  const parsed = trimmed === '' ? NaN : Number(trimmed);
  const hasInput = trimmed !== '' && Number.isFinite(parsed) && parsed >= 0;
  const tenderedInCurrency = hasInput ? round2(parsed) : 0;
  const tenderedUsd = hasInput ? convertToUsd(tenderedInCurrency, currency, rates) : 0;

  if (method !== 'Cash' || dueUsd <= 0.004) {
    return {
      status: 'NONE',
      currency,
      dueUsd,
      dueInCurrency,
      hasInput,
      tenderedInCurrency,
      tenderedUsd,
      changeInCurrency: 0,
      changeUsd: 0,
      shortByInCurrency: 0,
      shortByUsd: 0,
      isShortForCash: false,
    };
  }

  if (!hasInput) {
    return {
      status: 'EXACT_BLANK',
      currency,
      dueUsd,
      dueInCurrency,
      hasInput: false,
      tenderedInCurrency: 0,
      tenderedUsd: 0,
      changeInCurrency: 0,
      changeUsd: 0,
      shortByInCurrency: 0,
      shortByUsd: 0,
      isShortForCash: false,
    };
  }

  const diffInCurrency = round2(tenderedInCurrency - dueInCurrency);
  const diffUsd = round2(tenderedUsd - dueUsd);

  if (diffInCurrency < -0.009) {
    return {
      status: 'SHORT',
      currency,
      dueUsd,
      dueInCurrency,
      hasInput: true,
      tenderedInCurrency,
      tenderedUsd,
      changeInCurrency: 0,
      changeUsd: 0,
      shortByInCurrency: round2(Math.abs(diffInCurrency)),
      shortByUsd: round2(Math.abs(diffUsd)),
      isShortForCash: true,
    };
  }

  if (Math.abs(diffInCurrency) <= 0.009) {
    return {
      status: 'EXACT',
      currency,
      dueUsd,
      dueInCurrency,
      hasInput: true,
      tenderedInCurrency,
      tenderedUsd,
      changeInCurrency: 0,
      changeUsd: 0,
      shortByInCurrency: 0,
      shortByUsd: 0,
      isShortForCash: false,
    };
  }

  return {
    status: 'CHANGE',
    currency,
    dueUsd,
    dueInCurrency,
    hasInput: true,
    tenderedInCurrency,
    tenderedUsd,
    changeInCurrency: diffInCurrency,
    changeUsd: round2(Math.max(0, diffUsd)),
    shortByInCurrency: 0,
    shortByUsd: 0,
    isShortForCash: false,
  };
}

export function getSalePaymentMeta(sale: Sale): {
  methodsLabel: string;
  currencyLabel: string;
  primaryCurrency: CurrencyCode;
  tenderedDisplay: string;
  changeDisplay: string;
  hasCashTender: boolean;
  isSingleCashSale: boolean;
  totalTenderedUsd: number;
} {
  const tenders: SaleTender[] = sale.tenders || [];
  const methodsSet = new Set<string>();
  tenders.forEach((t) => methodsSet.add(t.method));
  if ((sale.creditChargedUsd || 0) > 0) methodsSet.add('Credit');
  if ((sale.depositUsedUsd || 0) > 0) methodsSet.add('Deposit');
  const methodsLabel =
    methodsSet.size > 0 ? Array.from(methodsSet).join(' + ') : 'Cash';

  const currencies = Array.from(new Set(tenders.map((t) => t.currency)));
  const primaryCurrency: CurrencyCode = currencies[0] || 'USD';
  const currencyLabel = currencies.length > 0 ? currencies.join(' / ') : 'USD';

  const cashTenders = tenders.filter((t) => t.method === 'Cash');
  const hasCashTender = cashTenders.length > 0;
  const isSingleCashSale =
    tenders.length === 1 &&
    tenders[0].method === 'Cash' &&
    (sale.creditChargedUsd || 0) <= 0 &&
    (sale.depositUsedUsd || 0) <= 0;
  const totalTenderedUsd = round2(
    tenders.reduce((sum, t) => sum + (Number(t.amountUsd) || 0), 0)
  );

  let tenderedDisplay = formatUsd(totalTenderedUsd);
  let changeDisplay = formatUsd(sale.changeUsd || 0);

  if (currencies.length === 1 && primaryCurrency !== 'USD') {
    const sumInCur = round2(
      tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    );
    const rate =
      totalTenderedUsd > 0.0001 ? sumInCur / totalTenderedUsd : 1;
    const changeInCur = round2((sale.changeUsd || 0) * rate);
    tenderedDisplay = `${formatAmountInCurrency(sumInCur, primaryCurrency)} (${formatUsd(totalTenderedUsd)})`;
    changeDisplay =
      (sale.changeUsd || 0) > 0
        ? `${formatAmountInCurrency(changeInCur, primaryCurrency)} (${formatUsd(sale.changeUsd || 0)})`
        : formatAmountInCurrency(0, primaryCurrency);
  }

  return {
    methodsLabel,
    currencyLabel,
    primaryCurrency,
    tenderedDisplay,
    changeDisplay,
    hasCashTender,
    isSingleCashSale,
    totalTenderedUsd,
  };
}
