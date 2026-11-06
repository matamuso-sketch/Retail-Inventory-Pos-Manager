import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { PurchaseOrder, POStatus } from '../../types';
import {
  ClipboardList,
  Plus,
  Search,
  CheckCircle2,
  X,
  FileCheck2,
  Truck,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface PurchaseOrdersViewProps {
  onOpenGrnForPo: (po: PurchaseOrder) => void;
}

export const PurchaseOrdersView: React.FC<PurchaseOrdersViewProps> = ({ onOpenGrnForPo }) => {
  const { purchaseOrders, createPurchaseOrder, updatePurchaseOrder, suppliers, products } = useRetail();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // New PO Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [poItems, setPoItems] = useState<{ productId: string; orderedQty: number }[]>([]);

  // View PO details modal
  const [viewingPo, setViewingPo] = useState<PurchaseOrder | null>(null);

  const filteredOrders = purchaseOrders.filter((po) => {
    const matchStatus = selectedStatus === 'ALL' || po.status === selectedStatus;
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      po.poNumber.toLowerCase().includes(q) ||
      po.supplierName.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const handleCreatePo = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === selectedSupplierId);
    if (!supplier || poItems.length === 0) return;

    const items = poItems.map((item) => {
      const prod = products.find((p) => p.id === item.productId);
      const unitCost = prod?.costPrice || 0;
      return {
        productId: item.productId,
        productName: prod?.name || 'Item',
        sku: prod?.sku || '',
        orderedQty: item.orderedQty,
        receivedQty: 0,
        unitCost,
        totalCost: +(item.orderedQty * unitCost).toFixed(2),
      };
    });

    const totalAmount = +items.reduce((sum, it) => sum + it.totalCost, 0).toFixed(2);

    createPurchaseOrder({
      supplierId: supplier.id,
      supplierName: supplier.name,
      items,
      totalAmount,
      status: 'ISSUED',
      orderDate: new Date().toISOString(),
      expectedDate: new Date(Date.now() + 3 * 86400000).toISOString(),
    });

    playSuccessChime();
    setIsModalOpen(false);
    setSelectedSupplierId('');
    setPoItems([]);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-amber-400" />
            <span>Supplier Purchase Orders</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Issue procurement orders to wholesalers and convert to Goods Received Vouchers (GRV).
          </p>
        </div>

        <button
          onClick={() => {
            setSelectedSupplierId(suppliers[0]?.id || '');
            setPoItems([{ productId: products[0]?.id || '', orderedQty: 20 }]);
            setIsModalOpen(true);
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Purchase Order</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 w-full sm:w-auto">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search PO # or supplier name..."
            className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-4 py-2 text-white placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2">
          {['ALL', 'ISSUED', 'FULFILLED', 'DRAFT'].map((st) => (
            <button
              key={st}
              onClick={() => setSelectedStatus(st)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                selectedStatus === st
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-850 text-neutral-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Order Date</th>
                <th className="px-4 py-3">Items Count</th>
                <th className="px-4 py-3">Total Value</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-neutral-500 font-sans">
                    No purchase orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-neutral-850/60 transition-colors">
                    <td className="px-4 py-3 font-bold text-white">{po.poNumber}</td>
                    <td className="px-4 py-3 font-sans text-neutral-200">{po.supplierName}</td>
                    <td className="px-4 py-3 text-neutral-400 text-[11px]">
                      {new Date(po.orderDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-neutral-300">
                      {po.items.reduce((s, it) => s + it.orderedQty, 0)} units
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-400 font-mono">
                      ${po.totalAmount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          po.status === 'FULFILLED'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : po.status === 'ISSUED'
                            ? 'bg-amber-950 text-amber-300 border border-amber-800'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {po.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => setViewingPo(po)}
                          className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                          title="View PO Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {po.status === 'ISSUED' && (
                          <button
                            onClick={() => onOpenGrnForPo(po)}
                            className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer transition-colors shadow-2xs"
                            title="Process delivery into Goods Received Voucher"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Process GRV</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE PO MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-lg w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Create Purchase Order</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePo} className="p-6 space-y-4 text-xs">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Select Supplier</label>
                <select
                  required
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.paymentTerms})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-neutral-300 font-semibold">Ordered Line Items</label>
                  <button
                    type="button"
                    onClick={() =>
                      setPoItems([...poItems, { productId: products[0]?.id || '', orderedQty: 10 }])
                    }
                    className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {poItems.map((item, idx) => (
                    <div key={idx} className="flex items-center space-x-2 bg-neutral-850 p-2 rounded-xl border border-neutral-800">
                      <select
                        value={item.productId}
                        onChange={(e) => {
                          const updated = [...poItems];
                          updated[idx].productId = e.target.value;
                          setPoItems(updated);
                        }}
                        className="flex-1 bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2 py-1.5 text-xs"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (${p.costPrice.toFixed(2)} cost)
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min="1"
                        value={item.orderedQty}
                        onChange={(e) => {
                          const updated = [...poItems];
                          updated[idx].orderedQty = parseInt(e.target.value, 10) || 1;
                          setPoItems(updated);
                        }}
                        className="w-20 bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2 py-1.5 font-mono text-center"
                      />

                      <button
                        type="button"
                        onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))}
                        className="text-neutral-500 hover:text-rose-400 p-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-800 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Issue Purchase Order</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW PO MODAL */}
      {viewingPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Purchase Order: {viewingPo.poNumber}</h3>
              <button
                onClick={() => setViewingPo(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs font-sans">
              <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-neutral-500 block">Supplier</span>
                  <span className="font-bold text-white">{viewingPo.supplierName}</span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Status</span>
                  <span className="font-bold text-emerald-400 font-mono">{viewingPo.status}</span>
                </div>
              </div>

              <div>
                <span className="text-neutral-400 font-semibold block mb-2">Order Line Items</span>
                <div className="space-y-1.5 border border-neutral-800 rounded-xl p-3 bg-neutral-950">
                  {viewingPo.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between font-mono text-[11px]">
                      <span className="truncate max-w-[180px] text-neutral-300 font-sans">
                        {it.orderedQty}x {it.productName}
                      </span>
                      <span className="text-white font-bold">${it.totalCost.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-neutral-800 flex justify-between font-bold text-sm text-emerald-400">
                    <span>Total Cost:</span>
                    <span>${viewingPo.totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  onClick={() => setViewingPo(null)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                {viewingPo.status === 'ISSUED' && (
                  <button
                    onClick={() => {
                      const po = viewingPo;
                      setViewingPo(null);
                      onOpenGrnForPo(po);
                    }}
                    className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Receive Stock (GRV)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
