import React from 'react';
import { AlertTriangle, Building2, Star, Trash2, X } from 'lucide-react';
import { ProductSupplierLink, Supplier } from '../../types/retail';

interface MaxSuppliersModalProps {
  isOpen: boolean;
  productName?: string;
  currentLinks: ProductSupplierLink[];
  suppliers: Supplier[];
  pendingSupplierName?: string;
  onRemoveSupplier: (supplierId: string) => void;
  onClose: () => void;
}

export const MaxSuppliersModal: React.FC<MaxSuppliersModalProps> = ({
  isOpen,
  productName,
  currentLinks,
  suppliers,
  pendingSupplierName,
  onRemoveSupplier,
  onClose,
}) => {
  if (!isOpen) return null;

  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="max-suppliers-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-neutral-900 border border-amber-600/80 rounded-2xl p-4 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 id="max-suppliers-title" className="text-[15px] font-extrabold text-white">
                Maximum 5 Suppliers Reached
              </h3>
              <p className="text-[12px] text-amber-200 mt-0.5 leading-snug">
                Maximum 5 suppliers reached. Remove one supplier before adding another.
              </p>
              {(productName || pendingSupplierName) && (
                <p className="text-[11px] text-neutral-400 mt-1">
                  {productName ? (
                    <>
                      Product: <strong className="text-neutral-200">{productName}</strong>
                    </>
                  ) : null}
                  {productName && pendingSupplierName ? ' · ' : ''}
                  {pendingSupplierName ? (
                    <>
                      Trying to add:{' '}
                      <strong className="text-emerald-300">{pendingSupplierName}</strong>
                    </>
                  ) : null}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {currentLinks.map((link, idx) => {
            const supp = supplierMap.get(link.supplierId);
            const name = supp?.name || 'Removed Supplier';
            const isPrimary = Boolean(link.isPrimary || idx === 0);
            return (
              <div
                key={link.supplierId}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {isPrimary && (
                        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 inline-flex items-center gap-0.5 shrink-0">
                          <Star className="w-2.5 h-2.5 fill-emerald-400 text-emerald-400" />
                          Primary
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveSupplier(link.supplierId)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-700/80 text-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[13px] font-bold cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
