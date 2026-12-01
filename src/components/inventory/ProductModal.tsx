import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  Keyboard,
  Layers,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, ProductSellingUnit, UomUnitType } from '../../types/retail';
import { cleanProductName } from '../../utils/dataCleanup';
import {
  computeGrossProfitStats,
  computeUnitCost,
  formatStockUnitsAndPacks,
  formatUsd,
  isDecimalUom,
  normalizeUomDisplay,
  round2,
  roundQtyForUom,
  UOM_OPTIONS,
} from '../../utils/packUtils';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';
import { PickFromContactsButton } from '../common/PickFromContactsControl';

interface ProductModalProps {
  isOpen: boolean;
  editingProduct?: Product | null;
  initialName?: string;
  initialBarcode?: string;
  defaultSupplierId?: string;
  onClose: () => void;
  onSave: (data: {
    name: string;
    sku: string;
    barcode: string;
    category: string;
    departmentId: string;
    subCategory: string;
    subDepartmentId: string;
    supplierId: string;
    baseUnit: UomUnitType;
    sellingUnits: ProductSellingUnit[];
    packSize: number;
    packCost: number;
    sellingPrice: number;
    stockUnits: number;
    reorderLevel: number;
  }) => void;
}

type ModalTab = 'DETAILS' | 'UOM';

interface SellingUnitDraft {
  id: string;
  unitName: UomUnitType;
  isCustomUnit?: boolean;
  conversionFactor: string;
  sellingPrice: string;
  barcode: string;
}

interface SellingUnitDomRefs {
  customUnit?: HTMLInputElement | null;
  factor?: HTMLInputElement | null;
  price?: HTMLInputElement | null;
  barcode?: HTMLInputElement | null;
}

