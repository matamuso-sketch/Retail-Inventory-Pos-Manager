import React, { useState } from 'react';
import { StockwalkItem } from '../../types';
import {
  AlertTriangle,
  CheckCircle2,
  X,
  TrendingDown,
  TrendingUp,
  ShieldCheck,
  Scale,
} from 'lucide-react';

interface StockwalkReconcileModalProps {
  isOpen: boolean;
  onClose: () => void;
  variances: StockwalkItem[];
  onConfirmReconciliation: (
    variances: { productId: string; physicalCount: number; varianceQty: number; reason?: string }[],
    auditorName: string
  ) => void;
}

export const StockwalkReconcileModal: React.FC<StockwalkReconcileModalProps> = ({
  isOpen,
  onClose,
  variances,
  onConfirmReconciliation,
}) => {
  const [auditorName, setAuditorName] = useState('Marcus Sterling (Auditor)');
  const [auditNotes, setAuditNotes] = useState('Store stockwalk physical count audit & reconciliation');
  const [confirmedChecked, setConfirmedChecked] = useState(false);

  if (!isOpen) return null;

  const itemsToAdjust = variances.filter((v) => v.varianceQty !== 0);
  const shortageItems = itemsToAdjust.filter((v) => v.varianceQty < 0);
  const overageItems = itemsToAdjust.filter((v) => v.varianceQty > 0);

  const totalShortageQty = shortageItems.reduce((sum, v) => sum + Math.abs(v.varianceQty), 0);
  const totalShortageVal = shortageItems.reduce((sum, v) => sum + Math.abs(v.varianceValuation), 0);

  const totalOverageQty = overageItems.reduce((sum, v) => sum + v.varianceQty, 0);
  const totalOverageVal = overageItems.reduce((sum, v) => sum + v.varianceValuation, 0);

  const netValuationChange = totalOverageVal - totalShortageVal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedChecked) return;

    const payload = itemsToAdjust.map((v) => ({
      productId: v.productId,
      physicalCount: v.physicalCount,
      varianceQty: v.varianceQty,
      reason: `${auditNotes}: ${v.varianceQty < 0 ? 'Shortage adjustment (-' + Math.abs(v.varianceQty) + ')' : 'Overage adjustment (+' + v.varianceQty + ')'}`,
    }));

    onConfirmReconciliation(payload, auditorName);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-neutral-200 shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="bg-neutral-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Post Stockwalk Physical Reconciliation</h2>
              <p className="text-xs text-neutral-400">
                Adjust system book inventory to match verified physical aisle counts
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Summary stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-rose-50 border border-rose-200/80 rounded-xl p-3">
              <div className="flex items-center justify-between text-rose-700 text-xs font-semibold uppercase">
                <span>Shrinkage / Shortage</span>
                <TrendingDown className="w-4 h-4" />
              </div>
              <div className="mt-1 text-lg font-bold text-rose-800 font-mono">
                -${totalShortageVal.toFixed(2)}
              </div>
              <div className="text-[11px] text-rose-600">
                {shortageItems.length} SKUs ({totalShortageQty} units)
              </div>
            </div>

            <div className="bg-sky-50 border border-sky-200/80 rounded-xl p-3">
              <div className="flex items-center justify-between text-sky-700 text-xs font-semibold uppercase">
                <span>Surplus / Overage</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="mt-1 text-lg font-bold text-sky-800 font-mono">
                +${totalOverageVal.toFixed(2)}
              </div>
              <div className="text-[11px] text-sky-600">
                {overageItems.length} SKUs (+{totalOverageQty} units)
              </div>
            </div>

            <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3">
              <div className="flex items-center justify-between text-neutral-600 text-xs font-semibold uppercase">
                <span>Net Cost Impact</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div
                className={`mt-1 text-lg font-bold font-mono ${
                  netValuationChange < 0
                    ? 'text-rose-700'
                    : netValuationChange > 0
                    ? 'text-sky-700'
                    : 'text-neutral-900'
                }`}
              >
                {netValuationChange < 0 ? '-' : netValuationChange > 0 ? '+' : ''}$
                {Math.abs(netValuationChange).toFixed(2)}
              </div>
              <div className="text-[11px] text-neutral-500">
                {itemsToAdjust.length} total inventory corrections
              </div>
            </div>
          </div>

          {/* Items breakdown list */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Discrepant SKUs to Reconcile ({itemsToAdjust.length})
            </label>
            <div className="max-h-52 overflow-y-auto border border-neutral-200 rounded-xl divide-y divide-neutral-100">
              {itemsToAdjust.length === 0 ? (
                <div className="p-4 text-center text-xs text-neutral-400">
                  No variances detected! All physical counts match expected book stock.
                </div>
              ) : (
                itemsToAdjust.map((item) => (
                  <div key={item.productId} className="px-4 py-2.5 flex items-center justify-between text-xs hover:bg-neutral-50">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-neutral-900 truncate">{item.productName}</div>
                      <div className="text-[11px] text-neutral-500 font-mono">
                        SKU: {item.sku} &bull; Cost: ${item.costPrice.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center space-x-4 text-right flex-shrink-0">
                      <div className="text-neutral-500">
                        Book: <span className="font-mono">{item.expectedStock}</span> &rarr; Count:{' '}
                        <span className="font-mono font-bold text-neutral-900">{item.physicalCount}</span>
                      </div>
                      <div
                        className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                          item.varianceQty < 0
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty} units ($
                        {item.varianceValuation > 0 ? `+` : ''}
                        {item.varianceValuation.toFixed(2)})
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Auditor credentials */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Auditor / Store Lead Name *
              </label>
              <input
                type="text"
                required
                value={auditorName}
                onChange={(e) => setAuditorName(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Audit Notes / Reference
              </label>
              <input
                type="text"
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Confirmation Checkbox */}
          <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3.5 flex items-start space-x-2.5">
            <input
              type="checkbox"
              id="confirm-reconciliation"
              checked={confirmedChecked}
              onChange={(e) => setConfirmedChecked(e.target.checked)}
              className="mt-0.5 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
            <label
              htmlFor="confirm-reconciliation"
              className="text-xs text-amber-900 leading-relaxed cursor-pointer"
            >
              <span className="font-semibold block">Confirm Ledger Adjustments:</span>
              I certify that these physical counts were verified on the store floor and in backroom stock.
              Submitting will adjust product stock quantities and generate permanent stockwalk audit ledger records.
            </label>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end space-x-3 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!confirmedChecked || itemsToAdjust.length === 0}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors flex items-center space-x-1.5 shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Post {itemsToAdjust.length} Reconciliation Adjustments</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
