import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CurrencyCode,
  PaymentMethod,
  Product,
  Sale,
  SaleLineItem,
  SaleTender,
} from '../../types/retail';
import {
  convertFromUsd,
  convertToUsd,
  formatMoney,
  formatUsd,
  round2,
} from '../../utils/packUtils';
import { ReceiptModal } from './ReceiptModal';

interface CartRow {
  product: Product;
  qtyUnits: number;
}

export const PosRegister: React.FC = () => {
  const {
    products,
    customers,
    shopProfile,
    activeUser,
    recordSale,
    setIsInMiddleOfSale,
  } = useRetail();

  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [discountUsd, setDiscountUsd] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [tenderInput, setTenderInput] = useState('');
  const [splitTenders, setSplitTenders] = useState<SaleTender[]>([]);
  const [useCustomerDeposit, setUseCustomerDeposit] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setIsInMiddleOfSale(cart.length > 0);
    return () => setIsInMiddleOfSale(false);
  }, [cart.length, setIsInMiddleOfSale]);

  const rates = shopProfile.currencyRates;

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 40);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
    );
  }, [products, query]);

  const addToCart = (product: Product) => {
    setErrorMsg(null);
    setCart((prev) => {
      const idx = prev.findIndex((r) => r.product.id === product.id);
      if (idx >= 0) {
        return prev.map((r, i) =>
          i === idx ? { ...r, qtyUnits: r.qtyUnits + 1 } : r
        );
      }
      return [...prev, { product, qtyUnits: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((r) =>
          r.product.id === productId ? { ...r, qtyUnits: r.qtyUnits + delta } : r
        )
        .filter((r) => r.qtyUnits > 0)
    );
  };

  const subtotalUsd = round2(
    cart.reduce((s, r) => s + r.qtyUnits * r.product.sellingPrice, 0)
  );
  const discountVal = Math.min(subtotalUsd, Math.max(0, Number(discountUsd) || 0));
  const totalUsd = round2(Math.max(0, subtotalUsd - discountVal));

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;
  const depositAppliedUsd =
    selectedCustomer && useCustomerDeposit
      ? round2(Math.min(selectedCustomer.advanceDepositUsd, totalUsd))
      : 0;

  const splitSumUsd = round2(splitTenders.reduce((s, t) => s + t.amountUsd, 0));
  const remainingDueUsd = round2(Math.max(0, totalUsd - depositAppliedUsd - splitSumUsd));

  const handleAddSplitTender = () => {
    const raw = Number(tenderInput);
    if (!raw || raw <= 0) return;
    const usdVal = convertToUsd(raw, currency, rates);
    setSplitTenders((prev) => [
      ...prev,
      {
        method,
        currency,
        amount: round2(raw),
        amountUsd: usdVal,
        reference: '',
      },
    ]);
    setTenderInput('');
  };

  const handleCheckout = () => {
    setErrorMsg(null);
    if (cart.length === 0) {
      setErrorMsg('Add at least one item to the cart.');
      return;
    }

    let finalTenders = [...splitTenders];
    let creditChargedUsd = 0;

    if (method === 'Credit') {
      if (!selectedCustomer) {
        setErrorMsg('Select a customer for Credit sales.');
        return;
      }
      creditChargedUsd = remainingDueUsd;
    } else if (remainingDueUsd > 0) {
      const enteredRaw = Number(tenderInput);
      if (enteredRaw > 0) {
        finalTenders.push({
          method,
          currency,
          amount: round2(enteredRaw),
          amountUsd: convertToUsd(enteredRaw, currency, rates),
          reference: '',
        });
      } else if (finalTenders.length === 0) {
        // Exact tender shortcut
        finalTenders.push({
          method,
          currency,
          amount: convertFromUsd(remainingDueUsd, currency, rates),
          amountUsd: remainingDueUsd,
          reference: '',
        });
      } else {
        setErrorMsg(`Still owing ${formatUsd(remainingDueUsd)}. Enter tender or switch to Credit.`);
        return;
      }
    }

    const paidTotal = round2(
      finalTenders.reduce((s, t) => s + t.amountUsd, 0) + depositAppliedUsd + creditChargedUsd
    );
    if (paidTotal + 0.009 < totalUsd) {
      setErrorMsg(`Payment is short by ${formatUsd(totalUsd - paidTotal)}.`);
      return;
    }

    const lineItems: SaleLineItem[] = cart.map((r) => {
      const lineTotal = round2(r.qtyUnits * r.product.sellingPrice);
      const lineProfit = round2(lineTotal - r.qtyUnits * r.product.unitCost);
      return {
        productId: r.product.id,
        productName: r.product.name,
        packSize: r.product.packSize,
        qtyUnits: r.qtyUnits,
        unitPrice: r.product.sellingPrice,
        unitCost: r.product.unitCost,
        lineTotal,
        lineProfit,
      };
    });

    const sale = recordSale({
      items: lineItems,
      discountUsd: discountVal,
      tenders: finalTenders,
      customerId: selectedCustomer?.id || '',
      creditChargedUsd,
      depositUsedUsd: depositAppliedUsd,
    });

    setCompletedSale(sale);
    setCart([]);
    setDiscountUsd('');
    setSplitTenders([]);
    setTenderInput('');
    setUseCustomerDeposit(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">POS Register</h1>
          <p className="text-[12px] text-neutral-400">
            Cashier: {activeUser?.displayName} · Next Receipt: {activeUser?.initials}-
            {String(activeUser?.nextReceiptSeq || 1).padStart(4, '0')}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
          {(['USD', 'ZiG', 'ZAR', 'BWP'] as CurrencyCode[]).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setCurrency(cur)}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                currency === cur ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left: Product Search & Tap Grid */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Scan barcode or search product..."
              className="w-full min-h-[42px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
            />
          </div>

          {products.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
              No products in inventory yet. Add products under Stock, Orders, or GRV.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-600/60 rounded-xl p-2.5 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <div className="text-[13px] font-bold text-white line-clamp-2 leading-snug">
                    {p.name}
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="text-[14px] font-extrabold font-mono text-emerald-400">
                      {formatMoney(p.sellingPrice, currency, rates)}
                    </span>
                    <span
                      className={`text-[11px] font-mono ${
                        p.stockUnits <= p.reorderLevel ? 'text-amber-400' : 'text-neutral-400'
                      }`}
                    >
                      {p.stockUnits}u
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Cart & Payment */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[14px] font-bold text-white">
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>Cart ({cart.reduce((s, r) => s + r.qtyUnits, 0)})</span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setSplitTenders([]);
                }}
                className="text-[12px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="text-[12px] text-neutral-500 py-4 text-center">
              Tap products to add to bill.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
              {cart.map((row) => (
                <div
                  key={row.product.id}
                  className="bg-neutral-950 border border-neutral-800 rounded-xl p-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold text-white truncate">
                      {row.product.name}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-400">
                      {formatUsd(row.product.sellingPrice)} ea
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(row.product.id, -1)}
                      className="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center font-mono font-bold text-[13px]">
                      {row.qtyUnits}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(row.product.id, 1)}
                      className="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => prev.filter((r) => r.product.id !== row.product.id))
                      }
                      className="w-7 h-7 rounded-lg bg-neutral-900 hover:bg-rose-950 text-neutral-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer + Discount */}
          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <div>
              <label className="text-neutral-400 block mb-1">Customer (Optional)</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl px-2 text-white"
              >
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Discount (USD)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountUsd}
                onChange={(e) => setDiscountUsd(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
          </div>

          {selectedCustomer && selectedCustomer.advanceDepositUsd > 0 && (
            <label className="flex items-center justify-between bg-emerald-950/40 border border-emerald-800/60 rounded-xl px-3 py-2 text-[12px] cursor-pointer">
              <span className="text-emerald-200 font-semibold">
                Apply Advance Deposit ({formatUsd(selectedCustomer.advanceDepositUsd)})
              </span>
              <input
                type="checkbox"
                checked={useCustomerDeposit}
                onChange={(e) => setUseCustomerDeposit(e.target.checked)}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>
          )}

          {/* Totals */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-[12px] text-neutral-400">Total USD</span>
              <span className="text-[20px] font-extrabold font-mono text-emerald-400">
                {formatUsd(totalUsd)}
              </span>
            </div>
            {currency !== 'USD' && (
              <div className="flex justify-between items-center text-[12px] text-neutral-300">
                <span>In {currency}</span>
                <span className="font-mono font-bold">
                  {formatMoney(totalUsd, currency, rates)}
                </span>
              </div>
            )}
            {splitTenders.length > 0 && (
              <div className="pt-1 border-t border-neutral-800 space-y-0.5 text-[11px]">
                {splitTenders.map((t, i) => (
                  <div key={i} className="flex justify-between text-neutral-300">
                    <span>
                      {t.method} ({t.currency} {t.amount.toFixed(2)})
                    </span>
                    <span className="font-mono">{formatUsd(t.amountUsd)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-amber-400">
                  <span>Remaining Due</span>
                  <span className="font-mono">{formatUsd(remainingDueUsd)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Payment Method + Amount */}
          <div className="space-y-2 text-[12px]">
            <div className="grid grid-cols-5 gap-1">
              {(['Cash', 'EcoCash', 'Card', 'Bank Transfer', 'Credit'] as PaymentMethod[]).map(
                (m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold truncate cursor-pointer ${
                      method === m
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                    }`}
                  >
                    {m === 'Bank Transfer' ? 'Bank' : m}
                  </button>
                )
              )}
            </div>

            {method !== 'Credit' && (
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={tenderInput}
                  onChange={(e) => setTenderInput(e.target.value)}
                  placeholder={`Amount in ${currency} (blank = exact)`}
                  className="flex-1 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[13px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddSplitTender}
                  className="px-3 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[12px] font-bold cursor-pointer"
                >
                  + Split
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="text-[12px] text-rose-400 font-semibold">{errorMsg}</div>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Complete Sale &amp; Receipt</span>
          </button>
        </div>
      </div>

      <ReceiptModal
        sale={completedSale}
        shopProfile={shopProfile}
        onClose={() => setCompletedSale(null)}
      />
    </div>
  );
};