const ProductModalInner: React.FC<ProductModalProps> = ({
  editingProduct,
  initialName = '',
  initialBarcode = '',
  defaultSupplierId = '',
  onClose,
  onSave,
}) => {
  const { suppliers, departments, addSupplier } = useRetail();

  // Compute initial field values ONCE on mount — never reset while modal is open
  const [initialValues] = useState(() => {
    const matchedDept = editingProduct
      ? departments.find((d) => d.id === editingProduct.departmentId) ||
        departments.find(
          (d) =>
            d.name.trim().toLowerCase() ===
            (editingProduct.category || '').trim().toLowerCase()
        ) ||
        departments[0]
      : departments[0];

    const matchedSub = editingProduct
      ? matchedDept?.subDepartments.find((s) => s.id === editingProduct.subDepartmentId) ||
        matchedDept?.subDepartments.find(
          (s) =>
            s.name.trim().toLowerCase() ===
            (editingProduct.subCategory || '').trim().toLowerCase()
        )
      : undefined;

    const validSupplierId = editingProduct
      ? editingProduct.supplierId && suppliers.some((s) => s.id === editingProduct.supplierId)
        ? editingProduct.supplierId
        : ''
      : defaultSupplierId && suppliers.some((s) => s.id === defaultSupplierId)
      ? defaultSupplierId
      : '';

    const resolvedBaseUnit = normalizeUomDisplay(editingProduct?.baseUnit) as UomUnitType;

    return {
      name: editingProduct ? editingProduct.name : initialName,
      supplierId: validSupplierId,
      departmentId: matchedDept?.id || '',
      subDepartmentId: matchedSub?.id || '',
      baseUnit: resolvedBaseUnit,
      isCustomBaseUnit: !UOM_OPTIONS.some(
        (u) => u.toLowerCase() === resolvedBaseUnit.toLowerCase()
      ),
      sellingUnits: editingProduct
        ? (editingProduct.sellingUnits || []).map((su) => {
            const cleanName = normalizeUomDisplay(su.unitName) as UomUnitType;
            return {
              id: su.id,
              unitName: cleanName,
              isCustomUnit: !UOM_OPTIONS.some(
                (u) => u.toLowerCase() === cleanName.toLowerCase()
              ),
              conversionFactor: String(su.conversionFactor),
              sellingPrice: String(su.sellingPrice),
              barcode: su.barcode || '',
            };
          })
        : ([] as SellingUnitDraft[]),
      packSize: editingProduct ? String(editingProduct.packSize || 1) : '1',
      packCost: editingProduct ? String(editingProduct.packCost ?? 0) : '',
      sellingPrice: editingProduct ? String(editingProduct.sellingPrice ?? 0) : '',
      stockUnits: editingProduct ? String(editingProduct.stockUnits ?? 0) : '0',
      sku: editingProduct
        ? editingProduct.sku || ''
        : `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: editingProduct ? editingProduct.barcode || '' : initialBarcode || '',
      reorderLevel: editingProduct ? String(editingProduct.reorderLevel ?? 5) : '5',
    };
  });

  // Uncontrolled input refs — never updated on every keystroke
  const nameRef = useRef<HTMLInputElement>(null);
  const customBaseUnitRef = useRef<HTMLInputElement>(null);
  const packCostRef = useRef<HTMLInputElement>(null);
  const sellingPriceRef = useRef<HTMLInputElement>(null);
  const stockUnitsRef = useRef<HTMLInputElement>(null);
  const packSizeRef = useRef<HTMLInputElement>(null);
  const reorderLevelRef = useRef<HTMLInputElement>(null);
  const skuRef = useRef<HTMLInputElement>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);

  const qsNameRef = useRef<HTMLInputElement>(null);
  const qsPhoneRef = useRef<HTMLInputElement>(null);
  const qsAddressRef = useRef<HTMLInputElement>(null);

  const unitInputRefs = useRef<Record<string, SellingUnitDomRefs>>({});

  const [activeTab, setActiveTab] = useState<ModalTab>('DETAILS');
  const [supplierId, setSupplierId] = useState<string>(initialValues.supplierId);
  const [departmentId, setDepartmentId] = useState<string>(initialValues.departmentId);
  const [subDepartmentId, setSubDepartmentId] = useState<string>(initialValues.subDepartmentId);
  const [baseUnit, setBaseUnit] = useState<UomUnitType>(initialValues.baseUnit);
  const [customBaseMode, setCustomBaseMode] = useState<boolean>(initialValues.isCustomBaseUnit);
  const [sellingUnitsDraft, setSellingUnitsDraft] = useState<SellingUnitDraft[]>(
    initialValues.sellingUnits
  );
  const [barcodeManualMode, setBarcodeManualMode] = useState(false);
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const [unitScannerTargetId, setUnitScannerTargetId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [aiScanLoading, setAiScanLoading] = useState(false);
  const labelPhotoInputRef = useRef<HTMLInputElement>(null);
  const lastScanImageRef = useRef<string | null>(null);
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [previewTick, setPreviewTick] = useState(0);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === departmentId) || departments[0] || null,
    [departments, departmentId]
  );

  const availableSubDepts = selectedDept?.subDepartments || [];

  const selectedSubDept = useMemo(
    () => availableSubDepts.find((s) => s.id === subDepartmentId) || null,
    [availableSubDepts, subDepartmentId]
  );

  const baseAllowsDecimal = isDecimalUom(baseUnit);
  const livePackSize = Math.max(
    1,
    Math.floor(Number(packSizeRef.current?.value ?? initialValues.packSize) || 1)
  );
  const livePackCost = Math.max(
    0,
    Number(packCostRef.current?.value ?? initialValues.packCost) || 0
  );
  const liveUnitCost = computeUnitCost(livePackCost, livePackSize);
  const liveSellingPrice = Math.max(
    0,
    Number(sellingPriceRef.current?.value ?? initialValues.sellingPrice) || 0
  );
  const liveGp = computeGrossProfitStats(liveUnitCost, liveSellingPrice);
  const liveStockUnits = roundQtyForUom(
    Math.max(0, Number(stockUnitsRef.current?.value ?? initialValues.stockUnits) || 0),
    baseUnit
  );
  void previewTick;

  const commitCustomBaseUnit = () => {
    const typed = (customBaseUnitRef.current?.value || '').trim();
    if (typed) {
      setBaseUnit(typed);
    }
  };

  const handleBaseUnitSelectChange = (val: string) => {
    if (val === '__CUSTOM__') {
      setCustomBaseMode(true);
      const existingCustom = (customBaseUnitRef.current?.value || '').trim();
      if (existingCustom) {
        setBaseUnit(existingCustom);
      }
    } else {
      setCustomBaseMode(false);
      setBaseUnit(val as UomUnitType);
    }
    setFormError(null);
  };

  const handleSaveQuickSupplier = () => {
    const qsName = (qsNameRef.current?.value || '').trim();
    const qsPhone = (qsPhoneRef.current?.value || '').trim();
    const qsAddress = (qsAddressRef.current?.value || '').trim();
    if (!qsName) {
      setFormError('Enter Supplier Name to create a supplier.');
      return;
    }
    const created = addSupplier({
      name: qsName,
      phone: qsPhone,
      address: qsAddress,
    });
    setSupplierId(created.id);
    setShowQuickSupplier(false);
    setFormError(null);
  };

  const formatFriendlyScanError = (rawMessage: unknown, httpStatus?: number): string => {
    const msg = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    const isBusy =
      httpStatus === 503 ||
      httpStatus === 429 ||
      /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|busy|capacity|rate limit/i.test(
        msg
      );
    if (isBusy) {
      return 'Scan failed - AI is busy. Please try again in a few minutes or enter details manually.';
    }

    if (
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      /Failed to fetch|NetworkError|Load failed|network/i.test(msg)
    ) {
      return 'Scan failed - No internet connection or AI unavailable. Please try again or enter details manually.';
    }

    // Never expose raw JSON payloads or HTML proxy error bodies
    if (
      !msg ||
      msg.startsWith('{') ||
      msg.startsWith('[') ||
      msg.startsWith('<') ||
      /"error"\s*:/i.test(msg)
    ) {
      return 'Scan failed - AI is busy. Please try again in a few minutes or enter details manually.';
    }

    return msg;
  };

  const runScanLabelRequest = async (compressedDataUrl: string) => {
    setScanError(null);
    setFormError(null);
    setAiScanLoading(true);
    try {
      const res = await fetch('/api/ai/scan-label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: compressedDataUrl,
          departments: departments.map((d) => d.name),
        }),
      });
      const rawBody = await res.text();
      let data: {
        name?: string;
        size?: string;
        department?: string;
        costPrice?: number;
        sellingPrice?: number;
        error?: string;
      } = {};
      try {
        data = rawBody ? (JSON.parse(rawBody) as typeof data) : {};
      } catch {
        data = { error: rawBody };
      }

      if (!res.ok) {
        if (res.status === 400 || res.status === 413) {
          lastScanImageRef.current = null;
        }
        setScanError(formatFriendlyScanError(data.error || rawBody, res.status));
        return;
      }

      const fullName = cleanProductName(
        [data.name || '', data.size || '']
          .filter(
            (part, idx, arr) =>
              part && !(idx === 1 && arr[0].toLowerCase().includes(part.toLowerCase()))
          )
          .join(' ')
      );
      if (fullName && nameRef.current) {
        nameRef.current.value = fullName;
      }

      if (data.department) {
        const target = data.department.trim().toLowerCase();
        const matchDept =
          departments.find((d) => d.name.trim().toLowerCase() === target) ||
          departments.find(
            (d) =>
              d.name.trim().toLowerCase().includes(target) ||
              target.includes(d.name.trim().toLowerCase())
          );
        if (matchDept) {
          setDepartmentId(matchDept.id);
          setSubDepartmentId('');
        }
      }

      if (typeof data.costPrice === 'number' && data.costPrice > 0 && packCostRef.current) {
        packCostRef.current.value = String(data.costPrice);
      }
      if (typeof data.sellingPrice === 'number' && data.sellingPrice > 0 && sellingPriceRef.current) {
        sellingPriceRef.current.value = String(data.sellingPrice);
      }
      setScanError(null);
      setPreviewTick((t) => t + 1);
    } catch (err) {
      setScanError(
        formatFriendlyScanError(err instanceof Error ? err.message : '')
      );
    } finally {
      setAiScanLoading(false);
    }
  };

  const handleScanLabelPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError(null);
    setFormError(null);
    setAiScanLoading(true);
    try {
      const compressedDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read photo file.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Unsupported photo format.'));
          img.onload = () => {
            const maxDim = 1024;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas unavailable.'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });

      lastScanImageRef.current = compressedDataUrl;
      await runScanLabelRequest(compressedDataUrl);
    } catch (err) {
      lastScanImageRef.current = null;
      setScanError(
        formatFriendlyScanError(err instanceof Error ? err.message : '')
      );
      setAiScanLoading(false);
    }
  };

  const handleRetryScanLabel = () => {
    if (aiScanLoading) return;
    if (lastScanImageRef.current) {
      void runScanLabelRequest(lastScanImageRef.current);
    } else {
      setScanError(null);
      labelPhotoInputRef.current?.click();
    }
  };

  const handleEnterManuallyAfterScanError = () => {
    setScanError(null);
    setFormError(null);
    nameRef.current?.focus();
  };

  const handleAddSellingUnitRow = () => {
    const currentPackSize = Math.max(
      1,
      Math.floor(Number(packSizeRef.current?.value || initialValues.packSize) || 1)
    );
    const currentSell = Math.max(
      0,
      Number(sellingPriceRef.current?.value || initialValues.sellingPrice) || 0
    );
    const defaultFactor = currentPackSize > 1 ? String(currentPackSize) : '12';
    const defaultPrice =
      currentSell > 0 ? String(round2(currentSell * (Number(defaultFactor) || 1))) : '';
    setSellingUnitsDraft((prev) => [
      ...prev,
      {
        id: `su_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        unitName: baseUnit === 'KG' ? 'Bags' : 'Packs',
        conversionFactor: defaultFactor,
        sellingPrice: defaultPrice,
        barcode: '',
      },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawName = nameRef.current?.value ?? '';
    const rawPackCost = packCostRef.current?.value ?? '';
    const rawSellingPrice = sellingPriceRef.current?.value ?? '';
    const rawStockUnits = stockUnitsRef.current?.value ?? '0';
    const rawPackSize = packSizeRef.current?.value ?? '1';
    const rawReorderLevel = reorderLevelRef.current?.value ?? '5';
    const rawSku = skuRef.current?.value ?? initialValues.sku;
    const rawBarcode = barcodeRef.current?.value ?? '';
    const resolvedBaseUnit = customBaseMode
      ? (customBaseUnitRef.current?.value ?? baseUnit).trim()
      : baseUnit.trim();

    if (!rawName.trim()) {
      setActiveTab('DETAILS');
      setFormError('Enter a Product Name.');
      nameRef.current?.focus();
      return;
    }
    if (!resolvedBaseUnit) {
      setActiveTab('DETAILS');
      setFormError('Enter a Unit of Measure (e.g. Pcs, Kgs, Litres, or custom unit).');
      customBaseUnitRef.current?.focus();
      return;
    }
    const chosenSupplier = suppliers.find((s) => s.id === supplierId);
    if (!chosenSupplier) {
      setActiveTab('DETAILS');
      setFormError('Please select a Supplier (or tap "+ Add New Supplier") before saving.');
      return;
    }
    if (!selectedDept) {
      setActiveTab('DETAILS');
      setFormError('Please create a Department in Settings > Departments first.');
      return;
    }

    const cleanSellingUnits: ProductSellingUnit[] = [];
    for (const row of sellingUnitsDraft) {
      const domRefs = unitInputRefs.current[row.id];
      const factorRaw = domRefs?.factor?.value ?? row.conversionFactor;
      const priceRaw = domRefs?.price?.value ?? row.sellingPrice;
      const barcodeRaw = domRefs?.barcode?.value ?? row.barcode;
      const unitNameRaw = row.isCustomUnit
        ? (domRefs?.customUnit?.value ?? row.unitName).trim()
        : row.unitName.trim();

      if (!unitNameRaw) {
        setActiveTab('UOM');
        setFormError('Enter a custom Unit Type name for additional selling units.');
        return;
      }

      const factor = Number(factorRaw);
      const price = Number(priceRaw);
      if (!Number.isFinite(factor) || factor <= 0) {
        setActiveTab('UOM');
        setFormError(`Enter a valid conversion factor (> 0) for selling unit "${unitNameRaw}".`);
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        setActiveTab('UOM');
        setFormError(`Enter a valid selling price for "${unitNameRaw}".`);
        return;
      }
      cleanSellingUnits.push({
        id: row.id,
        unitName: unitNameRaw,
        conversionFactor: Math.round(factor * 1000) / 1000,
        sellingPrice: round2(price),
        barcode: barcodeRaw.trim(),
      });
    }

    const numPackSize = Math.max(1, Math.floor(Number(rawPackSize) || 1));
    const numPackCost = Math.max(0, Number(rawPackCost) || 0);
    const numSellingPrice = Math.max(0, Number(rawSellingPrice) || 0);
    const numStockUnits = roundQtyForUom(Math.max(0, Number(rawStockUnits) || 0), resolvedBaseUnit);
    const parsedReorder = rawReorderLevel.trim() === '' ? 5 : Number(rawReorderLevel);

    onSave({
      name: cleanProductName(rawName),
      sku: rawSku.trim(),
      barcode: rawBarcode.trim(),
      category: selectedDept.name,
      departmentId: selectedDept.id,
      subCategory: selectedSubDept ? selectedSubDept.name : '',
      subDepartmentId: selectedSubDept ? selectedSubDept.id : '',
      supplierId: chosenSupplier.id,
      baseUnit: resolvedBaseUnit,
      sellingUnits: cleanSellingUnits,
      packSize: numPackSize,
      packCost: numPackCost,
      sellingPrice: numSellingPrice,
      stockUnits: numStockUnits,
      reorderLevel: Math.max(0, Math.floor(Number.isFinite(parsedReorder) ? parsedReorder : 5)),
    });
    onClose();
  };

  const currentUnitCostForUom = computeUnitCost(
    Math.max(0, Number(packCostRef.current?.value ?? initialValues.packCost) || 0),
    Math.max(1, Math.floor(Number(packSizeRef.current?.value ?? initialValues.packSize) || 1))
  );
  const currentSellForUom = Math.max(
    0,
    Number(sellingPriceRef.current?.value ?? initialValues.sellingPrice) || 0
  );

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

        {/* 2 Tabs: Details & Pricing | Units / How It's Sold */}
        <div className="px-4 pt-3 bg-neutral-900">
          <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl text-[12px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('DETAILS')}
              className={`min-h-[36px] rounded-lg px-2 flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'DETAILS'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>Details &amp; Pricing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('UOM')}
              className={`min-h-[36px] rounded-lg px-2 flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'UOM'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>
                Units / How It&apos;s Sold
                {sellingUnitsDraft.length > 0 ? ` (${sellingUnitsDraft.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto text-[14px]">
          {formError && (
            <div className="bg-rose-950/70 border border-rose-700 text-rose-200 rounded-xl px-3 py-2 text-[12px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Keep DETAILS mounted with CSS hidden on UOM tab so uncontrolled refs never reset */}
          <div className={activeTab === 'DETAILS' ? 'space-y-3' : 'hidden'}>
            {/* AI Photo Scan Label */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2">
                <span className="text-[12px] text-neutral-300 font-medium">
                  Auto-fill from product photo
                </span>
                <input
                  ref={labelPhotoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleScanLabelPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={aiScanLoading}
                  onClick={() => labelPhotoInputRef.current?.click()}
                  className="h-8 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {aiScanLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{aiScanLoading ? 'Scanning...' : 'Scan Label'}</span>
                </button>
              </div>

              {scanError && (
                <div className="bg-amber-950/60 border border-amber-700/80 text-amber-100 rounded-xl p-3 space-y-2.5 text-[12px]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span className="leading-snug font-medium">{scanError}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={aiScanLoading}
                      onClick={handleRetryScanLabel}
                      className="min-h-[34px] px-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Try Again</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleEnterManuallyAfterScanError}
                      className="min-h-[34px] px-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-100 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                      <span>Enter Manually</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Product Name — Uncontrolled */}
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Product Name <span className="text-rose-400">*</span>
              </label>
              <input
                ref={nameRef}
                type="text"
                required
                autoFocus
                defaultValue={initialValues.name}
                placeholder="e.g. Mazoe Orange Crush 2L"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white placeholder:text-neutral-500 focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            {/* Required Supplier Field + Quick Add New Supplier */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12px] text-neutral-300 font-semibold">
                  Supplier <span className="text-rose-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickSupplier((v) => !v)}
                  className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Supplier</span>
                </button>
              </div>

              {suppliers.length === 0 ? (
                <div className="bg-amber-950/40 border border-amber-700/70 rounded-xl p-2.5 space-y-2 text-[12px]">
                  <p className="text-amber-200 font-semibold">
                    No Suppliers exist yet. Every product must be linked to a Supplier.
                  </p>
                  {!showQuickSupplier && (
                    <button
                      type="button"
                      onClick={() => setShowQuickSupplier(true)}
                      className="w-full min-h-[38px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>+ Add New Supplier</span>
                    </button>
                  )}
                </div>
              ) : (
                <select
                  required
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white focus:border-emerald-500 focus:outline-hidden"
                >
                  <option value="">-- Select Supplier (Required) --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.phone ? ` (${s.phone})` : ''}
                    </option>
                  ))}
                </select>
              )}

              {showQuickSupplier && (
                <div className="bg-neutral-950 border border-emerald-700/70 rounded-xl p-3 space-y-2 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>New Supplier Details</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickSupplier(false)}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <input
                    ref={qsNameRef}
                    type="text"
                    defaultValue=""
                    placeholder="Supplier Name * (e.g. National Foods)"
                    className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white placeholder:text-neutral-500 focus:border-emerald-500 focus:outline-hidden"
                  />
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        ref={qsPhoneRef}
                        type="tel"
                        defaultValue=""
                        placeholder="Phone (0772...)"
                        className="flex-1 min-w-[130px] min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white placeholder:text-neutral-500 font-mono focus:border-emerald-500 focus:outline-hidden"
                      />
                      <PickFromContactsButton
                        compact
                        onPick={({ phone, name }) => {
                          if (qsPhoneRef.current) {
                            qsPhoneRef.current.value = phone;
                          }
                          if (qsNameRef.current && !qsNameRef.current.value.trim() && name) {
                            qsNameRef.current.value = name;
                          }
                        }}
                        onNameOnly={(name) => {
                          if (qsNameRef.current && !qsNameRef.current.value.trim()) {
                            qsNameRef.current.value = name;
                          }
                        }}
                      />
                    </div>
                    <input
                      ref={qsAddressRef}
                      type="text"
                      defaultValue=""
                      placeholder="Address (Optional)"
                      className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white placeholder:text-neutral-500 focus:border-emerald-500 focus:outline-hidden"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveQuickSupplier}
                    className="w-full min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Save &amp; Select Supplier
                  </button>
                </div>
              )}
            </div>

            {/* 2-Level Department -> Sub-Department Dropdowns */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Department <span className="text-rose-400">*</span>
                </label>
                <select
                  value={selectedDept?.id || ''}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setSubDepartmentId('');
                  }}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white focus:border-emerald-500 focus:outline-hidden"
                >
                  {departments.length === 0 ? (
                    <option value="">No Departments</option>
                  ) : (
                    departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Sub-Dept
                </label>
                <select
                  value={subDepartmentId}
                  onChange={(e) => setSubDepartmentId(e.target.value)}
                  disabled={availableSubDepts.length === 0}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2 py-2 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden disabled:opacity-50"
                >
                  <option value="">
                    {availableSubDepts.length === 0 ? 'No Sub-Dept' : 'Select Sub-Dept'}
                  </option>
                  {availableSubDepts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Unit of Measure (Sell In) — Presets + Custom */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12px] text-neutral-200 font-semibold">
                  Unit of Measure / Sell In <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] font-mono text-emerald-400">
                  {baseAllowsDecimal ? 'Decimals OK (0.5, 1.25)' : 'Whole numbers'}
                </span>
              </div>
              <div className={customBaseMode ? 'grid grid-cols-2 gap-2' : ''}>
                <select
                  aria-label="Unit of Measure"
                  value={customBaseMode ? '__CUSTOM__' : baseUnit}
                  onChange={(e) => handleBaseUnitSelectChange(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[13px] text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Custom Unit...</option>
                </select>
                {customBaseMode && (
                  <input
                    ref={customBaseUnitRef}
                    type="text"
                    defaultValue={initialValues.isCustomBaseUnit ? initialValues.baseUnit : ''}
                    onBlur={commitCustomBaseUnit}
                    placeholder="e.g. Trays, Rolls, Sacks"
                    className="w-full min-h-[38px] bg-neutral-900 border border-emerald-700 rounded-xl px-2.5 text-[13px] text-white placeholder:text-neutral-500 focus:border-emerald-500 focus:outline-hidden"
                  />
                )}
              </div>
            </div>

            {/* Cost & Selling Price per unit side by side — Uncontrolled */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  {livePackSize === 1
                    ? `Cost Price / ${baseUnit} (USD)`
                    : `Pack Cost (${livePackSize} ${baseUnit})`}
                </label>
                <input
                  ref={packCostRef}
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={initialValues.packCost}
                  onBlur={() => setPreviewTick((t) => t + 1)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white placeholder:text-neutral-500 font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Selling Price / {baseUnit} (USD)
                </label>
                <input
                  ref={sellingPriceRef}
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={initialValues.sellingPrice}
                  onBlur={() => setPreviewTick((t) => t + 1)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white placeholder:text-neutral-500 font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Quantity (Base Unit) & Pack Size (Unit Size) side by side — Uncontrolled */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Stock Quantity ({baseUnit})
                </label>
                <input
                  ref={stockUnitsRef}
                  type="number"
                  min="0"
                  step={baseAllowsDecimal ? '0.01' : '1'}
                  defaultValue={initialValues.stockUnits}
                  onBlur={() => setPreviewTick((t) => t + 1)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white placeholder:text-neutral-500 font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Pack Size ({baseUnit}/Pack)
                </label>
                <input
                  ref={packSizeRef}
                  type="number"
                  min="1"
                  required
                  defaultValue={initialValues.packSize}
                  onBlur={() => setPreviewTick((t) => t + 1)}
                  className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white placeholder:text-neutral-500 font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Unit Cost, Stock Pack Summary & Gross Profit % */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 space-y-1.5 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-neutral-400">Cost / {baseUnit}: </span>
                  <span className="font-mono font-bold text-emerald-400">
                    {formatUsd(liveUnitCost)}
                  </span>
                </div>
                <div className="text-neutral-300 font-mono truncate">
                  {formatStockUnitsAndPacks(liveStockUnits, livePackSize, baseUnit)}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-800/80">
                <div>
                  <span className="text-neutral-400">Gross Profit $: </span>
                  <span
                    className={`font-mono font-bold ${
                      liveGp.grossProfitDollar > 0
                        ? 'text-emerald-400'
                        : liveGp.grossProfitDollar < 0
                        ? 'text-rose-400'
                        : 'text-neutral-300'
                    }`}
                  >
                    {formatUsd(liveGp.grossProfitDollar)}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-400">Gross Profit %: </span>
                  <span
                    className={`font-mono font-extrabold ${
                      liveGp.grossProfitPct > 0
                        ? 'text-emerald-400'
                        : liveGp.grossProfitPct < 0
                        ? 'text-rose-400'
                        : 'text-neutral-300'
                    }`}
                  >
                    {liveGp.grossProfitPct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Reorder Level
                </label>
                <input
                  ref={reorderLevelRef}
                  type="number"
                  min="0"
                  defaultValue={initialValues.reorderLevel}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-1.5 text-white placeholder:text-neutral-500 font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold flex items-center gap-1 mb-1">
                  <Lock className="w-3 h-3 text-neutral-400" />
                  <span>SKU (Auto Locked)</span>
                </label>
                <input
                  ref={skuRef}
                  type="text"
                  readOnly
                  defaultValue={initialValues.sku}
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 py-1.5 text-neutral-400 font-mono text-[12px] cursor-not-allowed"
                />
              </div>
            </div>

            {/* Barcode — Uncontrolled */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[12px] text-neutral-300 font-semibold">
                  Barcode {barcodeManualMode ? '(Manual)' : '(Tap to Scan)'}
                </label>
                <button
                  type="button"
                  onClick={() => setBarcodeManualMode((v) => !v)}
                  className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  {barcodeManualMode ? (
                    <>
                      <Camera className="w-3 h-3" />
                      <span>Use Scanner</span>
                    </>
                  ) : (
                    <>
                      <Keyboard className="w-3 h-3" />
                      <span>Type Manually</span>
                    </>
                  )}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  ref={barcodeRef}
                  type="text"
                  readOnly={!barcodeManualMode}
                  inputMode={barcodeManualMode ? 'text' : 'none'}
                  defaultValue={initialValues.barcode}
                  onClick={() => {
                    if (!barcodeManualMode) setBarcodeScannerOpen(true);
                  }}
                  placeholder={
                    barcodeManualMode ? 'Enter barcode number...' : 'Tap to open camera scanner'
                  }
                  className={`flex-1 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-1.5 text-white placeholder:text-neutral-500 font-mono text-[13px] focus:border-emerald-500 focus:outline-hidden ${
                    !barcodeManualMode ? 'cursor-pointer' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setBarcodeScannerOpen(true)}
                  className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-[12px] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Camera className="w-4 h-4" />
                  <span>Scan</span>
                </button>
              </div>
            </div>
          </div>

          <div className={activeTab === 'UOM' ? 'space-y-3 text-[12px]' : 'hidden'}>
            {/* Base Unit Selection */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
              <div>
                <label className="text-[12px] text-white font-bold block mb-1">
                  Base Unit (Stock Tracking Unit)
                </label>
                <select
                  value={customBaseMode ? '__CUSTOM__' : baseUnit}
                  onChange={(e) => handleBaseUnitSelectChange(e.target.value)}
                  className="w-full min-h-[40px] bg-neutral-900 border border-neutral-700 rounded-xl px-3 text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
                >
                  {UOM_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Custom Unit...</option>
                </select>
                {customBaseMode && (
                  <p className="text-[11px] text-emerald-400 font-semibold mt-1">
                    Custom Unit active: <span className="font-mono">{baseUnit}</span> (edit on
                    Details &amp; Pricing tab)
                  </p>
                )}
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Stock and cost price are always stored in{' '}
                <strong className="text-emerald-400">{baseUnit}</strong>.{' '}
                {baseAllowsDecimal
                  ? 'Decimal quantities (e.g. 0.5, 1.25) are allowed at POS, Orders, GRVs & Quotations.'
                  : 'Whole numbers only when selling or receiving this discrete unit.'}
              </p>
            </div>

            {/* Selling Units Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-bold text-white">Additional Selling Units</div>
                  <div className="text-[11px] text-neutral-400">
                    e.g. Sell by Box (24 {baseUnit}), Carton (12 {baseUnit}), or Bag
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddSellingUnitRow}
                  className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Unit</span>
                </button>
              </div>

              {sellingUnitsDraft.length === 0 ? (
                <div className="bg-neutral-950 border border-dashed border-neutral-800 rounded-xl p-4 text-center text-neutral-400">
                  No extra selling units configured. This product currently sells only by its Base
                  Unit (<strong className="text-white">{baseUnit}</strong> at{' '}
                  <span className="font-mono text-emerald-400">
                    {formatUsd(currentSellForUom)}
                  </span>
                  ).
                </div>
              ) : (
                <div className="space-y-2">
                  {sellingUnitsDraft.map((su, idx) => {
                    const factorNum = Math.max(0, Number(su.conversionFactor) || 0);
                    const priceNum = Math.max(0, Number(su.sellingPrice) || 0);
                    const costForUnit = round2(currentUnitCostForUom * factorNum);
                    const gp = computeGrossProfitStats(costForUnit, priceNum);
                    return (
                      <div
                        key={su.id}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-emerald-400">
                            Selling Unit #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              delete unitInputRefs.current[su.id];
                              setSellingUnitsDraft((prev) => prev.filter((x) => x.id !== su.id));
                            }}
                            className="p-1 text-neutral-400 hover:text-rose-400 cursor-pointer"
                            title="Remove unit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] text-neutral-400 block mb-0.5">
                              Unit Type
                            </label>
                            <select
                              value={su.isCustomUnit ? '__CUSTOM__' : su.unitName}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSellingUnitsDraft((prev) =>
                                  prev.map((x) =>
                                    x.id === su.id
                                      ? val === '__CUSTOM__'
                                        ? { ...x, isCustomUnit: true }
                                        : {
                                            ...x,
                                            isCustomUnit: false,
                                            unitName: val as UomUnitType,
                                          }
                                      : x
                                  )
                                );
                              }}
                              className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                            >
                              {UOM_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                              <option value="__CUSTOM__">Custom Unit...</option>
                            </select>
                            {su.isCustomUnit && (
                              <input
                                ref={(el) => {
                                  unitInputRefs.current[su.id] = {
                                    ...unitInputRefs.current[su.id],
                                    customUnit: el,
                                  };
                                }}
                                type="text"
                                defaultValue={su.unitName}
                                onBlur={(e) => {
                                  const typed = e.target.value.trim();
                                  if (typed) {
                                    setSellingUnitsDraft((prev) =>
                                      prev.map((x) =>
                                        x.id === su.id ? { ...x, unitName: typed } : x
                                      )
                                    );
                                  }
                                }}
                                placeholder="Custom unit name"
                                className="mt-1 w-full min-h-[34px] bg-neutral-900 border border-emerald-700 rounded-lg px-2 text-white placeholder:text-neutral-500"
                              />
                            )}
                          </div>

                          <div>
                            <label className="text-[11px] text-neutral-400 block mb-0.5">
                              {baseUnit} per {su.unitName}
                            </label>
                            <input
                              ref={(el) => {
                                unitInputRefs.current[su.id] = {
                                  ...unitInputRefs.current[su.id],
                                  factor: el,
                                };
                              }}
                              type="number"
                              step="0.001"
                              min="0.001"
                              required
                              defaultValue={su.conversionFactor}
                              placeholder="e.g. 12"
                              className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white placeholder:text-neutral-500 font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] text-neutral-400 block mb-0.5">
                              Selling Price (USD)
                            </label>
                            <input
                              ref={(el) => {
                                unitInputRefs.current[su.id] = {
                                  ...unitInputRefs.current[su.id],
                                  price: el,
                                };
                              }}
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              defaultValue={su.sellingPrice}
                              placeholder="0.00"
                              className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white placeholder:text-neutral-500 font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] text-neutral-400 block mb-0.5">
                              Unit Barcode (Tap to Scan)
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                ref={(el) => {
                                  unitInputRefs.current[su.id] = {
                                    ...unitInputRefs.current[su.id],
                                    barcode: el,
                                  };
                                }}
                                type="text"
                                readOnly
                                inputMode="none"
                                defaultValue={su.barcode}
                                onClick={() => setUnitScannerTargetId(su.id)}
                                placeholder="Tap to scan"
                                className="flex-1 min-w-0 min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white placeholder:text-neutral-500 font-mono cursor-pointer"
                              />
                              <button
                                type="button"
                                onClick={() => setUnitScannerTargetId(su.id)}
                                className="min-h-[36px] px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                                title="Scan Unit Barcode"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-neutral-800/70">
                          <span className="text-neutral-400">
                            1 {su.unitName} = {factorNum} {baseUnit} (Cost{' '}
                            {formatUsd(costForUnit)})
                          </span>
                          <span
                            className={`font-bold ${
                              gp.grossProfitPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            GP {gp.grossProfitPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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

      <BarcodeScannerModal
        isOpen={barcodeScannerOpen}
        title="Scan Product Barcode"
        initialValue={barcodeRef.current?.value ?? initialValues.barcode}
        onDetected={(code) => {
          if (barcodeRef.current) {
            barcodeRef.current.value = code;
          }
          setBarcodeScannerOpen(false);
        }}
        onClose={() => setBarcodeScannerOpen(false)}
      />

      <BarcodeScannerModal
        isOpen={unitScannerTargetId !== null}
        title="Scan Selling Unit Barcode"
        initialValue={
          unitScannerTargetId
            ? unitInputRefs.current[unitScannerTargetId]?.barcode?.value ??
              sellingUnitsDraft.find((x) => x.id === unitScannerTargetId)?.barcode ??
              ''
            : ''
        }
        onDetected={(code) => {
          if (unitScannerTargetId) {
            const targetInput = unitInputRefs.current[unitScannerTargetId]?.barcode;
            if (targetInput) {
              targetInput.value = code;
            }
          }
          setUnitScannerTargetId(null);
        }}
        onClose={() => setUnitScannerTargetId(null)}
      />
    </div>
  );
};

export const ProductModal: React.FC<ProductModalProps> = (props) => {
  if (!props.isOpen) return null;
  const modalKey = props.editingProduct
    ? `edit-${props.editingProduct.id}`
    : `new-${props.initialBarcode || ''}`;
  return <ProductModalInner key={modalKey} {...props} />;
};
