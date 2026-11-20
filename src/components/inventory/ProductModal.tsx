import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Building2, Layers, Package, Plus, Save, Trash2, X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, ProductSellingUnit, UomUnitType } from '../../types/retail';
import {
  computeGrossProfitStats,
  computeUnitCost,
  formatStockUnitsAndPacks,
  formatUsd,
  isDecimalUom,
  round2,
  roundQtyForUom,
  UOM_OPTIONS,
} from '../../utils/packUtils';

interface ProductModalProps {
  isOpen: boolean;
  editingProduct?: Product | null;
  initialName?: string;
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
  conversionFactor: string;
  sellingPrice: string;
  barcode: string;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  editingProduct,
  initialName = '',
  defaultSupplierId = '',
  onClose,
  onSave,
}) => {
  const { suppliers, departments, addSupplier } = useRetail();

  const [activeTab, setActiveTab] = useState<ModalTab>('DETAILS');
  const [name, setName] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [subDepartmentId, setSubDepartmentId] = useState('');
  const [baseUnit, setBaseUnit] = useState<UomUnitType>('Units');
  const [sellingUnitsDraft, setSellingUnitsDraft] = useState<SellingUnitDraft[]>([]);
  const [packSize, setPackSize] = useState('1');
  const [packCost, setPackCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockUnits, setStockUnits] = useState('0');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);

  // Inline Quick Supplier Creation
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [qsName, setQsName] = useState('');
  const [qsPhone, setQsPhone] = useState('');
  const [qsAddress, setQsAddress] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('DETAILS');
    setFormError(null);
    setShowQuickSupplier(false);
    setQsName('');
    setQsPhone('');
    setQsAddress('');

    if (editingProduct) {
      setName(editingProduct.name);

      // Resolve supplier
      const hasValidSupplier =
        editingProduct.supplierId &&
        suppliers.some((s) => s.id === editingProduct.supplierId);
      setSupplierId(hasValidSupplier ? editingProduct.supplierId || '' : '');

      // Resolve Department + Sub-Department (supporting legacy products matched by name)
      const matchedDept =
        departments.find((d) => d.id === editingProduct.departmentId) ||
        departments.find(
          (d) =>
            d.name.trim().toLowerCase() ===
            (editingProduct.category || '').trim().toLowerCase()
        ) ||
        departments[0];
      setDepartmentId(matchedDept?.id || '');

      const matchedSub =
        matchedDept?.subDepartments.find((s) => s.id === editingProduct.subDepartmentId) ||
        matchedDept?.subDepartments.find(
          (s) =>
            s.name.trim().toLowerCase() ===
            (editingProduct.subCategory || '').trim().toLowerCase()
        );
      setSubDepartmentId(matchedSub?.id || '');

      setBaseUnit(editingProduct.baseUnit || 'Units');
      setSellingUnitsDraft(
        (editingProduct.sellingUnits || []).map((su) => ({
          id: su.id,
          unitName: su.unitName,
          conversionFactor: String(su.conversionFactor),
          sellingPrice: String(su.sellingPrice),
          barcode: su.barcode || '',
        }))
      );

      setPackSize(String(editingProduct.packSize || 1));
      setPackCost(String(editingProduct.packCost || 0));
      setSellingPrice(String(editingProduct.sellingPrice || 0));
      setStockUnits(String(editingProduct.stockUnits || 0));
      setSku(editingProduct.sku || '');
      setBarcode(editingProduct.barcode || '');
      setReorderLevel(String(editingProduct.reorderLevel ?? 5));
    } else {
      setName(initialName);
      const validDefaultSupp =
        defaultSupplierId && suppliers.some((s) => s.id === defaultSupplierId)
          ? defaultSupplierId
          : '';
      setSupplierId(validDefaultSupp);

      const defaultDept = departments[0];
      setDepartmentId(defaultDept?.id || '');
      setSubDepartmentId('');

      setBaseUnit('Units');
      setSellingUnitsDraft([]);
      setPackSize('12');
      setPackCost('');
      setSellingPrice('');
      setStockUnits('0');
      setSku('');
      setBarcode('');
      setReorderLevel('5');
    }
  }, [isOpen, editingProduct, initialName, defaultSupplierId, suppliers, departments]);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === departmentId) || departments[0] || null,
    [departments, departmentId]
  );

  const availableSubDepts = selectedDept?.subDepartments || [];

  const selectedSubDept = useMemo(
    () => availableSubDepts.find((s) => s.id === subDepartmentId) || null,
    [availableSubDepts, subDepartmentId]
  );

  if (!isOpen) return null;

  const baseAllowsDecimal = isDecimalUom(baseUnit);
  const numPackSize = Math.max(1, Math.floor(Number(packSize) || 1));
  const numPackCost = Math.max(0, Number(packCost) || 0);
  const unitCost = computeUnitCost(numPackCost, numPackSize);
  const numSellingPrice = Math.max(0, Number(sellingPrice) || 0);
  const { grossProfitDollar, grossProfitPct } = computeGrossProfitStats(
    unitCost,
    numSellingPrice
  );
  const numStockUnits = roundQtyForUom(Math.max(0, Number(stockUnits) || 0), baseUnit);

  const handleSaveQuickSupplier = () => {
    if (!qsName.trim()) {
      setFormError('Enter Supplier Name to create a supplier.');
      return;
    }
    const created = addSupplier({
      name: qsName.trim(),
      phone: qsPhone.trim(),
      address: qsAddress.trim(),
    });
    setSupplierId(created.id);
    setShowQuickSupplier(false);
    setQsName('');
    setQsPhone('');
    setQsAddress('');
    setFormError(null);
  };

  const handleAddSellingUnitRow = () => {
    const defaultFactor = numPackSize > 1 ? String(numPackSize) : '12';
    const defaultPrice =
      numSellingPrice > 0
        ? String(round2(numSellingPrice * (Number(defaultFactor) || 1)))
        : '';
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
    if (!name.trim()) {
      setActiveTab('DETAILS');
      setFormError('Enter a Product Name.');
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
      const factor = Number(row.conversionFactor);
      const price = Number(row.sellingPrice);
      if (!Number.isFinite(factor) || factor <= 0) {
        setActiveTab('UOM');
        setFormError(`Enter a valid conversion factor (> 0) for selling unit "${row.unitName}".`);
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        setActiveTab('UOM');
        setFormError(`Enter a valid selling price for "${row.unitName}".`);
        return;
      }
      cleanSellingUnits.push({
        id: row.id,
        unitName: row.unitName,
        conversionFactor: Math.round(factor * 1000) / 1000,
        sellingPrice: round2(price),
        barcode: row.barcode.trim(),
      });
    }

    const parsedReorder = reorderLevel.trim() === '' ? 5 : Number(reorderLevel);
    onSave({
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      category: selectedDept.name,
      departmentId: selectedDept.id,
      subCategory: selectedSubDept ? selectedSubDept.name : '',
      subDepartmentId: selectedSubDept ? selectedSubDept.id : '',
      supplierId: chosenSupplier.id,
      baseUnit,
      sellingUnits: cleanSellingUnits,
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

          {activeTab === 'DETAILS' && (
            <>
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
                      type="text"
                      value={qsName}
                      onChange={(e) => setQsName(e.target.value)}
                      placeholder="Supplier Name * (e.g. National Foods)"
                      className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white focus:border-emerald-500 focus:outline-hidden"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="tel"
                        value={qsPhone}
                        onChange={(e) => setQsPhone(e.target.value)}
                        placeholder="Phone (0772...)"
                        className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={qsAddress}
                        onChange={(e) => setQsAddress(e.target.value)}
                        placeholder="Address (Optional)"
                        className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white focus:border-emerald-500 focus:outline-hidden"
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
                    Sub-Department
                  </label>
                  <select
                    value={subDepartmentId}
                    onChange={(e) => setSubDepartmentId(e.target.value)}
                    disabled={availableSubDepts.length === 0}
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white focus:border-emerald-500 focus:outline-hidden disabled:opacity-50"
                  >
                    <option value="">
                      {availableSubDepts.length === 0
                        ? 'No Sub-Departments'
                        : '-- Select Sub-Dept --'}
                    </option>
                    {availableSubDepts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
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
                    Selling Price / {baseUnit} (USD)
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

              {/* Quantity (Base Unit) & Pack Size (Unit Size) side by side */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Stock Quantity ({baseUnit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={baseAllowsDecimal ? '0.01' : '1'}
                    value={stockUnits}
                    onChange={(e) => setStockUnits(e.target.value)}
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Pack Size ({baseUnit}/Pack)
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

              {/* Auto-calculated Unit Cost, Stock Pack Summary & Live Gross Profit % */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-neutral-400">Cost / {baseUnit}: </span>
                    <span className="font-mono font-bold text-emerald-400">
                      {formatUsd(unitCost)}
                    </span>
                  </div>
                  <div className="text-neutral-300 font-mono truncate">
                    {formatStockUnitsAndPacks(numStockUnits, numPackSize, baseUnit)}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-800/80">
                  <div>
                    <span className="text-neutral-400">Gross Profit $: </span>
                    <span
                      className={`font-mono font-bold ${
                        grossProfitDollar > 0
                          ? 'text-emerald-400'
                          : grossProfitDollar < 0
                          ? 'text-rose-400'
                          : 'text-neutral-300'
                      }`}
                    >
                      {formatUsd(grossProfitDollar)}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-400">Gross Profit %: </span>
                    <span
                      className={`font-mono font-extrabold ${
                        grossProfitPct > 0
                          ? 'text-emerald-400'
                          : grossProfitPct < 0
                          ? 'text-rose-400'
                          : 'text-neutral-300'
                      }`}
                    >
                      {grossProfitPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-1.5 text-white font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    SKU (Optional)
                  </label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Auto"
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-1.5 text-white font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Barcode
                  </label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Scan"
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-1.5 text-white font-mono text-[12px] focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'UOM' && (
            <div className="space-y-3 text-[12px]">
              {/* Base Unit Selection */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
                <div>
                  <label className="text-[12px] text-white font-bold block mb-1">
                    Base Unit (Stock Tracking Unit)
                  </label>
                  <select
                    value={baseUnit}
                    onChange={(e) => setBaseUnit(e.target.value as UomUnitType)}
                    className="w-full min-h-[40px] bg-neutral-900 border border-neutral-700 rounded-xl px-3 text-white font-semibold focus:border-emerald-500 focus:outline-hidden"
                  >
                    {UOM_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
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
                    <div className="text-[13px] font-bold text-white">
                      Additional Selling Units
                    </div>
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
                      {formatUsd(numSellingPrice)}
                    </span>
                    ).
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sellingUnitsDraft.map((su, idx) => {
                      const factorNum = Math.max(0, Number(su.conversionFactor) || 0);
                      const priceNum = Math.max(0, Number(su.sellingPrice) || 0);
                      const costForUnit = round2(unitCost * factorNum);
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
                              onClick={() =>
                                setSellingUnitsDraft((prev) => prev.filter((x) => x.id !== su.id))
                              }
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
                                value={su.unitName}
                                onChange={(e) =>
                                  setSellingUnitsDraft((prev) =>
                                    prev.map((x) =>
                                      x.id === su.id
                                        ? { ...x, unitName: e.target.value as UomUnitType }
                                        : x
                                    )
                                  )
                                }
                                className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                              >
                                {UOM_OPTIONS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="text-[11px] text-neutral-400 block mb-0.5">
                                {baseUnit} per {su.unitName}
                              </label>
                              <input
                                type="number"
                                step="0.001"
                                min="0.001"
                                required
                                value={su.conversionFactor}
                                onChange={(e) =>
                                  setSellingUnitsDraft((prev) =>
                                    prev.map((x) =>
                                      x.id === su.id ? { ...x, conversionFactor: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="e.g. 12"
                                className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white font-mono"
                              />
                            </div>

                            <div>
                              <label className="text-[11px] text-neutral-400 block mb-0.5">
                                Selling Price (USD)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={su.sellingPrice}
                                onChange={(e) =>
                                  setSellingUnitsDraft((prev) =>
                                    prev.map((x) =>
                                      x.id === su.id ? { ...x, sellingPrice: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="0.00"
                                className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white font-mono"
                              />
                            </div>

                            <div>
                              <label className="text-[11px] text-neutral-400 block mb-0.5">
                                Unit Barcode (Opt)
                              </label>
                              <input
                                type="text"
                                value={su.barcode}
                                onChange={(e) =>
                                  setSellingUnitsDraft((prev) =>
                                    prev.map((x) =>
                                      x.id === su.id ? { ...x, barcode: e.target.value } : x
                                    )
                                  )
                                }
                                placeholder="Scan carton code"
                                className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white font-mono"
                              />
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
          )}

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
