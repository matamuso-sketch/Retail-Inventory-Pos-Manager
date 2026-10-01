import React from 'react';
import { StocktakeSession } from '../../types';
import { exportStocktakeCsv } from '../../utils/stocktake';
import {
  CheckCircle2,
  Award,
  Download,
  Printer,
  X,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  Building,
  Calendar,
  User,
  ShieldCheck,
} from 'lucide-react';

interface StocktakeCertificateModalProps {
  session: StocktakeSession | null;
  onClose: () => void;
}

export const StocktakeCertificateModal: React.FC<StocktakeCertificateModalProps> = ({
  session,
  onClose,
}) => {
  if (!session) return null;

  const { summary, items, sessionNumber, title, startedAt, finalisedAt, auditorName, managerSignOff, notes } =
    session;
  const itemList = Object.values(items);
  const varianceItems = itemList.filter((i) => i.varianceQty !== 0);

  const handlePrint = () => {
    window.print();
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
        {/* Top Control Bar */}
        <div className="bg-neutral-900 text-white px-6 py-4 flex items-center justify-between print:hidden">
          <div className="flex items-center space-x-2">
            <Award className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-bold">Official Stocktake Audit Certificate</span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => exportStocktakeCsv(session)}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Certificate</span>
            </button>
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Printable Area */}
        <div className="p-8 overflow-y-auto space-y-6 text-neutral-800 font-sans">
          {/* Certificate Header */}
          <div className="border-b-2 border-neutral-900 pb-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                  Store Audit & Quality Compliance
                </div>
                <h1 className="text-2xl font-black text-neutral-900 mt-1">
                  Certificate of Physical Stocktake Finalisation
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Official Record of Verified Shelf Counts & Inventory Ledger Reconciliations
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-neutral-500 uppercase">Audit Reference</div>
                <div className="text-lg font-mono font-bold text-neutral-900">{sessionNumber}</div>
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 mt-1">
                  FINALISED & COMMITTED
                </span>
              </div>
            </div>

            {/* Audit Details */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-4 border-t border-neutral-200 text-xs">
              <div>
                <span className="text-neutral-500 block">Session Title</span>
                <strong className="text-neutral-900">{title}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block">Lead Auditor</span>
                <strong className="text-neutral-900">{auditorName}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block">Manager Sign-Off</span>
                <strong className="text-neutral-900">{managerSignOff || 'Store Manager'}</strong>
              </div>
              <div>
                <span className="text-neutral-500 block">Completed Timestamp</span>
                <strong className="text-neutral-900 font-mono text-[11px]">
                  {finalisedAt ? new Date(finalisedAt).toLocaleString() : 'N/A'}
                </strong>
              </div>
            </div>
          </div>

          {/* Audit Metrics */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
              Stock Valuation & Reconciliation Metrics
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <div className="text-[11px] text-neutral-500">Starting Book Valuation</div>
                <div className="text-lg font-bold text-neutral-900 font-mono mt-0.5">
                  ${summary.totalExpectedValuation.toFixed(2)}
                </div>
                <div className="text-[10px] text-neutral-500">
                  {summary.totalExpectedQty} units at baseline cost
                </div>
              </div>

              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <div className="text-[11px] text-neutral-500">Final Counted Valuation</div>
                <div className="text-lg font-bold text-neutral-900 font-mono mt-0.5">
                  ${summary.totalCountedValuation.toFixed(2)}
                </div>
                <div className="text-[10px] text-neutral-500">
                  {summary.totalCountedQty} units audited
                </div>
              </div>

              <div className="p-3 bg-rose-50 rounded-lg border border-rose-200">
                <div className="text-[11px] text-rose-600 font-semibold">Total Shrinkage / Loss</div>
                <div className="text-lg font-bold text-rose-700 font-mono mt-0.5">
                  -${summary.totalShortageValuation.toFixed(2)}
                </div>
                <div className="text-[10px] text-rose-600">
                  {summary.shortageSkus} SKU shortages
                </div>
              </div>

              <div className="p-3 bg-neutral-900 text-white rounded-lg border border-neutral-800">
                <div className="text-[11px] text-neutral-300">Net Ledger Variance</div>
                <div
                  className={`text-lg font-bold font-mono mt-0.5 ${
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
                <div className="text-[10px] text-neutral-400">
                  {summary.netVarianceQty >= 0 ? '+' : ''}
                  {summary.netVarianceQty} units net
                </div>
              </div>
            </div>
          </div>

          {/* Reconciled Variances Schedule */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
              Itemized Variance Ledger Adjustments ({varianceItems.length})
            </h3>

            {varianceItems.length === 0 ? (
              <div className="p-4 text-center bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-800 text-xs font-semibold">
                Perfect physical match across all audited items. Zero variances adjusted.
              </div>
            ) : (
              <div className="border border-neutral-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-100 text-neutral-600 font-semibold border-b border-neutral-200">
                    <tr>
                      <th className="px-3 py-2">Product Name</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2 text-right">Book Stock</th>
                      <th className="px-3 py-2 text-right">Physical</th>
                      <th className="px-3 py-2 text-right">Variance</th>
                      <th className="px-3 py-2 text-right">Cost Impact</th>
                      <th className="px-3 py-2">Audit Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {varianceItems.map((item) => (
                      <tr key={item.productId}>
                        <td className="px-3 py-2 font-semibold text-neutral-900">
                          {item.productName}
                        </td>
                        <td className="px-3 py-2 font-mono text-neutral-500">{item.sku}</td>
                        <td className="px-3 py-2 text-right font-mono text-neutral-600">
                          {item.expectedStock}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-neutral-900">
                          {item.countedStock}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-bold ${
                            item.varianceQty < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty}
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
                              : 'VARIANCE'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Audit Notes if any */}
          {notes && (
            <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-lg text-xs text-neutral-700">
              <span className="font-semibold text-neutral-900 block mb-0.5">Audit Notes:</span>
              <p className="italic">{notes}</p>
            </div>
          )}

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-8 border-t border-neutral-300">
            <div className="border-t border-neutral-400 pt-2 text-xs">
              <div className="font-semibold text-neutral-900">{auditorName}</div>
              <div className="text-neutral-500">Lead Stock Auditor Signature</div>
            </div>
            <div className="border-t border-neutral-400 pt-2 text-xs text-right">
              <div className="font-semibold text-neutral-900">
                {managerSignOff || 'Store General Manager'}
              </div>
              <div className="text-neutral-500">General Manager Sign-off & Ledger Approval</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-neutral-50 px-6 py-4 border-t border-neutral-200 flex justify-end print:hidden">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
          >
            Close & Return to Store
          </button>
        </div>
      </div>
    </div>
  );
};
