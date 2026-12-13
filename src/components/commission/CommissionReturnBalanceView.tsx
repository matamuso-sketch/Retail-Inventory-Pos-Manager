import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  MessageCircle,
  Printer,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
} from '../../types/retail';
import {
  buildCommissionBalanceWhatsAppText,
  buildWhatsAppShareUrl,
  computeCommissionBalanceSummary,
  getDispatchLineRemainingQty,
} from '../../utils/commissionUtils';
import { buildCommissionBalanceEscPos, loadPrinterSettings } from '../../utils/bluetoothPrinter';
import { formatUsd, isDecimalUom, normalizeUomDisplay, round2 } from '../../utils/packUtils';
import { PrintActionButton } from '../common/PrintActionControl';
import { CommissionSlipModal, CommissionSlipPayload } from './CommissionSlipModal';

interface CommissionReturnBalanceViewProps {
  dispatch: CommissionDispatch;
  onBack: () => void;
  onDone: () => void;
}

interface LineEditState {
  returnedInput: string;
  soldInput: string;
}

export const CommissionReturnBalanceView: React.FC<CommissionReturnBalanceViewProps> = ({
  dispatch,
  onBack,
  onDone,
}) => {
  const {
    shopProfile,
    activeUser,
    commissionSellers,
    verifyOwnerAdminPin,
    saveCommissionReturnBalance,
  } = useRetail();

  const seller = useMemo(
    () => commissionSellers.find((s) => s.id === dispatch.sellerId) || null,
    [commissionSellers, dispatch.sellerId]
  );

  const isCurrentUserAdmin = activeUser?.role === 'ADMIN';

  const [isPartialMode, setIsPartialMode] = useState(false);
  const [lineEdits, setLineEdits] = useState<Record<number, LineEditState>>(() => {
    const init: Record<number, LineEditState> = {};
    dispatch.items.forEach((it, idx) => {
      const rem = getDispatchLineRemainingQty(it);
      init[idx] = {
        returnedInput: '0',
        soldInput: String(rem),
      };
    });
    return init;
  });

  const [cashInput, setCashInput] = useState('');
  const [ecocashInput, setEcocashInput] = useState('');
  const [commissionPctInput, setCommissionPctInput] = useState(
    String(dispatch.commissionPct ?? seller?.commissionPct ?? 10)
  );
  const [shortageForgiven, setShortageForgiven] = useState(false);
  const [payToSellerNow, setPayToSellerNow] = useState(false);
  const [note, setNote] = useState('');

  // Owner PIN verification gate (required for Cashiers/Managers to forgive shortage or edit Commission %)
  const [ownerVerifiedName, setOwnerVerifiedName] = useState<string | null>(
    isCurrentUserAdmin ? activeUser?.displayName || 'Owner' : null
  );
  const [pinModalAction, setPinModalAction] = useState<
    'FORGIVE_SHORTAGE' | 'EDIT_COMMISSION' | null
  >(null);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const [commissionEditUnlocked, setCommissionEditUnlocked] = useState(isCurrentUserAdmin);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<CommissionDispatchBalanceRecord | null>(null);
  const [slipModal, setSlipModal] = useState<CommissionSlipPayload | null>(null);
  const [printStatus, setPrintStatus] = useState<string | null>(null);

  const parsedLines = useMemo(() => {
    return dispatch.items.map((line, idx) => {
      const remainingQty = getDispatchLineRemainingQty(line);
      const edit = lineEdits[idx] || { returnedInput: '0', soldInput: String(remainingQty) };
      const rawRet = Math.max(0, Number(edit.returnedInput) || 0);
      const retQty = Math.min(remainingQty, rawRet);
      const maxSold = Math.max(0, remainingQty - retQty);
      const soldQty = isPartialMode
        ? Math.min(maxSold, Math.max(0, Number(edit.soldInput) || 0))
        : maxSold;
      const stillOutQty = Math.max(0, Math.round((remainingQty - retQty - soldQty) * 1000) / 1000);

      return {
        index: idx,
        line,
        remainingQty,
        retQty,
        soldQty,
        stillOutQty,
        soldValueUsd: round2(soldQty * line.sellingPriceAtDispatch),
      };
    });
  }, [dispatch.items, lineEdits, isPartialMode]);

  const summary = useMemo(() => {
    const pct = Math.max(0, Math.min(100, Number(commissionPctInput) || 0));
    return computeCommissionBalanceSummary({
      lines: parsedLines.map((p) => ({
        remainingQty: p.remainingQty,
        returnedQty: p.retQty,
        soldQty: p.soldQty,
        sellingPrice: p.line.sellingPriceAtDispatch,
      })),
      cashReceivedUsd: Math.max(0, Number(cashInput) || 0),
      ecocashReceivedUsd: Math.max(0, Number(ecocashInput) || 0),
      commissionPct: pct,
      shortageForgiven,
      previousBalanceUsd: seller?.balanceOwedUsd || 0,
      payToSellerNow,
    });
  }, [
    parsedLines,
    cashInput,
    ecocashInput,
    commissionPctInput,
    shortageForgiven,
    seller?.balanceOwedUsd,
    payToSellerNow,
  ]);

  const handleReturnedChange = (idx: number, rawVal: string) => {
    setSaveError(null);
    const remainingQty = getDispatchLineRemainingQty(dispatch.items[idx]);
    const numeric = Math.max(0, Math.min(remainingQty, parseFloat(rawVal) || 0));
    setLineEdits((prev) => {
      const current = prev[idx] || { returnedInput: '0', soldInput: String(remainingQty) };
      const maxSold = Math.max(0, Math.round((remainingQty - numeric) * 1000) / 1000);
      const curSold = Math.min(maxSold, Math.max(0, parseFloat(current.soldInput) || 0));
      return {
        ...prev,
        [idx]: {
          returnedInput: rawVal,
          soldInput: isPartialMode ? String(curSold) : String(maxSold),
        },
      };
    });
  };

  const handleSoldChange = (idx: number, rawVal: string) => {
    setSaveError(null);
    setLineEdits((prev) => ({
      ...prev,
      [idx]: {
        ...(prev[idx] || { returnedInput: '0', soldInput: '0' }),
        soldInput: rawVal,
      },
    }));
  };

  const handleToggleForgiveShortage = () => {
    if (shortageForgiven) {
      setShortageForgiven(false);
      return;
    }
    if (isCurrentUserAdmin || ownerVerifiedName) {
      setShortageForgiven(true);
      return;
    }
    setPinDraft('');
    setPinError('');
    setPinModalAction('FORGIVE_SHORTAGE');
  };

  const handleRequestEditCommission = () => {
    if (isCurrentUserAdmin || ownerVerifiedName) {
      setCommissionEditUnlocked(true);
      return;
    }
    setPinDraft('');
    setPinError('');
    setPinModalAction('EDIT_COMMISSION');
  };

  const handleVerifyPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyOwnerAdminPin(pinDraft);
    if (!res.ok || !res.admin) {
      setPinError(res.error || 'Invalid Owner PIN.');
      return;
    }
    setOwnerVerifiedName(res.admin.displayName);
    if (pinModalAction === 'FORGIVE_SHORTAGE') {
      setShortageForgiven(true);
    } else if (pinModalAction === 'EDIT_COMMISSION') {
      setCommissionEditUnlocked(true);
    }
    setPinModalAction(null);
    setPinDraft('');
    setPinError('');
  };

  const buildPreviewBalanceRecord = (): CommissionDispatchBalanceRecord => ({
    id: 'preview-balance',
    dispatchId: dispatch.id,
    dispatchNumber: dispatch.dispatchNumber,
    sellerId: dispatch.sellerId,
    sellerName: dispatch.sellerName,
    sellerPhone: dispatch.sellerPhone,
    balancedAt: new Date().toISOString(),
    balancedBy: activeUser?.displayName || 'Staff',
    balancedById: activeUser?.id || 'admin',
    isPartial: parsedLines.some((p) => p.stillOutQty > 0.0001),
    items: parsedLines.map((p) => ({
      productId: p.line.productId,
      productName: p.line.productName,
      unitName: p.line.unitName,
      dispatchedQty: p.remainingQty,
      returnedQty: p.retQty,
      soldQty: p.soldQty,
      sellingPrice: p.line.sellingPriceAtDispatch,
      soldValueUsd: p.soldValueUsd,
    })),
    totalDispatchedValueUsd: summary.totalDispatchedValueUsd,
    totalReturnedValueUsd: summary.totalReturnedValueUsd,
    totalSoldValueUsd: summary.totalSoldValueUsd,
    cashReceivedUsd: summary.cashReceivedUsd,
    ecocashReceivedUsd: summary.ecocashReceivedUsd,
    totalReceivedUsd: summary.totalReceivedUsd,
    shortageUsd: summary.rawShortageUsd,
    overpaymentUsd: summary.overpaymentUsd,
    shortageForgiven,
    forgivenByAdminName: shortageForgiven ? ownerVerifiedName || undefined : undefined,
    commissionPct: summary.commissionPct,
    commissionEarnedUsd: summary.commissionEarnedUsd,
    previousBalanceUsd: summary.previousBalanceUsd,
    netPayUsd: summary.netPayUsd,
    paidToSellerNowUsd: summary.paidToSellerNowUsd,
    balanceAfterUsd: summary.balanceAfterUsd,
    note: note.trim() || undefined,
  });

  const handleSaveBalancing = () => {
    setSaveError(null);
    const res = saveCommissionReturnBalance({
      dispatchId: dispatch.id,
      lineUpdates: parsedLines.map((p) => ({
        index: p.index,
        returnedNowQty: p.retQty,
        soldNowQty: p.soldQty,
      })),
      cashReceivedUsd: summary.cashReceivedUsd,
      ecocashReceivedUsd: summary.ecocashReceivedUsd,
      commissionPct: summary.commissionPct,
      shortageForgiven,
      forgivenByAdminName: shortageForgiven ? ownerVerifiedName || undefined : undefined,
      payToSellerNow,
      note,
    });

    if (!res.ok || !res.balanceRecord) {
      setSaveError(res.error || 'Could not save balancing.');
      return;
    }
    setSavedRecord(res.balanceRecord);
  };

  if (savedRecord) {
    const waText = buildCommissionBalanceWhatsAppText(savedRecord, shopProfile);
    const waUrl = buildWhatsAppShareUrl(savedRecord.sellerPhone, waText);

    return (
      <div className="flex-1 min-h-0 overflow-y-auto py-3">
        <div className="max-w-lg mx-auto bg-neutral-900 border border-emerald-700/70 rounded-2xl p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="w-12 h-12 rounded-full bg-emerald-950 border border-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            </div>
            <div className="text-[12px] font-bold uppercase tracking-wider text-emerald-400 pt-1">
              Commission Balancing Saved
            </div>
            <h3 className="text-[20px] font-black font-mono text-white">
              {savedRecord.dispatchNumber} · {savedRecord.sellerName}
            </h3>
            {savedRecord.isPartial && (
              <p className="text-[12px] font-semibold text-amber-300">
                Partial Return saved — remaining unsold stock is still open on {savedRecord.dispatchNumber}.
              </p>
            )}
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-neutral-400">Returned Value (Restocked)</span>
              <span className="font-mono font-bold text-white">
                {formatUsd(savedRecord.totalReturnedValueUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Sold Value (Recorded as Sale)</span>
              <span className="font-mono font-bold text-emerald-400">
                {formatUsd(savedRecord.totalSoldValueUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Cash + EcoCash Received</span>
              <span className="font-mono font-bold text-white">
                {formatUsd(savedRecord.totalReceivedUsd)}
              </span>
            </div>
            {savedRecord.shortageUsd > 0 && (
              <div className="flex justify-between text-rose-400">
                <span>
                  Shortage{savedRecord.shortageForgiven ? ' (Forgiven)' : ''}
                </span>
                <span className="font-mono font-bold">
                  {formatUsd(savedRecord.shortageUsd)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-neutral-400">
                Commission ({savedRecord.commissionPct}%)
              </span>
              <span className="font-mono font-bold text-emerald-400">
                {formatUsd(savedRecord.commissionEarnedUsd)}
              </span>
            </div>

            <div className="border-t border-neutral-800 pt-2 mt-2 flex justify-between items-center">
              {savedRecord.netPayUsd > 0.005 ? (
                <>
                  <span className="font-extrabold text-emerald-400">
                    {savedRecord.paidToSellerNowUsd > 0 ? 'PAID TO SELLER' : 'PAY TO SELLER'}
                  </span>
                  <span className="font-mono text-[16px] font-black text-emerald-400">
                    {formatUsd(
                      savedRecord.paidToSellerNowUsd > 0
                        ? savedRecord.paidToSellerNowUsd
                        : savedRecord.netPayUsd
                    )}
                  </span>
                </>
              ) : savedRecord.netPayUsd < -0.005 ? (
                <>
                  <span className="font-extrabold text-rose-400">SELLER OWES YOU</span>
                  <span className="font-mono text-[16px] font-black text-rose-400">
                    {formatUsd(Math.abs(savedRecord.netPayUsd))}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-extrabold text-neutral-300">SETTLED</span>
                  <span className="font-mono text-[16px] font-black text-white">$0.00</span>
                </>
              )}
            </div>
            <div className="flex justify-between text-[12px] text-neutral-400">
              <span>Balance Carried Forward</span>
              <span
                className={`font-mono font-bold ${
                  savedRecord.balanceAfterUsd < -0.005
                    ? 'text-rose-400'
                    : savedRecord.balanceAfterUsd > 0.005
                    ? 'text-emerald-400'
                    : 'text-neutral-300'
                }`}
              >
                {savedRecord.balanceAfterUsd < -0.005
                  ? `Owes You ${formatUsd(Math.abs(savedRecord.balanceAfterUsd))}`
                  : savedRecord.balanceAfterUsd > 0.005
                  ? `You Owe Seller ${formatUsd(savedRecord.balanceAfterUsd)}`
                  : '$0.00'}
              </span>
            </div>
          </div>

          {printStatus && (
            <div className="text-[12px] text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-xl px-3 py-2">
              {printStatus}
            </div>
          )}

          <div className="flex flex-wrap gap-2 justify-center">
            <PrintActionButton
              getEscPosPayload={() =>
                buildCommissionBalanceEscPos(
                  savedRecord,
                  shopProfile,
                  loadPrinterSettings().paperWidth
                )
              }
              onSystemPrint={() =>
                setSlipModal({ type: 'BALANCE', record: savedRecord })
              }
              onStatus={(info) => setPrintStatus(info.message)}
            />
            <button
              type="button"
              onClick={() => setSlipModal({ type: 'BALANCE', record: savedRecord })}
              className="min-h-[42px] px-3.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>View Balance Slip</span>
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
          </div>

          <button
            type="button"
            onClick={onDone}
            className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-extrabold cursor-pointer"
          >
            Done
          </button>
        </div>

        <CommissionSlipModal
          slip={slipModal}
          shopProfile={shopProfile}
          onClose={() => setSlipModal(null)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-4 pr-0.5">
        {/* Header */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="text-right">
              <div className="text-[15px] font-black font-mono text-white">
                Return / Balance · {dispatch.dispatchNumber}
              </div>
              <div className="text-[12px] text-neutral-400">
                {dispatch.sellerName} ({dispatch.sellerPhone})
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 border-t border-neutral-800 text-[12px] font-semibold text-neutral-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isPartialMode}
              onChange={(e) => {
                const nextPartial = e.target.checked;
                setIsPartialMode(nextPartial);
                if (!nextPartial) {
                  // Reset soldInput back to Dispatched - Returned when turning off partial mode
                  setLineEdits((prev) => {
                    const updated: Record<number, LineEditState> = {};
                    dispatch.items.forEach((it, idx) => {
                      const rem = getDispatchLineRemainingQty(it);
                      const ret = Math.min(rem, Math.max(0, Number(prev[idx]?.returnedInput) || 0));
                      updated[idx] = {
                        returnedInput: prev[idx]?.returnedInput ?? '0',
                        soldInput: String(Math.max(0, Math.round((rem - ret) * 1000) / 1000)),
                      };
                    });
                    return updated;
                  });
                }
              }}
              className="w-4 h-4 accent-amber-500 rounded"
            />
            <span>
              Partial Return (seller is keeping some unsold stock out for later)
            </span>
          </label>
        </div>

        {/* Product Lines Table / Cards */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2">
          <div className="text-[13px] font-bold text-white">
            Dispatched Items ({parsedLines.length})
          </div>

          <div className="space-y-2">
            {parsedLines.map((row) => {
              const edit = lineEdits[row.index] || { returnedInput: '0', soldInput: '0' };
              const allowsDec = isDecimalUom(row.line.unitName);
              const unitLabel = normalizeUomDisplay(row.line.unitName);

              return (
                <div
                  key={`${row.line.productId}-${row.index}`}
                  className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-white">
                        {row.line.productName}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-400">
                        {dispatch.status === 'PARTIALLY_RETURNED' ? 'Open Out' : 'Dispatched'}:{' '}
                        <span className="text-white font-bold">
                          {row.remainingQty} {unitLabel}
                        </span>{' '}
                        x {formatUsd(row.line.sellingPriceAtDispatch)}
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className="text-[11px] text-neutral-400">Sold Value</div>
                      <div className="text-[14px] font-extrabold text-emerald-400">
                        {formatUsd(row.soldValueUsd)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <label className="text-neutral-400 font-semibold block mb-1">
                        Returned Qty
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={row.remainingQty}
                        step={allowsDec ? '0.01' : '1'}
                        value={edit.returnedInput}
                        onChange={(e) => handleReturnedChange(row.index, e.target.value)}
                        className="w-full h-9 bg-neutral-900 border border-neutral-700 rounded-lg px-2 font-mono font-bold text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
                        aria-label={`Returned quantity for ${row.line.productName}`}
                      />
                    </div>

                    <div>
                      <label className="text-neutral-400 font-semibold block mb-1">
                        Sold Qty {isPartialMode ? '' : '(Auto)'}
                      </label>
                      {isPartialMode ? (
                        <input
                          type="number"
                          min="0"
                          max={Math.max(0, row.remainingQty - row.retQty)}
                          step={allowsDec ? '0.01' : '1'}
                          value={edit.soldInput}
                          onChange={(e) => handleSoldChange(row.index, e.target.value)}
                          className="w-full h-9 bg-neutral-900 border border-amber-600/70 rounded-lg px-2 font-mono font-bold text-[13px] text-emerald-300 focus:border-emerald-500 focus:outline-hidden"
                          aria-label={`Sold quantity for ${row.line.productName}`}
                        />
                      ) : (
                        <div className="h-9 bg-neutral-900/70 border border-neutral-800 rounded-lg px-2 flex items-center font-mono font-bold text-[13px] text-emerald-400">
                          {row.soldQty} {unitLabel}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-neutral-400 font-semibold block mb-1">
                        {isPartialMode ? 'Still Out' : 'Price'}
                      </span>
                      <div className="h-9 bg-neutral-900/70 border border-neutral-800 rounded-lg px-2 flex items-center font-mono font-bold text-[12px] text-neutral-300">
                        {isPartialMode
                          ? `${row.stillOutQty} ${unitLabel}`
                          : formatUsd(row.line.sellingPriceAtDispatch)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Auto-Calculated Values + Cash / EcoCash + Commission */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Stock Value Summary + Payments */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-3">
            <div className="space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-neutral-400">Total Dispatched Value</span>
                <span className="font-mono font-bold text-white">
                  {formatUsd(summary.totalDispatchedValueUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Total Returned Value</span>
                <span className="font-mono font-bold text-amber-300">
                  {formatUsd(summary.totalReturnedValueUsd)}
                </span>
              </div>
              <div className="flex justify-between border-t border-neutral-800 pt-1.5">
                <span className="font-bold text-white">Total Sold Value</span>
                <span className="font-mono font-extrabold text-[15px] text-emerald-400">
                  {formatUsd(summary.totalSoldValueUsd)}
                </span>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                    Cash Received from Seller ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={cashInput}
                    onChange={(e) => {
                      setSaveError(null);
                      setCashInput(e.target.value);
                    }}
                    className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 font-mono font-bold text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                    EcoCash Received ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={ecocashInput}
                    onChange={(e) => {
                      setSaveError(null);
                      setEcocashInput(e.target.value);
                    }}
                    className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 font-mono font-bold text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between">
                <span className="text-[12px] font-semibold text-neutral-300">
                  Total Received
                </span>
                <span className="text-[15px] font-mono font-extrabold text-white">
                  {formatUsd(summary.totalReceivedUsd)}
                </span>
              </div>

              {/* Shortage / Overpayment */}
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                  summary.rawShortageUsd > 0 && !shortageForgiven
                    ? 'bg-rose-950/50 border-rose-700 text-rose-300'
                    : summary.overpaymentUsd > 0
                    ? 'bg-emerald-950/40 border-emerald-700 text-emerald-300'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                }`}
              >
                <span className="text-[12px] font-bold">
                  {summary.overpaymentUsd > 0
                    ? 'Overpayment'
                    : shortageForgiven && summary.rawShortageUsd > 0
                    ? `Shortage (${formatUsd(summary.rawShortageUsd)}) - Forgiven`
                    : 'Shortage'}
                </span>
                <span className="text-[15px] font-mono font-black">
                  {summary.overpaymentUsd > 0
                    ? `+${formatUsd(summary.overpaymentUsd)}`
                    : formatUsd(summary.effectiveShortageUsd)}
                </span>
              </div>

              {summary.rawShortageUsd > 0 && (
                <button
                  type="button"
                  onClick={handleToggleForgiveShortage}
                  className={`w-full min-h-[38px] px-3 rounded-xl border text-[12px] font-bold flex items-center justify-between gap-2 cursor-pointer ${
                    shortageForgiven
                      ? 'bg-amber-950/50 border-amber-600 text-amber-200'
                      : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-700 text-neutral-200'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {isCurrentUserAdmin || ownerVerifiedName ? (
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-400" />
                    )}
                    <span>
                      {shortageForgiven
                        ? 'Shortage Forgiven (Tap to undo)'
                        : 'Forgive Shortage (Owner PIN)'}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono">
                    {shortageForgiven ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Commission & Final Net Settlement */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                  Commission %
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!commissionEditUnlocked}
                    value={commissionPctInput}
                    onChange={(e) => setCommissionPctInput(e.target.value)}
                    className="w-24 min-h-[40px] bg-neutral-950 border border-neutral-700 disabled:opacity-60 rounded-xl px-3 font-mono font-bold text-[14px] text-white"
                  />
                  {!commissionEditUnlocked ? (
                    <button
                      type="button"
                      onClick={handleRequestEditCommission}
                      className="min-h-[40px] px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-[12px] font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Edit % (Owner PIN)</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                      <Unlock className="w-3.5 h-3.5" />
                      Editable
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] text-neutral-400 block">
                  Commission Earned
                </span>
                <span className="text-[18px] font-mono font-extrabold text-emerald-400">
                  {formatUsd(summary.commissionEarnedUsd)}
                </span>
              </div>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[12px]">
              <div className="flex justify-between">
                <span className="text-neutral-400">
                  Commission Earned ({summary.commissionPct}% x{' '}
                  {formatUsd(summary.totalSoldValueUsd)})
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  +{formatUsd(summary.commissionEarnedUsd)}
                </span>
              </div>
              {summary.effectiveShortageUsd > 0 && (
                <div className="flex justify-between">
                  <span className="text-neutral-400">Less Shortage</span>
                  <span className="font-mono font-bold text-rose-400">
                    -{formatUsd(summary.effectiveShortageUsd)}
                  </span>
                </div>
              )}
              {summary.overpaymentUsd > 0 && (
                <div className="flex justify-between">
                  <span className="text-neutral-400">Plus Overpayment</span>
                  <span className="font-mono font-bold text-emerald-400">
                    +{formatUsd(summary.overpaymentUsd)}
                  </span>
                </div>
              )}
              {Math.abs(summary.previousBalanceUsd) > 0.005 && (
                <div className="flex justify-between">
                  <span className="text-neutral-400">Previous Seller Balance</span>
                  <span
                    className={`font-mono font-bold ${
                      summary.previousBalanceUsd < 0
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {summary.previousBalanceUsd < 0
                      ? `-${formatUsd(Math.abs(summary.previousBalanceUsd))} (Owes You)`
                      : `+${formatUsd(summary.previousBalanceUsd)} (You Owe)`}
                  </span>
                </div>
              )}
            </div>

            {/* Big Net Outcome Callout */}
            {summary.netPayUsd > 0.005 ? (
              <div className="bg-emerald-950/60 border-2 border-emerald-500 rounded-2xl p-3.5 text-center space-y-2">
                <div className="text-[12px] font-extrabold uppercase tracking-wider text-emerald-300">
                  PAY TO SELLER
                </div>
                <div className="text-[26px] font-black font-mono text-emerald-400">
                  {formatUsd(summary.netPayUsd)}
                </div>
                <label className="flex items-center justify-center gap-2 text-[12px] font-semibold text-emerald-100 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={payToSellerNow}
                    onChange={(e) => setPayToSellerNow(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 rounded"
                  />
                  <span>Paid seller in cash now (sets balance to $0.00)</span>
                </label>
              </div>
            ) : summary.netPayUsd < -0.005 ? (
              <div className="bg-rose-950/60 border-2 border-rose-500 rounded-2xl p-3.5 text-center space-y-1">
                <div className="text-[12px] font-extrabold uppercase tracking-wider text-rose-300">
                  SELLER OWES YOU
                </div>
                <div className="text-[26px] font-black font-mono text-rose-400">
                  {formatUsd(Math.abs(summary.netPayUsd))}
                </div>
                <p className="text-[11px] text-rose-200/80">
                  Carries forward on seller balance as Owes You {formatUsd(Math.abs(summary.netPayUsd))}.
                </p>
              </div>
            ) : (
              <div className="bg-neutral-950 border border-neutral-700 rounded-2xl p-3.5 text-center">
                <div className="text-[12px] font-bold uppercase text-neutral-400">
                  NET SETTLEMENT
                </div>
                <div className="text-[22px] font-black font-mono text-white">$0.00</div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                Balancing Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Shortage deducted from commission"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[12px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="print:hidden sticky bottom-0 z-20 bg-white text-neutral-950 border-t border-neutral-200 shadow-[0_-6px_24px_rgba(0,0,0,0.3)] px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] shrink-0 rounded-t-2xl space-y-2">
        {saveError && (
          <div className="bg-rose-50 border border-rose-300 text-rose-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span className="truncate">{saveError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase font-semibold text-neutral-500">
                Sold Value
              </span>
              <span className="text-[14px] font-mono font-extrabold text-neutral-950">
                {formatUsd(summary.totalSoldValueUsd)}
              </span>
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase font-semibold text-neutral-500">
                {summary.netPayUsd < -0.005 ? 'Seller Owes' : 'Pay Seller'}
              </span>
              <span
                className={`text-[15px] font-mono font-black ${
                  summary.netPayUsd < -0.005
                    ? 'text-rose-600'
                    : summary.netPayUsd > 0.005
                    ? 'text-emerald-700'
                    : 'text-neutral-900'
                }`}
              >
                {formatUsd(Math.abs(summary.netPayUsd))}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() =>
                setSlipModal({ type: 'BALANCE', record: buildPreviewBalanceRecord() })
              }
              className="min-h-[44px] px-3 rounded-xl bg-neutral-200 hover:bg-neutral-300 text-neutral-900 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Balance Slip</span>
            </button>
            <button
              type="button"
              onClick={handleSaveBalancing}
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] sm:text-[14px] font-extrabold cursor-pointer"
            >
              Save Balancing
            </button>
          </div>
        </div>
      </div>

      {/* Owner PIN Modal */}
      {pinModalAction && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <form
            onSubmit={handleVerifyPinSubmit}
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-[14px]">
                <KeyRound className="w-4 h-4" />
                <span>Owner / Admin PIN Required</span>
              </div>
              <button
                type="button"
                onClick={() => setPinModalAction(null)}
                className="w-7 h-7 rounded-lg bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] text-neutral-300">
              {pinModalAction === 'FORGIVE_SHORTAGE'
                ? 'Only the Owner / Admin can forgive a shortage. Enter a 4-digit Admin PIN.'
                : 'Only the Owner / Admin can change Commission %. Enter a 4-digit Admin PIN.'}
            </p>
            {pinError && (
              <div className="bg-rose-950/60 border border-rose-700 text-rose-200 rounded-xl px-3 py-2 text-[12px] font-semibold">
                {pinError}
              </div>
            )}
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit Owner PIN"
              className="w-full min-h-[44px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-center font-mono text-[18px] font-bold tracking-[0.4em] text-white"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPinModalAction(null)}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[13px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold cursor-pointer"
              >
                Verify PIN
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
