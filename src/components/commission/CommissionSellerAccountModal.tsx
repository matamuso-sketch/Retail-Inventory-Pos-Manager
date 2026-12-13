import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  DollarSign,
  FileText,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
  CommissionSeller,
} from '../../types/retail';
import {
  buildWhatsAppShareUrl,
  formatSellerBalanceStatus,
  getDispatchOutstandingValueUsd,
} from '../../utils/commissionUtils';
import { formatUsd, round2 } from '../../utils/packUtils';
import { CommissionSlipModal, CommissionSlipPayload } from './CommissionSlipModal';

interface CommissionSellerAccountModalProps {
  seller: CommissionSeller;
  onClose: () => void;
  onOpenReturnBalance: (dispatch: CommissionDispatch) => void;
}

type HistoryEvent =
  | {
      kind: 'DISPATCH';
      id: string;
      dateIso: string;
      dispatch: CommissionDispatch;
    }
  | {
      kind: 'BALANCE';
      id: string;
      dateIso: string;
      record: CommissionDispatchBalanceRecord;
    }
  | {
      kind: 'SETTLEMENT';
      id: string;
      dateIso: string;
      direction: 'SELLER_PAID_SHOP' | 'SHOP_PAID_SELLER';
      amountUsd: number;
      method: string;
      note?: string;
      recordedBy: string;
    };

