import React, { useMemo, useState } from 'react';
import { Link2, Search, X } from 'lucide-react';
import { Product, Supplier } from '../../types/retail';
import { formatUsd, normalizeUomDisplay } from '../../utils/packUtils';
import {
  getProductSupplierLinks,
  isProductLinkedToSupplier,
  MAX_SUPPLIERS_PER_PRODUCT,
  removeSupplierFromLinks,
} from '../../utils/productSuppliers';
import { MaxSuppliersModal } from './MaxSuppliersModal';

interface LinkProductToSupplierModalProps {
  isOpen: boolean;
  supplier: Supplier | null;
  products: Product[];
  suppliers: Supplier[];
  onLinkProduct: (
    productId: string,
    supplierId: string
  ) => { ok: boolean; reason?: 'DUPLICATE' | 'MAX_REACHED' };
  onUpdateProductLinks: (productId: string, nextLinks: ReturnType<typeof removeSupplierFromLinks>) => void;
  onClose: () => void;
}

export const LinkProductToSupplierModal: React.FC<LinkProductToSupplierModalProps> = ({
  isOpen,
  supplier,
  products,
  suppliers,
  onLinkProduct,
  onUpdateProductLinks,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [maxModalProductId, setMaxModalProductId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const availableProducts = useMemo(() => {
    if (!supplier) return [];
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => !isProductLinkedToSupplier(p, supplier.id))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, supplier, search]);

  const maxModalProduct = useMemo(
    () => (maxModalProductId ? products.find((p) => p.id === maxModalProductId) || null : null),
    [maxModalProductId, products]
  );

  if (!isOpen || !supplier) return null;

  const handleTapProduct = (p: Product) => {
    setFeedback(null);
    const links = getProductSupplierLinks(p);
    if (links.length >= MAX_SUPPLIERS_PER_PRODUCT) {
      setMaxModalProductId(p.id);
      return;
    }
    const res = onLinkProduct(p.id, supplier.id);
    if (!res.ok && res.reason === 'MAX_REACHED') {
      setMaxModalProductId(p.id);
      return;
    }
    if (res.ok) {
      setFeedback(`Linked "${p.name}" to ${supplier.name}.`);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-3"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-lg bg-neutral-900 border-t sm:border border-neutral-800 rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-3 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-[15px] font-extrabold text-white truncate">
                Link Product to {supplier.name}
              </h3>
              <p className="text-[11px] text-neutral-400">
                Max {MAX_SUPPLIERS_PER_PRODUCT} suppliers per product
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 border-b border-neutral-800 shrink-0 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, barcode or SKU..."
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-9 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="p-1 text-neutral-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {feedback && (
              <div className="text-[11px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-700/70 rounded-lg px-2.5 py-1.5">
                {feedback}
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-neutral-800">
            {availableProducts.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-neutral-400">
                {search.trim()
                  ? 'No matching products found.'
                  : 'All products are already linked to this supplier.'}
              </div>
            ) : (
              availableProducts.map((p) => {
                const count = getProductSupplierLinks(p).length;
                const isFull = count >= MAX_SUPPLIERS_PER_PRODUCT;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleTapProduct(p)}
                    className="w-full px-4 py-3 text-left hover:bg-neutral-800/80 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-neutral-400 font-mono truncate">
                        {p.barcode || p.sku || 'No code'} · Stock: {p.stockUnits}{' '}
                        {normalizeUomDisplay(p.baseUnit)} · Cost: {formatUsd(p.packCost)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                          isFull
                            ? 'bg-amber-950/70 border-amber-700 text-amber-300'
                            : 'bg-neutral-950 border-neutral-700 text-neutral-300'
                        }`}
                      >
                        {count}/{MAX_SUPPLIERS_PER_PRODUCT}
                      </span>
                      <span className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600/20 border border-emerald-600/70 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Link</span>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3 bg-neutral-950 border-t border-neutral-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[42px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[13px] font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>

      <MaxSuppliersModal
        isOpen={Boolean(maxModalProduct)}
        productName={maxModalProduct?.name}
        pendingSupplierName={supplier.name}
        currentLinks={maxModalProduct ? getProductSupplierLinks(maxModalProduct) : []}
        suppliers={suppliers}
        onRemoveSupplier={(removeSupplierId) => {
          if (!maxModalProduct) return;
          const current = getProductSupplierLinks(maxModalProduct);
          const next = removeSupplierFromLinks(current, removeSupplierId);
          onUpdateProductLinks(maxModalProduct.id, next);
          if (next.length < MAX_SUPPLIERS_PER_PRODUCT) {
            setMaxModalProductId(null);
            setFeedback(
              `Removed supplier from "${maxModalProduct.name}". Tap it again to link ${supplier.name}.`
            );
          }
        }}
        onClose={() => setMaxModalProductId(null)}
      />
    </>
  );
};
