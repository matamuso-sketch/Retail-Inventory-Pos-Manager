import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ScanBarcode, Printer, Search, Plus, CheckCircle2 } from 'lucide-react';
import { playScannerBeep } from '../../utils/audio';

export const BarcodeStationView: React.FC = () => {
  const { products, addToCart } = useRetail();
  const [scannedCode, setScannedCode] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(products[0] || null);
  const [labelQuantity, setLabelQuantity] = useState(12);
  const [lastScannedResult, setLastScannedResult] = useState<string | null>(null);

  const handleSimulateScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedCode.trim()) return;

    const matched = products.find(
      (p) =>
        p.barcode.toLowerCase() === scannedCode.trim().toLowerCase() ||
        p.sku.toLowerCase() === scannedCode.trim().toLowerCase()
    );

    if (matched) {
      playScannerBeep();
      setSelectedProduct(matched);
      setLastScannedResult(`Found: ${matched.name} (${matched.stock} in stock) - Price $${matched.sellingPrice.toFixed(2)}`);
    } else {
      setLastScannedResult(`No matching product in catalog for barcode "${scannedCode}"`);
    }
    setScannedCode('');
  };

  const filteredProducts = products.filter((p) => {
    const q = searchFilter.toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.sku.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ScanBarcode className="w-5 h-5 text-emerald-400" />
            <span>Barcode Station &amp; Shelf Label Printing</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Scan physical tags or print adhesive shelf price tags with scannable barcode representations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Interactive Scanner Simulator & Selector (5 Cols) */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            Barcode Scanner Input
          </h3>

          <form onSubmit={handleSimulateScan} className="space-y-2">
            <div className="relative">
              <ScanBarcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={scannedCode}
                onChange={(e) => setScannedCode(e.target.value)}
                placeholder="Scan or type barcode [Enter]..."
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>
          </form>

          {lastScannedResult && (
            <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-700 text-xs font-mono text-emerald-300">
              {lastScannedResult}
            </div>
          )}

          <div className="pt-2 border-t border-neutral-800 space-y-2">
            <span className="text-xs font-semibold text-neutral-300 block">Select Item to Print Labels:</span>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter products..."
                className="w-full bg-neutral-850 border border-neutral-700 rounded-lg pl-8 pr-2 py-1.5 text-xs text-white"
              />
            </div>

            <div className="max-h-60 overflow-y-auto space-y-1 pr-1 text-xs">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProduct(p)}
                  className={`w-full text-left p-2 rounded-lg transition-colors flex items-center justify-between cursor-pointer ${
                    selectedProduct?.id === p.id
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'bg-neutral-850 hover:bg-neutral-800 text-neutral-300'
                  }`}
                >
                  <span className="truncate max-w-[200px]">{p.name}</span>
                  <span className="font-mono text-[11px]">${p.sellingPrice.toFixed(2)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Printable Shelf Label Preview (7 Cols) */}
        <div className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Shelf Label Sheet Preview
            </h3>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print {labelQuantity} Labels</span>
            </button>
          </div>

          {selectedProduct ? (
            <div className="space-y-4">
              <div className="flex items-center space-x-3 text-xs text-neutral-400">
                <span>Quantity on Sheet:</span>
                <div className="flex space-x-1 font-mono">
                  {[6, 12, 24, 48].map((q) => (
                    <button
                      key={q}
                      onClick={() => setLabelQuantity(q)}
                      className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                        labelQuantity === q ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sheet Grid Preview */}
              <div className="bg-white rounded-xl p-4 text-neutral-900 grid grid-cols-2 sm:grid-cols-3 gap-3 border border-neutral-300 font-sans">
                {Array.from({ length: labelQuantity }).map((_, idx) => (
                  <div
                    key={idx}
                    className="border border-dashed border-neutral-400 rounded-lg p-2.5 flex flex-col justify-between text-center bg-white"
                  >
                    <div>
                      <span className="text-[9px] font-bold tracking-wider uppercase text-neutral-500 block">
                        RetailOS Store
                      </span>
                      <h5 className="text-[11px] font-black line-clamp-1 text-neutral-900 mt-0.5">
                        {selectedProduct.name}
                      </h5>
                    </div>

                    <div className="my-1.5 py-1 bg-neutral-50 border border-neutral-200 rounded">
                      <span className="text-lg font-black text-neutral-950 font-mono block">
                        ${selectedProduct.sellingPrice.toFixed(2)}
                      </span>
                      <span className="text-[9px] text-neutral-500">incl. sales tax</span>
                    </div>

                    <div className="space-y-0.5">
                      <div className="h-6 bg-neutral-950 flex items-center justify-center text-white text-[9px] tracking-widest font-mono">
                        ||| | || |||| | |||
                      </div>
                      <span className="text-[9px] font-mono text-neutral-600 block">
                        {selectedProduct.barcode}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-neutral-500 text-xs">
              Select a product from the list to preview printable barcode labels.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
