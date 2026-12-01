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
}) => {
  const buttonClass =
    actionVariant === 'amber'
      ? 'bg-amber-600 hover:bg-amber-500 text-white'
      : 'bg-emerald-600 hover:bg-emerald-500 text-white';

  return (
    <div className="print:hidden sticky bottom-0 z-50 bg-white text-neutral-900 border-t border-neutral-200 shadow-[0_-6px_24px_rgba(0,0,0,0.28)] px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] shrink-0 rounded-t-2xl">
      {errorMessage && (
        <div className="mb-2 bg-rose-50 border border-rose-300 text-rose-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span className="truncate">{errorMessage}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 min-w-0 flex-1">
          {metrics.map((m) => {
            const valueColor =
              m.tone === 'total'
                ? 'text-[16px] sm:text-[18px] font-extrabold text-neutral-950'
                : m.tone === 'positive'
                ? 'text-[13px] sm:text-[14px] font-extrabold text-emerald-700'
                : m.tone === 'negative'
                ? 'text-[13px] sm:text-[14px] font-extrabold text-rose-600'
                : 'text-[13px] sm:text-[14px] font-bold text-neutral-800';

            return (
              <div key={m.label} className="flex flex-col leading-tight">
                <span className="text-[10px] uppercase tracking-wide font-semibold text-neutral-500">
                  {m.label}
                </span>
                <span className={`font-mono tabular-nums ${valueColor}`}>{m.value}</span>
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
            className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-[13px] sm:text-[14px] font-extrabold flex items-center justify-center gap-1.5 shrink-0 shadow-sm cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors ${buttonClass}`}
          >
            {actionIcon}
            <span>{actionLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
