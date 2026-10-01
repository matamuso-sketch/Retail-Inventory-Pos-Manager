import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Scale, X, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface StartStocktakeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StartStocktakeModal: React.FC<StartStocktakeModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { products, startStocktake } = useRetail();

  const [title, setTitle] = useState('Storewide Annual Physical Stocktake & Aisle Audit');
  const [auditorName, setAuditorName] = useState('Marcus Sterling (Lead Auditor)');
  const [scope, setScope] = useState<'ALL_STORE' | 'CATEGORY_FILTERED'>('ALL_STORE');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  if (!isOpen) return null;

  const categories = Array.from(new Set(products.map((p) => p.category)));

  const handleToggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    startStocktake(
      title.trim() || 'Storewide Stocktake',
      auditorName.trim() || 'Store Auditor',
      scope,
      scope === 'CATEGORY_FILTERED' ? selectedCategories : undefined
    );
    onClose();
  };

  const eligibleProductsCount =
    scope === 'ALL_STORE'
      ? products.length
      : products.filter((p) => selectedCategories.includes(p.category)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-lg w-full my-8 border border-neutral-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-neutral-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Request to Activate Stocktake Mode</h3>
              <p className="text-xs text-neutral-400">Configure audit scope &amp; activate live physical count session</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleStart} className="p-6 space-y-4 text-neutral-800">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Stocktake Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-md text-xs font-semibold text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              placeholder="e.g., Q3 Storewide Inventory Audit"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Lead Auditor Name
            </label>
            <input
              type="text"
              required
              value={auditorName}
              onChange={(e) => setAuditorName(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-md text-xs font-semibold text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              placeholder="e.g., Marcus Sterling (Lead Auditor)"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Audit Scope
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('ALL_STORE')}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  scope === 'ALL_STORE'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500'
                    : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                All Products ({products.length} SKUs)
              </button>
              <button
                type="button"
                onClick={() => setScope('CATEGORY_FILTERED')}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  scope === 'CATEGORY_FILTERED'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500'
                    : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                Category Cycle Count
              </button>
            </div>
          </div>

          {scope === 'CATEGORY_FILTERED' && (
            <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 space-y-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Select Categories to Include:
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {categories.map((cat) => {
                  const isSelected = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleCategory(cat)}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              {selectedCategories.length === 0 && (
                <p className="text-[11px] text-amber-600">
                  Please select at least one category to audit.
                </p>
              )}
            </div>
          )}

          <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 flex items-start space-x-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 leading-relaxed">
              Starting stocktake mode will freeze a baseline of current book stock for{' '}
              <strong>{eligibleProductsCount} items</strong>. Physical counts will be compared
              against this baseline to compute variance quantities and shrinkage costs.
            </p>
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-md text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={scope === 'CATEGORY_FILTERED' && selectedCategories.length === 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-300 text-white rounded-md text-xs font-bold cursor-pointer transition-colors flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm &amp; Activate Stocktake Mode</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