export const CommissionSellerAccountModal: React.FC<CommissionSellerAccountModalProps> = ({
  seller,
  onClose,
  onOpenReturnBalance,
}) => {
  const {
    shopProfile,
    commissionDispatches,
    recordCommissionSellerSettlement,
  } = useRetail();

  const [slipModal, setSlipModal] = useState<CommissionSlipPayload | null>(null);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleAmt, setSettleAmt] = useState('');
  const [settleMethod, setSettleMethod] = useState<'Cash' | 'EcoCash'>('Cash');
  const [settleNote, setSettleNote] = useState('');
  const [settleError, setSettleError] = useState<string | null>(null);

  const sellerDispatches = useMemo(
    () => commissionDispatches.filter((d) => d.sellerId === seller.id),
    [commissionDispatches, seller.id]
  );

  const metrics = useMemo(() => {
    let stockHoldingUsd = 0;
    let totalSoldUsd = 0;
    let totalCommissionUsd = 0;
    let totalShortageUsd = 0;

    sellerDispatches.forEach((d) => {
      if (d.status !== 'CLOSED') {
        stockHoldingUsd += getDispatchOutstandingValueUsd(d);
      }
      (d.balances || []).forEach((b) => {
        totalSoldUsd += b.totalSoldValueUsd;
        totalCommissionUsd += b.commissionEarnedUsd;
        if (!b.shortageForgiven) {
          totalShortageUsd += b.shortageUsd;
        }
      });
    });

    return {
      stockHoldingUsd: round2(stockHoldingUsd),
      totalSoldUsd: round2(totalSoldUsd),
      totalCommissionUsd: round2(totalCommissionUsd),
      totalShortageUsd: round2(totalShortageUsd),
    };
  }, [sellerDispatches]);

  const timeline = useMemo<HistoryEvent[]>(() => {
    const events: HistoryEvent[] = [];
    sellerDispatches.forEach((d) => {
      events.push({
        kind: 'DISPATCH',
        id: `ev-dsp-${d.id}`,
        dateIso: d.createdAt,
        dispatch: d,
      });
      (d.balances || []).forEach((b) => {
        events.push({
          kind: 'BALANCE',
          id: `ev-bal-${b.id}`,
          dateIso: b.balancedAt,
          record: b,
        });
      });
    });
    (seller.settlements || []).forEach((st) => {
      events.push({
        kind: 'SETTLEMENT',
        id: `ev-set-${st.id}`,
        dateIso: st.createdAt,
        direction: st.direction,
        amountUsd: st.amountUsd,
        method: st.method,
        note: st.note,
        recordedBy: st.recordedBy,
      });
    });
    return events.sort(
      (a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
    );
  }, [sellerDispatches, seller.settlements]);

  const balStatus = formatSellerBalanceStatus(seller.balanceOwedUsd);

  const handleOpenSettle = () => {
    setSettleError(null);
    setSettleAmt(
      Math.abs(seller.balanceOwedUsd) > 0.005
        ? Math.abs(seller.balanceOwedUsd).toFixed(2)
        : ''
    );
    setSettleOpen(true);
  };

  const handleSaveSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    setSettleError(null);
    const direction =
      seller.balanceOwedUsd < 0 ? 'SELLER_PAID_SHOP' : 'SHOP_PAID_SELLER';
    const res = recordCommissionSellerSettlement({
      sellerId: seller.id,
      direction,
      amountUsd: Number(settleAmt) || 0,
      method: settleMethod,
      note: settleNote,
    });
    if (!res.ok) {
      setSettleError(res.error || 'Could not record payment.');
      return;
    }
    setSettleOpen(false);
    setSettleAmt('');
    setSettleNote('');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-4 pr-0.5">
        {/* Top Seller Header */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Sellers</span>
            </button>

            <div className="flex items-center gap-2">
              <a
                href={`tel:${seller.phone}`}
                className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[12px] font-bold flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>Call</span>
              </a>
              <a
                href={buildWhatsAppShareUrl(
                  seller.phone,
                  `Hello ${seller.name}, Commission Account Update: ${balStatus.label}, Stock Holding ${formatUsd(
                    metrics.stockHoldingUsd
                  )}.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-[18px] font-black text-white">{seller.name}</h2>
              <p className="text-[12px] font-mono text-neutral-400">
                {seller.phone} · Commission {seller.commissionPct}%
              </p>
            </div>

            {Math.abs(seller.balanceOwedUsd) > 0.005 && (
              <button
                type="button"
                onClick={handleOpenSettle}
                className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>
                  {seller.balanceOwedUsd < 0 ? 'Receive Payment' : 'Pay Seller'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="bg-amber-950/35 border border-amber-700/70 rounded-xl p-2.5">
            <span className="text-[11px] text-amber-200 block">Stock Holding</span>
            <span className="text-[16px] font-mono font-black text-amber-400">
              {formatUsd(metrics.stockHoldingUsd)}
            </span>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 block">Total Sold</span>
            <span className="text-[16px] font-mono font-black text-white">
              {formatUsd(metrics.totalSoldUsd)}
            </span>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 block">Total Commission</span>
            <span className="text-[16px] font-mono font-black text-emerald-400">
              {formatUsd(metrics.totalCommissionUsd)}
            </span>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
            <span className="text-[11px] text-neutral-400 block">Total Shortage</span>
            <span className="text-[16px] font-mono font-black text-rose-400">
              {formatUsd(metrics.totalShortageUsd)}
            </span>
          </div>

          <div
            className={`col-span-2 sm:col-span-1 rounded-xl p-2.5 border ${
              balStatus.tone === 'red'
                ? 'bg-rose-950/45 border-rose-700'
                : balStatus.tone === 'green'
                ? 'bg-emerald-950/45 border-emerald-700'
                : 'bg-neutral-900 border-neutral-800'
            }`}
          >
            <span className="text-[11px] text-neutral-300 block">Current Balance</span>
            <span
              className={`text-[14px] font-mono font-black block ${
                balStatus.tone === 'red'
                  ? 'text-rose-400'
                  : balStatus.tone === 'green'
                  ? 'text-emerald-400'
                  : 'text-white'
              }`}
            >
              {balStatus.label}
            </span>
          </div>
        </div>

        {/* Chronological History */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2">
          <div className="text-[13px] font-bold text-white">
            Account History ({timeline.length})
          </div>

          {timeline.length === 0 ? (
            <p className="text-[12px] text-neutral-500 py-4 text-center">
              No dispatches or returns recorded for this seller yet.
            </p>
          ) : (
            <div className="space-y-2">
              {timeline.map((ev) => {
                if (ev.kind === 'DISPATCH') {
                  const d = ev.dispatch;
                  const outstanding = getDispatchOutstandingValueUsd(d);
                  return (
                    <div
                      key={ev.id}
                      onClick={() => setSlipModal({ type: 'DISPATCH', dispatch: d })}
                      className="bg-neutral-950 hover:bg-neutral-800/70 border border-neutral-800 rounded-xl p-2.5 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-mono font-extrabold text-amber-300">
                            {d.dispatchNumber} Issue Out {formatUsd(d.totalValueUsd)}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-neutral-400">
                            {d.status === 'OPEN'
                              ? 'Open'
                              : d.status === 'PARTIALLY_RETURNED'
                              ? `Partial (${formatUsd(outstanding)} out)`
                              : 'Closed'}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-400 font-mono">
                          {new Date(d.createdAt).toLocaleString()} · {d.totalQty} items · By{' '}
                          {d.issuedBy}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {d.status !== 'CLOSED' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenReturnBalance(d);
                            }}
                            className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Return
                          </button>
                        )}
                        <FileText className="w-4 h-4 text-neutral-500" />
                      </div>
                    </div>
                  );
                }

                if (ev.kind === 'BALANCE') {
                  const r = ev.record;
                  return (
                    <div
                      key={ev.id}
                      onClick={() => setSlipModal({ type: 'BALANCE', record: r })}
                      className="bg-neutral-950 hover:bg-neutral-800/70 border border-neutral-800 rounded-xl p-2.5 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-white">
                          Return ({r.dispatchNumber}) Sold {formatUsd(r.totalSoldValueUsd)}
                          {r.shortageUsd > 0
                            ? `, Shortage ${formatUsd(r.shortageUsd)}${
                                r.shortageForgiven ? ' (Forgiven)' : ''
                              }`
                            : ''}
                          , Comm {formatUsd(r.commissionEarnedUsd)}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400">
                          {new Date(r.balancedAt).toLocaleString()} · Cash{' '}
                          {formatUsd(r.cashReceivedUsd)} + EcoCash{' '}
                          {formatUsd(r.ecocashReceivedUsd)} · Bal{' '}
                          <span
                            className={
                              r.balanceAfterUsd < -0.005
                                ? 'text-rose-400 font-bold'
                                : r.balanceAfterUsd > 0.005
                                ? 'text-emerald-400 font-bold'
                                : 'text-white'
                            }
                          >
                            {r.balanceAfterUsd < -0.005
                              ? `-${formatUsd(Math.abs(r.balanceAfterUsd))}`
                              : formatUsd(r.balanceAfterUsd)}
                          </span>
                        </div>
                      </div>
                      <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                    </div>
                  );
                }

                return (
                  <div
                    key={ev.id}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-emerald-300">
                        {ev.direction === 'SELLER_PAID_SHOP'
                          ? `Seller Paid Shop ${formatUsd(ev.amountUsd)}`
                          : `Shop Paid Seller ${formatUsd(ev.amountUsd)}`}{' '}
                        ({ev.method})
                      </div>
                      <div className="text-[11px] font-mono text-neutral-400">
                        {new Date(ev.dateIso).toLocaleString()} · By {ev.recordedBy}
                        {ev.note ? ` · ${ev.note}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Direct Balance Settlement Modal */}
      {settleOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <form
            onSubmit={handleSaveSettlement}
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">
                {seller.balanceOwedUsd < 0
                  ? 'Receive Payment from Seller'
                  : 'Pay Commission Balance to Seller'}
              </h3>
              <button
                type="button"
                onClick={() => setSettleOpen(false)}
                className="w-7 h-7 rounded-lg bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {settleError && (
              <div className="bg-rose-950/60 border border-rose-700 text-rose-200 rounded-xl px-3 py-2 text-[12px] font-semibold">
                {settleError}
              </div>
            )}
            <div>
              <label className="text-[12px] font-semibold text-neutral-300 block mb-1">
                Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={settleAmt}
                onChange={(e) => setSettleAmt(e.target.value)}
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 font-mono font-bold text-[15px] text-white"
              />
            </div>
            <div>
              <label className="text-[12px] font-semibold text-neutral-300 block mb-1">
                Payment Method
              </label>
              <select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value as 'Cash' | 'EcoCash')}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[13px] text-white"
              >
                <option value="Cash">Cash</option>
                <option value="EcoCash">EcoCash</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-neutral-300 block mb-1">
                Note (Optional)
              </label>
              <input
                type="text"
                value={settleNote}
                onChange={(e) => setSettleNote(e.target.value)}
                placeholder="Reference or note"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[12px] text-white"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSettleOpen(false)}
                className="flex-1 min-h-[40px] bg-neutral-800 text-neutral-200 rounded-xl text-[13px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold cursor-pointer"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      <CommissionSlipModal
        slip={slipModal}
        shopProfile={shopProfile}
        onClose={() => setSlipModal(null)}
      />
    </div>
  );
};
