import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Download,
  Edit2,
  Package,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, Supplier } from '../../types/retail';
import { formatStockUnitsAndPacks, formatUsd } from '../../utils/packUtils';
import { downloadProductsCsv } from '../../utils/excelExport';
import { ProductModal } from './ProductModal';

export const InventoryManager: React.FC = () => {
  const {
    products,
    suppliers,
    departments,
    addProduct,
    updateProduct,
    deleteProduct,
    importProductsBatch,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [notice, setNotice] = useState<{ text: string; isUpgrade?: boolean } | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const supplierMap = useMemo(() => {
    const map = new Map<string, Supplier>();
    suppliers.forEach((s) => map.set(s.id, s));
    return map;
  }, [suppliers]);

  const departmentNames = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d) => {
      if (d.name.trim()) set.add(d.name.trim());
    });
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (supplierFilter === 'NONE') {
        if (p.supplierId && supplierMap.has(p.supplierId)) return false;
      } else if (supplierFilter !== 'ALL') {
        if (p.supplierId !== supplierFilter) return false;
      }
      if (lowStockOnly && p.stockUnits > p.reorderLevel) return false;
      if (!q) return true;
      const suppName = p.supplierId ? supplierMap.get(p.supplierId)?.name || '' : '';
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.subCategory || '').toLowerCase().includes(q) ||
        suppName.toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter, supplierFilter, lowStockOnly, supplierMap]);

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
        const catName = cols[3] || 'Groceries';
        const matchedDept = departments.find(
          (d) => d.name.trim().toLowerCase() === catName.trim().toLowerCase()
        );
        return {
          sku: cols[0] || '',
          barcode: cols[1] || '',
          name: cols[2] || cols[0] || '',
          category: matchedDept?.name || catName,
          departmentId: matchedDept?.id || '',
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

  const detailSupplier =
    detailProduct && detailProduct.supplierId
      ? supplierMap.get(detailProduct.supplierId) || null
      : null;

  const otherProductsFromSupplier = useMemo(() => {
    if (!detailProduct || !detailSupplier) return [];
    return products.filter(
      (p) => p.id !== detailProduct.id && p.supplierId === detailSupplier.id
    );
  }, [products, detailProduct, detailSupplier]);

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Products &amp; Stock</h1>
          <p className="text-[12px] text-neutral-400">
            {products.length} products · Pack Cost, Unit Cost, Supplier &amp; Departments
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
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, SKU, barcode, sub-department, or supplier..."
            className="w-full min-h-[40px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 text-[12px] text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
          >
            <option value="ALL">All Departments</option>
            {departmentNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 text-[12px] text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
          >
            <option value="ALL">All Suppliers</option>
            <option value="NONE">No Supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`px-3 min-h-[38px] rounded-xl border text-[12px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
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
            Tap &ldquo;+ New Product&rdquo; to add items with Supplier, Department, Pack Cost, and Selling Price.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => {
            const isLow = p.stockUnits <= p.reorderLevel;
            const supplier = p.supplierId ? supplierMap.get(p.supplierId) : undefined;
            const deptLabel = p.subCategory
              ? `${p.category} > ${p.subCategory}`
              : p.category || 'Other';

            return (
              <div
                key={p.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDetailProduct(p)}
                      className="text-[14px] font-bold text-white hover:text-emerald-400 text-left cursor-pointer truncate"
                    >
                      {p.name}
                    </button>
                    <span className="text-[11px] text-neutral-300 bg-neutral-950 border border-neutral-800 px-1.5 py-0.5 rounded">
                      {deptLabel}
                    </span>
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded border flex items-center gap-1 ${
                        supplier
                          ? 'text-emerald-300 bg-emerald-950/40 border-emerald-800/60'
                          : 'text-amber-300 bg-amber-950/50 border-amber-700/60'
                      }`}
                    >
                      <Building2 className="w-3 h-3 shrink-0" />
                      <span>{supplier ? supplier.name : 'No Supplier'}</span>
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
                      <span className="text-neutral-500">Sell ({p.baseUnit || 'Units'}): </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {formatUsd(p.sellingPrice)}
                      </span>
                      {(p.sellingUnits?.length || 0) > 0 && (
                        <span className="text-[11px] text-sky-400 ml-1">
                          +{p.sellingUnits!.length} UOM
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-neutral-500">Stock: </span>
                      <span className="font-mono font-semibold text-white">
                        {formatStockUnitsAndPacks(p.stockUnits, p.packSize, p.baseUnit || 'Units')}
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
            className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold text-white">{detailProduct.name}</h3>
                <p className="text-[12px] text-neutral-400">
                  {detailProduct.sku} ·{' '}
                  {detailProduct.subCategory
                    ? `${detailProduct.category} > ${detailProduct.subCategory}`
                    : detailProduct.category}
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
                <span className="text-neutral-400">
                  Selling Price / {detailProduct.baseUnit || 'Unit'}
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatUsd(detailProduct.sellingPrice)}
                </span>
              </div>
              <div className="flex justify-between border-t border-neutral-800 pt-2">
                <span className="text-neutral-400">Available Stock</span>
                <span className="font-mono font-bold text-white">
                  {formatStockUnitsAndPacks(
                    detailProduct.stockUnits,
                    detailProduct.packSize,
                    detailProduct.baseUnit || 'Units'
                  )}
                </span>
              </div>
              {(detailProduct.sellingUnits?.length || 0) > 0 && (
                <div className="border-t border-neutral-800 pt-2 space-y-1">
                  <div className="text-[11px] font-semibold text-neutral-400 uppercase">
                    Selling Units
                  </div>
                  {detailProduct.sellingUnits!.map((su) => (
                    <div key={su.id} className="flex justify-between font-mono text-[11px]">
                      <span className="text-neutral-200">
                        1 {su.unitName} ({su.conversionFactor}{' '}
                        {detailProduct.baseUnit || 'Units'})
                        {su.barcode ? ` · ${su.barcode}` : ''}
                      </span>
                      <span className="text-emerald-400 font-bold">
                        {formatUsd(su.sellingPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Supplier Info & Other Products From Same Supplier */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]">
              <div className="flex items-center gap-1.5 text-neutral-300 font-bold">
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Supplier Details</span>
              </div>

              {detailSupplier ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white text-[13px]">
                      {detailSupplier.name}
                    </span>
                    <span className="font-mono text-neutral-300 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-neutral-400" />
                      {detailSupplier.phone || 'No phone'}
                    </span>
                  </div>

                  <div className="border-t border-neutral-800 pt-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-neutral-400 uppercase">
                      Other Products from {detailSupplier.name} ({otherProductsFromSupplier.length})
                    </div>
                    {otherProductsFromSupplier.length === 0 ? (
                      <p className="text-[11px] text-neutral-500">
                        No other products linked to this supplier yet.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {otherProductsFromSupplier.map((other) => (
                          <button
                            key={other.id}
                            type="button"
                            onClick={() => setDetailProduct(other)}
                            className="w-full text-left bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-semibold text-neutral-100 truncate">
                              {other.name}
                            </span>
                            <span className="font-mono text-emerald-400 shrink-0">
                              {formatUsd(other.sellingPrice)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-amber-300 font-semibold">
                  No Supplier linked (edit product to assign a Supplier).
                </p>
              )}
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
