import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { StocktakeSession, SUBSCRIPTION_PLANS } from '../../types';
import {
  Scale,
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Crown,
  FileCheck,
  Search,
  ScanBarcode,
  Printer,
  X,
  ArrowRight,
} from 'lucide-react';
import { playSuccessChime, playScannerBeep } from '../../utils/audio';

interface StocktakeManagerViewProps {
  onOpenUpgradeModal: () => void;
  onOpenQuickScan: () => void;
}

export const StocktakeManagerView: React.FC<StocktakeManagerViewProps> = ({
  onOpenUpgradeModal,
  onOpenQuickScan,
}) => {
  const {
    stocktakeSessions,
    activeStocktake,
    startStocktake,
    recordStocktakeCount,
    finaliseStocktake,
    cancelStocktake,
    subscriptionLevel,
    products,
  } = useRetail();

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];

  // Start modal state
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('Full Store Physical Audit');
  const [auditorName, setAuditorName] = useState('Alex Rivera');
  const [scope, setScope] = useState('ALL_STORE');

  // Search in active stocktake
  const [itemSearch, setItemSearch] = useState('');
  const [viewingSession, setViewingSession] = useState<StocktakeSession | null>(null);

  // If Level 1 Free Tier, Stocktake is Locked!
  if (!currentPlan.stocktakeEnabled) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-xl space-y-6 animate-in fade-in duration-200">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-950/80 border border-amber-800/80 text-amber-300 text-xs font-mono font-bold">
            <Crown className="w-3.5 h-3.5" />
            <span>LEVEL 2+ EXCLUSIVE FEATURE</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Physical Stocktake &amp; Audit Option Locked
          </h2>
          <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
            Level 1 (Free) includes catalog management and POS checkout. Full physical audit sessions, barcode reconciliation counts, and variance certificates require{' '}
            <strong className="text-white">Level 2 ($5.00/month)</strong> or higher.
          </p>
        </div>

        {/* Comparison Box */}
        <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 text-xs text-left max-w-md mx-auto space-y-2">
          <h4 className="font-bold text-white flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Included in Level 2 ($5.00/month):</span>
          </h4>
          <ul className="space-y-1 text-neutral-300 text-[11px] list-disc list-inside">
            <li>Unlimited Physical Stocktake Audit Sessions</li>
            <li>Barcode handheld scanner counting &amp; variance tracking</li>
            <li>Automatic catalog stock level reconciliation</li>
            <li>Audit completion certificates with sign-off</li>
            <li>Removes all pop-up advertisements permanently</li>
            <li>Increases product limit from 150 to 500 products</li>
          </ul>
        </div>

        <div className="pt-2">
          <button
            onClick={onOpenUpgradeModal}
            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center space-x-2 cursor-pointer"
          >
            <span>Upgrade to Level 2 for $5.00/mo</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim() || !auditorName.trim()) return;

    startStocktake(sessionTitle.trim(), auditorName.trim(), scope);
    playSuccessChime();
    setIsStartModalOpen(false);
  };

  const handleFinalize = (sessionId: string) => {
    if (window.confirm('Finalize stocktake audit? Catalog stock numbers will be updated to match the counted amounts.')) {
      const finalised = finaliseStocktake(sessionId);
      setViewingSession(finalised);
    }
  };

  const activeItems = activeStocktake
    ? activeStocktake.items.filter((it) => {
        const q = itemSearch.toLowerCase().trim();
        return (
          !q ||
          it.productName.toLowerCase().includes(q) ||
          it.sku.toLowerCase().includes(q) ||
          it.barcode.toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Physical Stocktake Audits</h2>
            <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono font-medium">
              Level {subscriptionLevel} Unlocked
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Reconcile physical on-shelf inventory counts with system records, identify shrinkage, and log audit certificates.
          </p>
        </div>

        {!activeStocktake ? (
          <button
            onClick={() => setIsStartModalOpen(true)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Start Stocktake Session</span>
          </button>
        ) : (
          <button
            onClick={() => handleFinalize(activeStocktake.id)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Finalize &amp; Reconcile Catalog</span>
          </button>
        )}
      </div>

      {/* ACTIVE AUDIT SESSION WORKSPACE */}
      {activeStocktake ? (
        <div className="bg-neutral-900 border border-emerald-800/80 rounded-2xl p-5 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <h3 className="text-sm font-bold text-white">{activeStocktake.title}</h3>
                <span className="text-xs font-mono text-emerald-400 font-bold">
                  ({activeStocktake.sessionNumber})
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Auditor: <strong>{activeStocktake.auditorName}</strong> &bull; Started:{' '}
                {new Date(activeStocktake.startedAt).toLocaleTimeString()}
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => {
                  if (window.confirm('Cancel active stocktake audit?')) {
                    cancelStocktake(activeStocktake.id);
                  }
                }}
                className="px-3 py-1 bg-neutral-800 hover:bg-rose-950 text-neutral-400 hover:text-rose-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel Session
              </button>
            </div>
          </div>

          {/* Quick Filter */}
          <div className="flex items-center space-x-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Search items in audit session..."
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-neutral-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Items Audit Table */}
          <div className="border border-neutral-800 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs text-neutral-300 font-sans">
              <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] sticky top-0 border-b border-neutral-800">
                <tr>
                  <th className="px-4 py-2.5">Product Name</th>
                  <th className="px-4 py-2.5">SKU / Barcode</th>
                  <th className="px-4 py-2.5 font-mono">System Qty</th>
                  <th className="px-4 py-2.5 font-mono">Counted Qty</th>
                  <th className="px-4 py-2.5 font-mono">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {activeItems.map((item) => {
                  const isMatch = item.varianceQty === 0;

                  return (
                    <tr key={item.productId} className="hover:bg-neutral-850/60">
                      <td className="px-4 py-2.5 font-semibold text-white">{item.productName}</td>
                      <td className="px-4 py-2.5 font-mono text-neutral-400">{item.sku}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-neutral-200">
                        {item.systemStock}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min="0"
                          value={item.countedStock}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 0;
                            recordStocktakeCount(item.productId, val);
                          }}
                          className="w-24 bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 font-mono text-center text-white font-bold focus:ring-1 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            isMatch
                              ? 'bg-emerald-950 text-emerald-400'
                              : item.varianceQty > 0
                              ? 'bg-sky-950 text-sky-400'
                              : 'bg-rose-950 text-rose-400'
                          }`}
                        >
                          {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Historical Audit Sessions Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Audit History ({stocktakeSessions.length} Sessions)
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">Session #</th>
                <th className="px-4 py-3">Audit Title</th>
                <th className="px-4 py-3">Auditor</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {stocktakeSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-neutral-500 font-sans">
                    No physical audit sessions on file.
                  </td>
                </tr>
              ) : (
                stocktakeSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-neutral-850/60 transition-colors">
                    <td className="px-4 py-3 font-bold text-white">{s.sessionNumber}</td>
                    <td className="px-4 py-3 font-sans text-neutral-200">{s.title}</td>
                    <td className="px-4 py-3 font-sans text-neutral-300">{s.auditorName}</td>
                    <td className="px-4 py-3 text-neutral-400 text-[11px]">
                      {new Date(s.startedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          s.status === 'COMPLETED'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : s.status === 'IN_PROGRESS'
                            ? 'bg-amber-950 text-amber-300 border border-amber-800'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <button
                        onClick={() => setViewingSession(s)}
                        className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        View Certificate
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* START STOCKTAKE MODAL */}
      {isStartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Start New Physical Audit</h4>
              <button
                onClick={() => setIsStartModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStartSession} className="p-6 space-y-4 text-xs font-sans">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Session Title</label>
                <input
                  type="text"
                  required
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Lead Auditor Name</label>
                <input
                  type="text"
                  required
                  value={auditorName}
                  onChange={(e) => setAuditorName(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsStartModalOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Begin Audit Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW CERTIFICATE MODAL */}
      {viewingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full text-neutral-900 overflow-hidden font-sans text-xs">
            <div className="bg-neutral-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileCheck className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">
                  Stocktake Audit Certificate: {viewingSession.sessionNumber}
                </h4>
              </div>
              <button
                onClick={() => setViewingSession(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="border-b border-neutral-200 pb-3">
                <h5 className="text-base font-bold text-neutral-900">{viewingSession.title}</h5>
                <p className="text-[11px] text-neutral-500">
                  Auditor: {viewingSession.auditorName} &bull; Started: {new Date(viewingSession.startedAt).toLocaleString()}
                </p>
              </div>

              <div className="bg-neutral-50 p-3 rounded-xl border border-neutral-200 grid grid-cols-2 gap-2 font-mono">
                <div>
                  <span className="text-neutral-500 block font-sans">Total Discrepancies</span>
                  <span className="font-bold text-neutral-900">{viewingSession.totalVarianceCount} items</span>
                </div>
                <div>
                  <span className="text-neutral-500 block font-sans">Valuation Impact</span>
                  <span className="font-bold text-emerald-700">${viewingSession.totalVarianceValue.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-2 flex justify-between items-center">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Certificate</span>
                </button>

                <button
                  onClick={() => setViewingSession(null)}
                  className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
