import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Product, SUBSCRIPTION_PLANS } from '../../types';
import { ProductModal } from './ProductModal';
import { CsvImportModal } from './CsvImportModal';
import {
  Boxes,
  Plus,
  FileSpreadsheet,
  Search,
  Filter,
  Edit2,
  Trash2,
  AlertTriangle,
  Download,
  ScanBarcode,
  Layers,
  Sparkles,
  ArrowRight,
} from 'lucide-react';

interface InventoryManagerProps {
  onOpenQuickScan: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenAISuggestions: () => void;
}

export const InventoryManager: React.FC<InventoryManagerProps> = ({
  onOpenQuickScan,
  onOpenSubscriptionModal,
  onOpenAISuggestions,
}) => {
  const { products, deleteProduct, subscriptionLevel, hasPermission } = useRetail();
  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modals
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const lowStockCount = products.filter((p) => p.stock <= p.minThreshold).length;

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [products]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === 'ALL' || p.category === selectedCategory;
      const matchLow = !showLowStockOnly || p.stock <= p.minThreshold;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchCat && matchLow && matchSearch;
    });
  }, [products, selectedCategory, showLowStockOnly, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Top Banner: Product Limit Meter & Subscription Status */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>Store Catalog Inventory</span>
              <span className="text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 px-2 py-0.5 rounded font-mono">
                Level {subscriptionLevel} Tier
              </span>
            </h2>
          </div>
          <p className="text-xs text-neutral-400">
            Catalog limit:{' '}
            <strong className="text-white">
              {products.length} / {currentPlan.productLimit >= 99999 ? 'Unlimited' : `${currentPlan.productLimit} products`}
            </strong>{' '}
            utilized.
          </p>
        </div>

        {/* Action Buttons: Add Product & CSV Import */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* CSV Import Button - Prominent */}
          <button
            onClick={() => setIsCsvModalOpen(true)}
            className="px-4 py-2 bg-neutral-800 hover:bg-neutral-750 text-white border border-neutral-700 hover:border-emerald-500 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-2 cursor-pointer"
            title="Import products from a CSV document"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Import CSV</span>
          </button>

          {/* Add Product Button */}
          <button
            onClick={() => {
              setEditingProduct(null);
              setIsProductModalOpen(true);
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>

          {/* AI Advisor Button */}
          <button
            onClick={onOpenAISuggestions}
            className="px-3.5 py-2 bg-gradient-to-r from-purple-900/80 to-indigo-900/80 hover:from-purple-800 hover:to-indigo-800 text-indigo-200 border border-indigo-700 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>AI Advice</span>
          </button>
        </div>
      </div>

      {/* Low stock alert banner */}
      {lowStockCount > 0 && (
        <div className="bg-amber-950/40 border border-amber-800/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>{lowStockCount} products</strong> have reached or fallen below minimum inventory reorder levels.
            </span>
          </div>
          <button
            onClick={() => setShowLowStockOnly(!showLowStockOnly)}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-neutral-950 font-bold rounded-lg text-xs cursor-pointer shrink-0 transition-colors"
          >
            {showLowStockOnly ? 'Show All Products' : 'Filter Low Stock'}
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full sm:w-auto">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name, barcode, or SKU..."
            className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        {/* Category Dropdown */}
        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-neutral-400" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-neutral-850 border border-neutral-700 text-neutral-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">SKU / Barcode</th>
                <th className="px-4 py-3">Cost Price</th>
                <th className="px-4 py-3">Selling Price</th>
                <th className="px-4 py-3">Gross Margin</th>
                <th className="px-4 py-3">Stock Count</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-neutral-500">
                    No matching products found.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const stock = Number(p.stock) || 0;
                  const minThreshold = Number(p.minThreshold) || 0;
                  const sellingPrice = Number(p.sellingPrice) || 0;
                  const costPrice = Number(p.costPrice) || 0;
                  const isLow = stock <= minThreshold;
                  const isOut = stock <= 0;
                  const marginPct =
                    sellingPrice > 0 ? (((sellingPrice - costPrice) / sellingPrice) * 100).toFixed(1) : '0';

                  return (
                    <tr key={p.id} className="hover:bg-neutral-850/60 transition-colors">
                      <td className="px-4 py-3 font-semibold text-white">
                        <div>{p.name}</div>
                        {p.unit && <span className="text-[10px] text-neutral-500">Unit: {p.unit}</span>}
                      </td>
                      <td className="px-4 py-3 text-neutral-400">{p.category}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-neutral-400">
                        <div>{p.sku}</div>
                        <div className="text-[10px] text-neutral-500">{p.barcode}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {canSeeCostProfit ? (
                          `$${costPrice.toFixed(2)}`
                        ) : (
                          <span className="text-[10px] text-neutral-500 bg-neutral-800 px-1.5 py-0.5 rounded font-sans">
                            Restricted
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-400">
                        ${sellingPrice.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {canSeeCostProfit ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                              parseFloat(marginPct) >= 40
                                ? 'text-emerald-400 bg-emerald-950/60'
                                : 'text-amber-400 bg-amber-950/60'
                            }`}
                          >
                            {marginPct}%
                          </span>
                        ) : (
                          <span className="text-[10px] text-neutral-500 bg-neutral-800 px-1.5 py-0.5 rounded font-sans">
                            Hidden
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            isOut
                              ? 'bg-rose-950 text-rose-300 border border-rose-800'
                              : isLow
                              ? 'bg-amber-950 text-amber-300 border border-amber-800'
                              : 'bg-neutral-800 text-neutral-200'
                          }`}
                        >
                          {p.stock}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            onClick={() => {
                              setEditingProduct(p);
                              setIsProductModalOpen(true);
                            }}
                            className="p-1.5 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === p.id ? (
                            <div className="flex items-center space-x-1 bg-rose-950/90 border border-rose-800 rounded-lg px-1.5 py-0.5 text-[10px]">
                              <button
                                onClick={() => {
                                  deleteProduct(p.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-rose-300 font-bold hover:text-white cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-neutral-400 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="p-1.5 text-neutral-400 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Edit / Add Modal */}
      <ProductModal
        isOpen={isProductModalOpen}
        onClose={() => {
          setIsProductModalOpen(false);
          setEditingProduct(null);
        }}
        product={editingProduct}
        onOpenUpgradeModal={onOpenSubscriptionModal}
      />

      {/* CSV Import Modal */}
      <CsvImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        onOpenUpgradeModal={onOpenSubscriptionModal}
      />
    </div>
  );
};
