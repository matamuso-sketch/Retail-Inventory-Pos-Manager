import {
  BalanceAccountLeg,
  BalanceAccountType,
  BalanceAdjustmentReasonCategory,
  BalanceAdjustmentRecord,
} from '../types/retail';
import { BalanceSheetData } from './financialReports';
import { round2 } from './packUtils';

export type CashChannelAccount = 'CASH' | 'BANK' | 'MOBILE';
export type CorrectionOppositeAccount = BalanceAccountType | 'NONE';

export const BALANCE_ACCOUNT_LABELS: Record<BalanceAccountType | 'OPENING_LOCK', string> = {
  CASH: 'Cash',
  BANK: 'Bank',
  MOBILE: 'Mobile Money',
  CAPITAL: 'Capital',
  DRAWINGS: 'Drawings',
  LOANS_PAYABLE: 'Loans Payable',
  OPENING_LOCK: 'Opening Balances',
};

export function formatBalanceAccountLabel(account: BalanceAccountType | 'OPENING_LOCK'): string {
  return BALANCE_ACCOUNT_LABELS[account] || account;
}

export function getNextAdjustmentNumber(records: BalanceAdjustmentRecord[]): string {
  let maxNum = 0;
  records.forEach((rec) => {
    const match = /^ADJ-(\d+)$/i.exec((rec.adjustmentNumber || '').trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  return `ADJ-${String(maxNum + 1).padStart(3, '0')}`;
}

export function getAccountBalanceFromSheet(
  bs: BalanceSheetData,
  account: BalanceAccountType
): number {
  switch (account) {
    case 'CASH':
      return bs.cashOnHand;
    case 'BANK':
      return bs.bankBalance;
    case 'MOBILE':
      return bs.mobileMoneyBalance;
    case 'CAPITAL':
      return round2(bs.openingCapital + bs.capitalInjections);
    case 'DRAWINGS':
      return bs.drawings;
    case 'LOANS_PAYABLE':
      return bs.loansPayable;
    default:
      return 0;
  }
}

export interface AdjustmentLegInput {
  reasonCategory: BalanceAdjustmentReasonCategory;
  primaryAccount: BalanceAccountType;
  direction: 'INCREASE' | 'DECREASE';
  amountUsd: number;
  oppositeAccount?: CorrectionOppositeAccount;
}

export interface AdjustmentPreviewResult {
  legs: BalanceAccountLeg[];
  primaryLeg: BalanceAccountLeg | null;
  goesNegativeAccounts: Array<{ account: BalanceAccountType; newBalance: number }>;
  projectedAssets: number;
  projectedLiabilitiesAndEquity: number;
  projectedDifference: number;
  projectedIsBalanced: boolean;
}

function isAssetChannel(acc: BalanceAccountType): boolean {
  return acc === 'CASH' || acc === 'BANK' || acc === 'MOBILE';
}

function applyDeltaToBalanceSheetTotals(
  leg: BalanceAccountLeg,
  totals: { assets: number; liabEq: number }
) {
  const signed = leg.direction === 'INCREASE' ? leg.amountUsd : -leg.amountUsd;
  if (isAssetChannel(leg.account)) {
    totals.assets += signed;
  } else if (leg.account === 'CAPITAL' || leg.account === 'LOANS_PAYABLE') {
    totals.liabEq += signed;
  } else if (leg.account === 'DRAWINGS') {
    // Drawings increase reduces equity; Drawings decrease increases equity
    totals.liabEq -= signed;
  }
}

export function buildAdjustmentPreview(
  bs: BalanceSheetData,
  input: AdjustmentLegInput
): AdjustmentPreviewResult {
  const amt = round2(Math.max(0, Number(input.amountUsd) || 0));
  if (amt <= 0) {
    return {
      legs: [],
      primaryLeg: null,
      goesNegativeAccounts: [],
      projectedAssets: bs.totalAssets,
      projectedLiabilitiesAndEquity: bs.totalLiabilitiesAndEquity,
      projectedDifference: bs.difference,
      projectedIsBalanced: bs.isBalanced,
    };
  }

  const mkLeg = (
    account: BalanceAccountType,
    direction: 'INCREASE' | 'DECREASE'
  ): BalanceAccountLeg => {
    const before = getAccountBalanceFromSheet(bs, account);
    const after = round2(direction === 'INCREASE' ? before + amt : before - amt);
    return {
      account,
      direction,
      amountUsd: amt,
      balanceBeforeUsd: before,
      balanceAfterUsd: after,
    };
  };

  let legs: BalanceAccountLeg[] = [];

  switch (input.reasonCategory) {
    case 'Owner Capital Injection': {
      const cashChannel: CashChannelAccount = isAssetChannel(input.primaryAccount)
        ? (input.primaryAccount as CashChannelAccount)
        : 'CASH';
      legs = [mkLeg(cashChannel, 'INCREASE'), mkLeg('CAPITAL', 'INCREASE')];
      break;
    }
    case 'Owner Drawings': {
      const cashChannel: CashChannelAccount = isAssetChannel(input.primaryAccount)
        ? (input.primaryAccount as CashChannelAccount)
        : 'CASH';
      legs = [mkLeg('DRAWINGS', 'INCREASE'), mkLeg(cashChannel, 'DECREASE')];
      break;
    }
    case 'Cash Deposit to Bank': {
      legs = [mkLeg('CASH', 'DECREASE'), mkLeg('BANK', 'INCREASE')];
      break;
    }
    case 'Bank Withdrawal to Cash': {
      legs = [mkLeg('BANK', 'DECREASE'), mkLeg('CASH', 'INCREASE')];
      break;
    }
    case 'EcoCash to Cash': {
      legs = [mkLeg('MOBILE', 'DECREASE'), mkLeg('CASH', 'INCREASE')];
      break;
    }
    case 'Cash to EcoCash': {
      legs = [mkLeg('CASH', 'DECREASE'), mkLeg('MOBILE', 'INCREASE')];
      break;
    }
    case 'Loan Received': {
      const cashChannel: CashChannelAccount = isAssetChannel(input.primaryAccount)
        ? (input.primaryAccount as CashChannelAccount)
        : 'CASH';
      legs = [mkLeg(cashChannel, 'INCREASE'), mkLeg('LOANS_PAYABLE', 'INCREASE')];
      break;
    }
    case 'Loan Repayment': {
      const cashChannel: CashChannelAccount = isAssetChannel(input.primaryAccount)
        ? (input.primaryAccount as CashChannelAccount)
        : 'CASH';
      legs = [mkLeg(cashChannel, 'DECREASE'), mkLeg('LOANS_PAYABLE', 'DECREASE')];
      break;
    }
    case 'Correction of Error':
    case 'Other': {
      const primaryLeg = mkLeg(input.primaryAccount, input.direction);
      const opp = input.oppositeAccount;
      if (!opp || opp === 'NONE' || opp === input.primaryAccount) {
        legs = [primaryLeg];
      } else {
        // Compute balancing direction on opposite account:
        // If primary changes Assets by +delta, opposite must change Assets by -delta OR Equity/Liab by +delta.
        // If primary changes Equity/Liab by +delta, opposite must change Assets by +delta OR Equity/Liab by -delta.
        const primaryAssetSigned = isAssetChannel(input.primaryAccount)
          ? input.direction === 'INCREASE'
            ? 1
            : -1
          : input.primaryAccount === 'DRAWINGS'
          ? input.direction === 'INCREASE'
            ? -1
            : 1
          : input.direction === 'INCREASE'
          ? 1
          : -1;

        const oppIsAsset = isAssetChannel(opp);
        const oppIsSameSideAsset = isAssetChannel(input.primaryAccount) && oppIsAsset;
        const oppIsSameSideEqLiab = !isAssetChannel(input.primaryAccount) && !oppIsAsset;

        let oppDir: 'INCREASE' | 'DECREASE';
        if (oppIsSameSideAsset || oppIsSameSideEqLiab) {
          // Moving value between two accounts on same side of equation (or Capital <-> Drawings)
          const targetEqSign = -primaryAssetSigned;
          if (opp === 'DRAWINGS') {
            oppDir = targetEqSign < 0 ? 'INCREASE' : 'DECREASE';
          } else {
            oppDir = targetEqSign > 0 ? 'INCREASE' : 'DECREASE';
          }
        } else {
          // Opposite sides of equation (Asset <-> Capital/Loans/Drawings)
          if (opp === 'DRAWINGS') {
            oppDir = primaryAssetSigned < 0 ? 'INCREASE' : 'DECREASE';
          } else {
            oppDir = primaryAssetSigned > 0 ? 'INCREASE' : 'DECREASE';
          }
        }
        legs = [primaryLeg, mkLeg(opp, oppDir)];
      }
      break;
    }
  }

  const totals = {
    assets: bs.totalAssets,
    liabEq: bs.totalLiabilitiesAndEquity,
  };
  const goesNegativeAccounts: Array<{ account: BalanceAccountType; newBalance: number }> = [];

  legs.forEach((leg) => {
    applyDeltaToBalanceSheetTotals(leg, totals);
    if (leg.balanceAfterUsd < -0.005) {
      goesNegativeAccounts.push({
        account: leg.account,
        newBalance: leg.balanceAfterUsd,
      });
    }
  });

  const projectedAssets = round2(totals.assets);
  const projectedLiabilitiesAndEquity = round2(totals.liabEq);
  const projectedDifference = round2(projectedAssets - projectedLiabilitiesAndEquity);
  const projectedIsBalanced = Math.abs(projectedDifference) < 0.01;

  return {
    legs,
    primaryLeg: legs[0] || null,
    goesNegativeAccounts,
    projectedAssets,
    projectedLiabilitiesAndEquity,
    projectedDifference,
    projectedIsBalanced,
  };
}

export function buildReversalLegs(
  bs: BalanceSheetData,
  original: BalanceAdjustmentRecord
): BalanceAccountLeg[] {
  return (original.legs || []).map((origLeg) => {
    const revDir: 'INCREASE' | 'DECREASE' =
      origLeg.direction === 'INCREASE' ? 'DECREASE' : 'INCREASE';
    const before = getAccountBalanceFromSheet(bs, origLeg.account);
    const amt = round2(origLeg.amountUsd);
    const after = round2(revDir === 'INCREASE' ? before + amt : before - amt);
    return {
      account: origLeg.account,
      direction: revDir,
      amountUsd: amt,
      balanceBeforeUsd: before,
      balanceAfterUsd: after,
    };
  });
}

export function isReversibleAdjustment(record: BalanceAdjustmentRecord): boolean {
  return (
    record.eventType === 'ADJUSTMENT' &&
    record.approvalStatus === 'APPROVED' &&
    !record.isReversed &&
    (record.legs || []).length > 0
  );
}
