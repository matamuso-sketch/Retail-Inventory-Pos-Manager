import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Edit2, Loader2, Printer, Share2, StickyNote, X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Sale, ShopProfile } from '../../types/retail';
import { formatDiscountNumber, formatDiscountTag } from '../../utils/discountUtils';
import {
  ExportResult,
  isAndroidWebView,
  safePrintWithFallback,
  shareExportResult,
} from '../../utils/exportDelivery';
import {
  buildSaleReceiptEscPos,
  loadPrinterSettings,
} from '../../utils/bluetoothPrinter';
import { getSalePaymentMeta } from '../../utils/cashTender';
import { formatUsd } from '../../utils/packUtils';
import { downloadSaleReceiptPdf } from '../../utils/receiptPdf';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { PrintActionButton } from '../common/PrintActionControl';

interface ReceiptModalProps {
  sale: Sale | null;
  shopProfile: ShopProfile;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  shopProfile,
  onClose,
}) => {
  const { sales, activeUser, updateSaleNote } = useRetail();
  const [generating, setGenerating] = useState(false);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const liveSale = sale ? sales.find((s) => s.id === sale.id) || sale : null;
  const isAdmin = activeUser?.role === 'ADMIN';

  useEffect(() => {
    setIsEditingNote(false);
    setNoteDraft(liveSale?.note || '');
    setStatusMsg(null);
  }, [sale?.id]);

  if (!liveSale) return null;

  const handleSavePdf = async () => {
    const webView = isAndroidWebView();
    setGenerating(true);
    setStatusMsg(null);
    if (!webView) {
      await new Promise<void>((r) => setTimeout(r, 40));
    }
    try {
      const res = downloadSaleReceiptPdf(liveSale, shopProfile);
      setLastExport(res);
      if (webView || res.downloadBlocked) {
        const outcome = await shareExportResult(res);
        setStatusMsg(
          outcome.status === 'shared'
            ? `Report saved & shared (${res.filename})`
            : outcome.status === 'cancelled'
            ? `Report saved (${res.filename}) — Tap Share to send.`
            : outcome.message
        );
      } else {
        setStatusMsg(`Report saved (${res.filename})`);
      }
    } catch {
      safePrintWithFallback();
      setStatusMsg('Opened Print / PDF dialog.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShare = async () => {
    if (lastExport) {
      const outcome = await shareExportResult(lastExport);
      if (outcome.status !== 'cancelled') setStatusMsg(outcome.message);
      return;
    }
    const res = downloadSaleReceiptPdf(liveSale, shopProfile);
    setLastExport(res);
    const outcome = await shareExportResult(res);
    if (outcome.status !== 'cancelled') setStatusMsg(outcome.message);
  };

  const handleSaveAdminNote = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateSaleNote(liveSale.id, noteDraft);
    if (!res.ok) {
      setStatusMsg(res.error || 'Only Admin can edit note.');
      return;
    }
    setIsEditingNote(false);
    setStatusMsg('Sale note updated.');
  };

  const cartDiscountLabel =
    liveSale.cartDiscountType === 'PERCENT' && Number(liveSale.cartDiscountValue) > 0
      ? `Discount (${formatDiscountNumber(Number(liveSale.cartDiscountValue))}%)`
      : 'Discount';
  const paymentMeta = getSalePaymentMeta(liveSale);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-neutral-950 px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
          <span className="text-[14px] font-bold text-white">
            Receipt {liveSale.receiptNumber}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          <div className="bg-white text-neutral-900 rounded-xl p-4 space-y-2.5 text-[12px] border border-neutral-200">
            <div className="text-center space-y-1 border-b border-dashed border-neutral-300 pb-2.5">
              <div className="flex justify-center">
                <MusoPosMark size={44} customLogoUrl={shopProfile.logoDataUrl || undefined} />
              </div>
              <h2 className="text-[16px] font-extrabold uppercase text-neutral-950 leading-tight pt-1">
                {shopProfile.shopName || 'Muso Pos'}
              </h2>
              {shopProfile.address && (
                <p className="text-[11px] text-neutral-600">{shopProfile.address}</p>
              )}
              {(shopProfile.phone || shopProfile.email) && (
                <p className="text-[11px] text-neutral-600">
                  {[shopProfile.phone, shopProfile.email].filter(Boolean).join(' · ')}
                </p>
              )}
              <div className="flex items-center justify-between pt-1.5 text-[11px] font-mono font-bold text-neutral-800">
                <span>#{liveSale.receiptNumber}</span>
                <span>{new Date(liveSale.createdAt).toLocaleString()}</span>
              </div>
              {liveSale.customerName && (
                <p className="text-[11px] text-left text-neutral-700 font-semibold">
                  Customer: {liveSale.customerName}
                </p>
              )}
            </div>

            <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-2.5">
              {liveSale.items.map((item, idx) => {
                const discTag = formatDiscountTag(
                  item.discountType,
                  item.discountValue,
                  item.lineDiscountUsd
                );
                return (
                  <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-neutral-900 block truncate">
                        {item.productName}
                        {item.promoName ? ` (${item.promoName})` : ''}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500">
                        {item.displayQty ?? item.qtyUnits} {item.unitName || 'u'} ·{' '}
                        {item.qtyUnits} base @ {formatUsd(item.unitPrice)}
                        {discTag
                          ? ` (${discTag}${item.discountType === 'PERCENT' && item.lineDiscountUsd ? ` / -${formatUsd(item.lineDiscountUsd)}` : ''})`
                          : ''}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-neutral-900 shrink-0">
                      {formatUsd(item.lineTotal)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="font-mono">{formatUsd(liveSale.subtotalUsd)}</span>
              </div>
              {liveSale.discountUsd > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>{cartDiscountLabel}</span>
                  <span className="font-mono">-{formatUsd(liveSale.discountUsd)}</span>
                </div>
              )}
              {Number(liveSale.vatUsd || 0) > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>VAT</span>
                  <span className="font-mono">{formatUsd(Number(liveSale.vatUsd || 0))}</span>
                </div>
              )}
              <div className="flex justify-between text-[15px] font-extrabold text-neutral-950">
                <span>TOTAL</span>
                <span className="font-mono">{formatUsd(liveSale.totalUsd)}</span>
              </div>
              {paymentMeta.isSingleCashSale ? (
                <div className="pt-1 border-t border-dashed border-neutral-300 flex justify-between text-[11px] text-neutral-700">
                  <span>Payment</span>
                  <span className="font-bold text-neutral-900">
                    Cash ({paymentMeta.currencyLabel})
                  </span>
                </div>
              ) : (
                <>
                  <div className="pt-1 border-t border-dashed border-neutral-300 space-y-0.5 text-[11px] text-neutral-700">
                    <div className="flex justify-between">
                      <span>Payment Method</span>
                      <span className="font-bold text-neutral-900">{paymentMeta.methodsLabel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Currency</span>
                      <span className="font-mono font-bold text-neutral-900">
                        {paymentMeta.currencyLabel}
                      </span>
                    </div>
                  </div>
                  {liveSale.tenders.map((t, i) => (
                    <div key={i} className="flex justify-between text-[11px] text-neutral-600">
                      <span>
                        {t.method} ({t.currency}
                        {t.currency !== 'USD' ? ` ${t.amount.toFixed(2)}` : ''})
                      </span>
                      <span className="font-mono">{formatUsd(t.amountUsd)}</span>
                    </div>
                  ))}
                </>
              )}
              {liveSale.tenders.length > 0 && (
                <div className="flex justify-between text-[11px] font-semibold text-neutral-800">
                  <span>Tendered</span>
                  <span className="font-mono">{paymentMeta.tenderedDisplay}</span>
                </div>
              )}
              {(liveSale.changeUsd > 0 || paymentMeta.hasCashTender) && (
                <div
                  className={`flex justify-between text-[12px] font-bold ${
                    liveSale.changeUsd > 0 ? 'text-emerald-700' : 'text-neutral-700'
                  }`}
                >
                  <span>Change Given</span>
                  <span className="font-mono">{paymentMeta.changeDisplay}</span>
                </div>
              )}
              {liveSale.creditChargedUsd > 0 && (
                <div className="flex justify-between text-[11px] font-bold text-amber-700">
                  <span>On Account (Credit)</span>
                  <span className="font-mono">{formatUsd(liveSale.creditChargedUsd)}</span>
                </div>
              )}
            </div>

            {liveSale.note && (
              <div className="border-t border-dashed border-neutral-300 pt-2 text-[11px] text-neutral-900 bg-amber-50 rounded-lg px-2.5 py-2 space-y-0.5">
                <div className="font-extrabold uppercase tracking-wide text-[10px] text-neutral-600">
                  NOTE:
                </div>
                <div className="whitespace-pre-wrap font-medium">{liveSale.note}</div>
                {liveSale.noteEditedBy && liveSale.noteEditedAt && (
                  <div className="text-[10px] text-neutral-500 font-mono">
                    Edited by {liveSale.noteEditedBy} on{' '}
                    {new Date(liveSale.noteEditedAt).toLocaleDateString()}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-dashed border-neutral-300 pt-2 text-center space-y-0.5 text-[11px] text-neutral-600">
              <p>{shopProfile.receiptFooterNote || 'Thank you for shopping with us!'}</p>
              <p className="font-mono font-bold text-neutral-800">
                Served by: {liveSale.cashierName}
              </p>
              {liveSale.discountApprovedBy && (
                <p className="font-mono text-[10px] font-semibold text-amber-800">
                  Discount Approved By: {liveSale.discountApprovedBy}
                </p>
              )}
              <p className="text-[10px] text-neutral-400">Muso Pos</p>
            </div>
          </div>

          {isAdmin && (
            <div className="print:hidden bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-[12px]">
              {!isEditingNote ? (
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft(liveSale.note || '');
                    setIsEditingNote(true);
                  }}
                  className="w-full min-h-[34px] px-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{liveSale.note ? 'Edit Sale Note (Admin)' : 'Add Sale Note (Admin)'}</span>
                </button>
              ) : (
                <form onSubmit={handleSaveAdminNote} className="space-y-2">
                  <label className="text-[11px] font-bold text-neutral-300 flex items-center gap-1">
                    <StickyNote className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Edit Sale Note</span>
                  </label>
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="e.g. Picked up by Tendai, ID 63-..., To pay Friday"
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-[12px] text-white"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsEditingNote(false)}
                      className="flex-1 min-h-[34px] bg-neutral-800 text-neutral-300 rounded-lg font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[34px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="mx-3 mb-1 px-3 py-1.5 rounded-xl bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-[11px] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="p-3 bg-neutral-950 border-t border-neutral-800 flex gap-2">
          <button
            type="button"
            onClick={handleSavePdf}
            className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{generating ? 'Generating...' : 'Save PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="h-[42px] px-3.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
          <PrintActionButton
            getEscPosPayload={() =>
              buildSaleReceiptEscPos(
                liveSale,
                shopProfile,
                loadPrinterSettings().paperWidth
              )
            }
            onSavePdf={handleSavePdf}
            onStatus={(info) => setStatusMsg(info.message)}
            buttonClassName="h-[42px]"
          />
        </div>
      </div>
    </div>
  );
};
