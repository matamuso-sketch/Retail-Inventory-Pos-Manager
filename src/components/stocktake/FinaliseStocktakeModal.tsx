import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { StocktakeSession, VarianceReason } from '../../types';
import {
  CheckCircle2,
  AlertTriangle,
  X,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  ShieldCheck,
  Building,
  Info,
  Scale,
} from 'lucide-react';

interface FinaliseStocktakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFinalised: (finalisedSession: StocktakeSession) => void;
}

export const FinaliseStocktakeModal: React.FC<FinaliseStocktakeModalProps> = ({
  isOpen,
  onClose,
  onFinalised,
}) => {
  const { activeStocktake, finaliseStocktake } = useRetail();

  const [managerSignOff, setManagerSignOff] = useState('Helena Vance (General Store Manager)');
  const [managerPin, setManagerPin] = useState('8821');
  const [auditNotes, setAuditNotes] = useState('');
  const [uncountedStrategy, setUncountedStrategy] = useState<'KEEP_EXPECTED' | 'ZERO'>('KEEP_EXPECTED');
  const [certifyChecked, setCertifyChecked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !activeStocktake) return null;

  const { items, summary, sessionNumber, title, auditorName } = activeStocktake;
  const itemList = Object.values(items);

  // Variances
  const varianceItems = itemList.filter(
    (item) => item.isCounted && item.countedStock !== undefined && item.varianceQty !== 0
  );
  const uncountedItems = itemList.filter((item) => !item.isCounted || item.countedStock === undefined);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerSignOff.trim()) {
      setErrorMsg('Store Manager name and sign-off are required to finalise the audit.');
      return;
    }
    if (!certifyChecked) {
      setErrorMsg('You must certify the physical count authorization before posting variances.');
      return;
    }

    const completedSession = finaliseStocktake(
      managerSignOff.trim(),
      auditNotes.trim() || undefined,
      uncountedStrategy
    );

    if (completedSession) {
      onFinalised(completedSession);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-4xl w-full my-8 border border-neutral-200 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-neutral-900 text-white px-6 py-5 flex items-center justify-between border-b border-neutral-800">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/40">
                  Audit Finalisation
                </span>
                <span className="text-xs text-neutral-400">Session {sessionNumber}</span>
              </div>
              <h2 className="text-lg font-bold text-white mt-0.5">
                Finalise Stocktake & Post Inventory Variances
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-neutral-800">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center space-x-2 text-rose-700 text-sm">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-neutral-50 rounded-lg border border-neutral-200">
              <div className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">
                Counted / Total
              </div>
              <div className="text-xl font-bold text-neutral-900 mt-1">
                {summary.countedSkus}{' '}
                <span className="text-xs font-normal text-neutral-500">/ {summary.totalSkus} SKUs</span>
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                {Math.round((summary.countedSkus / (summary.totalSkus || 1)) * 100)}% audit coverage
              </div>
            </div>

            <div className="p-3.5 bg-rose-50 rounded-lg border border-rose-200">
              <div className="text-xs font-semibold text-rose-600 uppercase tracking-wide flex items-center justify-between">
                <span>Shrinkage Loss</span>
                <TrendingDown className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl font-bold text-rose-700 mt-1 font-mono">
                -${summary.totalShortageValuation.toFixed(2)}
              </div>
              <div className="text-[11px] text-rose-600 mt-0.5">
                {summary.shortageSkus} SKU shortages
              </div>
            </div>

            <div className="p-3.5 bg-emerald-50 rounded-lg border border-emerald-200">
              <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wide flex items-center justify-between">
                <span>Surplus Gain</span>
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl font-bold text-emerald-700 mt-1 font-mono">
                +${summary.totalOverageValuation.toFixed(2)}
              </div>
              <div className="text-[11px] text-emerald-600 mt-0.5">
                {summary.overageSkus} SKU overages
              </div>
            </div>

            <div className="p-3.5 bg-neutral-900 text-white rounded-lg border border-neutral-800">
              <div className="text-xs font-semibold text-neutral-300 uppercase tracking-wide">
                Net Ledger Impact
              </div>
              <div
                className={`text-xl font-bold mt-1 font-mono ${
                  summary.netVarianceValuation < 0
                    ? 'text-rose-400'
                    : summary.netVarianceValuation > 0
                    ? 'text-emerald-400'
                    : 'text-neutral-200'
                }`}
              >
                {summary.netVarianceValuation >= 0 ? '+' : ''}$
                {summary.netVarianceValuation.toFixed(2)}
              </div>
              <div className="text-[11px] text-neutral-400 mt-0.5">
                Cost valuation change
              </div>
            </div>
          </div>

          {/* Uncounted Items Warning & Strategy */}
          {uncountedItems.length > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-3">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-amber-900">
                    {uncountedItems.length} SKUs remain uncounted in this stocktake session!
                  </h4>
                  <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                    Choose how the system should treat items that were not physically verified
                    during this audit when updating live inventory.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <label
                  className={`p-3 rounded-lg border cursor-pointer flex items-start space-x-3 transition-colors ${
                    uncountedStrategy === 'KEEP_EXPECTED'
                      ? 'bg-white border-amber-500 shadow-xs ring-1 ring-amber-500'
                      : 'bg-white/60 border-amber-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="uncountedStrategy"
                    value="KEEP_EXPECTED"
                    checked={uncountedStrategy === 'KEEP_EXPECTED'}
                    onChange={() => setUncountedStrategy('KEEP_EXPECTED')}
                    className="mt-0.5 text-amber-600 focus:ring-amber-500 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-bold text-neutral-900">
                      Keep Expected Stock (Variance = 0)
                    </div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      Preserve current book counts. Safe for partial or rolling cycle counts.
                    </div>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-lg border cursor-pointer flex items-start space-x-3 transition-colors ${
                    uncountedStrategy === 'ZERO'
                      ? 'bg-white border-rose-500 shadow-xs ring-1 ring-rose-500'
                      : 'bg-white/60 border-amber-200 hover:bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="uncountedStrategy"
                    value="ZERO"
                    checked={uncountedStrategy === 'ZERO'}
                    onChange={() => setUncountedStrategy('ZERO')}
                    className="mt-0.5 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-bold text-rose-900">
                      Write Down to ZERO (100% Loss)
                    </div>
                    <div className="text-[11px] text-rose-700 mt-0.5">
                      Treat uncounted items as missing/lost. Adjust stock levels to 0.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Variance Breakdown Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-neutral-900 flex items-center space-x-2">
                <span>Inventory Discrepancy Schedule</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-700 font-semibold">
                  {varianceItems.length} Discrepancies
                </span>
              </h3>
              <span className="text-xs text-neutral-500">
                These adjustments will be committed to live inventory records
              </span>
            </div>

            {varianceItems.length === 0 ? (
              <div className="p-6 text-center bg-neutral-50 rounded-lg border border-neutral-200">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-1.5" />
                <p className="text-sm font-semibold text-neutral-800">
                  Zero variances recorded!
                </p>
                <p className="text-xs text-neutral-500">
                  All counted items match expected book quantities perfectly.
                </p>
              </div>
            ) : (
              <div className="border border-neutral-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-100 text-neutral-600 font-semibold sticky top-0 border-b border-neutral-200">
                    <tr>
                      <th className="px-3 py-2">Product & SKU</th>
                      <th className="px-3 py-2 text-right">Expected</th>
                      <th className="px-3 py-2 text-right">Counted</th>
                      <th className="px-3 py-2 text-right">Variance</th>
                      <th className="px-3 py-2 text-right">Valuation Impact</th>
                      <th className="px-3 py-2">Audited Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {varianceItems.map((item) => (
                      <tr key={item.productId} className="hover:bg-neutral-50">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-neutral-900">{item.productName}</div>
                          <div className="text-[10px] text-neutral-500 font-mono">
                            {item.sku} &bull; Cost: ${item.costPrice.toFixed(2)}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-neutral-600">
                          {item.expectedStock} {item.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-neutral-900">
                          {item.countedStock} {item.unit}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-bold ${
                            item.varianceQty < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty}{' '}
                          {item.unit}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-bold ${
                            item.varianceValuation < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {item.varianceValuation < 0 ? '-' : '+'}$
                          {Math.abs(item.varianceValuation).toFixed(2)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded ${
                              item.varianceQty < 0
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {item.varianceReason
                              ? item.varianceReason.replace(/_/g, ' ')
                              : item.varianceQty < 0
                              ? 'THEFT SHRINKAGE'
                              : 'SURPLUS FOUND'}
                          </span>
                          {item.notes && (
                            <div className="text-[10px] text-neutral-500 italic mt-0.5 truncate max-w-xs">
                              {item.notes}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sign-Off and Certification */}
          <div className="p-4 bg-neutral-50 rounded-lg border border-neutral-200 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700 flex items-center space-x-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Manager Authorization & Audit Sign-Off</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Lead Auditor
                </label>
                <input
                  type="text"
                  disabled
                  value={auditorName}
                  className="w-full px-3 py-2 bg-neutral-100 border border-neutral-300 rounded-md text-xs text-neutral-600 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Store Manager Sign-Off Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={managerSignOff}
                  onChange={(e) => setManagerSignOff(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-md text-xs font-semibold text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  placeholder="e.g. Helena Vance (General Store Manager)"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Final Audit Notes / Reconciliation Remarks (Optional)
              </label>
              <textarea
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-md text-xs text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                placeholder="e.g., Annual physical stocktake completed across aisle 1-8. High shrinkage in coffee beans investigated and recorded."
              />
            </div>

            <label className="flex items-start space-x-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={certifyChecked}
                onChange={(e) => setCertifyChecked(e.target.checked)}
                className="mt-0.5 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-neutral-700 leading-snug">
                I certify that the stock audit counts above represent true physical counts. I
                hereby authorise the direct ledger reconciliation of all variance quantities into
                the active inventory system.
              </span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              Continue Counting
            </button>

            <button
              type="submit"
              disabled={!certifyChecked || !managerSignOff.trim()}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-300 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center space-x-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Finalise Stocktake & Reconcile</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
