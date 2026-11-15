import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit2,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { DEFAULT_CATEGORIES, Product } from '../../types/retail';
import { formatStockUnitsAndPacks, formatUsd } from '../../utils/packUtils';
import { downloadProductsCsv } from '../../utils/excelExport';
import { ProductModal } from './ProductModal';

export const InventoryManager: React.FC = () => {
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    importProductsBatch,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [notice, setNotice] = useState<{ text: string; isUpgrade?: boolean } | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (lowStockOnly && p.stockUnits > p.reorderLevel) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter, lowStockOnly]);

  const handleOpenNew = () => {
    const limit = checkProductLimit();
    if (!limit.allowed) {
      setNotice({
        text: limit.upgradeMessage || 'Product limit reached. Upgrade your plan.',
        isUpgrade: true,
      });
      return;
    }
    setSelectedProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setSelectedProduct(p);
    setModalOpen(true);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        setNotice({ text: 'CSV file needs a header row and at least 1 product row.' });
        return;
      }
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const rawSell = cols[7] !== undefined && cols[7] !== '' ? cols[7] : cols[6];
        const parsedSell = rawSell !== undefined && rawSell !== '' ? Number(rawSell) : 0;
        const parsedReorder = cols[9] !== undefined && cols[9] !== '' ? Number(cols[9]) : 5;
        return {
          sku: cols[0] || '',
          barcode: cols[1] || '',
          name: cols[2] || cols[0] || '',
          category: cols[3] || 'Groceries',
          packSize: Number(cols[4]) || 1,
          packCost: Number(cols[5]) || 0,
          sellingPrice: Number.isFinite(parsedSell) ? parsedSell : 0,
          stockUnits: Number(cols[8]) || 0,
          reorderLevel: Number.isFinite(parsedReorder) ? parsedReorder : 5,
        };
      });
      const added = importProductsBatch(rows);
      setNotice({ text: `Imported ${added} products.` });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Products &amp; Stock</h1>
          <p className="text-[12px] text-neutral-400">
            {products.length} products · Pack Cost, Unit Cost &amp; Unit Stock
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="h-9 px-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => downloadProductsCsv(products)}
            className="h-9 px-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={handleOpenNew}
            className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Product</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-amber-950/60 border border-amber-700 text-amber-200 rounded-xl px-3 py-2 text-[12px] flex items-center justify-between gap-2">
          <span>{notice.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {notice.isUpgrade && (
              <button
                type="button"
                onClick={openPaywall}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
              >
                Upgrade Plan
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-amber-300 font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, SKU, or barcode..."
            className="w-full min-h-[40px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
          />
        </div>
        <div className="flex gap-1.5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 min-h-[40px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 text-[12px] text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
          >
            <option value="ALL">All Categories</option>
            {DEFAULT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`px-2.5 min-h-[40px] rounded-xl border text-[12px] font-bold flex items-center gap-1 cursor-pointer ${
              lowStockOnly
                ? 'bg-amber-600 border-amber-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Low</span>
          </button>
        </div>
      </div>

      {/* Product List */}
      {filtered.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
          <Package className="w-8 h-8 text-neutral-500 mx-auto" />
          <p className="text-[14px] font-bold text-white">No Products Found</p>
          <p className="text-[12px] text-neutral-400">
            Tap &ldquo;+ New Product&rdquo; to add items with Pack Size, Pack Cost, and Selling Price.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => {
            const isLow = p.stockUnits <= p.reorderLevel;
            return (
              <div
                key={p.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDetailProduct(p)}
                      className="text-[14px] font-bold text-white hover:text-emerald-400 text-left cursor-pointer truncate"
                    >
                      {p.name}
                    </button>
                    <span className="text-[11px] text-neutral-400 bg-neutral-950 border border-neutral-800 px-1.5 py-0.5 rounded">
                      {p.category}
                    </span>
                    {isLow && (
                      <span className="text-[11px] font-bold text-amber-400 bg-amber-950/60 border border-amber-700/60 px-1.5 py-0.5 rounded">
                        Low Stock
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[12px]">
                    <div>
                      <span className="text-neutral-500">Pack: </span>
                      <span className="font-mono text-neutral-200">
                        {p.packSize}u · {formatUsd(p.packCost)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500">Unit Cost: </span>
                      <span className="font-mono text-neutral-200">
                        {formatUsd(p.unitCost)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500">Sell: </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {formatUsd(p.sellingPrice)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500">Stock: </span>
                      <span className="font-mono font-semibold text-white">
                        {formatStockUnitsAndPacks(p.stockUnits, p.packSize)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(p)}
                    className="h-8 px-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProduct(p.id)}
                    className="h-8 w-8 bg-neutral-800 hover:bg-rose-950/70 text-neutral-400 hover:text-rose-400 rounded-lg flex items-center justify-center cursor-pointer"
                    title="Delete Product"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Product Details Modal */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setDetailProduct(null)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold text-white">{detailProduct.name}</h3>
                <p className="text-[12px] text-neutral-400">
                  {detailProduct.sku} · {detailProduct.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="text-[12px] text-neutral-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-neutral-400">Pack Size</span>
                <span className="font-mono font-bold text-white">
                  {detailProduct.packSize} units/pack
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Pack Cost</span>
                <span className="font-mono font-bold text-white">
                  {formatUsd(detailProduct.packCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Auto Unit Cost (Pack / Size)</span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatUsd(detailProduct.unitCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Selling Price / Unit</span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatUsd(detailProduct.sellingPrice)}
                </span>
              </div>
              <div className="flex justify-between border-t border-neutral-800 pt-2">
                <span className="text-neutral-400">Available Stock</span>
                <span className="font-mono font-bold text-white">
                  {formatStockUnitsAndPacks(detailProduct.stockUnits, detailProduct.packSize)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const target = detailProduct;
                setDetailProduct(null);
                handleOpenEdit(target);
              }}
              className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Edit Product
            </button>
          </div>
        </div>
      )}

      <ProductModal
        isOpen={modalOpen}
        editingProduct={selectedProduct}
        onClose={() => setModalOpen(false)}
        onSave={(data) => {
          if (selectedProduct) {
            updateProduct(selectedProduct.id, data);
          } else {
            addProduct(data);
          }
        }}
      />
    </div>
  );
};
