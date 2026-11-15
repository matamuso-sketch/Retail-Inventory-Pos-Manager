import React, { useEffect, useState } from 'react';
import { Package, Save, X } from 'lucide-react';
import { DEFAULT_CATEGORIES, Product } from '../../types/retail';
import { computeUnitCost, formatStockUnitsAndPacks, formatUsd } from '../../utils/packUtils';

interface ProductModalProps {
  isOpen: boolean;
  editingProduct?: Product | null;
  initialName?: string;
  onClose: () => void;
  onSave: (data: {
    name: string;
    sku: string;
    barcode: string;
    category: string;
    packSize: number;
    packCost: number;
    sellingPrice: number;
    stockUnits: number;
    reorderLevel: number;
  }) => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  editingProduct,
  initialName = '',
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [packSize, setPackSize] = useState('1');
  const [packCost, setPackCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockUnits, setStockUnits] = useState('0');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [reorderLevel, setReorderLevel] = useState('5');

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category || 'Groceries');
      setPackSize(String(editingProduct.packSize || 1));
      setPackCost(String(editingProduct.packCost || 0));
      setSellingPrice(String(editingProduct.sellingPrice || 0));
      setStockUnits(String(editingProduct.stockUnits || 0));
      setSku(editingProduct.sku || '');
      setBarcode(editingProduct.barcode || '');
      setReorderLevel(String(editingProduct.reorderLevel ?? 5));
    } else {
      setName(initialName);
      setCategory('Groceries');
      setPackSize('12');
      setPackCost('');
      setSellingPrice('');
      setStockUnits('0');
      setSku('');
      setBarcode('');
      setReorderLevel('5');
    }
  }, [isOpen, editingProduct, initialName]);

  if (!isOpen) return null;

  const numPackSize = Math.max(1, Math.floor(Number(packSize) || 1));
  const numPackCost = Math.max(0, Number(packCost) || 0);
  const unitCost = computeUnitCost(numPackCost, numPackSize);
  const numStockUnits = Math.max(0, Math.floor(Number(stockUnits) || 0));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedReorder = reorderLevel.trim() === '' ? 5 : Number(reorderLevel);
    onSave({
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      category,
      packSize: numPackSize,
      packCost: numPackCost,
      sellingPrice: Math.max(0, Number(sellingPrice) || 0),
      stockUnits: numStockUnits,
      reorderLevel: Math.max(0, Math.floor(Number.isFinite(parsedReorder) ? parsedReorder : 5)),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-neutral-950 px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-400" />
            <h3 className="text-[14px] font-bold text-white">
              {editingProduct ? 'Edit Product' : 'New Product'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto text-[14px]">
          {/* Product Name */}
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Product Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mazoe Orange Crush 2L"
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:border-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* Pack Cost & Selling Price side by side */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Pack Cost (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={packCost}
                onChange={(e) => setPackCost(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Selling Price / Unit (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Quantity (Stock Units) & Pack Size (Unit Size) side by side */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Quantity (Stock Units)
              </label>
              <input
                type="number"
                min="0"
                value={stockUnits}
                onChange={(e) => setStockUnits(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Pack Size (Units/Pack)
              </label>
              <input
                type="number"
                min="1"
                required
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Auto-calculated Unit Cost & Stock Pack Summary */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
            <div>
              <span className="text-neutral-400">Unit Cost: </span>
              <span className="font-mono font-bold text-emerald-400">
                {formatUsd(unitCost)}
              </span>
            </div>
            <div className="text-neutral-300 font-mono truncate">
              {formatStockUnitsAndPacks(numStockUnits, numPackSize)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white focus:border-emerald-500 focus:outline-hidden"
              >
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Reorder Level
              </label>
              <input
                type="number"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                SKU (Optional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Auto"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-1.5 text-white font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Barcode (Optional)
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scan or type"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-1.5 text-white font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[42px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Product</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
