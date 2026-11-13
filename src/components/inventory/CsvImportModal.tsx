import React, { useState, useRef } from 'react';
import { useRetail } from '../../context/RetailContext';
import {
  parseCSV,
  autoDetectMapping,
  convertRowToProduct,
  generateSampleCSV,
  ColumnMapping,
} from '../../utils/csvImporter';
import { SUBSCRIPTION_PLANS, Product } from '../../types';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  X,
  ArrowRight,
  RefreshCw,
  Layers,
  Sparkles,
} from 'lucide-react';
import { playSuccessChime, playWarningTone } from '../../utils/audio';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenUpgradeModal: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  onOpenUpgradeModal,
}) => {
  const { products, addProduct, updateProduct, subscriptionLevel } = useRetail();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'UPLOAD' | 'MAP' | 'PREVIEW' | 'IMPORTING'>('UPLOAD');
  const [fileName, setFileName] = useState('');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    name: '',
    sku: '',
    barcode: '',
    category: '',
    costPrice: '',
    sellingPrice: '',
    stock: '',
    minThreshold: '',
    supplierName: '',
    unit: '',
  });

  const [duplicateAction, setDuplicateAction] = useState<'UPDATE' | 'SKIP'>('UPDATE');
  const [parsedProducts, setParsedProducts] = useState<Product[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{ added: number; updated: number; skipped: number } | null>(null);

  if (!isOpen) return null;

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const remainingSlots = Math.max(0, currentPlan.productLimit - products.length);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const { headers, rows, errors } = parseCSV(text);

      if (errors.length > 0 || headers.length === 0) {
        setImportErrors(errors.length > 0 ? errors : ['No readable columns found in CSV.']);
        return;
      }

      setRawHeaders(headers);
      setRawRows(rows);
      const detected = autoDetectMapping(headers);
      setMapping(detected);
      setStep('MAP');
    };
    reader.readAsText(file);
  };

  const handleProcessMapping = () => {
    setModalError(null);
    if (!mapping.name) {
      setModalError('Please select a column for Product Name.');
      return;
    }

    const prods: Product[] = [];
    const errs: string[] = [];

    rawRows.forEach((row, index) => {
      const { product, error } = convertRowToProduct(row, mapping, products.length + index);
      if (error) {
        errs.push(`Row ${index + 2}: ${error}`);
      } else if (product) {
        prods.push(product);
      }
    });

    setParsedProducts(prods);
    setImportErrors(errs);
    setStep('PREVIEW');
  };

  const handleDownloadTemplate = () => {
    const csvContent = generateSampleCSV();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'retailos_product_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const executeImport = () => {
    setModalError(null);
    // Check product quota
    const newItemsCount = parsedProducts.filter((p) => {
      const exists = products.some((ep) => ep.sku === p.sku || (ep.barcode && ep.barcode === p.barcode));
      return !exists;
    }).length;

    if (products.length + newItemsCount > currentPlan.productLimit) {
      playWarningTone();
      setModalError(
        `Import would exceed Level ${subscriptionLevel} limit (${currentPlan.productLimit} products). You have ${products.length} existing items and are trying to add ${newItemsCount} new items. Please upgrade your subscription level to continue.`
      );
      return;
    }

    setStep('IMPORTING');
    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    parsedProducts.forEach((newP) => {
      const existing = products.find(
        (ep) => (ep.sku && ep.sku === newP.sku) || (ep.barcode && ep.barcode === newP.barcode)
      );

      if (existing) {
        if (duplicateAction === 'UPDATE') {
          updateProduct(existing.id, {
            name: newP.name || existing.name,
            costPrice: newP.costPrice || existing.costPrice,
            sellingPrice: newP.sellingPrice || existing.sellingPrice,
            stock: newP.stock !== undefined ? newP.stock : existing.stock,
            category: newP.category || existing.category,
            supplierName: newP.supplierName || existing.supplierName,
            minThreshold: newP.minThreshold || existing.minThreshold,
          });
          updatedCount++;
        } else {
          skippedCount++;
        }
      } else {
        addProduct(newP);
        addedCount++;
      }
    });

    playSuccessChime();
    setImportSummary({ added: addedCount, updated: updatedCount, skipped: skippedCount });
  };

  const resetAll = () => {
    setStep('UPLOAD');
    setFileName('');
    setRawHeaders([]);
    setRawRows([]);
    setParsedProducts([]);
    setImportErrors([]);
    setModalError(null);
    setImportSummary(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-3xl w-full text-neutral-100 overflow-hidden my-6">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>Import Products via CSV Document</span>
                <span className="text-[11px] bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded border border-neutral-700">
                  Level {subscriptionLevel} Tier
                </span>
              </h3>
              <p className="text-xs text-neutral-400">
                Bulk upload catalog items, prices, barcodes, and inventory counts.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              resetAll();
              onClose();
            }}
            className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator & Product Limit Indicator */}
        <div className="bg-neutral-850 px-6 py-3 border-b border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center space-x-2">
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${step === 'UPLOAD' ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-400'}`}>
              1. Upload
            </span>
            <span className="text-neutral-600">&rarr;</span>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${step === 'MAP' ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-400'}`}>
              2. Map Columns
            </span>
            <span className="text-neutral-600">&rarr;</span>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${step === 'PREVIEW' || step === 'IMPORTING' ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-neutral-400'}`}>
              3. Preview &amp; Import
            </span>
          </div>

          <div className="text-neutral-300 flex items-center space-x-2">
            <span>Available Capacity:</span>
            <strong className="text-emerald-400 font-mono">
              {currentPlan.productLimit >= 99999 ? 'Unlimited' : `${remainingSlots} items remaining`}
            </strong>
          </div>
        </div>

        {/* Body content based on step */}
        <div className="p-6">
          {modalError && (
            <div className="mb-4 bg-rose-950/70 border border-rose-800 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{modalError}</span>
              </div>
              <button
                type="button"
                onClick={() => setModalError(null)}
                className="text-rose-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {importSummary ? (
            <div className="text-center py-8 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-white">Import Complete!</h4>
                <p className="text-xs text-neutral-400 mt-1">
                  Catalog has been updated and synchronized with local store &amp; cloud database.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
                <div className="bg-neutral-800/80 p-3 rounded-xl border border-neutral-700">
                  <span className="text-[11px] text-neutral-400 block">New Items Added</span>
                  <span className="text-xl font-bold text-emerald-400 font-mono">{importSummary.added}</span>
                </div>
                <div className="bg-neutral-800/80 p-3 rounded-xl border border-neutral-700">
                  <span className="text-[11px] text-neutral-400 block">Existing Updated</span>
                  <span className="text-xl font-bold text-sky-400 font-mono">{importSummary.updated}</span>
                </div>
                <div className="bg-neutral-800/80 p-3 rounded-xl border border-neutral-700">
                  <span className="text-[11px] text-neutral-400 block">Duplicates Skipped</span>
                  <span className="text-xl font-bold text-neutral-400 font-mono">{importSummary.skipped}</span>
                </div>
              </div>

              <div className="pt-4 flex justify-center space-x-3">
                <button
                  onClick={() => {
                    resetAll();
                    onClose();
                  }}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Return to Inventory
                </button>
              </div>
            </div>
          ) : step === 'UPLOAD' ? (
            <div className="space-y-6">
              {/* Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-neutral-700 hover:border-emerald-500 bg-neutral-850/60 hover:bg-neutral-850 rounded-2xl p-8 text-center cursor-pointer transition-all group"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".csv,text/csv"
                  className="hidden"
                />
                <div className="w-14 h-14 rounded-2xl bg-neutral-800 group-hover:bg-emerald-950/60 text-neutral-400 group-hover:text-emerald-400 flex items-center justify-center mx-auto mb-3 transition-colors border border-neutral-700 group-hover:border-emerald-800">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <h4 className="text-sm font-bold text-white mb-1">
                  Click to select or drag &amp; drop your CSV document
                </h4>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  Standard spreadsheet formats (.csv) supported. Column headers will be automatically mapped.
                </p>
              </div>

              {/* Sample template & instructions */}
              <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div>
                  <h5 className="font-bold text-white">Need a standard CSV format?</h5>
                  <p className="text-neutral-400 text-[11px]">
                    Download our ready-to-use template populated with sample product rows and recommended column names.
                  </p>
                </div>
                <button
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 rounded-lg text-xs font-semibold flex items-center space-x-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Download Sample CSV</span>
                </button>
              </div>
            </div>
          ) : step === 'MAP' ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Confirm Column Mapping ({fileName})</h4>
                  <p className="text-xs text-neutral-400">
                    Verify that your CSV column headers correspond to the correct product properties.
                  </p>
                </div>
                <button
                  onClick={() => setStep('UPLOAD')}
                  className="text-xs text-neutral-400 hover:text-white underline cursor-pointer"
                >
                  Change File
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { key: 'name', label: 'Product Name (Required)', required: true },
                  { key: 'sellingPrice', label: 'Selling / Retail Price', required: false },
                  { key: 'costPrice', label: 'Cost / Purchase Price', required: false },
                  { key: 'stock', label: 'Current Stock Quantity', required: false },
                  { key: 'sku', label: 'SKU / Item Code', required: false },
                  { key: 'barcode', label: 'Barcode / UPC', required: false },
                  { key: 'category', label: 'Category / Department', required: false },
                  { key: 'minThreshold', label: 'Min Stock Reorder Level', required: false },
                  { key: 'supplierName', label: 'Supplier Name', required: false },
                  { key: 'unit', label: 'Unit of Measure (e.g. pcs, bag)', required: false },
                ].map(({ key, label, required }) => (
                  <div key={key} className="bg-neutral-850 p-2.5 rounded-xl border border-neutral-800 space-y-1">
                    <label className="text-[11px] font-semibold text-neutral-300 block">
                      {label} {required && <span className="text-rose-400">*</span>}
                    </label>
                    <select
                      value={mapping[key as keyof ColumnMapping] || ''}
                      onChange={(e) =>
                        setMapping({ ...mapping, [key]: e.target.value })
                      }
                      className="w-full bg-neutral-900 border border-neutral-700 text-neutral-200 rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      <option value="">-- Do Not Import / Auto-generate --</option>
                      {rawHeaders.map((header) => (
                        <option key={header} value={header}>
                          {header} (e.g. "{rawRows[0]?.[header] || ''}")
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  onClick={() => setStep('UPLOAD')}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={handleProcessMapping}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <span>Review Preview ({rawRows.length} Rows)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* PREVIEW STEP */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Preview {parsedProducts.length} Products to Import
                  </h4>
                  <p className="text-xs text-neutral-400">
                    Verify converted records below before committing to database.
                  </p>
                </div>

                {/* Duplicate handling toggle */}
                <div className="flex items-center space-x-2 bg-neutral-800 p-1.5 rounded-xl border border-neutral-700 text-xs">
                  <span className="text-[11px] text-neutral-400 font-medium px-1">Duplicates:</span>
                  <button
                    onClick={() => setDuplicateAction('UPDATE')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      duplicateAction === 'UPDATE' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Update Existing
                  </button>
                  <button
                    onClick={() => setDuplicateAction('SKIP')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      duplicateAction === 'SKIP' ? 'bg-neutral-700 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Skip
                  </button>
                </div>
              </div>

              {/* Product Quota Warning if close or exceeding */}
              {products.length + parsedProducts.length > currentPlan.productLimit && (
                <div className="p-3 bg-rose-950/40 border border-rose-800/80 rounded-xl flex items-center justify-between text-xs text-rose-200">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>
                      Importing {parsedProducts.length} items will exceed Level {subscriptionLevel} limit ({currentPlan.productLimit} max).
                    </span>
                  </div>
                  <button
                    onClick={onOpenUpgradeModal}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer"
                  >
                    Upgrade Plan
                  </button>
                </div>
              )}

              {/* Table preview */}
              <div className="border border-neutral-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] sticky top-0 border-b border-neutral-800">
                    <tr>
                      <th className="px-3 py-2">Product Name</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Cost</th>
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60 font-mono">
                    {parsedProducts.slice(0, 15).map((p, idx) => (
                      <tr key={idx} className="hover:bg-neutral-850/60">
                        <td className="px-3 py-2 font-sans font-semibold text-white truncate max-w-[180px]">
                          {p.name}
                        </td>
                        <td className="px-3 py-2 font-sans text-neutral-400">{p.category}</td>
                        <td className="px-3 py-2 text-neutral-400">{p.sku}</td>
                        <td className="px-3 py-2">${p.costPrice.toFixed(2)}</td>
                        <td className="px-3 py-2 text-emerald-400 font-bold">${p.sellingPrice.toFixed(2)}</td>
                        <td className="px-3 py-2">{p.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedProducts.length > 15 && (
                <p className="text-[11px] text-neutral-500 text-right">
                  ...and {parsedProducts.length - 15} more products ready to import.
                </p>
              )}

              {/* Actions */}
              <div className="pt-2 flex items-center justify-between">
                <button
                  onClick={() => setStep('MAP')}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Back to Mapping
                </button>

                <button
                  onClick={executeImport}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <span>Commit Import ({parsedProducts.length} Items)</span>
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
