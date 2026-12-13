import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { CommissionSeller } from '../../types/retail';
import { PickFromContactsButton } from '../common/PickFromContactsControl';

interface CommissionSellerModalProps {
  open: boolean;
  editingSeller?: CommissionSeller | null;
  onClose: () => void;
  onSaved?: (seller: CommissionSeller) => void;
}

export const CommissionSellerModal: React.FC<CommissionSellerModalProps> = ({
  open,
  editingSeller = null,
  onClose,
  onSaved,
}) => {
  const { addCommissionSeller, updateCommissionSeller } = useRetail();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [commissionPct, setCommissionPct] = useState('10');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingSeller) {
      setName(editingSeller.name);
      setPhone(editingSeller.phone);
      setCommissionPct(String(editingSeller.commissionPct ?? 10));
      setNotes(editingSeller.notes || '');
    } else {
      setName('');
      setPhone('');
      setCommissionPct('10');
      setNotes('');
    }
    setError('');
  }, [open, editingSeller]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedPct = Number(commissionPct);
    if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      setError('Commission % must be between 0 and 100.');
      return;
    }

    if (editingSeller) {
      const res = updateCommissionSeller(editingSeller.id, {
        name,
        phone,
        commissionPct: parsedPct,
        notes,
      });
      if (!res.ok) {
        setError(res.error || 'Could not update seller.');
        return;
      }
      onClose();
      return;
    }

    const res = addCommissionSeller({
      name,
      phone,
      commissionPct: parsedPct,
      notes,
    });
    if (!res.ok || !res.seller) {
      setError(res.error || 'Could not save seller.');
      return;
    }
    if (onSaved) onSaved(res.seller);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[16px] font-bold text-white">
            {editingSeller ? 'Edit Commission Seller' : 'New Commission Seller'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="bg-rose-950/60 border border-rose-700 text-rose-200 rounded-xl px-3 py-2 text-[12px] font-semibold">
            {error}
          </div>
        )}

        <div className="space-y-1">
          <label className="text-[12px] font-semibold text-neutral-300 block">
            Seller Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Tatenda Moyo"
            className="w-full min-h-[42px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-semibold text-neutral-300 block">
            Phone Number (Required) *
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0771234567"
              className="flex-1 min-w-[160px] min-h-[42px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
            />
            <PickFromContactsButton
              compact
              onPick={(c) => {
                setPhone(c.phone);
                if (!name.trim() && c.name) {
                  setName(c.name);
                }
              }}
              onNameOnly={(pickedName) => {
                if (!name.trim() && pickedName) {
                  setName(pickedName);
                }
              }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-semibold text-neutral-300 block">
            Commission % (Default 10%)
          </label>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={commissionPct}
            onChange={(e) => setCommissionPct(e.target.value)}
            className="w-full min-h-[42px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[12px] font-semibold text-neutral-300 block">
            Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Route, ID or area"
            className="w-full min-h-[40px] bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[13px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-bold cursor-pointer"
          >
            {editingSeller ? 'Save Changes' : 'Save Seller'}
          </button>
        </div>
      </form>
    </div>
  );
};
