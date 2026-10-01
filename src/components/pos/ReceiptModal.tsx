import React from 'react';
import { Transaction } from '../../types';
import { BarcodeSvg } from '../../utils/barcodeGenerator';
import { CheckCircle2, Printer, X, Zap } from 'lucide-react';

interface ReceiptModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  onNavigateToOrders?: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  onClose,
  onNavigateToOrders,
}) => {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-neutral-200">
        {/* Modal Header */}
        <div className="bg-emerald-600 p-4 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-200" />
            <h3 className="font-semibold text-base">Sale Completed Successfully</h3>
          </div>
          <button
            onClick={onClose}
            className="text-emerald-100 hover:text-white p-1 rounded-lg hover:bg-emerald-700/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Paper Design */}
        <div className="p-6 font-mono text-xs text-neutral-800 space-y-4 bg-neutral-50/50">
          <div className="text-center space-y-1 border-b border-dashed border-neutral-300 pb-3">
            <h2 className="text-base font-bold text-neutral-900 tracking-tight font-sans">
              RETAIL OUTLET #104
            </h2>
            <p className="text-neutral-500 text-[11px]">OmniRetail POS & Inventory System</p>
            <p className="text-neutral-500 text-[11px]">Tax ID: US-89-2048921</p>
            <p className="text-neutral-500 text-[11px]">
              {new Date(transaction.timestamp).toLocaleString()}
            </p>
            <div className="flex justify-between text-[11px] text-neutral-600 pt-1">
              <span>Receipt: {transaction.receiptNumber}</span>
              <span>Cashier: {transaction.cashier.split(' ')[0]}</span>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2 border-b border-dashed border-neutral-300 pb-3">
            <div className="grid grid-cols-12 font-bold text-neutral-700 pb-1 border-b border-neutral-200">
              <span className="col-span-6">ITEM</span>
              <span className="col-span-2 text-center">QTY</span>
              <span className="col-span-2 text-right">PRICE</span>
              <span className="col-span-2 text-right">TOTAL</span>
            </div>
            {transaction.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 text-neutral-800 py-0.5">
                <div className="col-span-6 pr-1 truncate">
                  <div className="font-semibold text-neutral-900">{item.productName}</div>
                  <div className="text-[10px] text-neutral-500 font-mono">{item.sku}</div>
                </div>
                <div className="col-span-2 text-center self-center">{item.quantity}</div>
                <div className="col-span-2 text-right self-center">
                  ${item.unitPrice.toFixed(2)}
                </div>
                <div className="col-span-2 text-right font-semibold self-center">
                  ${item.total.toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          {/* Calculations */}
          <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-300 pb-3">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal:</span>
              <span>${transaction.subtotal.toFixed(2)}</span>
            </div>
            {transaction.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Discount:</span>
                <span>-${transaction.discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>Sales Tax (8.25%):</span>
              <span>${transaction.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-neutral-900 pt-1 border-t border-neutral-300">
              <span>TOTAL PAID:</span>
              <span>${transaction.total.toFixed(2)}</span>
            </div>
          </div>

          {/* Payment info */}
          <div className="space-y-1 text-[11px] text-neutral-600">
            <div className="flex justify-between">
              <span>Payment Method:</span>
              <span className="font-semibold text-neutral-800">{transaction.paymentMethod}</span>
            </div>
            {transaction.amountTendered !== undefined && (
              <div className="flex justify-between">
                <span>Amount Tendered:</span>
                <span>${transaction.amountTendered.toFixed(2)}</span>
              </div>
            )}
            {transaction.changeDue !== undefined && transaction.changeDue > 0 && (
              <div className="flex justify-between font-bold text-neutral-900">
                <span>Change Returned:</span>
                <span>${transaction.changeDue.toFixed(2)}</span>
              </div>
            )}
          </div>

          {/* Barcode & Footer */}
          <div className="pt-2 text-center space-y-2">
            <BarcodeSvg value={transaction.receiptNumber} width={220} height={40} />
            <p className="text-[10px] text-neutral-500">
              Thank you for shopping with us! Please retain this receipt for returns within 30 days.
            </p>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="bg-neutral-100 p-4 border-t border-neutral-200 flex items-center justify-between">
          <button
            onClick={handlePrint}
            className="flex items-center space-x-2 bg-neutral-800 hover:bg-neutral-900 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>Print Receipt</span>
          </button>
          <button
            onClick={onClose}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer shadow-xs"
          >
            Done / Next Sale
          </button>
        </div>
      </div>
    </div>
  );
};
