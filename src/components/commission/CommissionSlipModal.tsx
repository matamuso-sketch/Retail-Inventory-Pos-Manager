import React, { useState } from 'react';
import { Check, Copy, MessageCircle, X } from 'lucide-react';
import {
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
  ShopProfile,
} from '../../types/retail';
import {
  buildCommissionBalanceEscPos,
  buildCommissionDispatchEscPos,
  loadPrinterSettings,
} from '../../utils/bluetoothPrinter';
import {
  buildCommissionBalanceWhatsAppText,
  buildCommissionDispatchWhatsAppText,
  buildWhatsAppShareUrl,
} from '../../utils/commissionUtils';
import { formatUsd, normalizeUomDisplay, round2 } from '../../utils/packUtils';
import { PrintActionButton } from '../common/PrintActionControl';

export type CommissionSlipPayload =
  | { type: 'DISPATCH'; dispatch: CommissionDispatch; isDraftPreview?: boolean }
  | { type: 'BALANCE'; record: CommissionDispatchBalanceRecord };

interface CommissionSlipModalProps {
  slip: CommissionSlipPayload | null;
  shopProfile: ShopProfile;
  onClose: () => void;
}

export const CommissionSlipModal: React.FC<CommissionSlipModalProps> = ({
  slip,
  shopProfile,
  onClose,
}) => {
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!slip) return null;

  const shopName = shopProfile.shopName?.trim() || 'MUSO POS';

  const whatsappText =
    slip.type === 'DISPATCH'
      ? buildCommissionDispatchWhatsAppText(slip.dispatch, shopProfile)
      : buildCommissionBalanceWhatsAppText(slip.record, shopProfile);

  const phone =
    slip.type === 'DISPATCH' ? slip.dispatch.sellerPhone : slip.record.sellerPhone;
  const whatsappUrl = buildWhatsAppShareUrl(phone, whatsappText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 print:static print:bg-white print:p-0 print:block">
      <div className="w-full max-w-md max-h-[92vh] bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden print:max-h-none print:border-0 print:shadow-none print:bg-white print:rounded-none">
        {/* Top Modal Header */}
        <div className="print:hidden px-4 py-3 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
          <h3 className="text-[14px] font-bold text-white">
            {slip.type === 'DISPATCH'
              ? slip.isDraftPreview
                ? 'Dispatch Slip Preview (Not Yet Issued)'
                : `Dispatch Note · ${slip.dispatch.dispatchNumber}`
              : `Commission Balance · ${slip.record.dispatchNumber}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer"
            aria-label="Close slip"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Slip Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-neutral-950/60 print:overflow-visible print:p-0 print:bg-white">
          <div className="bg-white text-neutral-950 rounded-xl p-4 font-mono text-[12px] leading-relaxed shadow-sm print:shadow-none print:rounded-none print:p-2">
            {/* Shop Header */}
            <div className="text-center border-b border-dashed border-neutral-400 pb-2.5 mb-2.5">
              <div className="text-[15px] font-black uppercase tracking-tight">
                {shopName}
              </div>
              {shopProfile.address && (
                <div className="text-[11px] text-neutral-700">{shopProfile.address}</div>
              )}
              {shopProfile.phone && (
                <div className="text-[11px] text-neutral-700">{shopProfile.phone}</div>
              )}
              <div className="mt-1.5 text-[13px] font-black uppercase">
                {slip.type === 'DISPATCH'
                  ? 'DISPATCH NOTE - COMMISSION'
                  : 'COMMISSION BALANCE'}
              </div>
              {slip.type === 'DISPATCH' && slip.isDraftPreview && (
                <div className="text-[10px] font-bold text-amber-700 uppercase">
                  DRAFT PREVIEW - TAP ISSUE OUT TO CONFIRM
                </div>
              )}
            </div>

            {slip.type === 'DISPATCH' ? (
              <>
                <div className="space-y-0.5 text-[11px] border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>No:</span>
                    <span className="font-bold">{slip.dispatch.dispatchNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Date:</span>
                    <span className="text-right">
                      {new Date(slip.dispatch.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Seller:</span>
                    <span className="font-bold text-right">{slip.dispatch.sellerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Phone:</span>
                    <span>{slip.dispatch.sellerPhone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Commission Rate:</span>
                    <span className="font-bold">{slip.dispatch.commissionPct}%</span>
                  </div>
                </div>

                {/* Lines */}
                <div className="space-y-1.5 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  {slip.dispatch.items.map((it, idx) => (
                    <div key={`${it.productId}-${idx}`}>
                      <div className="font-bold">{it.productName}</div>
                      <div className="flex justify-between text-[11px] text-neutral-800 pl-2">
                        <span>
                          {it.qtyDispatched} {normalizeUomDisplay(it.unitName)} x{' '}
                          {formatUsd(it.sellingPriceAtDispatch)}
                        </span>
                        <span className="font-bold">{formatUsd(it.lineTotalUsd)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Totals */}
                <div className="space-y-1 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between font-bold">
                    <span>TOTAL ITEMS</span>
                    <span>{slip.dispatch.totalQty} items</span>
                  </div>
                  <div className="flex justify-between text-[13px] font-black">
                    <span>TOTAL VALUE TO ACCOUNT</span>
                    <span>{formatUsd(slip.dispatch.totalValueUsd)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-neutral-700">
                    <span>Expected Comm ({slip.dispatch.commissionPct}%):</span>
                    <span>
                      {formatUsd(
                        round2(
                          (slip.dispatch.totalValueUsd * slip.dispatch.commissionPct) / 100
                        )
                      )}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] font-semibold text-neutral-800 border-b border-dashed border-neutral-400 pb-2 mb-2.5">
                  Seller must return unsold stock + cash for sold stock. Shortage will be
                  deducted from commission.
                </p>

                <div className="space-y-2 text-[11px]">
                  <div className="flex justify-between">
                    <span>Issued by:</span>
                    <span className="font-bold">{slip.dispatch.issuedBy}</span>
                  </div>
                  <div className="pt-2">
                    <div>Seller Sign: ________________________</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-0.5 text-[11px] border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Dispatch No:</span>
                    <span className="font-bold">{slip.record.dispatchNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Date:</span>
                    <span className="text-right">
                      {new Date(slip.record.balancedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Seller:</span>
                    <span className="font-bold text-right">{slip.record.sellerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Phone:</span>
                    <span>{slip.record.sellerPhone}</span>
                  </div>
                  {slip.record.isPartial && (
                    <div className="text-[10px] font-bold text-amber-700 uppercase pt-0.5">
                      Partial Return (Remaining stock still out)
                    </div>
                  )}
                </div>

                {/* Stock Summary */}
                <div className="space-y-1 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Dispatched Value</span>
                    <span>{formatUsd(slip.record.totalDispatchedValueUsd)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Returned Value</span>
                    <span>{formatUsd(slip.record.totalReturnedValueUsd)}</span>
                  </div>
                  <div className="flex justify-between font-black">
                    <span>Sold Value</span>
                    <span>{formatUsd(slip.record.totalSoldValueUsd)}</span>
                  </div>
                </div>

                {/* Payments */}
                <div className="space-y-1 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Cash Received</span>
                    <span>{formatUsd(slip.record.cashReceivedUsd)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>EcoCash Received</span>
                    <span>{formatUsd(slip.record.ecocashReceivedUsd)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Total Received</span>
                    <span>{formatUsd(slip.record.totalReceivedUsd)}</span>
                  </div>
                  {slip.record.shortageUsd > 0 ? (
                    <div className="flex justify-between font-bold text-rose-700">
                      <span>
                        Shortage{slip.record.shortageForgiven ? ' (FORGIVEN)' : ''}
                      </span>
                      <span>{formatUsd(slip.record.shortageUsd)}</span>
                    </div>
                  ) : slip.record.overpaymentUsd > 0 ? (
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Overpayment</span>
                      <span>{formatUsd(slip.record.overpaymentUsd)}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between">
                      <span>Shortage</span>
                      <span>$0.00</span>
                    </div>
                  )}
                </div>

                {/* Commission & Net */}
                <div className="space-y-1 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Commission ({slip.record.commissionPct}%)</span>
                    <span>{formatUsd(slip.record.commissionEarnedUsd)}</span>
                  </div>
                  {!slip.record.shortageForgiven && slip.record.shortageUsd > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Less Shortage</span>
                      <span>-{formatUsd(slip.record.shortageUsd)}</span>
                    </div>
                  )}
                  {slip.record.shortageForgiven && slip.record.forgivenByAdminName && (
                    <div className="text-[10px] text-neutral-600">
                      Shortage forgiven by {slip.record.forgivenByAdminName}
                    </div>
                  )}
                  {Math.abs(slip.record.previousBalanceUsd) > 0.005 && (
                    <div className="flex justify-between">
                      <span>Previous Balance</span>
                      <span>
                        {slip.record.previousBalanceUsd < 0
                          ? `-${formatUsd(Math.abs(slip.record.previousBalanceUsd))}`
                          : `+${formatUsd(slip.record.previousBalanceUsd)}`}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1 border-b border-dashed border-neutral-400 pb-2 mb-2">
                  {slip.record.netPayUsd > 0.005 ? (
                    <div className="flex justify-between text-[13px] font-black text-emerald-700">
                      <span>
                        {slip.record.paidToSellerNowUsd > 0
                          ? 'PAID TO SELLER'
                          : 'PAY TO SELLER'}
                      </span>
                      <span>
                        {formatUsd(
                          slip.record.paidToSellerNowUsd > 0
                            ? slip.record.paidToSellerNowUsd
                            : slip.record.netPayUsd
                        )}
                      </span>
                    </div>
                  ) : slip.record.netPayUsd < -0.005 ? (
                    <div className="flex justify-between text-[13px] font-black text-rose-700">
                      <span>SELLER OWES YOU</span>
                      <span>{formatUsd(Math.abs(slip.record.netPayUsd))}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-[13px] font-black">
                      <span>SETTLED</span>
                      <span>$0.00</span>
                    </div>
                  )}

                  <div className="flex justify-between text-[11px] font-bold">
                    <span>Balance carried forward</span>
                    <span>
                      {slip.record.balanceAfterUsd < -0.005
                        ? `Owes You ${formatUsd(Math.abs(slip.record.balanceAfterUsd))}`
                        : slip.record.balanceAfterUsd > 0.005
                        ? `You Owe ${formatUsd(slip.record.balanceAfterUsd)}`
                        : '$0.00'}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] flex justify-between">
                  <span>Balanced by:</span>
                  <span className="font-bold">{slip.record.balancedBy}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="print:hidden px-3 py-2.5 border-t border-neutral-800 bg-neutral-900 space-y-2 shrink-0">
          {printStatus && (
            <div className="text-[11px] font-semibold text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg px-2.5 py-1.5">
              {printStatus}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <PrintActionButton
              getEscPosPayload={() => {
                const width = loadPrinterSettings().paperWidth;
                return slip.type === 'DISPATCH'
                  ? buildCommissionDispatchEscPos(slip.dispatch, shopProfile, width)
                  : buildCommissionBalanceEscPos(slip.record, shopProfile, width);
              }}
              onStatus={(info) => setPrintStatus(info.message)}
              buttonClassName="flex-1 min-w-[120px]"
            />

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
