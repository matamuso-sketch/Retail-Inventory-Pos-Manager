import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Package, Search, X } from 'lucide-react';
import { Product } from '../../types/retail';
import { formatUsd, normalizeUomDisplay } from '../../utils/packUtils';

interface SearchableProductSelectProps {
  products: Product[];
  value: string;
  onChange: (productId: string) => void;
  placeholder?: string;
  title?: string;
  disabled?: boolean;
  className?: string;
  priceMode?: 'COST' | 'SELLING';
}

export function filterProductsBySearchQuery(products: Product[], rawQuery: string): Product[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return products;
  return products.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.sellingUnits || []).some((su) => (su.barcode || '').toLowerCase().includes(q))
  );
}

export const SearchableProductSelect: React.FC<SearchableProductSelectProps> = ({
  products,
  value,
  onChange,
  placeholder = 'Select existing product...',
  title = 'Select Product',
  disabled = false,
  className = '',
  priceMode = 'COST',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === value) || null,
    [products, value]
  );

  const filteredProducts = useMemo(
    () => filterProductsBySearchQuery(products, query),
    [products, query]
  );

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

  const handleSelect = (productId: string) => {
    onChange(productId);
    handleClose();
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`w-full min-h-[38px] bg-neutral-900 border border-neutral-700 hover:border-neutral-600 focus:border-emerald-500 focus:outline-hidden rounded-xl px-2.5 py-2 text-left text-[12px] flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50 min-w-0 ${className}`}
      >
        <span
          className={`truncate min-w-0 flex-1 ${
            selectedProduct ? 'text-white font-semibold' : 'text-neutral-400'
          }`}
        >
          {selectedProduct ? selectedProduct.name : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={handleClose}
        >
          <div
            className="w-full sm:max-w-lg bg-neutral-900 border border-neutral-700 rounded-t-2xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-800 shrink-0">
              <div className="flex items-center gap-2 text-[14px] font-bold text-white min-w-0">
                <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">{title}</span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close product picker"
                className="w-8 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Search Box */}
            <div className="p-3 border-b border-neutral-800 shrink-0">
              <div className="relative min-w-0">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, barcode or SKU..."
                  autoComplete="off"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-9 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear product search"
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

            {/* Column Header */}
            {filteredProducts.length > 0 && (
              <div className="px-4 py-1.5 border-b border-neutral-800/80 bg-neutral-950/60 text-[10px] font-bold uppercase tracking-wide text-neutral-400 flex items-center justify-between gap-2 shrink-0">
                <span className="min-w-0 flex-1">Product / Barcode / SKU</span>
                <span className="w-20 text-right shrink-0">Stock</span>
                <span className="w-20 text-right shrink-0">
                  {priceMode === 'SELLING' ? 'Price' : 'Cost'}
                </span>
              </div>
            )}

            {/* Product List */}
            <div className="overflow-y-auto flex-1 divide-y divide-neutral-800/70">
              {filteredProducts.length === 0 ? (
                <div className="py-10 px-4 text-center text-[13px] text-neutral-400">
                  No products found
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const isSelected = p.id === value;
                  const unitLabel = normalizeUomDisplay(p.baseUnit);
                  const isOut = p.stockUnits <= 0;
                  const isLow = p.stockUnits > 0 && p.stockUnits <= p.reorderLevel;
                  const codeParts = [
                    p.barcode?.trim() ? p.barcode.trim() : '',
                    p.sku?.trim() ? p.sku.trim() : '',
                  ].filter(Boolean);
                  const displayPrice =
                    priceMode === 'SELLING' ? p.sellingPrice : p.unitCost;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelect(p.id)}
                      className={`w-full min-h-[58px] px-4 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-950/70'
                          : 'hover:bg-neutral-800/80 active:bg-neutral-800'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13px] font-bold text-white truncate">
                            {p.name}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400 truncate">
                          {codeParts.length > 0 ? codeParts.join(' · ') : 'No barcode / SKU'}
                        </div>
                      </div>

                      <div
                        className={`w-20 text-right font-mono text-[12px] font-semibold shrink-0 ${
                          isOut
                            ? 'text-rose-400'
                            : isLow
                              ? 'text-amber-400'
                              : 'text-neutral-200'
                        }`}
                      >
                        <div>{p.stockUnits}</div>
                        <div className="text-[10px] text-neutral-400 font-normal truncate">
                          {unitLabel}
                        </div>
                      </div>

                      <div className="w-20 text-right font-mono text-[12px] font-bold text-emerald-400 shrink-0">
                        <div>{formatUsd(displayPrice)}</div>
                        <div className="text-[10px] text-neutral-400 font-normal">
                          /{unitLabel}
                        </div>
                      </div>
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
