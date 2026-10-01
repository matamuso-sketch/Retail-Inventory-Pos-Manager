import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { CancelStocktakeModal } from './CancelStocktakeModal';
import {
  Scale,
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  ScanBarcode,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';

interface StocktakeBannerProps {
  onNavigateToStocktake: () => void;
  onOpenQuickScan: () => void;
  onOpenFinaliseModal: () => void;
}

export const StocktakeBanner: React.FC<StocktakeBannerProps> = ({
  onNavigateToStocktake,
  onOpenQuickScan,
  onOpenFinaliseModal,
}) => {
  const { activeStocktake, resumeStocktake, pauseStocktake, cancelStocktake } = useRetail();
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  if (!activeStocktake) return null;

  const { summary, sessionNumber, title, status } = activeStocktake;
  const isPaused = status === 'PAUSED';
  const percentComplete =
    summary.totalSkus > 0 ? Math.round((summary.countedSkus / summary.totalSkus) * 100) : 0;

  return (
    <aside
      aria-label="Active Stocktake Session Notice"
      className="bg-neutral-900 border-b border-neutral-800 text-white sticky top-0 z-40 shadow-md"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Left: Status Indicator & Session Details */}
        <div className="flex items-center space-x-3 w-full md:w-auto">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center text-white flex-shrink-0 ${
              isPaused ? 'bg-amber-600' : 'bg-emerald-600 animate-pulse'
            }`}
          >
            <Scale className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span
                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded tracking-wider ${
                  isPaused
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {isPaused ? 'STOCKTAKE PAUSED' : 'STOCKTAKE MODE ACTIVE'}
              </span>
              <span className="text-xs font-bold text-white truncate">
                {sessionNumber}: {title}
              </span>
            </div>

            <div className="flex items-center space-x-3 text-[11px] text-neutral-400 mt-0.5">
              <span>
                Progress:{' '}
                <strong className="text-white">
                  {summary.countedSkus}/{summary.totalSkus} SKUs ({percentComplete}%)
                </strong>
              </span>
              <span className="text-neutral-600">&bull;</span>
              <span className="flex items-center space-x-1">
                <AlertTriangle className="w-3 h-3 text-amber-400" />
                <span className="text-amber-300 font-semibold">
                  {summary.shortageSkus + summary.overageSkus} Variances
                </span>
              </span>
              {summary.totalShortageValuation > 0 && (
                <>
                  <span className="text-neutral-600">&bull;</span>
                  <span className="text-rose-400 font-mono">
                    Shrinkage: -${summary.totalShortageValuation.toFixed(2)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Middle: Mini visual progress bar */}
        <div className="hidden lg:flex items-center space-x-2 w-48">
          <div className="w-full bg-neutral-800 rounded-full h-2 overflow-hidden border border-neutral-700">
            <div
              className={`h-full transition-all duration-300 ${
                isPaused ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${percentComplete}%` }}
            />
          </div>
          <span className="text-[11px] font-mono text-neutral-400 whitespace-nowrap">
            {percentComplete}%
          </span>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center space-x-2 w-full md:w-auto justify-end">
          {isPaused ? (
            <button
              onClick={resumeStocktake}
              className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-md text-xs font-semibold transition-colors cursor-pointer"
              title="Resume counting"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Resume</span>
            </button>
          ) : (
            <button
              onClick={pauseStocktake}
              className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-md text-xs font-semibold transition-colors cursor-pointer"
              title="Pause counting session"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          )}

          <button
            onClick={onOpenQuickScan}
            className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-emerald-400 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            title="Scan barcode to increment count in active stocktake"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Scan Count</span>
          </button>

          <button
            id="btn-banner-enter-stocktake"
            onClick={onNavigateToStocktake}
            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-md text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>Do Variances</span>
            <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
          </button>

          <button
            id="btn-banner-finalise"
            onClick={onOpenFinaliseModal}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-xs font-bold transition-colors cursor-pointer shadow-xs"
            title="Review variances and finalise stocktake"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Finalise Stocktake</span>
          </button>

          <button
            id="btn-banner-cancel-stocktake"
            onClick={() => setIsCancelModalOpen(true)}
            className="p-1.5 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
            title="Cancel & Exit Stocktake Mode"
          >
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      <CancelStocktakeModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        activeStocktake={activeStocktake}
        onConfirmCancel={(reason) => {
          cancelStocktake(reason);
          setIsCancelModalOpen(false);
        }}
      />
    </aside>
  );
};
