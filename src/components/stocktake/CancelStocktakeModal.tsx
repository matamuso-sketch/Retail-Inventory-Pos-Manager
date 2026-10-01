import React, { useState } from 'react';
import { AlertTriangle, XCircle, ArrowLeft } from 'lucide-react';
import { StocktakeSession } from '../../types';

interface CancelStocktakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeStocktake: StocktakeSession | null;
  onConfirmCancel: (reason: string) => void;
}

export const CancelStocktakeModal: React.FC<CancelStocktakeModalProps> = ({
  isOpen,
  onClose,
  activeStocktake,
  onConfirmCancel,
}) => {
  const [cancelReason, setCancelReason] = useState('Audit session cancelled by manager');

  if (!isOpen || !activeStocktake) return null;

  const countedCount = Object.values(activeStocktake.items).filter((i) => i.isCounted).length;
  const totalCount = Object.keys(activeStocktake.items).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmCancel(cancelReason.trim() || 'Cancelled by user');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-neutral-200">
        <div className="flex items-center space-x-3 text-rose-600 mb-4">
          <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900">Cancel Active Stocktake?</h3>
            <p className="text-xs text-neutral-500 font-mono">{activeStocktake.sessionNumber} &bull; {activeStocktake.title}</p>
          </div>
        </div>

        <div className="bg-rose-50 border border-rose-200/80 rounded-xl p-3.5 mb-4 text-xs text-rose-800 space-y-1">
          <p className="font-semibold">
            Warning: This active count session will be stopped and marked as CANCELLED.
          </p>
          <p className="text-rose-700">
            {countedCount} of {totalCount} items have been physically counted. Cancelling will discard active count locks and archive this session to audit history without modifying book stock.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Cancellation Reason (Optional)
            </label>
            <input
              type="text"
              id="input-cancel-stocktake-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Rescheduled count, power outage, accidental start..."
              className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              id="btn-cancel-modal-dismiss"
              onClick={onClose}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Keep Session</span>
            </button>
            <button
              type="submit"
              id="btn-cancel-modal-confirm"
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Confirm & Cancel Stocktake</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
