import React, { useState, useEffect } from 'react';
import { useRetail } from '../../context/RetailContext';
import {
  GoodsReceivedNote,
  GRNItem,
  PurchaseOrder,
  GRNPaymentMethod,
  GRNPaymentStatus,
} from '../../types';
import {
  FileCheck2,
  Plus,
  Search,
  CheckCircle2,
  DollarSign,
  Banknote,
  ArrowRight,
  Eye,
  Wallet,
  X,
  CreditCard,
  Building,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface GrnManagerProps {
  initialPoForGrn?: PurchaseOrder | null;
  onClearInitialPo?: () => void;
  onNavigateToReports?: () => void;
}

export const GrnManager: React.FC<GrnManagerProps> = ({
  initialPoForGrn,
  onClearInitialPo,
  onNavigateToReports,
}) => {
  const { grns, createGRN, approveGRN, updateGrnPayment, suppliers, products, purchaseOrders } = useRetail();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // New GRV Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedPoId, setSelectedPoId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [receivedBy, setReceivedBy] = useState('Alex Rivera');
  const [grnItems, setGrnItems] = useState<
    { productId: string; receivedQty: number; unitCost: number; updatePrice: boolean; newSellingPrice: number }[]
  >([]);

  // Payment & Cash Movement fields
  const [paymentMethod, setPaymentMethod] = useState<GRNPaymentMethod>('CASH');
  const [affectCashFlow, setAffectCashFlow] = useState(true);
  const [cashDisbursed, setCashDisbursed] = useState('');
  const [paymentReference, setPaymentReference] = useState('');

  // Quick Settle Modal for existing GRV
  const [settlingGrn, setSettlingGrn] = useState<GoodsReceivedNote | null>(null);
  const [settleMethod, setSettleMethod] = useState<GRNPaymentMethod>('CASH');
  const [settleAffectCash, setSettleAffectCash] = useState(true);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleRef, setSettleRef] = useState('');

  // View details modal
  const [viewingGrn, setViewingGrn] = useState<GoodsReceivedNote | null>(null);

  // If initial PO passed from Purchase Orders view
  useEffect(() => {
    if (initialPoForGrn) {
      setSelectedSupplierId(initialPoForGrn.supplierId);
      setSelectedPoId(initialPoForGrn.id);
      setInvoiceNumber(`INV-${Date.now().toString().slice(-4)}`);
      setGrnItems(
        initialPoForGrn.items.map((it) => {
          const prod = products.find((p) => p.id === it.productId);
          return {
            productId: it.productId,
            receivedQty: it.orderedQty,
            unitCost: it.unitCost,
            updatePrice: false,
            newSellingPrice: prod?.sellingPrice || it.unitCost * 1.5,
          };
        })
      );
      setCashDisbursed(String(initialPoForGrn.totalAmount));
      setIsModalOpen(true);
    }
  }, [initialPoForGrn, products]);

  const totalCalculatedValue = grnItems.reduce(
    (sum, it) => sum + it.receivedQty * it.unitCost,
    0
  );

  const handleOpenCreateModal = () => {
    setSelectedSupplierId(suppliers[0]?.id || '');
    setSelectedPoId('');
    setInvoiceNumber(`INV-${Date.now().toString().slice(-4)}`);
    setGrnItems([{ productId: products[0]?.id || '', receivedQty: 10, unitCost: products[0]?.costPrice || 5, updatePrice: false, newSellingPrice: products[0]?.sellingPrice || 10 }]);
    setPaymentMethod('CASH');
    setAffectCashFlow(true);
    setCashDisbursed(String(products[0]?.costPrice ? products[0].costPrice * 10 : 50));
    setPaymentReference('CSH-VOUCHER-01');
    setIsModalOpen(true);
  };

  const handleCreateGrn = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === selectedSupplierId);
    if (!supplier || grnItems.length === 0) return;

    const items: GRNItem[] = grnItems.map((gi) => {
      const prod = products.find((p) => p.id === gi.productId);
      return {
        productId: gi.productId,
        productName: prod?.name || 'Stock Item',
        sku: prod?.sku || '',
        receivedQty: gi.receivedQty,
        acceptedQty: gi.receivedQty,
        rejectedQty: 0,
        unitCost: gi.unitCost,
        totalCost: +(gi.receivedQty * gi.unitCost).toFixed(2),
        updateProductPrice: gi.updatePrice,
        newSellingPrice: gi.newSellingPrice,
      };
    });

    const totalAcceptedValue = +items.reduce((sum, it) => sum + it.totalCost, 0).toFixed(2);
    const disbursed = affectCashFlow ? (parseFloat(cashDisbursed) || totalAcceptedValue) : 0;

    const trimmedRef = paymentReference.trim();
    const matchedPo = selectedPoId ? purchaseOrders.find((p) => p.id === selectedPoId) : undefined;

    createGRN({
      supplierId: supplier.id,
      supplierName: supplier.name,
      supplierInvoiceNumber: invoiceNumber.trim() || `INV-${Date.now().toString().slice(-4)}`,
      receivedDate: new Date().toISOString(),
      receivedBy,
      ...(selectedPoId ? { poId: selectedPoId } : {}),
      ...(matchedPo?.poNumber ? { poNumber: matchedPo.poNumber } : {}),
      items,
      totalAcceptedValue,
      status: 'APPROVED',
      paymentMethod,
      paymentStatus: affectCashFlow && paymentMethod !== 'CREDIT_TERMS' ? 'PAID' : 'UNPAID',
      ...(affectCashFlow ? { paymentDate: new Date().toISOString() } : {}),
      ...(trimmedRef ? { paymentReference: trimmedRef } : {}),
      affectCashFlow,
      cashDisbursed: disbursed,
    });

    playSuccessChime();
    setIsModalOpen(false);
    if (onClearInitialPo) onClearInitialPo();
  };

  const handleSaveSettlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingGrn) return;

    const amount = parseFloat(settleAmount) || settlingGrn.totalAcceptedValue;
    const trimmedSettleRef = settleRef.trim();

    updateGrnPayment(settlingGrn.id, {
      paymentMethod: settleMethod,
      paymentStatus: settleAffectCash && settleMethod !== 'CREDIT_TERMS' ? 'PAID' : 'UNPAID',
      affectCashFlow: settleAffectCash,
      cashDisbursed: amount,
      ...(trimmedSettleRef ? { paymentReference: trimmedSettleRef } : {}),
    });

    playSuccessChime();
    setSettlingGrn(null);
  };

  const filteredGrns = grns.filter((g) => {
    const matchStatus = selectedStatus === 'ALL' || g.status === selectedStatus;
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      g.grnNumber.toLowerCase().includes(q) ||
      g.supplierName.toLowerCase().includes(q) ||
      g.supplierInvoiceNumber.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-violet-400" />
              <span>Goods Received Vouchers (GRV / GRN)</span>
            </h2>
            <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded font-mono font-medium">
              Cash Movement Enabled
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Accept supplier stock shipments, update catalog valuation, and immediately record cash disbursements affecting cashflow balance.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Process New GRV</span>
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
            placeholder="Search by GRV #, invoice, or supplier..."
            className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-4 py-2 text-white placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-2">
          {['ALL', 'APPROVED', 'PENDING_INSPECTION'].map((st) => (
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

      {/* GRV Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-4 py-3">GRV Number</th>
                <th className="px-4 py-3">Supplier &amp; Inv #</th>
                <th className="px-4 py-3">Date Received</th>
                <th className="px-4 py-3">Consignment Value</th>
                <th className="px-4 py-3">Cashflow Movement</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80 font-mono">
              {filteredGrns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-neutral-500 font-sans">
                    No Goods Received Vouchers found.
                  </td>
                </tr>
              ) : (
                filteredGrns.map((grn) => {
                  const isCash = grn.affectCashFlow && (grn.cashDisbursed || 0) > 0;

                  return (
                    <tr key={grn.id} className="hover:bg-neutral-850/60 transition-colors">
                      <td className="px-4 py-3 font-bold text-white">
                        <div>{grn.grnNumber}</div>
                        {grn.poNumber && <div className="text-[10px] text-neutral-500 font-sans">{grn.poNumber}</div>}
                      </td>
                      <td className="px-4 py-3 font-sans text-neutral-200">
                        <div className="font-semibold">{grn.supplierName}</div>
                        <div className="text-[10px] text-neutral-400">Inv: {grn.supplierInvoiceNumber}</div>
                      </td>
                      <td className="px-4 py-3 text-neutral-400 text-[11px]">
                        {new Date(grn.receivedDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 font-bold text-white font-mono">
                        ${grn.totalAcceptedValue.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        {isCash ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                              <Banknote className="w-3 h-3 text-emerald-400" />
                              <span>Outflow: -${(grn.cashDisbursed || grn.totalAcceptedValue).toFixed(2)}</span>
                            </span>
                            <div className="text-[10px] text-neutral-400 font-mono">
                              via {grn.paymentMethod} ({grn.paymentStatus})
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-800 text-neutral-400 border border-neutral-700">
                              <span>No Cash Disbursed</span>
                            </span>
                            <div className="text-[10px] text-neutral-500 font-mono">
                              Credit Terms (Unpaid)
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-950 text-emerald-300 border border-emerald-800">
                          {grn.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-sans">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => setViewingGrn(grn)}
                            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                            title="View GRV Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => {
                              setSettlingGrn(grn);
                              setSettleMethod(grn.paymentMethod || 'CASH');
                              setSettleAffectCash(grn.affectCashFlow ?? true);
                              setSettleAmount(String(grn.cashDisbursed || grn.totalAcceptedValue));
                              setSettleRef(grn.paymentReference || '');
                            }}
                            className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                            title="Adjust Cash Movement & Settlement"
                          >
                            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Move Cash</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE NEW GRV MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-2xl w-full text-neutral-100 overflow-hidden my-6">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FileCheck2 className="w-5 h-5 text-violet-400" />
                <h3 className="text-sm font-bold text-white">Process Goods Received Voucher (GRV)</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGrn} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Supplier</label>
                  <select
                    required
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Supplier Invoice #</label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="INV-99482"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-neutral-300 font-semibold">Delivered Items</label>
                  <button
                    type="button"
                    onClick={() =>
                      setGrnItems([
                        ...grnItems,
                        {
                          productId: products[0]?.id || '',
                          receivedQty: 10,
                          unitCost: products[0]?.costPrice || 5,
                          updatePrice: false,
                          newSellingPrice: products[0]?.sellingPrice || 10,
                        },
                      ])
                    }
                    className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {grnItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row items-start sm:items-center gap-2 bg-neutral-850 p-2.5 rounded-xl border border-neutral-800"
                    >
                      <select
                        value={item.productId}
                        onChange={(e) => {
                          const updated = [...grnItems];
                          const prod = products.find((p) => p.id === e.target.value);
                          updated[idx].productId = e.target.value;
                          if (prod) {
                            updated[idx].unitCost = prod.costPrice;
                            updated[idx].newSellingPrice = prod.sellingPrice;
                          }
                          setGrnItems(updated);
                        }}
                        className="flex-1 bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2.5 py-1.5 text-xs w-full sm:w-auto"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center space-x-2 w-full sm:w-auto">
                        <div className="w-24">
                          <input
                            type="number"
                            min="1"
                            value={item.receivedQty}
                            onChange={(e) => {
                              const updated = [...grnItems];
                              updated[idx].receivedQty = parseInt(e.target.value, 10) || 1;
                              setGrnItems(updated);
                            }}
                            className="w-full bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2 py-1.5 font-mono text-center"
                            placeholder="Qty"
                          />
                        </div>

                        <div className="w-24">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.unitCost}
                            onChange={(e) => {
                              const updated = [...grnItems];
                              updated[idx].unitCost = parseFloat(e.target.value) || 0;
                              setGrnItems(updated);
                            }}
                            className="w-full bg-neutral-900 border border-neutral-700 text-white rounded-lg px-2 py-1.5 font-mono text-center"
                            placeholder="Unit Cost"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => setGrnItems(grnItems.filter((_, i) => i !== idx))}
                          className="text-neutral-500 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* CRITICAL CASHFLOW MOVEMENT & SETTLEMENT SECTION */}
              <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Wallet className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Cashflow Movement &amp; Payment Settlement
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-emerald-400">
                    Consignment Total: ${totalCalculatedValue.toFixed(2)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => {
                        const m = e.target.value as GRNPaymentMethod;
                        setPaymentMethod(m);
                        if (m === 'CREDIT_TERMS') setAffectCashFlow(false);
                        else setAffectCashFlow(true);
                      }}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white text-xs"
                    >
                      <option value="CASH">Cash Drawer (Physical Cash)</option>
                      <option value="BANK_TRANSFER">Bank Wire / ACH</option>
                      <option value="CARD">Debit / Corporate Card</option>
                      <option value="CREDIT_TERMS">Credit Terms (30-day Account)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Cash Disbursed Amount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!affectCashFlow}
                      value={cashDisbursed}
                      onChange={(e) => setCashDisbursed(e.target.value)}
                      placeholder={totalCalculatedValue.toFixed(2)}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden disabled:opacity-40"
                    />
                  </div>
                </div>

                {/* Checkbox to affect cashflow balance */}
                <div className="flex items-center space-x-2 pt-1">
                  <input
                    type="checkbox"
                    id="chk-affect-cashflow"
                    checked={affectCashFlow}
                    onChange={(e) => setAffectCashFlow(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                  />
                  <label htmlFor="chk-affect-cashflow" className="text-neutral-200 font-semibold cursor-pointer">
                    Affect Cashflow Balance Immediately
                  </label>
                </div>

                {affectCashFlow ? (
                  <div className="bg-emerald-950/60 border border-emerald-800 p-2.5 rounded-lg text-[11px] text-emerald-200">
                    ⚡ Processing this GRV will record a cash outflow movement of{' '}
                    <strong>${(parseFloat(cashDisbursed) || totalCalculatedValue).toFixed(2)}</strong> on the
                    Cash Flow statement, reducing the store's net cash balance.
                  </div>
                ) : (
                  <div className="bg-neutral-900 p-2.5 rounded-lg text-[11px] text-neutral-400">
                    This GRV will be booked as an accounts payable balance without immediate cash drawer movement.
                  </div>
                )}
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
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Receive Stock &amp; Execute Cash Movement</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK CASH SETTLEMENT MODAL */}
      {settlingGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Wallet className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Cashflow Movement: {settlingGrn.grnNumber}
                </h3>
              </div>
              <button
                onClick={() => setSettlingGrn(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettlePayment} className="p-6 space-y-4 text-xs font-sans">
              <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 grid grid-cols-2 gap-2 font-mono">
                <div>
                  <span className="text-neutral-500 block font-sans">Supplier</span>
                  <span className="font-bold text-white font-sans">{settlingGrn.supplierName}</span>
                </div>
                <div>
                  <span className="text-neutral-500 block font-sans">Consignment Value</span>
                  <span className="font-bold text-emerald-400">
                    ${settlingGrn.totalAcceptedValue.toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Disbursement Method</label>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value as GRNPaymentMethod)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="CASH">Cash Drawer</option>
                  <option value="BANK_TRANSFER">Bank Wire / Transfer</option>
                  <option value="CARD">Card</option>
                  <option value="CREDIT_TERMS">Credit Terms (No Cash Movement)</option>
                </select>
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Amount Disbursed ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="chk-settle-cash"
                  checked={settleAffectCash}
                  onChange={(e) => setSettleAffectCash(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
                <label htmlFor="chk-settle-cash" className="text-neutral-200 font-semibold cursor-pointer">
                  Deduct from Cashflow Balance
                </label>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setSettlingGrn(null)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Save Cash Movement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW GRV MODAL */}
      {viewingGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden font-sans text-xs">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Voucher: {viewingGrn.grnNumber}</h3>
              <button
                onClick={() => setViewingGrn(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-neutral-500 block">Supplier</span>
                  <span className="font-bold text-white">{viewingGrn.supplierName}</span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Invoice #</span>
                  <span className="font-mono text-neutral-200">{viewingGrn.supplierInvoiceNumber}</span>
                </div>
              </div>

              <div>
                <span className="text-neutral-400 font-semibold block mb-2">Delivered Items</span>
                <div className="space-y-1.5 border border-neutral-800 rounded-xl p-3 bg-neutral-950">
                  {viewingGrn.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between font-mono text-[11px]">
                      <span className="truncate max-w-[180px] text-neutral-300 font-sans">
                        {it.acceptedQty}x {it.productName}
                      </span>
                      <span className="text-white font-bold">${it.totalCost.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-neutral-800 flex justify-between font-bold text-sm text-emerald-400 font-mono">
                    <span>Consignment Value:</span>
                    <span>${viewingGrn.totalAcceptedValue.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setViewingGrn(null)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
