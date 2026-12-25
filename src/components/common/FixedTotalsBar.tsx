import React from 'react';
import { AlertTriangle } from 'lucide-react';

export interface FixedTotalsMetric {
  label: string;
  value: string;
  tone?: 'default' | 'total' | 'positive' | 'negative';
}

interface FixedTotalsBarProps {
  metrics: FixedTotalsMetric[];
  actionLabel: string;
  onAction: () => void;
  actionDisabled?: boolean;
  actionVariant?: 'emerald' | 'amber';
  actionIcon?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  errorMessage?: string | null;
  compact?: boolean;
}

export const FixedTotalsBar: React.FC<FixedTotalsBarProps> = ({
  metrics,
  actionLabel,
  onAction,
  actionDisabled = false,
  actionVariant = 'emerald',
  actionIcon,
  secondaryAction,
  errorMessage,
  compact = false,
}) => {
  const buttonClass =
    actionVariant === 'amber'
      ? 'bg-amber-600 hover:bg-amber-500 text-white'
      : 'bg-emerald-600 hover:bg-emerald-500 text-white';

  return (
    <div
      className={`print:hidden sticky bottom-0 z-50 bg-white text-neutral-900 border-t border-neutral-200 shadow-[0_-6px_24px_rgba(0,0,0,0.28)] shrink-0 rounded-t-2xl ${
        compact
          ? 'px-2.5 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))]'
          : 'px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))]'
      }`}
    >
      {errorMessage && (
        <div className="mb-1.5 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg px-2 py-1 text-[10px] font-bold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span className="truncate">{errorMessage}</span>
        </div>
      )}

      <div className={`flex items-center justify-between ${compact ? 'gap-2' : 'gap-2 sm:gap-3'}`}>
        <div
          className={`flex flex-wrap items-baseline min-w-0 flex-1 ${
            compact ? 'gap-x-2.5 gap-y-0.5' : 'gap-x-4 gap-y-1'
          }`}
        >
          {metrics.map((m) => {
            const valueColor =
              m.tone === 'total'
                ? compact
                  ? 'text-[15px] sm:text-[17px] font-extrabold text-neutral-950'
                  : 'text-[16px] sm:text-[18px] font-extrabold text-neutral-950'
                : m.tone === 'positive'
                ? compact
                  ? 'text-[12px] sm:text-[13px] font-extrabold text-emerald-700'
                  : 'text-[13px] sm:text-[14px] font-extrabold text-emerald-700'
                : m.tone === 'negative'
                ? compact
                  ? 'text-[12px] sm:text-[13px] font-extrabold text-rose-600'
                  : 'text-[13px] sm:text-[14px] font-extrabold text-rose-600'
                : compact
                ? 'text-[11px] sm:text-[12px] font-bold text-neutral-800'
                : 'text-[13px] sm:text-[14px] font-bold text-neutral-800';

            return (
              <div key={m.label} className="flex flex-col leading-tight">
                <span
                  className={`${
                    compact ? 'text-[9px]' : 'text-[10px]'
                  } uppercase tracking-wide font-semibold text-neutral-500 whitespace-nowrap`}
                >
                  {m.label}
                </span>
                <span className={`font-mono tabular-nums whitespace-nowrap ${valueColor}`}>
                  {m.value}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {secondaryAction}
          <button
            type="button"
            disabled={actionDisabled}
            onClick={onAction}
            className={`${
              compact
                ? 'min-h-[42px] px-3.5 sm:px-5 text-[13px] sm:text-[14px]'
                : 'min-h-[44px] px-4 sm:px-5 text-[13px] sm:text-[14px]'
            } rounded-xl font-extrabold flex items-center justify-center gap-1 shrink-0 shadow-sm cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap ${buttonClass}`}
          >
            {actionIcon}
            <span>{actionLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
