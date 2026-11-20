import React from 'react';
import { Download, Printer, X } from 'lucide-react';
import { Sale, ShopProfile } from '../../types/retail';
import { formatUsd } from '../../utils/packUtils';
import { downloadSaleReceiptPdf } from '../../utils/receiptPdf';
import { MusoPosMark } from '../branding/MusoPosLogo';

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
  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-neutral-950 px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
          <span className="text-[14px] font-bold text-white">
            Receipt {sale.receiptNumber}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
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
                <span>#{sale.receiptNumber}</span>
                <span>{new Date(sale.createdAt).toLocaleString()}</span>
              </div>
              {sale.customerName && (
                <p className="text-[11px] text-left text-neutral-700 font-semibold">
                  Customer: {sale.customerName}
                </p>
              )}
            </div>

            <div className="space-y-1.5 border-b border-dashed border-neutral-300 pb-2.5">
              {sale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-neutral-900 block truncate">
                      {item.productName}
                      {item.promoName ? ` (${item.promoName})` : ''}
                    </span>
                    <span className="text-[11px] font-mono text-neutral-500">
                      {item.displayQty ?? item.qtyUnits} {item.unitName || 'u'} ·{' '}
                      {item.qtyUnits} base @ {formatUsd(item.unitPrice)}
                      {item.lineDiscountUsd && item.lineDiscountUsd > 0
                        ? ` (-${formatUsd(item.lineDiscountUsd)})`
                        : ''}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-neutral-900 shrink-0">
                    {formatUsd(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              {sale.discountUsd > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Discount</span>
                  <span className="font-mono">-{formatUsd(sale.discountUsd)}</span>
                </div>
              )}
              <div className="flex justify-between text-[15px] font-extrabold text-neutral-950">
                <span>TOTAL</span>
                <span className="font-mono">{formatUsd(sale.totalUsd)}</span>
              </div>
              {sale.tenders.map((t, i) => (
                <div key={i} className="flex justify-between text-[11px] text-neutral-600">
                  <span>
                    {t.method} ({t.currency}
                    {t.currency !== 'USD' ? ` ${t.amount.toFixed(2)}` : ''})
                  </span>
                  <span className="font-mono">{formatUsd(t.amountUsd)}</span>
                </div>
              ))}
              {sale.changeUsd > 0 && (
                <div className="flex justify-between text-[11px] font-bold text-emerald-700">
                  <span>Change</span>
                  <span className="font-mono">{formatUsd(sale.changeUsd)}</span>
                </div>
              )}
              {sale.creditChargedUsd > 0 && (
                <div className="flex justify-between text-[11px] font-bold text-amber-700">
                  <span>On Account (Credit)</span>
                  <span className="font-mono">{formatUsd(sale.creditChargedUsd)}</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-neutral-300 pt-2 text-center space-y-0.5 text-[11px] text-neutral-600">
              <p>{shopProfile.receiptFooterNote || 'Thank you for shopping with us!'}</p>
              <p className="font-mono font-bold text-neutral-800">
                Served by: {sale.cashierName}
              </p>
              {sale.discountApprovedBy && (
                <p className="font-mono text-[10px] font-semibold text-amber-800">
                  Discount Approved By: {sale.discountApprovedBy}
                </p>
              )}
              <p className="text-[10px] text-neutral-400">Muso Pos</p>
            </div>
          </div>
        </div>

        <div className="p-3 bg-neutral-950 border-t border-neutral-800 flex gap-2">
          <button
            type="button"
            onClick={() => downloadSaleReceiptPdf(sale, shopProfile)}
            className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Save PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[42px] px-4 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
