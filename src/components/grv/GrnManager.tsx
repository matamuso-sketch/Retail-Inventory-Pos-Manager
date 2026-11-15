import React, { useState } from 'react';
import { PackageCheck, Plus, Trash2 } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { GrnLine, Product } from '../../types/retail';
import { computeUnitCost, formatUsd, round2 } from '../../utils/packUtils';
import { ProductModal } from '../inventory/ProductModal';

export const GrnManager: React.FC = () => {
  const {
    products,
    suppliers,
    purchaseOrders,
    grns,
    addProduct,
    createGrn,
    checkProductLimit,
    openPaywall,
  } = useRetail();

  const [selectedPoId, setSelectedPoId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [paymentType, setPaymentType] = useState<'CASH' | 'CREDIT' | 'PARTIAL'>('CASH');
  const [paidInput, setPaidInput] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qtyPacks, setQtyPacks] = useState('1');
  const [packCostInput, setPackCostInput] = useState('');
  const [lines, setLines] = useState<GrnLine[]>([]);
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

  const openPos = purchaseOrders.filter((p) => p.status !== 'RECEIVED');

  const handleLoadPo = (poId: string) => {
    setSelectedPoId(poId);
    const po = purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    setSupplierId(po.supplierId || '');
    setLines(
      po.items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        packSize: it.packSize,
        qtyPacks: it.qtyPacks,
        qtyUnits: it.qtyUnits,
        packCost: it.packCost,
        unitCost: it.unitCost,
        lineTotalUsd: round2(it.qtyPacks * it.packCost),
      }))
    );
  };

  const appendProductLine = (prod: Product, packs: number, customPackCost?: number) => {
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
        lineTotalUsd: round2(safePacks * packCost),
      },
    ]);
  };

  const handleAddLine = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    appendProductLine(
      prod,
      Number(qtyPacks) || 1,
      packCostInput ? Number(packCostInput) : undefined
    );
    setSelectedProdId('');
    setQtyPacks('1');
    setPackCostInput('');
  };

  const totalCostUsd = round2(lines.reduce((s, l) => s + l.lineTotalUsd, 0));

  const handleSubmitGrv = (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      setBanner('Add at least one received product line.');
      return;
    }
    const supp = suppliers.find((s) => s.id === supplierId);
    const grn = createGrn({
      poId: selectedPoId,
      supplierId: supp?.id || '',
      supplierName: supp?.name || 'Direct Supplier',
      paymentType,
      paymentReference: paymentReference || '',
      paidUsd:
        paymentType === 'CASH'
          ? totalCostUsd
          : paymentType === 'CREDIT'
          ? 0
          : Number(paidInput) || 0,
      items: lines,
    });
    const totalUnitsAdded = lines.reduce((s, l) => s + l.qtyUnits, 0);
    setLines([]);
    setSelectedPoId('');
    setPaidInput('');
    setPaymentReference('');
    setBanner(
      `Posted ${grn.grnNumber}. Added ${totalUnitsAdded} units to stock.`
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Receive Stock (GRV)</h1>
          <p className="text-[12px] text-neutral-400">
            Receive supplier deliveries in packs and update stock in units
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNewProduct}
          className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Product</span>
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

      <form
        onSubmit={handleSubmitGrv}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Load From Purchase Order (Optional)
            </label>
            <select
              value={selectedPoId}
              onChange={(e) => handleLoadPo(e.target.value)}
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="">Direct Delivery (No PO)</option>
              {openPos.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.poNumber} · {po.supplierName} ({formatUsd(po.totalCostUsd)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Supplier
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="">Direct / Cash Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Add Received Item */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-neutral-300">Received Items</span>
            <button
              type="button"
              onClick={handleOpenNewProduct}
              className="text-[12px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              + Create New Product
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
              <option value="">Select product received...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.packSize}u/pack)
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
              placeholder="Pack Cost"
              className="sm:col-span-2 min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-[12px] text-white font-mono"
            />

            <button
              type="button"
              onClick={handleAddLine}
              className="sm:col-span-2 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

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
                    {l.qtyPacks} packs (+{l.qtyUnits} units) @ {formatUsd(l.packCost)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-emerald-400">
                    {formatUsd(l.lineTotalUsd)}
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

        {/* Payment Terms */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
          <div>
            <label className="text-neutral-300 font-semibold block mb-1">Payment</label>
            <select
              value={paymentType}
              onChange={(e) =>
                setPaymentType(e.target.value as 'CASH' | 'CREDIT' | 'PARTIAL')
              }
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            >
              <option value="CASH">Paid Full (Cash/Bank)</option>
              <option value="CREDIT">On Supplier Credit</option>
              <option value="PARTIAL">Partial Payment</option>
            </select>
          </div>

          {paymentType === 'PARTIAL' && (
            <div>
              <label className="text-neutral-300 font-semibold block mb-1">
                Paid Now (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
          )}

          <div>
            <label className="text-neutral-300 font-semibold block mb-1">
              Invoice / Ref #
            </label>
            <input
              type="text"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="Optional reference"
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="text-[13px]">
            <span className="text-neutral-400">GRV Total: </span>
            <span className="font-mono font-extrabold text-emerald-400">
              {formatUsd(totalCostUsd)}
            </span>
          </div>
          <button
            type="submit"
            className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Post GRV &amp; Add Stock</span>
          </button>
        </div>
      </form>

      {/* GRV History */}
      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">Received Vouchers ({grns.length})</h2>
        {grns.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            No GRVs posted yet.
          </div>
        ) : (
          grns.map((g) => (
            <div
              key={g.id}
              className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2 text-[12px]"
            >
              <div>
                <div className="font-mono font-bold text-white">
                  {g.grnNumber} · {g.supplierName}
                </div>
                <div className="text-neutral-400">
                  {g.items.length} products · {g.paymentType} · Received by {g.receivedBy}
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="font-bold text-white">{formatUsd(g.totalCostUsd)}</div>
                {g.creditBalanceUsd > 0 && (
                  <div className="text-amber-400 text-[11px]">
                    Owed: {formatUsd(g.creditBalanceUsd)}
                  </div>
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
          appendProductLine(created, 1, created.packCost);
          setBanner(`Created "${created.name}" and added 1 pack to current GRV.`);
        }}
      />
    </div>
  );
};
