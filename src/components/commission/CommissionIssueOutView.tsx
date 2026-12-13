import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CommissionDispatch,
  CommissionSeller,
  Product,
  ProductSellingUnit,
  UomUnitType,
} from '../../types/retail';
import {
  buildCommissionDispatchWhatsAppText,
  buildWhatsAppShareUrl,
  formatSellerBalanceStatus,
  generateNextDispatchNumber,
} from '../../utils/commissionUtils';
import {
  formatUsd,
  getProductSellingUnits,
  isDecimalUom,
  normalizeUomDisplay,
  round2,
  roundQtyForUom,
} from '../../utils/packUtils';
import { buildCommissionDispatchEscPos, loadPrinterSettings } from '../../utils/bluetoothPrinter';
import { PrintActionButton } from '../common/PrintActionControl';
import { CommissionSellerModal } from './CommissionSellerModal';
import { CommissionSlipModal, CommissionSlipPayload } from './CommissionSlipModal';

interface IssueCartLine {
  lineKey: string;
  productId: string;
  unitId: string;
  unitName: UomUnitType;
  conversionFactor: number;
  sellingPrice: number;
  qty: number;
  qtyInput: string;
}

interface CommissionIssueOutViewProps {
  initialSellerId?: string;
  onDone: () => void;
}

