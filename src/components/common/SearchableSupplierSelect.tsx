import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, Phone, Search, X } from 'lucide-react';
import { GrnRecord, Supplier, SupplierTransaction } from '../../types/retail';
import {
  computeSupplierDebtSummaries,
  formatSupplierBalanceLabel,
} from '../../utils/supplierDebt';

interface SearchableSupplierSelectProps {
  suppliers: Supplier[];
  grns: GrnRecord[];
  supplierTransactions: SupplierTransaction[];
  value: string;
  onChange: (supplierId: string) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  allowEmpty?: boolean;
  disabled?: boolean;
  className?: string;
}

export const SearchableSupplierSelect: React.FC<SearchableSupplierSelectProps> = ({
  suppliers,
  grns,
  supplierTransactions,
  value,
  onChange,
  placeholder = '-- Select Supplier --',
  emptyOptionLabel,
  allowEmpty = false,
  disabled = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const summaries = useMemo(
    () => computeSupplierDebtSummaries(suppliers, grns, supplierTransactions),
    [suppliers, grns, supplierTransactions]
  );

  const selectedSummary = useMemo(
    () => summaries.find((row) => row.supplier.id === value) || null,
    [summaries, value]
  );

  const filteredSummaries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter(
      (row) =>
        row.supplier.name.toLowerCase().includes(q) ||
        (row.supplier.phone || '').toLowerCase().includes(q)
    );
  }, [summaries, query]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleOpen = () => {
    if (disabled) return;
    setQuery('');
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setQuery('');
  };

  const handleSelect = (supplierId: string) => {
    onChange(supplierId);
    handleClose();
  };

  const triggerText = selectedSummary
    ? formatSupplierBalanceLabel(
        selectedSummary.supplier.name,
        selectedSummary.outstandingDebtUsd
      )
    : allowEmpty && emptyOptionLabel && value === ''
      ? emptyOptionLabel
      : placeholder;

  const isPlaceholder = !selectedSummary && !(allowEmpty && emptyOptionLabel);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`w-full min-h-[40px] bg-neutral-950 border border-neutral-700 hover:border-neutral-600 focus:border-emerald-500 focus:outline-hidden rounded-xl px-2.5 py-2 text-left text-[13px] flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50 min-w-0 ${className}`}
      >
        <span
          className={`truncate min-w-0 flex-1 ${
            isPlaceholder ? 'text-neutral-400' : 'text-white'
          }`}
        >
          {triggerText}
        </span>
        <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={handleClose}
        >
          <div
            className="w-full sm:max-w-md bg-neutral-900 border border-neutral-700 rounded-t-2xl sm:rounded-2xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-800 shrink-0">
              <div className="flex items-center gap-2 text-[14px] font-bold text-white min-w-0">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">Select Supplier</span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close supplier picker"
                className="w-8 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Search Input */}
            <div className="p-3 border-b border-neutral-800 shrink-0">
              <div className="relative min-w-0">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search supplier..."
                  autoComplete="off"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-9 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear supplier search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="w-7 h-7 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Supplier Options */}
            <div className="overflow-y-auto flex-1 p-2 space-y-1">
              {allowEmpty && emptyOptionLabel && !query.trim() && (
                <button
                  type="button"
                  onClick={() => handleSelect('')}
                  className={`w-full px-3 py-2.5 rounded-xl text-left text-[13px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    value === ''
                      ? 'bg-emerald-950/70 border border-emerald-700/70 text-emerald-200'
                      : 'hover:bg-neutral-800 border border-transparent text-neutral-200'
                  }`}
                >
                  <span className="font-semibold truncate">{emptyOptionLabel}</span>
                  {value === '' && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                </button>
              )}

              {filteredSummaries.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-neutral-400">
                  No supplier found
                </div>
              ) : (
                filteredSummaries.map((row) => {
                  const isSelected = row.supplier.id === value;
                  const debt = row.outstandingDebtUsd;
                  const debtText =
                    Math.abs(debt) < 0.005 ? 'Owe $0' : `Owe $${debt.toFixed(2)}`;
                  return (
                    <button
                      key={row.supplier.id}
                      type="button"
                      onClick={() => handleSelect(row.supplier.id)}
                      className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-950/70 border border-emerald-700/70'
                          : 'hover:bg-neutral-800 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-[13px] font-bold text-white truncate">
                          {row.supplier.name}{' '}
                          <span
                            className={`font-mono font-semibold ${
                              debt > 0.004 ? 'text-amber-400' : 'text-neutral-400'
                            }`}
                          >
                            - {debtText}
                          </span>
                        </div>
                        {row.supplier.phone?.trim() && (
                          <div className="text-[11px] text-neutral-400 font-mono flex items-center gap-1 truncate">
                            <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>{row.supplier.phone}</span>
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
