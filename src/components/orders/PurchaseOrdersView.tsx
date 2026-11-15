import React, { useState } from 'react';
import { CheckCircle2, Plus, Trash2, Truck } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Product, PurchaseOrderLine } from '../../types/retail';
import { computeUnitCost, formatUsd, round2 } from '../../utils/packUtils';
import { ProductModal } from '../inventory/ProductModal';

export const PurchaseOrdersView: React.FC = () => {
  const {
    products,
    suppliers,
    purchaseOrders,
    addProduct,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qtyPacks, setQtyPacks] = useState('1');
  const [packCostInput, setPackCostInput] = useState('');
  const [lines, setLines] = useState<PurchaseOrderLine[]>([]);
  const [isNewProdOpen, setIsNewProdOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [limitUpgradePrompt, setLimitUpgradePrompt] = useState<string | null>(null);

  const handleOpenNewProduct = () => {
    const limit = checkProductLimit();
    if (!limit.allowed) {
      setLimitUpgradePrompt(limit.upgradeMessage || 'Product limit reached.');
      return;
    }
    setLimitUpgradePrompt(null);
    setIsNewProdOpen(true);
  };

  const addProductLine = (prod: Product, packs: number, customPackCost?: number) => {
    const safePacks = Math.max(1, Math.floor(packs || 1));
    const packCost = round2(
      customPackCost !== undefined && customPackCost >= 0 ? customPackCost : prod.packCost
    );
    const unitCost = computeUnitCost(packCost, prod.packSize);
    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        packSize: prod.packSize,
        qtyPacks: safePacks,
        qtyUnits: safePacks * prod.packSize,
        packCost,
        unitCost,
        receivedUnits: 0,
      },
    ]);
  };

  const handleAddSelected = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const customCost = packCostInput ? Number(packCostInput) : undefined;
    addProductLine(prod, Number(qtyPacks) || 1, customCost);
    setSelectedProdId('');
    setQtyPacks('1');
    setPackCostInput('');
  };

  const handleSubmitPo = (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      setBanner('Add at least one product to the Purchase Order.');
      return;
    }
    const supp = suppliers.find((s) => s.id === supplierId);
    const po = createPurchaseOrder({
      supplierId: supp?.id || '',
      supplierName: supp?.name || 'General Supplier',
      items: lines,
      notes,
    });
    setLines([]);
    setNotes('');
    setSupplierId('');
    setBanner(`Created ${po.poNumber} (${formatUsd(po.totalCostUsd)}).`);
  };

  const draftTotal = round2(lines.reduce((s, l) => s + l.qtyPacks * l.packCost, 0));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Purchase Orders</h1>
          <p className="text-[12px] text-neutral-400">
            Order in packs from suppliers or create missing products on the spot
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNewProduct}
          className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Product</span>
        </button>
      </div>

      {limitUpgradePrompt && (
        <div className="bg-amber-950/60 border border-amber-700 text-amber-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center gap-2">
          <span>{limitUpgradePrompt}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openPaywall}
              className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
            >
              Upgrade
            </button>
            <button
              type="button"
              onClick={() => setLimitUpgradePrompt(null)}
              className="font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {banner && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-bold cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* New Purchase Order Builder */}
      <form
        onSubmit={handleSubmitPo}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Supplier
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="">General / Direct Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Order Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery date or ref..."
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
          </div>
        </div>

        {/* Add Product Line */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-neutral-300">Add Product to Order</span>
            <button
              type="button"
              onClick={handleOpenNewProduct}
              className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              + New Product
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={selectedProdId}
              onChange={(e) => {
                const pid = e.target.value;
                setSelectedProdId(pid);
                const found = products.find((p) => p.id === pid);
                if (found) setPackCostInput(String(found.packCost));
              }}
              className="sm:col-span-6 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white"
            >
              <option value="">Select existing product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.packSize}u/pack · {formatUsd(p.packCost)})
                </option>
              ))}
            </select>

            <input
              type="number"
              min="1"
              value={qtyPacks}
              onChange={(e) => setQtyPacks(e.target.value)}
              placeholder="Packs"
              className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
            />

            <input
              type="number"
              step="0.01"
              min="0"
              value={packCostInput}
              onChange={(e) => setPackCostInput(e.target.value)}
              placeholder="Pack $"
              className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
            />

            <button
              type="button"
              onClick={handleAddSelected}
              className="sm:col-span-2 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold cursor-pointer"
            >
              Add Line
            </button>
          </div>
        </div>

        {/* Order Lines */}
        {lines.length > 0 && (
          <div className="space-y-1.5">
            {lines.map((l, idx) => (
              <div
                key={`${l.productId}-${idx}`}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{l.productName}</div>
                  <div className="text-neutral-400 font-mono">
                    {l.qtyPacks} packs ({l.qtyUnits} units) @ {formatUsd(l.packCost)}/pack
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-emerald-400">
                    {formatUsd(l.qtyPacks * l.packCost)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-neutral-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="text-[13px]">
            <span className="text-neutral-400">Order Total: </span>
            <span className="font-mono font-extrabold text-emerald-400">
              {formatUsd(draftTotal)}
            </span>
          </div>
          <button
            type="submit"
            className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Create PO</span>
          </button>
        </div>
      </form>

      {/* Existing POs */}
      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">Order History ({purchaseOrders.length})</h2>
        {purchaseOrders.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            <Truck className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            No purchase orders created yet.
          </div>
        ) : (
          purchaseOrders.map((po) => (
            <div
              key={po.id}
              className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{po.poNumber}</span>
                  <span className="text-neutral-300 font-semibold">{po.supplierName}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                      po.status === 'RECEIVED'
                        ? 'bg-emerald-950 text-emerald-400'
                        : 'bg-amber-950 text-amber-400'
                    }`}
                  >
                    {po.status}
                  </span>
                </div>
                <div className="text-neutral-400 mt-0.5">
                  {po.items.length} lines · {new Date(po.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-white text-[14px]">
                  {formatUsd(po.totalCostUsd)}
                </span>
                {po.status !== 'RECEIVED' && (
                  <button
                    type="button"
                    onClick={() => updatePurchaseOrderStatus(po.id, 'RECEIVED')}
                    className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[11px] font-semibold text-neutral-200 cursor-pointer"
                  >
                    Mark Received
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <ProductModal
        isOpen={isNewProdOpen}
        onClose={() => setIsNewProdOpen(false)}
        onSave={(data) => {
          const created = addProduct(data);
          addProductLine(created, 1, created.packCost);
          setBanner(`Created "${created.name}" and added 1 pack to current order.`);
        }}
      />
    </div>
  );
};