export const CommissionIssueOutView: React.FC<CommissionIssueOutViewProps> = ({
  initialSellerId = '',
  onDone,
}) => {
  const {
    shopProfile,
    activeUser,
    products,
    commissionSellers,
    commissionDispatches,
    createCommissionDispatch,
  } = useRetail();

  const [selectedSellerId, setSelectedSellerId] = useState<string>(initialSellerId);
  const [sellerDropdownOpen, setSellerDropdownOpen] = useState(false);
  const [sellerQuery, setSellerQuery] = useState('');
  const [newSellerModalOpen, setNewSellerModalOpen] = useState(false);

  const [productQuery, setProductQuery] = useState('');
  const [cart, setCart] = useState<IssueCartLine[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedSuccess, setIssuedSuccess] = useState<CommissionDispatch | null>(null);
  const [slipModal, setSlipModal] = useState<CommissionSlipPayload | null>(null);
  const [printFeedback, setPrintFeedback] = useState<string | null>(null);

  const selectedSeller = useMemo(
    () => commissionSellers.find((s) => s.id === selectedSellerId) || null,
    [commissionSellers, selectedSellerId]
  );

  const filteredSellers = useMemo(() => {
    const q = sellerQuery.trim().toLowerCase();
    if (!q) return commissionSellers;
    return commissionSellers.filter(
      (s) => s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q)
    );
  }, [commissionSellers, sellerQuery]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q)
        )
      : products;
    return list.slice(0, 80);
  }, [products, productQuery]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const addProductToIssue = (product: Product) => {
    setErrorMsg(null);
    const units = getProductSellingUnits(product);
    const baseUnit = units[0];
    const lineKey = `${product.id}::${baseUnit.id}`;
    setCart((prev) => {
      const existing = prev.find((l) => l.lineKey === lineKey);
      if (existing) {
        const nextQty = Math.round((existing.qty + 1) * 1000) / 1000;
        return prev.map((l) =>
          l.lineKey === lineKey ? { ...l, qty: nextQty, qtyInput: String(nextQty) } : l
        );
      }
      return [
        ...prev,
        {
          lineKey,
          productId: product.id,
          unitId: baseUnit.id,
          unitName: baseUnit.unitName,
          conversionFactor: baseUnit.conversionFactor,
          sellingPrice: baseUnit.sellingPrice,
          qty: 1,
          qtyInput: '1',
        },
      ];
    });
  };

  const changeLineUnit = (lineKey: string, nextUnitId: string) => {
    setErrorMsg(null);
    setCart((prev) =>
      prev.map((line) => {
        if (line.lineKey !== lineKey) return line;
        const prod = productMap.get(line.productId);
        if (!prod) return line;
        const unitOpt: ProductSellingUnit | undefined = getProductSellingUnits(prod).find(
          (u) => u.id === nextUnitId
        );
        if (!unitOpt) return line;
        return {
          ...line,
          unitId: unitOpt.id,
          unitName: unitOpt.unitName,
          conversionFactor: unitOpt.conversionFactor,
          sellingPrice: unitOpt.sellingPrice,
        };
      })
    );
  };

  const updateLineQty = (lineKey: string, nextQtyRaw: number) => {
    setErrorMsg(null);
    if (nextQtyRaw <= 0) {
      setCart((prev) => prev.filter((l) => l.lineKey !== lineKey));
      return;
    }
    setCart((prev) =>
      prev.map((l) => {
        if (l.lineKey !== lineKey) return l;
        const cleanQty = isDecimalUom(l.unitName)
          ? Math.round(nextQtyRaw * 1000) / 1000
          : Math.max(1, Math.round(nextQtyRaw));
        return { ...l, qty: cleanQty, qtyInput: String(cleanQty) };
      })
    );
  };

  const handleQtyTextChange = (lineKey: string, rawVal: string) => {
    setErrorMsg(null);
    setCart((prev) =>
      prev.map((l) => {
        if (l.lineKey !== lineKey) return l;
        const parsed = parseFloat(rawVal);
        if (!rawVal.trim()) {
          return { ...l, qtyInput: '', qty: 0 };
        }
        if (Number.isFinite(parsed) && parsed >= 0) {
          return { ...l, qtyInput: rawVal, qty: parsed };
        }
        return l;
      })
    );
  };

  const commitQtyBlur = (lineKey: string) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.lineKey !== lineKey) return l;
          if (!Number.isFinite(l.qty) || l.qty <= 0) {
            return { ...l, qty: 0 };
          }
          const clean = isDecimalUom(l.unitName)
            ? Math.round(l.qty * 1000) / 1000
            : Math.max(1, Math.round(l.qty));
          return { ...l, qty: clean, qtyInput: String(clean) };
        })
        .filter((l) => l.qty > 0)
    );
  };

  const removeLine = (lineKey: string) => {
    setCart((prev) => prev.filter((l) => l.lineKey !== lineKey));
  };

  // Totals + stock checks
  const { totalQty, totalValueUsd, expectedCommissionUsd, stockShortageError } = useMemo(() => {
    let qtySum = 0;
    let valSum = 0;
    const requestedUnitsByProd = new Map<string, number>();

    cart.forEach((line) => {
      if (line.qty <= 0) return;
      const prod = productMap.get(line.productId);
      qtySum += line.qty;
      valSum += round2(line.qty * line.sellingPrice);
      const baseUnits = roundQtyForUom(
        line.qty * Math.max(0.001, line.conversionFactor),
        prod?.baseUnit
      );
      requestedUnitsByProd.set(
        line.productId,
        (requestedUnitsByProd.get(line.productId) || 0) + baseUnits
      );
    });

    let shortageErr: string | null = null;
    for (const [prodId, needed] of requestedUnitsByProd.entries()) {
      const prod = productMap.get(prodId);
      if (prod && needed > prod.stockUnits + 1e-6) {
        shortageErr = `Not enough stock for ${prod.name}: Have ${Math.max(0, prod.stockUnits)} ${normalizeUomDisplay(prod.baseUnit)}, Need ${needed}`;
        break;
      }
    }

    const totalVal = round2(valSum);
    const pct = selectedSeller ? selectedSeller.commissionPct : 10;
    const expComm = round2((totalVal * pct) / 100);

    return {
      totalQty: Math.round(qtySum * 1000) / 1000,
      totalValueUsd: totalVal,
      expectedCommissionUsd: expComm,
      stockShortageError: shortageErr,
    };
  }, [cart, productMap, selectedSeller]);

  const buildDraftDispatchForPreview = (): CommissionDispatch | null => {
    if (!selectedSeller || cart.length === 0) return null;
    const now = new Date().toISOString();
    return {
      id: 'draft-preview',
      dispatchNumber: generateNextDispatchNumber(commissionDispatches),
      sellerId: selectedSeller.id,
      sellerName: selectedSeller.name,
      sellerPhone: selectedSeller.phone,
      commissionPct: selectedSeller.commissionPct,
      items: cart
        .filter((l) => l.qty > 0)
        .map((l) => {
          const prod = productMap.get(l.productId);
          return {
            productId: l.productId,
            productName: prod?.name || 'Product',
            unitName: l.unitName,
            conversionFactor: l.conversionFactor,
            qtyDispatched: l.qty,
            qtyUnitsDispatched: roundQtyForUom(l.qty * l.conversionFactor, prod?.baseUnit),
            qtyReturned: 0,
            qtyReturnedUnits: 0,
            qtySold: 0,
            qtySoldUnits: 0,
            sellingPriceAtDispatch: l.sellingPrice,
            unitCostAtDispatch: prod?.unitCost || 0,
            lineTotalUsd: round2(l.qty * l.sellingPrice),
          };
        }),
      totalQty,
      totalValueUsd,
      status: 'OPEN',
      balances: [],
      issuedBy: activeUser?.displayName || 'Staff',
      issuedById: activeUser?.id || 'admin',
      createdAt: now,
      updatedAt: now,
    };
  };

  const handlePrintPreview = () => {
    setErrorMsg(null);
    if (!selectedSeller) {
      setErrorMsg('Select a commission seller first.');
      return;
    }
    if (cart.filter((l) => l.qty > 0).length === 0) {
      setErrorMsg('Add at least 1 product to print dispatch.');
      return;
    }
    const draft = buildDraftDispatchForPreview();
    if (draft) {
      setSlipModal({ type: 'DISPATCH', dispatch: draft, isDraftPreview: true });
    }
  };

  const handleIssueOut = () => {
    setErrorMsg(null);
    if (!selectedSeller) {
      setErrorMsg('Please select a commission seller.');
      return;
    }
    const activeLines = cart.filter((l) => l.qty > 0);
    if (activeLines.length === 0) {
      setErrorMsg('Add at least 1 product to issue out.');
      return;
    }
    if (stockShortageError) {
      setErrorMsg(stockShortageError);
      return;
    }

    const res = createCommissionDispatch({
      sellerId: selectedSeller.id,
      items: activeLines.map((l) => ({
        productId: l.productId,
        unitName: l.unitName,
        conversionFactor: l.conversionFactor,
        qtyDispatched: l.qty,
        sellingPriceAtDispatch: l.sellingPrice,
      })),
    });

    if (!res.ok || !res.dispatch) {
      setErrorMsg(res.error || 'Could not issue out dispatch.');
      return;
    }

    setCart([]);
    setIssuedSuccess(res.dispatch);
  };

  if (issuedSuccess) {
    const waText = buildCommissionDispatchWhatsAppText(issuedSuccess, shopProfile);
    const waUrl = buildWhatsAppShareUrl(issuedSuccess.sellerPhone, waText);

    return (
      <div className="flex-1 min-h-0 overflow-y-auto py-4">
        <div className="max-w-lg mx-auto bg-neutral-900 border border-emerald-700/70 rounded-2xl p-5 space-y-4 text-center">
          <div className="w-12 h-12 rounded-full bg-emerald-950 border border-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7 text-emerald-400" />
          </div>
          <div>
            <div className="text-[12px] font-bold uppercase tracking-wider text-emerald-400">
              Stock Issued Out on Commission
            </div>
            <h3 className="text-[22px] font-black font-mono text-white mt-0.5">
              {issuedSuccess.dispatchNumber}
            </h3>
            <p className="text-[13px] text-neutral-300 mt-1">
              Issued to <span className="font-bold text-white">{issuedSuccess.sellerName}</span> ({issuedSuccess.sellerPhone})
            </p>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-neutral-400">Total Items</span>
              <span className="font-mono font-bold text-white">{issuedSuccess.totalQty} items</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Total Value to Account</span>
              <span className="font-mono font-extrabold text-amber-400">
                {formatUsd(issuedSuccess.totalValueUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">
                Expected Commission ({issuedSuccess.commissionPct}%)
              </span>
              <span className="font-mono font-bold text-emerald-400">
                {formatUsd(
                  round2((issuedSuccess.totalValueUsd * issuedSuccess.commissionPct) / 100)
                )}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-neutral-400">
            Shop stock deducted immediately. No sale or cash recorded until seller returns.
          </p>

          {printFeedback && (
            <div className="text-[12px] text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-xl px-3 py-2">
              {printFeedback}
            </div>
          )}

          <div className="flex flex-wrap gap-2 justify-center pt-1">
            <PrintActionButton
              getEscPosPayload={() =>
                buildCommissionDispatchEscPos(
                  issuedSuccess,
                  shopProfile,
                  loadPrinterSettings().paperWidth
                )
              }
              onSystemPrint={() => {
                setSlipModal({ type: 'DISPATCH', dispatch: issuedSuccess });
              }}
              onStatus={(info) => setPrintFeedback(info.message)}
            />

            <button
              type="button"
              onClick={() => setSlipModal({ type: 'DISPATCH', dispatch: issuedSuccess })}
              className="min-h-[42px] px-3.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>View Slip</span>
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setIssuedSuccess(null)}
              className="flex-1 min-h-[42px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[13px] font-bold cursor-pointer"
            >
              New Issue Out
            </button>
            <button
              type="button"
              onClick={() => {
                setIssuedSuccess(null);
                onDone();
              }}
              className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-extrabold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>

        <CommissionSlipModal
          slip={slipModal}
          shopProfile={shopProfile}
          onClose={() => setSlipModal(null)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Scrollable Middle Area */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-4 pr-0.5">
        {/* Title & Seller Selector */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-[16px] font-extrabold text-white">
                Issue Out on Commission
              </h2>
              <p className="text-[11px] text-neutral-400">
                Stock is deducted on dispatch. No sale or cash taken until return.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewSellerModalOpen(true)}
              className="min-h-[38px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ New Seller</span>
            </button>
          </div>

          {/* Searchable Seller Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSellerDropdownOpen((o) => !o)}
              className="w-full min-h-[46px] bg-neutral-950 border border-neutral-700 hover:border-emerald-600 rounded-xl px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              {selectedSeller ? (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-bold text-white">
                      {selectedSeller.name}
                    </span>
                    <span className="text-[12px] font-mono text-neutral-400">
                      {selectedSeller.phone}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-amber-300">
                      {selectedSeller.commissionPct}% comm
                    </span>
                  </div>
                  <div className="text-[11px] font-mono mt-0.5 flex flex-wrap gap-3">
                    {(() => {
                      const bal = formatSellerBalanceStatus(selectedSeller.balanceOwedUsd);
                      return (
                        <span
                          className={
                            bal.tone === 'red'
                              ? 'text-rose-400 font-bold'
                              : bal.tone === 'green'
                              ? 'text-emerald-400 font-bold'
                              : 'text-neutral-400'
                          }
                        >
                          Balance: {bal.label}
                        </span>
                      );
                    })()}
                    <span className="text-amber-300">
                      Stock Holding: {formatUsd(selectedSeller.stockHoldingValueUsd)}
                    </span>
                  </div>
                </div>
              ) : (
                <span className="text-[13px] text-neutral-400">
                  Select Seller (tap to search)...
                </span>
              )}
              <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            {sellerDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setSellerDropdownOpen(false)}
                />
                <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl overflow-hidden">
                  <div className="p-2 border-b border-neutral-800">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoFocus
                        value={sellerQuery}
                        onChange={(e) => setSellerQuery(e.target.value)}
                        placeholder="Search seller name or phone..."
                        className="w-full h-9 bg-neutral-950 border border-neutral-800 rounded-lg pl-8 pr-2.5 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-neutral-800">
                    {filteredSellers.length === 0 ? (
                      <div className="p-3 text-center text-[12px] text-neutral-400">
                        No sellers found. Tap + New Seller to add one.
                      </div>
                    ) : (
                      filteredSellers.map((s) => {
                        const bal = formatSellerBalanceStatus(s.balanceOwedUsd);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedSellerId(s.id);
                              setSellerDropdownOpen(false);
                              setSellerQuery('');
                              setErrorMsg(null);
                            }}
                            className={`w-full px-3 py-2.5 text-left hover:bg-neutral-800 flex items-center justify-between gap-2 cursor-pointer ${
                              s.id === selectedSellerId ? 'bg-emerald-950/35' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-bold text-white truncate">
                                {s.name}
                              </div>
                              <div className="text-[11px] font-mono text-neutral-400">
                                {s.phone} · {s.commissionPct}% comm
                              </div>
                            </div>
                            <div className="text-right font-mono text-[11px] shrink-0">
                              <div
                                className={
                                  bal.tone === 'red'
                                    ? 'text-rose-400 font-bold'
                                    : bal.tone === 'green'
                                    ? 'text-emerald-400 font-bold'
                                    : 'text-neutral-400'
                                }
                              >
                                {bal.label}
                              </div>
                              <div className="text-amber-300">
                                Stock {formatUsd(s.stockHoldingValueUsd)}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* Left: Product Search & POS-style Product Grid */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Search product name, SKU, barcode..."
                className="w-full min-h-[42px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            {products.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
                No products in stock yet. Add products in Stock first.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredProducts.map((p) => {
                  const baseLabel = normalizeUomDisplay(p.baseUnit);
                  const outOfStock = p.stockUnits <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addProductToIssue(p)}
                      className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-600/60 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl p-2 text-left space-y-1.5 cursor-pointer transition-colors"
                    >
                      {p.photoDataUrl ? (
                        <img
                          src={p.photoDataUrl}
                          alt={p.name}
                          className="w-full h-16 object-cover rounded-lg bg-neutral-950"
                        />
                      ) : (
                        <div className="w-full h-12 rounded-lg bg-neutral-950 border border-neutral-800/80 flex items-center justify-center gap-1.5 px-2">
                          <Package className="w-4 h-4 text-neutral-500 shrink-0" />
                          <span className="text-[11px] font-bold text-neutral-500 truncate uppercase">
                            {p.category || 'Item'}
                          </span>
                        </div>
                      )}
                      <div className="text-[13px] font-bold text-white line-clamp-2 leading-snug">
                        {p.name}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[14px] font-extrabold font-mono text-emerald-400">
                          {formatUsd(p.sellingPrice)}
                        </span>
                        <span
                          className={`text-[11px] font-mono shrink-0 ${
                            outOfStock
                              ? 'text-rose-400 font-bold'
                              : p.stockUnits <= p.reorderLevel
                              ? 'text-amber-400'
                              : 'text-neutral-400'
                          }`}
                        >
                          {p.stockUnits} {baseLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Dispatch Lines Cart */}
          <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-bold text-white">
                Dispatch Items ({cart.length})
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setErrorMsg(null);
                  }}
                  className="text-[12px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <p className="text-[12px] text-neutral-500 py-6 text-center">
                Tap products on the left to add them to this commission dispatch.
              </p>
            ) : (
              <div className="space-y-2">
                {cart.map((line) => {
                  const prod = productMap.get(line.productId);
                  if (!prod) return null;
                  const unitOptions = getProductSellingUnits(prod);
                  const allowsDec = isDecimalUom(line.unitName);
                  const step = allowsDec ? 0.5 : 1;
                  const lineTotal = round2(line.qty * line.sellingPrice);
                  const baseUnitsNeeded = roundQtyForUom(
                    line.qty * line.conversionFactor,
                    prod.baseUnit
                  );
                  const overStock = baseUnitsNeeded > prod.stockUnits + 1e-6;

                  return (
                    <div
                      key={line.lineKey}
                      className={`bg-neutral-950 border rounded-xl p-2.5 space-y-2 ${
                        overStock ? 'border-rose-600' : 'border-neutral-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-white truncate">
                            {prod.name}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-400">
                            {line.qty || 0} x {formatUsd(line.sellingPrice)} ={' '}
                            <span className="text-emerald-400 font-bold">
                              {formatUsd(lineTotal)}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-neutral-500">
                            Stock avail: {prod.stockUnits} {normalizeUomDisplay(prod.baseUnit)}
                            {line.conversionFactor > 1
                              ? ` · Deducts ${baseUnitsNeeded} ${normalizeUomDisplay(prod.baseUnit)}`
                              : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeLine(line.lineKey)}
                          className="p-1.5 text-neutral-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${prod.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {unitOptions.length > 1 ? (
                          <select
                            aria-label={`Unit for ${prod.name}`}
                            value={line.unitId}
                            onChange={(e) => changeLineUnit(line.lineKey, e.target.value)}
                            className="h-9 bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-[12px] font-semibold text-white min-w-[110px]"
                          >
                            {unitOptions.map((u) => (
                              <option key={u.id} value={u.id}>
                                {normalizeUomDisplay(u.unitName)} ({formatUsd(u.sellingPrice)})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[11px] font-mono text-neutral-400 px-2 py-1 bg-neutral-900 border border-neutral-800 rounded-lg">
                            {normalizeUomDisplay(line.unitName)} · {formatUsd(line.sellingPrice)}
                          </span>
                        )}

                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.lineKey, line.qty - step)}
                            className="w-8 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            step={allowsDec ? '0.01' : '1'}
                            min={allowsDec ? '0.01' : '1'}
                            value={line.qtyInput}
                            onChange={(e) => handleQtyTextChange(line.lineKey, e.target.value)}
                            onBlur={() => commitQtyBlur(line.lineKey)}
                            className="w-16 h-9 bg-neutral-900 border border-neutral-700 rounded-lg px-1 text-center font-mono font-bold text-[13px] text-white"
                            aria-label={`Quantity for ${prod.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => updateLineQty(line.lineKey, line.qty + step)}
                            className="w-8 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Bottom Totals Bar (Always Visible, Outside Scroll) */}
      <div className="print:hidden sticky bottom-0 z-20 bg-white text-neutral-950 border-t border-neutral-200 shadow-[0_-6px_24px_rgba(0,0,0,0.3)] px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] shrink-0 rounded-t-2xl space-y-2">
        {(errorMsg || stockShortageError) && (
          <div className="bg-rose-50 border border-rose-300 text-rose-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span className="truncate">{errorMsg || stockShortageError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 min-w-0">
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wide font-semibold text-neutral-500">
                TOTAL QTY
              </span>
              <span className="text-[13px] font-mono font-bold tabular-nums text-neutral-900">
                {totalQty} items
              </span>
            </div>

            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wide font-semibold text-neutral-500">
                TOTAL VALUE TO ACCOUNT
              </span>
              <span className="text-[16px] sm:text-[18px] font-mono font-extrabold tabular-nums text-neutral-950">
                {formatUsd(totalValueUsd)}
              </span>
            </div>

            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wide font-semibold text-neutral-500">
                Expected Commission if all sold ({selectedSeller?.commissionPct ?? 10}%)
              </span>
              <span className="text-[13px] font-mono font-extrabold tabular-nums text-emerald-700">
                {formatUsd(expectedCommissionUsd)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={handlePrintPreview}
              disabled={!selectedSeller || cart.length === 0}
              className="min-h-[44px] px-3 rounded-xl bg-neutral-200 hover:bg-neutral-300 disabled:opacity-50 text-neutral-900 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              <span>Print Dispatch</span>
            </button>

            <button
              type="button"
              onClick={handleIssueOut}
              disabled={!selectedSeller || cart.length === 0 || Boolean(stockShortageError)}
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-300 disabled:text-neutral-500 text-white text-[13px] sm:text-[14px] font-extrabold cursor-pointer disabled:cursor-not-allowed"
            >
              ISSUE OUT
            </button>
          </div>
        </div>
      </div>

      <CommissionSellerModal
        open={newSellerModalOpen}
        onClose={() => setNewSellerModalOpen(false)}
        onSaved={(seller: CommissionSeller) => {
          setSelectedSellerId(seller.id);
          setErrorMsg(null);
        }}
      />

      <CommissionSlipModal
        slip={slipModal}
        shopProfile={shopProfile}
        onClose={() => setSlipModal(null)}
      />
    </div>
  );
};
