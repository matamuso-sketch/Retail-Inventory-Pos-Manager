import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { BarcodeSvg } from '../../utils/barcodeGenerator';
import { Printer, X, CheckSquare, Square, Tag } from 'lucide-react';

interface BarcodePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const BarcodePrintModal: React.FC<BarcodePrintModalProps> = ({ isOpen, onClose }) => {
  const { products } = useRetail();
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(() =>
    products.map((p) => p.id)
  );
  const [labelSize, setLabelSize] = useState<'standard' | 'compact'>('standard');

  if (!isOpen) return null;

  const toggleSelectAll = () => {
    if (selectedProductIds.length === products.length) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(products.map((p) => p.id));
    }
  };

  const toggleProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedProducts = products.filter((p) => selectedProductIds.includes(p.id));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden border border-neutral-200 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="bg-neutral-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Tag className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-base">Print Retail Barcodes & Shelf Tags</h3>
              <p className="text-xs text-neutral-400">
                Generate printable Code-128 barcode labels for shelf edges and product packaging
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-4 bg-neutral-50 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-3">
            <button
              onClick={toggleSelectAll}
              className="flex items-center space-x-1.5 text-neutral-700 font-semibold hover:text-neutral-900 cursor-pointer"
            >
              {selectedProductIds.length === products.length ? (
                <CheckSquare className="w-4 h-4 text-emerald-600" />
              ) : (
                <Square className="w-4 h-4 text-neutral-400" />
              )}
              <span>
                {selectedProductIds.length === products.length ? 'Deselect All' : 'Select All'} (
                {selectedProductIds.length}/{products.length})
              </span>
            </button>

            <span className="text-neutral-300">|</span>

            <div className="flex items-center space-x-1">
              <span className="text-neutral-500 font-medium">Tag Style:</span>
              <button
                onClick={() => setLabelSize('standard')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  labelSize === 'standard'
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white border border-neutral-300 text-neutral-700'
                }`}
              >
                Standard Shelf Tag
              </button>
              <button
                onClick={() => setLabelSize('compact')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  labelSize === 'compact'
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white border border-neutral-300 text-neutral-700'
                }`}
              >
                Compact Item Label
              </button>
            </div>
          </div>

          <button
            onClick={() => window.print()}
            className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-lg font-bold shadow-xs cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print {selectedProductIds.length} Labels</span>
          </button>
        </div>

        {/* Product Selection & Preview */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Printable Sheet Grid */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
              Printable Sheet Layout ({selectedProducts.length} labels ready)
            </h4>

            {selectedProducts.length === 0 ? (
              <div className="text-center py-12 text-neutral-400 text-xs">
                No items selected. Check products to generate tags.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 print:grid-cols-3">
                {selectedProducts.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => toggleProduct(p.id)}
                    className="p-3 bg-white rounded-xl border-2 border-dashed border-neutral-300 hover:border-emerald-400 transition-all flex flex-col justify-between cursor-pointer relative group"
                  >
                    <div className="space-y-1">
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-xs text-neutral-900 line-clamp-1">
                          {p.name}
                        </span>
                        <span className="font-extrabold text-sm text-neutral-900 font-mono ml-2">
                          ${p.sellingPrice.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-neutral-500 font-mono">
                        <span>SKU: {p.sku}</span>
                        {p.location && <span>{p.location}</span>}
                      </div>
                    </div>

                    <div className="mt-3 flex justify-center">
                      <BarcodeSvg
                        value={p.barcode}
                        width={labelSize === 'standard' ? 180 : 150}
                        height={labelSize === 'standard' ? 45 : 35}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-neutral-50 border-t border-neutral-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-800 text-white rounded-lg text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
