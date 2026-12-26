import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  Download,
  Edit2,
  Edit3,
  Lock,
  Package,
  Phone,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, Supplier } from '../../types/retail';
import {
  findProductAndUnitByQuery,
  formatStockUnitsAndPacks,
  formatUsd,
  normalizeUomDisplay,
} from '../../utils/packUtils';
import {
  getProductSupplierLinks,
  isProductLinkedToSupplier,
} from '../../utils/productSuppliers';
import { cleanProductName } from '../../utils/dataCleanup';
import { downloadProductsCsv } from '../../utils/excelExport';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';
import { HelpManualButton } from '../legal/PublicLegalManualPages';
import { ProductModal } from './ProductModal';

export const InventoryManager: React.FC = () => {
  const {
    products,
    suppliers,
    departments,
    addProduct,
    updateProduct,
    bulkRenameProducts,
    deleteProduct,
    importProductsBatch,
    checkProductLimit,
    openPaywall,
    verifyAdminPin,
  } = useRetail();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'OUT'>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [bulkRenameOpen, setBulkRenameOpen] = useState(false);
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, string>>({});
  const [bulkFind, setBulkFind] = useState('');
  const [bulkReplace, setBulkReplace] = useState('');
  const [notice, setNotice] = useState<{ text: string; isUpgrade?: boolean } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const [newProdInitialBarcode, setNewProdInitialBarcode] = useState('');
  const csvInputRef = useRef<HTMLInputElement>(null);
  const categorySelectRef = useRef<HTMLSelectElement>(null);
  const adminPasswordInputRef = useRef<HTMLInputElement>(null);
  const [authAction, setAuthAction] = useState<{
    type: 'EDIT' | 'DELETE';
    product: Product;
  } | null>(null);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Product | null>(null);

  useEffect(() => {
    if (!authAction) return;
    const timer = window.setTimeout(() => {
      adminPasswordInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [authAction]);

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
        const hasValidSupplier = getProductSupplierLinks(p).some((l) =>
          supplierMap.has(l.supplierId)
        );
        if (hasValidSupplier) return false;
      } else if (supplierFilter !== 'ALL') {
        if (!isProductLinkedToSupplier(p, supplierFilter)) return false;
      }
      if (stockFilter === 'LOW' && (p.stockUnits <= 0 || p.stockUnits > p.reorderLevel)) {
        return false;
      }
      if (stockFilter === 'OUT' && p.stockUnits > 0) {
        return false;
      }
      if (!q) return true;
      const linkedLinks = getProductSupplierLinks(p);
      const matchesSupplier = linkedLinks.some((l) => {
        const name = supplierMap.get(l.supplierId)?.name || '';
        const code = l.supplierProductCode || '';
        return name.toLowerCase().includes(q) || code.toLowerCase().includes(q);
      });
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.sellingUnits || []).some((su) => (su.barcode || '').toLowerCase().includes(q)) ||
        (p.subCategory || '').toLowerCase().includes(q) ||
        matchesSupplier
      );
    });
  }, [products, query, categoryFilter, supplierFilter, stockFilter, supplierMap]);

  const handleOpenNew = () => {
    const limit = checkProductLimit();
    if (!limit.allowed) {
      setNotice({
        text: limit.upgradeMessage || 'Product limit reached. Upgrade your plan.',
        isUpgrade: true,
      });
      return;
    }
    setNewProdInitialBarcode('');
    setSelectedProduct(null);
    setModalOpen(true);
  };

  const requestAdminAuth = (type: 'EDIT' | 'DELETE', p: Product) => {
    setAdminPasswordInput('');
    setAuthError('');
    setAuthAction({ type, product: p });
  };

  const closeAdminAuth = () => {
    setAuthAction(null);
    setAdminPasswordInput('');
    setAuthError('');
  };

  const handleConfirmAdminAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authAction) return;
    if (!verifyAdminPin(adminPasswordInput)) {
      setAuthError('Incorrect admin password');
      adminPasswordInputRef.current?.focus();
      return;
    }
    const pending = authAction;
    // Clear immediately so authorization is never remembered for the session
    setAuthAction(null);
    setAdminPasswordInput('');
    setAuthError('');
    if (pending.type === 'EDIT') {
      setNewProdInitialBarcode('');
      setSelectedProduct(pending.product);
      setModalOpen(true);
    } else {
      setConfirmDeleteProduct(pending.product);
    }
  };

  const handleOpenEdit = (p: Product) => {
    requestAdminAuth('EDIT', p);
  };

  const handleBarcodeScanned = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setNotFoundBarcode(null);
    const exactMatch = findProductAndUnitByQuery(products, code);
    const qLower = code.toLowerCase();
    const partialMatch =
      exactMatch?.product ||
      products.find(
        (p) =>
          p.barcode.toLowerCase() === qLower ||
          p.sku.toLowerCase() === qLower ||
          p.name.toLowerCase().includes(qLower)
      );
    if (partialMatch) {
      setQuery(code);
      setNotice({ text: `Found "${partialMatch.name}".` });
    } else {
      setNotFoundBarcode(code);
    }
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

  const detailSupplierLinks = useMemo(() => {
    if (!detailProduct) return [];
    return getProductSupplierLinks(detailProduct)
      .map((link) => ({
        link,
        supplier: supplierMap.get(link.supplierId) || null,
      }))
      .filter((entry): entry is { link: typeof entry.link; supplier: Supplier } =>
        Boolean(entry.supplier)
      );
  }, [detailProduct, supplierMap]);

  const detailSupplier =
    detailSupplierLinks.find((entry) => entry.link.isPrimary)?.supplier ||
    detailSupplierLinks[0]?.supplier ||
    null;

  const otherProductsFromSupplier = useMemo(() => {
    if (!detailProduct || !detailSupplier) return [];
    return products.filter(
      (p) =>
        p.id !== detailProduct.id &&
        isProductLinkedToSupplier(p, detailSupplier.id)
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
        <div className="flex flex-wrap items-center gap-1.5">
          <HelpManualButton sectionId="stock-grv" />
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
            onClick={() => {
              const map: Record<string, string> = {};
              products.forEach((p) => {
                map[p.id] = cleanProductName(p.name);
              });
              setBulkDrafts(map);
              setBulkFind('');
              setBulkReplace('');
              setBulkRenameOpen(true);
            }}
            className="h-9 px-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Bulk Rename</span>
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

      {notFoundBarcode && (
        <div className="bg-amber-950/70 border border-amber-700 text-amber-100 rounded-xl px-3 py-2.5 text-[12px] flex flex-wrap items-center justify-between gap-2">
          <span>
            Barcode <strong className="font-mono">{notFoundBarcode}</strong> not found — Add as
            new product?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const codeToAdd = notFoundBarcode;
                setNotFoundBarcode(null);
                const limit = checkProductLimit();
                if (!limit.allowed) {
                  setNotice({
                    text: limit.upgradeMessage || 'Product limit reached. Upgrade your plan.',
                    isUpgrade: true,
                  });
                  return;
                }
                setSelectedProduct(null);
                setNewProdInitialBarcode(codeToAdd);
                setModalOpen(true);
              }}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => setNotFoundBarcode(null)}
              className="px-3 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg font-semibold cursor-pointer"
            >
              No
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search product, SKU, barcode..."
              autoComplete="off"
              className="w-full min-h-[40px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-9 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setQuery('')}
                className="w-7 h-7 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Scan</span>
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setStockFilter('ALL');
              setCategoryFilter('ALL');
            }}
            className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold cursor-pointer shrink-0 ${
              stockFilter === 'ALL' && categoryFilter === 'ALL'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'LOW' ? 'ALL' : 'LOW')}
            className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
              stockFilter === 'LOW'
                ? 'bg-amber-600 border-amber-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Low Stock</span>
          </button>
          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'OUT' ? 'ALL' : 'OUT')}
            className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold cursor-pointer shrink-0 ${
              stockFilter === 'OUT'
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
            }`}
          >
            Out of Stock
          </button>
          <button
            type="button"
            onClick={() => categorySelectRef.current?.focus()}
            className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold cursor-pointer shrink-0 ${
              categoryFilter !== 'ALL'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
            }`}
          >
            {categoryFilter !== 'ALL' ? `Category: ${categoryFilter}` : 'By Category'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <select
            ref={categorySelectRef}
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
        </div>
      </div>

      {/* Product List */}
      {filtered.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
          <Package className="w-8 h-8 text-neutral-500 mx-auto" />
          <p className="text-[14px] font-bold text-white">No Products Found</p>
          {products.length === 0 ? (
            <p className="text-[12px] text-neutral-400">
              Tap &ldquo;+ New Product&rdquo; to add items with Supplier, Department, Pack Cost, and Selling Price.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategoryFilter('ALL');
                setSupplierFilter('ALL');
                setStockFilter('ALL');
              }}
              className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[12px] font-semibold cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => {
            const isOut = p.stockUnits <= 0;
            const isLow = p.stockUnits > 0 && p.stockUnits <= p.reorderLevel;
            const validLinks = getProductSupplierLinks(p).filter((l) =>
              supplierMap.has(l.supplierId)
            );
            const primaryLink = validLinks.find((l) => l.isPrimary) || validLinks[0];
            const supplier = primaryLink ? supplierMap.get(primaryLink.supplierId) : undefined;
            const extraSupplierCount = Math.max(0, validLinks.length - 1);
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
                      {p.name} - {normalizeUomDisplay(p.baseUnit)}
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
                      <span>
                        {supplier ? supplier.name : 'No Supplier'}
                        {extraSupplierCount > 0 ? ` +${extraSupplierCount}` : ''}
                      </span>
                    </span>
                    {isOut && (
                      <span className="text-[11px] font-bold text-rose-300 bg-rose-950/70 border border-rose-700/70 px-1.5 py-0.5 rounded">
                        Out of Stock
                      </span>
                    )}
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
                      <span className="text-neutral-500">Sell ({normalizeUomDisplay(p.baseUnit)}): </span>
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
                        {formatStockUnitsAndPacks(
                          p.stockUnits,
                          p.packSize,
                          normalizeUomDisplay(p.baseUnit)
                        )}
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
                    onClick={() => requestAdminAuth('DELETE', p)}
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
                <h3 className="text-[16px] font-bold text-white">
                  {detailProduct.name} - {normalizeUomDisplay(detailProduct.baseUnit)}
                </h3>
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
                  {detailProduct.packSize} {normalizeUomDisplay(detailProduct.baseUnit)}/pack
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
                  Selling Price / {normalizeUomDisplay(detailProduct.baseUnit)}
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
                    normalizeUomDisplay(detailProduct.baseUnit)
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
                        1 {normalizeUomDisplay(su.unitName)} ({su.conversionFactor}{' '}
                        {normalizeUomDisplay(detailProduct.baseUnit)})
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
                <span>Linked Suppliers ({detailSupplierLinks.length}/5)</span>
              </div>

              {detailSupplierLinks.length > 0 ? (
                <>
                  <div className="space-y-1.5">
                    {detailSupplierLinks.map(({ link, supplier: sup }) => (
                      <div
                        key={sup.id}
                        className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-[12px] truncate">
                              {sup.name}
                            </span>
                            {link.isPrimary && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-emerald-300 bg-emerald-950/70 border border-emerald-700/70 px-1 py-0.5 rounded shrink-0">
                                <Star className="w-2.5 h-2.5 fill-emerald-300" />
                                <span>Primary</span>
                              </span>
                            )}
                          </div>
                          {(link.costPrice !== undefined || link.supplierProductCode) && (
                            <div className="text-[10px] font-mono text-sky-300">
                              {link.costPrice !== undefined
                                ? `Cost: ${formatUsd(link.costPrice)}`
                                : ''}
                              {link.costPrice !== undefined && link.supplierProductCode ? ' · ' : ''}
                              {link.supplierProductCode ? `Code: ${link.supplierProductCode}` : ''}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-neutral-300 text-[11px] flex items-center gap-1 shrink-0">
                          <Phone className="w-3 h-3 text-neutral-400" />
                          {sup.phone || 'No phone'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {detailSupplier && (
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
                  )}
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
        initialBarcode={newProdInitialBarcode}
        onClose={() => {
          setModalOpen(false);
          setNewProdInitialBarcode('');
        }}
        onSave={(data) => {
          if (selectedProduct) {
            updateProduct(selectedProduct.id, data);
          } else {
            addProduct(data);
          }
          setNewProdInitialBarcode('');
        }}
      />

      <BarcodeScannerModal
        isOpen={scannerOpen}
        title="Scan Stock Barcode"
        onDetected={handleBarcodeScanned}
        onClose={() => setScannerOpen(false)}
      />

      {bulkRenameOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <div className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px] max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-[15px] font-bold text-white">Bulk Edit Product Names</h3>
              </div>
              <button
                type="button"
                onClick={() => setBulkRenameOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 shrink-0">
              <input
                type="text"
                value={bulkFind}
                onChange={(e) => setBulkFind(e.target.value)}
                placeholder="Find text..."
                className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white text-[12px]"
              />
              <input
                type="text"
                value={bulkReplace}
                onChange={(e) => setBulkReplace(e.target.value)}
                placeholder="Replace with..."
                className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white text-[12px]"
              />
              <button
                type="button"
                onClick={() => {
                  const target = bulkFind.trim();
                  if (!target) return;
                  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                  const re = new RegExp(escaped, 'gi');
                  setBulkDrafts((prev) => {
                    const next: Record<string, string> = {};
                    Object.entries(prev).forEach(([id, val]) => {
                      next[id] = cleanProductName(val.replace(re, bulkReplace));
                    });
                    return next;
                  });
                }}
                className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-bold text-[12px] cursor-pointer"
              >
                Apply Replace
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {filtered.map((p) => (
                <div key={p.id} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-neutral-500 w-20 shrink-0 truncate">
                    {p.sku}
                  </span>
                  <input
                    type="text"
                    value={bulkDrafts[p.id] ?? p.name}
                    onChange={(e) =>
                      setBulkDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    className="flex-1 min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 text-white text-[12px]"
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1 shrink-0">
              <button
                type="button"
                onClick={() => setBulkRenameOpen(false)}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const updates = Object.entries(bulkDrafts)
                    .map(([id, name]) => ({ id, name }))
                    .filter((u) => {
                      const orig = products.find((p) => p.id === u.id);
                      return orig && cleanProductName(u.name) !== orig.name;
                    });
                  const count = bulkRenameProducts(updates);
                  setBulkRenameOpen(false);
                  setNotice({
                    text: count > 0 ? `Updated ${count} product name(s).` : 'No product names changed.',
                  });
                }}
                className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save All Names</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Password Modal for Product Edit / Delete */}
      {authAction && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={closeAdminAuth}
        >
          <form
            onSubmit={handleConfirmAdminAuth}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xs bg-neutral-900 border rounded-2xl p-4 space-y-3 ${
              authAction.type === 'DELETE' ? 'border-rose-700' : 'border-emerald-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-white font-bold text-[14px]">
                <Lock
                  className={`w-4 h-4 shrink-0 ${
                    authAction.type === 'DELETE' ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                />
                <span>Admin Password</span>
              </div>
              <button
                type="button"
                aria-label="Close password modal"
                onClick={closeAdminAuth}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] text-neutral-300">
              Enter Admin Password to{' '}
              <span className="font-bold text-white">
                {authAction.type === 'EDIT' ? 'edit' : 'delete'}
              </span>{' '}
              <span className="font-semibold text-white">{authAction.product.name}</span>.
            </p>
            <input
              ref={adminPasswordInputRef}
              type="password"
              autoComplete="off"
              value={adminPasswordInput}
              onChange={(e) => {
                setAdminPasswordInput(e.target.value);
                if (authError) setAuthError('');
              }}
              placeholder="Enter admin password"
              className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-center text-white font-mono text-[16px] tracking-widest focus:border-emerald-500 focus:outline-hidden"
            />
            {authError && (
              <div className="text-[12px] text-rose-400 font-bold text-center">
                {authError}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={closeAdminAuth}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`flex-1 min-h-[40px] text-white rounded-xl font-bold text-[13px] cursor-pointer ${
                  authAction.type === 'DELETE'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal (shown after correct Admin Password) */}
      {confirmDeleteProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setConfirmDeleteProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-neutral-900 border border-rose-700 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-white font-bold text-[15px]">
              <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Delete Product</span>
            </div>
            <p className="text-[13px] text-neutral-200">
              Delete <strong className="text-white">{confirmDeleteProduct.name}</strong>?
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteProduct(null)}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteProduct.id;
                  setConfirmDeleteProduct(null);
                  deleteProduct(id);
                }}
                className="flex-1 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-[13px] cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
