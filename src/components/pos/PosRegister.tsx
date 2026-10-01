import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Product, PaymentMethod, Transaction } from '../../types';
import { ReceiptModal } from './ReceiptModal';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  Smartphone,
  ScanBarcode,
  AlertTriangle,
  Zap,
  CheckCircle,
} from 'lucide-react';
import { NavTab } from '../Navbar';

interface PosRegisterProps {
  onOpenQuickScan: () => void;
  onNavigateToOrders: (tab: NavTab) => void;
}

export const PosRegister: React.FC<PosRegisterProps> = ({
  onOpenQuickScan,
  onNavigateToOrders,
}) => {
  const {
    products,
    cart,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    processTransaction,
    handleBarcodeScan,
  } = useRetail();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [cashierName, setCashierName] = useState<string>('Alex Rivera');

  // Checkout modal state
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const [scanMessage, setScanMessage] = useState<{ text: string; error?: boolean } | null>(null);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.category));
    return ['All', ...Array.from(set)];
  }, [products]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  // Cart financial totals
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    return (subtotal * discountPercent) / 100;
  }, [subtotal, discountPercent]);

  const taxableAmount = subtotal - discountAmount;
  const tax = taxableAmount * 0.0825;
  const total = taxableAmount + tax;

  const tenderedNum = parseFloat(cashTendered) || 0;
  const changeDue = Math.max(0, tenderedNum - total);

  // Handle direct barcode scanner typing in register
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    const res = handleBarcodeScan(barcodeInput.trim(), 'POS_ADD');
    if (res.success) {
      setScanMessage({ text: res.message });
      setBarcodeInput('');
    } else {
      setScanMessage({ text: res.message, error: true });
    }
    setTimeout(() => setScanMessage(null), 3500);
  };

  // Quick cash buttons
  const setQuickCash = (amt: number) => {
    setCashTendered(amt.toString());
  };

  const handleCompleteSale = () => {
    if (paymentMethod === 'CASH' && tenderedNum < total) {
      alert(`Amount tendered ($${tenderedNum.toFixed(2)}) is less than total ($${total.toFixed(2)})`);
      return;
    }

    const res = processTransaction(
      paymentMethod,
      paymentMethod === 'CASH' ? tenderedNum : total,
      discountPercent,
      cashierName
    );

    if (res) {
      setLastTransaction(res.transaction);
      setIsCheckoutOpen(false);
      setCashTendered('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Catalog Browser (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Search & Barcode Quick Input Header */}
          <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search products by name, SKU, or barcode..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-sm text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-2.5 text-xs text-neutral-400 hover:text-neutral-600"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Direct barcode input form */}
              <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-44">
                  <ScanBarcode className="w-4 h-4 text-emerald-600 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Scan Barcode..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    className="w-full pl-8 pr-2 py-2 bg-emerald-50/50 border border-emerald-200 rounded-lg text-xs font-mono text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer shadow-xs"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={onOpenQuickScan}
                  className="bg-neutral-800 hover:bg-neutral-700 text-white p-2 rounded-lg shrink-0 cursor-pointer"
                  title="Open Camera / Barcode Station"
                >
                  <ScanBarcode className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* Scan feedback notification */}
            {scanMessage && (
              <div
                className={`text-xs px-3 py-1.5 rounded-lg flex items-center space-x-2 ${
                  scanMessage.error
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {scanMessage.error ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                ) : (
                  <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                )}
                <span>{scanMessage.text}</span>
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[600px] overflow-y-auto pr-1">
            {filteredProducts.map((product) => {
              const inStock = product.stock > 0;
              const isLowStock = product.stock <= product.minThreshold;
              const cartItem = cart.find((ci) => ci.product.id === product.id);
              const qtyInCart = cartItem?.quantity || 0;
              const remainingStock = product.stock - qtyInCart;

              return (
                <div
                  key={product.id}
                  className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between bg-white ${
                    !inStock
                      ? 'border-neutral-200 opacity-60'
                      : isLowStock
                      ? 'border-amber-300 bg-amber-50/20 hover:border-amber-400 shadow-xs'
                      : 'border-neutral-200 hover:border-emerald-300 hover:shadow-xs'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-mono text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded">
                        {product.sku}
                      </span>
                      {product.stock === 0 ? (
                        <span className="text-[10px] font-bold bg-neutral-900 text-white px-2 py-0.5 rounded">
                          OUT OF STOCK
                        </span>
                      ) : isLowStock ? (
                        <span className="text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded flex items-center space-x-1">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>LOW: {product.stock} {product.unit}s</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200">
                          {product.stock} in stock
                        </span>
                      )}
                    </div>

                    <h3 className="font-semibold text-sm text-neutral-900 mt-2 line-clamp-2">
                      {product.name}
                    </h3>

                    <div className="flex items-center justify-between text-xs text-neutral-500 mt-1">
                      <span>{product.category}</span>
                      <span className="font-mono text-[11px]">{product.barcode}</span>
                    </div>

                    {isLowStock && (
                      <div className="mt-2 text-[11px] text-amber-800 bg-amber-50 p-1.5 rounded border border-amber-200 flex items-center space-x-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Low stock alert: &le; {product.minThreshold} units</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-neutral-400 block">Retail Price</span>
                      <span className="text-base font-bold text-neutral-900">
                        ${product.sellingPrice.toFixed(2)}
                      </span>
                    </div>

                    <button
                      id={`btn-add-cart-${product.id}`}
                      disabled={remainingStock <= 0}
                      onClick={() => addToCart(product, 1)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1 transition-colors cursor-pointer ${
                        remainingStock <= 0
                          ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{qtyInCart > 0 ? `Add (${qtyInCart})` : 'Add to Cart'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: POS Cart & Register (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-neutral-200 shadow-xs flex flex-col h-[660px]">
          {/* Register Header */}
          <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50 rounded-t-xl">
            <div className="flex items-center space-x-2">
              <ShoppingCart className="w-5 h-5 text-emerald-600" />
              <h2 className="font-bold text-neutral-900 text-base">Active Register</h2>
              <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                {cart.reduce((sum, item) => sum + item.quantity, 0)} items
              </span>
            </div>

            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="text-xs text-rose-600 hover:text-rose-700 flex items-center space-x-1 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 divide-y divide-neutral-100 space-y-2">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-neutral-400 p-6 space-y-3">
                <div className="w-14 h-14 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400">
                  <ShoppingCart className="w-7 h-7" />
                </div>
                <div>
                  <p className="font-medium text-neutral-700 text-sm">Cart is currently empty</p>
                  <p className="text-xs text-neutral-400 mt-1 max-w-xs">
                    Scan a product barcode or select items from the catalog on the left to begin a sale.
                  </p>
                </div>
                <button
                  onClick={onOpenQuickScan}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 text-emerald-600" />
                  <span>Use Barcode Scanner</span>
                </button>
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.product.id} className="pt-2 flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-xs text-neutral-900 truncate">
                      {item.product.name}
                    </h4>
                    <div className="flex items-center space-x-2 text-[11px] text-neutral-500 font-mono">
                      <span>${item.unitPrice.toFixed(2)} ea</span>
                      <span>&bull;</span>
                      <span>{item.product.sku}</span>
                    </div>
                  </div>

                  {/* Quantity controls */}
                  <div className="flex items-center space-x-1.5 bg-neutral-100 rounded-lg p-0.5 border border-neutral-200">
                    <button
                      onClick={() => updateCartQuantity(item.product.id, item.quantity - 1)}
                      className="p-1 text-neutral-600 hover:text-neutral-900 hover:bg-white rounded transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono text-xs font-bold w-6 text-center text-neutral-900">
                      {item.quantity}
                    </span>
                    <button
                      disabled={item.quantity >= item.product.stock}
                      onClick={() => updateCartQuantity(item.product.id, item.quantity + 1)}
                      className={`p-1 rounded transition-colors ${
                        item.quantity >= item.product.stock
                          ? 'text-neutral-300 cursor-not-allowed'
                          : 'text-neutral-600 hover:text-neutral-900 hover:bg-white'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Item Total & Remove */}
                  <div className="text-right min-w-[65px]">
                    <div className="font-bold text-xs text-neutral-900 font-mono">
                      ${(item.quantity * item.unitPrice).toFixed(2)}
                    </div>
                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-[10px] text-neutral-400 hover:text-rose-500 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Cart Financial Summary & Checkout */}
          <div className="p-4 bg-neutral-50 border-t border-neutral-200 rounded-b-xl space-y-3">
            {/* Discount selector */}
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500 font-medium">Discount</span>
              <div className="flex items-center space-x-1">
                {[0, 5, 10, 15].map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setDiscountPercent(pct)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                      discountPercent === pct
                        ? 'bg-neutral-800 text-white'
                        : 'bg-neutral-200 text-neutral-600 hover:bg-neutral-300'
                    }`}
                  >
                    {pct === 0 ? 'None' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-1 text-xs text-neutral-600">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span className="font-mono">${subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Discount ({discountPercent}%):</span>
                  <span className="font-mono">-${discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Sales Tax (8.25%):</span>
                <span className="font-mono">${tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-neutral-900 pt-1 border-t border-neutral-200">
                <span>Total Amount:</span>
                <span className="font-mono text-base text-emerald-700">
                  ${total.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Checkout Button */}
            <button
              id="btn-pos-checkout"
              disabled={cart.length === 0}
              onClick={() => {
                setCashTendered(total.toFixed(2));
                setIsCheckoutOpen(true);
              }}
              className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                cart.length === 0
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Charge &bull; ${total.toFixed(2)}</span>
            </button>
          </div>
        </div>
      </div>

      {/* CHECKOUT PAYMENT MODAL */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-neutral-200">
            <div className="bg-neutral-900 text-white p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Complete Payment & Sale</h3>
                <p className="text-xs text-neutral-400">
                  Real-time stock will be deducted immediately upon sale confirmation.
                </p>
              </div>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                className="text-neutral-400 hover:text-white p-1"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Grand Total Display */}
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-center">
                <span className="text-xs uppercase tracking-wider text-emerald-800 font-bold block">
                  Amount Due
                </span>
                <span className="text-3xl font-extrabold text-emerald-900 font-mono">
                  ${total.toFixed(2)}
                </span>
              </div>

              {/* Payment Methods */}
              <div>
                <label className="text-xs font-bold uppercase text-neutral-600 block mb-2">
                  Select Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1.5 ${
                      paymentMethod === 'CASH'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                    }`}
                  >
                    <Banknote className="w-5 h-5 text-emerald-600" />
                    <span className="text-xs">Cash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CARD')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1.5 ${
                      paymentMethod === 'CARD'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 text-sky-600" />
                    <span className="text-xs">Credit/Debit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('MOBILE_PAY')}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1.5 ${
                      paymentMethod === 'MOBILE_PAY'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 text-violet-600" />
                    <span className="text-xs">Mobile Pay</span>
                  </button>
                </div>
              </div>

              {/* Cash Tendered & Change Calculation */}
              {paymentMethod === 'CASH' && (
                <div className="space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-neutral-700">
                      Cash Tendered ($)
                    </label>
                    <span className="text-xs text-neutral-500">Quick Denominations:</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min={total}
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-lg font-mono font-bold text-neutral-900 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Quick cash denomination buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickCash(total)}
                      className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    >
                      Exact (${total.toFixed(2)})
                    </button>
                    {[10, 20, 50, 100].map((amt) => {
                      if (amt < total && amt !== 100) return null;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setQuickCash(amt)}
                          className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer font-mono"
                        >
                          ${amt}
                        </button>
                      );
                    })}
                  </div>

                  {/* Change Output */}
                  <div className="pt-2 border-t border-neutral-200 flex justify-between items-center">
                    <span className="text-xs font-bold text-neutral-700">Change Due to Customer:</span>
                    <span
                      className={`text-lg font-bold font-mono ${
                        tenderedNum < total ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      ${changeDue.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Cashier input */}
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Cashier on duty:</span>
                <input
                  type="text"
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  className="border border-neutral-200 px-2 py-1 rounded text-neutral-800 text-xs w-48 font-medium"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl font-medium text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-complete-sale"
                  type="button"
                  onClick={handleCompleteSale}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center space-x-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Confirm Sale & Print</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SALES RECEIPT MODAL */}
      <ReceiptModal
        transaction={lastTransaction}
        onClose={() => setLastTransaction(null)}
        onNavigateToOrders={() => onNavigateToOrders('orders')}
      />
    </div>
  );
};
