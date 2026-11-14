import React, { useState } from 'react';
import { Clock, Lock, Play } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { formatUsd } from '../../utils/packUtils';

export const ShiftZReadView: React.FC = () => {
  const { shifts, activeShift, activeUser, openShift, closeShift } = useRetail();
  const [openingFloat, setOpeningFloat] = useState('0');
  const [closingCounted, setClosingCounted] = useState('');

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    openShift(Number(openingFloat) || 0);
    setOpeningFloat('0');
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    closeShift(activeShift.id, Number(closingCounted) || 0);
    setClosingCounted('');
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-[18px] font-bold text-white">Shifts &amp; Z-Read</h1>
        <p className="text-[12px] text-neutral-400">
          Open cash drawer float and close end-of-shift Z-Read counts
        </p>
      </div>

      {!activeShift ? (
        <form
          onSubmit={handleOpenShift}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
        >
          <div className="flex items-center gap-2 font-bold text-white">
            <Play className="w-4 h-4 text-emerald-400" />
            <span>Open Shift ({activeUser?.displayName})</span>
          </div>
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Opening Cash Float (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
          >
            Start Shift
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleCloseShift}
          className="bg-neutral-900 border border-emerald-700/60 rounded-2xl p-4 space-y-3 text-[13px]"
        >
          <div className="flex items-center justify-between">
            <div className="font-bold text-emerald-400">
              Active Shift · {activeShift.cashierName}
            </div>
            <span className="text-[11px] font-mono text-neutral-400">
              {new Date(activeShift.openedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-[12px] font-mono">
            <div>
              <span className="text-neutral-500 block">Float</span>
              <span className="text-white font-bold">
                {formatUsd(activeShift.openingFloatUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Sales ({activeShift.salesCount})</span>
              <span className="text-emerald-400 font-bold">
                {formatUsd(activeShift.salesTotalUsd)}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Expected Cash</span>
              <span className="text-white font-bold">
                {formatUsd(activeShift.expectedCashUsd)}
              </span>
            </div>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Counted Cash in Drawer (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={closingCounted}
              onChange={(e) => setClosingCounted(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Close Shift (Z-Read)</span>
          </button>
        </form>
      )}

      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">Shift History ({shifts.length})</h2>
        {shifts.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            <Clock className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            0 shifts recorded yet.
          </div>
        ) : (
          shifts.map((sh) => {
            const diff =
              sh.status === 'CLOSED' ? sh.closingCountedUsd - sh.expectedCashUsd : 0;
            return (
              <div
                key={sh.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2 text-[12px]"
              >
                <div>
                  <div className="font-bold text-white">
                    {sh.cashierName} ·{' '}
                    <span
                      className={
                        sh.status === 'OPEN' ? 'text-emerald-400' : 'text-neutral-400'
                      }
                    >
                      {sh.status}
                    </span>
                  </div>
                  <div className="text-neutral-400">
                    {new Date(sh.openedAt).toLocaleString()} · {sh.salesCount} sales
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-bold text-white">{formatUsd(sh.salesTotalUsd)}</div>
                  {sh.status === 'CLOSED' && (
                    <div className={diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      Var: {formatUsd(diff)}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
