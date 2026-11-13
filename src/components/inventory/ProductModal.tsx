import React, { useState, useEffect } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Product, SUBSCRIPTION_PLANS } from '../../types';
import { X, CheckCircle2, AlertTriangle, Sparkles, Layers } from 'lucide-react';
import { playSuccessChime, playWarningTone } from '../../utils/audio';

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
  onOpenUpgradeModal?: () => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  onClose,
  product,
  onOpenUpgradeModal,
}) => {
  const { products, addProduct, updateProduct, suppliers, subscriptionLevel, hasPermission } = useRetail();
  const canSeeCostProfit = hasPermission('canSeeCostProfit');

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stock, setStock] = useState('');
  const [minThreshold, setMinThreshold] = useState('5');
  const [supplierId, setSupplierId] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const isEditing = Boolean(product);

  useEffect(() => {
    if (product) {
      setName(product.name || '');
      setSku(product.sku || '');
      setBarcode(product.barcode || '');
      setCategory(product.category || 'General');
      setCostPrice(String(product.costPrice ?? ''));
      setSellingPrice(String(product.sellingPrice ?? ''));
      setStock(String(product.stock ?? '0'));
      setMinThreshold(String(product.minThreshold ?? '5'));
      setSupplierId(product.supplierId || '');
      setUnit(product.unit || 'pcs');
      setDescription(product.description || '');
      setErrorMessage(null);
    } else {
      setName('');
      setSku(`SKU-${Date.now().toString(36).toUpperCase().slice(-5)}`);
      setBarcode(`793${Math.floor(100000000 + Math.random() * 900000000)}`);
      setCategory('General');
      setCostPrice('');
      setSellingPrice('');
      setStock('10');
      setMinThreshold('5');
      setSupplierId(suppliers[0]?.id || '');
      setUnit('pcs');
      setDescription('');
      setErrorMessage(null);
    }
  }, [product, isOpen, suppliers]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Product name is required.');
      return;
    }

    const cost = canSeeCostProfit
      ? parseFloat(costPrice) || 0
      : isEditing && product
      ? product.costPrice
      : 0;
    const price = parseFloat(sellingPrice) || 0;
    const stockQty = parseInt(stock, 10) || 0;
    const minQty = parseInt(minThreshold, 10) || 5;

    if (price <= 0) {
      setErrorMessage('Selling price must be greater than zero.');
      return;
    }

    const supplier = suppliers.find((s) => s.id === supplierId);

    if (isEditing && product) {
      updateProduct(product.id, {
        name: name.trim(),
        sku: sku.trim(),
        barcode: barcode.trim(),
        category: category.trim(),
        costPrice: cost,
        sellingPrice: price,
        stock: stockQty,
        minThreshold: minQty,
        supplierId: supplier?.id,
        supplierName: supplier?.name,
        unit: unit.trim(),
        description: description.trim(),
      });
      playSuccessChime();
      onClose();
    } else {
      // Adding new product - check subscription tier limit
      if (products.length >= currentPlan.productLimit) {
        playWarningTone();
        setErrorMessage(
          `Level ${subscriptionLevel} limit reached (${currentPlan.productLimit} products). Upgrade your plan to add more products!`
        );
        return;
      }

      const success = addProduct({
        name: name.trim(),
        sku: sku.trim(),
        barcode: barcode.trim(),
        category: category.trim(),
        costPrice: cost,
        sellingPrice: price,
        stock: stockQty,
        minThreshold: minQty,
        supplierId: supplier?.id,
        supplierName: supplier?.name,
        unit: unit.trim(),
        description: description.trim(),
      });

      if (!success) {
        setErrorMessage(`Cannot add product: Plan limit of ${currentPlan.productLimit} reached.`);
        return;
      }

      playSuccessChime();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-xl w-full text-neutral-100 overflow-hidden my-6">
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <h3 className="text-base font-bold text-white">
              {isEditing ? `Edit Product: ${product?.name}` : 'Add New Retail Product'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMessage && (
          <div className="bg-rose-950/80 border-b border-rose-800 px-6 py-3 flex items-center justify-between text-xs text-rose-200">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {onOpenUpgradeModal && errorMessage.includes('limit') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpgradeModal();
                }}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg text-xs cursor-pointer shrink-0"
              >
                Upgrade Plan
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-neutral-300 font-semibold mb-1">
              Product Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Organic Columbian Coffee (1kg)"
              className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">
                Selling Price ($) <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="24.99"
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Cost Price ($)</label>
              {canSeeCostProfit ? (
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="12.50"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              ) : (
                <div className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-neutral-500 font-sans text-xs">
                  Restricted (No Cost Permission)
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Current Stock</label>
              <input
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Min Alert Level</label>
              <input
                type="number"
                min="1"
                value={minThreshold}
                onChange={(e) => setMinThreshold(e.target.value)}
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Beverages, Snacks..."
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Barcode / UPC</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scannable Barcode"
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">SKU Code</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="BEV-ESP-001"
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              >
                <option value="">-- Direct Store Purchase --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Unit of Measure</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs, bag, carton, kg"
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-800 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isEditing ? 'Save Changes' : 'Create Product'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
