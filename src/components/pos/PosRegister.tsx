import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Product, PaymentMethod, Transaction } from '../../types';
import { ProductModal } from '../inventory/ProductModal';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Edit2,
  DollarSign,
  CreditCard,
  ScanBarcode,
  Printer,
  X,
  CheckCircle2,
  Tag,
  Sparkles,
} from 'lucide-react';
import { playScannerBeep, playSuccessChime } from '../../utils/audio';

interface PosRegisterProps {
  onOpenQuickScan: () => void;
  onNavigateToOrders?: (tab: any) => void;
  onOpenUpgradeModal?: () => void;
}

export const PosRegister: React.FC<PosRegisterProps> = ({
  onOpenQuickScan,
  onNavigateToOrders,
  onOpenUpgradeModal,
}) => {
  const {
    products,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    processTransaction,
    subscriptionLevel,
  } = useRetail();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [cashierName, setCashierName] = useState('Alex Rivera');

  // Product editing modal on POS Tab
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  // Checkout modal
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashTendered, setCashTendered] = useState('');
  const [lastReceipt, setLastReceipt] = useState<Transaction | null>(null);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [products]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === 'ALL' || p.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  // Handle barcode submit
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    const matched = products.find(
      (p) =>
        p.barcode.toLowerCase() === barcodeInput.trim().toLowerCase() ||
        p.sku.toLowerCase() === barcodeInput.trim().toLowerCase()
    );

    if (matched) {
      addToCart(matched, 1);
      playScannerBeep();
      setBarcodeInput('');
    } else {
      alert(`No product found with barcode/SKU: "${barcodeInput}"`);
    }
  };

  // Cart Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const discountAmount = +(subtotal * (discountPercent / 100)).toFixed(2);
  const taxableSubtotal = subtotal - discountAmount;
  const tax = +(taxableSubtotal * 0.08).toFixed(2);
  const grandTotal = +(taxableSubtotal + tax).toFixed(2);
  const tenderedNum = parseFloat(cashTendered) || 0;
  const changeDue = tenderedNum > grandTotal ? +(tenderedNum - grandTotal).toFixed(2) : 0;

  const handleCompleteSale = () => {
    if (cart.length === 0) return;
    const tx = processTransaction(
      paymentMethod,
      paymentMethod === 'CASH' ? tenderedNum || grandTotal : grandTotal,
      discountPercent,
      cashierName
    );
    setLastReceipt(tx);
    setIsCheckoutOpen(false);
    setCashTendered('');
    setDiscountPercent(0);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Product Catalog & Search (7 Cols) */}
      <div className="lg:col-span-7 space-y-4">
        {/* Search, Barcode Input & Quick Add Product button */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            {/* Search Bar */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by name, SKU, or barcode..."
                className="w-full bg-neutral-850 border border-neutral-700/80 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            {/* Quick Barcode Scan Input */}
            <form onSubmit={handleBarcodeSubmit} className="relative sm:w-48 flex-shrink-0">
              <ScanBarcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode [Enter]"
                className="w-full bg-neutral-850 border border-neutral-700/80 rounded-xl pl-9 pr-2 py-2 text-xs text-white font-mono placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </form>

            {/* Add product directly from POS Tab button */}
            <button
              onClick={() => {
                setEditingProduct(null);
                setIsProductModalOpen(true);
              }}
              className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold border border-neutral-700 flex items-center justify-center space-x-1 shrink-0 transition-colors cursor-pointer"
              title="Add a new product directly from the POS Tab"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Add Product</span>
            </button>
          </div>

          {/* Category Filter Chips */}
          <div className="flex overflow-x-auto space-x-1.5 py-1 scrollbar-none text-xs">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-neutral-850 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredProducts.map((prod) => {
            const isLow = prod.stock <= prod.minThreshold;
            const isOut = prod.stock <= 0;

            return (
              <div
                key={prod.id}
                className="bg-neutral-900 border border-neutral-800/80 hover:border-neutral-700 rounded-2xl p-3.5 flex flex-col justify-between transition-all group relative overflow-hidden"
              >
                <div>
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <span className="text-[10px] text-neutral-400 font-mono truncate max-w-[90px]">
                      {prod.sku}
                    </span>

                    {/* POS PRODUCT EDIT BUTTON - Requested feature */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingProduct(prod);
                        setIsProductModalOpen(true);
                      }}
                      className="p-1 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                      title="Edit price, barcode, or stock directly from POS"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h4 className="text-xs font-bold text-white line-clamp-2 min-h-[32px] leading-tight">
                    {prod.name}
                  </h4>

                  <div className="flex items-center space-x-2 mt-2">
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                        isOut
                          ? 'bg-rose-950 text-rose-300 border border-rose-800'
                          : isLow
                          ? 'bg-amber-950 text-amber-300 border border-amber-800'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {prod.stock} in stock
                    </span>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-neutral-800 flex items-center justify-between">
                  <span className="text-sm font-black text-emerald-400 font-mono">
                    ${prod.sellingPrice.toFixed(2)}
                  </span>

                  <button
                    disabled={isOut}
                    onClick={() => {
                      addToCart(prod, 1);
                      playScannerBeep();
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1 cursor-pointer ${
                      isOut
                        ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT COLUMN: Active Cart Register (5 Cols) */}
      <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-xl p-5 flex flex-col min-h-[580px] sticky top-20">
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
          <div className="flex items-center space-x-2">
            <ShoppingCart className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Current Cart Register</h3>
            <span className="bg-emerald-950 text-emerald-400 text-xs font-bold font-mono px-2 py-0.5 rounded-full border border-emerald-800">
              {cart.reduce((sum, it) => sum + it.quantity, 0)} items
            </span>
          </div>

          {cart.length > 0 && (
            <button
              onClick={clearCart}
              className="text-xs text-rose-400 hover:text-rose-300 flex items-center space-x-1 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[320px]">
          {cart.length === 0 ? (
            <div className="text-center py-16 text-neutral-500 space-y-2">
              <ShoppingCart className="w-10 h-10 mx-auto opacity-30" />
              <p className="text-xs">Cart is empty.</p>
              <p className="text-[11px] text-neutral-600">Scan barcode or click items to add to sale.</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.product.id}
                className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 flex items-center justify-between gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <h5 className="text-xs font-bold text-white truncate">{item.product.name}</h5>
                    {/* Inline edit product from cart item */}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(item.product);
                        setIsProductModalOpen(true);
                      }}
                      className="text-neutral-500 hover:text-emerald-400 p-0.5 rounded transition-colors cursor-pointer"
                      title="Edit this product details or price"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-[11px] text-neutral-400 font-mono">
                    ${item.unitPrice.toFixed(2)} each
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <div className="flex items-center bg-neutral-900 border border-neutral-700 rounded-lg overflow-hidden">
                    <button
                      onClick={() => updateCartQuantity(item.product.id, item.quantity - 1)}
                      className="px-2 py-1 text-neutral-300 hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2 text-xs font-bold font-mono text-white">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateCartQuantity(item.product.id, item.quantity + 1)}
                      className="px-2 py-1 text-neutral-300 hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <span className="text-xs font-black font-mono text-white w-14 text-right">
                    ${item.total.toFixed(2)}
                  </span>

                  <button
                    onClick={() => removeFromCart(item.product.id)}
                    className="text-neutral-500 hover:text-rose-400 p-1 rounded transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Calculation Summary & Tender */}
        <div className="pt-3 border-t border-neutral-800 space-y-2 text-xs text-neutral-400">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span className="font-mono text-neutral-200">${subtotal.toFixed(2)}</span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center space-x-1">
              <Tag className="w-3 h-3 text-amber-400" />
              <span>Discount (%):</span>
            </span>
            <div className="flex items-center space-x-1">
              {[0, 5, 10, 15].map((d) => (
                <button
                  key={d}
                  onClick={() => setDiscountPercent(d)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                    discountPercent === d ? 'bg-amber-500 text-neutral-950' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {d}%
                </button>
              ))}
            </div>
          </div>

          {discountAmount > 0 && (
            <div className="flex justify-between text-amber-400">
              <span>Discount Applied:</span>
              <span className="font-mono">-${discountAmount.toFixed(2)}</span>
            </div>
          )}

          <div className="flex justify-between">
            <span>Sales Tax (8%):</span>
            <span className="font-mono text-neutral-200">${tax.toFixed(2)}</span>
          </div>

          <div className="flex justify-between text-base font-black text-white pt-2 border-t border-neutral-800">
            <span>Total Payable:</span>
            <span className="text-emerald-400 font-mono text-lg">${grandTotal.toFixed(2)}</span>
          </div>

          {/* Quick Tender Options */}
          <div className="pt-2">
            <button
              disabled={cart.length === 0}
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-sm font-bold transition-all shadow-md flex items-center justify-center space-x-2 cursor-pointer"
            >
              <DollarSign className="w-4 h-4" />
              <span>Proceed to Payment (${grandTotal.toFixed(2)})</span>
            </button>
          </div>
        </div>
      </div>

      {/* CHECKOUT TENDER MODAL */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Complete Sale Checkout</h4>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="text-center py-2 bg-neutral-850 rounded-xl border border-neutral-800">
                <span className="text-neutral-400 block text-[11px]">Total Balance Due</span>
                <span className="text-2xl font-black text-emerald-400 font-mono">
                  ${grandTotal.toFixed(2)}
                </span>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="text-neutral-300 font-semibold block mb-1.5">Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                      paymentMethod === 'CASH'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                    }`}
                  >
                    <DollarSign className="w-4 h-4" />
                    <span>Cash Drawer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CARD')}
                    className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                      paymentMethod === 'CARD'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Card Terminal</span>
                  </button>
                </div>
              </div>

              {paymentMethod === 'CASH' && (
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Cash Tendered ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={grandTotal.toFixed(2)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-base focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                  {tenderedNum >= grandTotal && (
                    <div className="mt-2 p-2 bg-emerald-950/60 border border-emerald-800 rounded-lg flex justify-between text-emerald-300 font-bold font-mono">
                      <span>Change Due:</span>
                      <span>${changeDue.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-neutral-800 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCompleteSale}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finalize &amp; Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED RECEIPT MODAL */}
      {lastReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full text-neutral-900 overflow-hidden font-mono text-xs">
            <div className="p-6 space-y-4">
              <div className="text-center space-y-1 border-b border-dashed border-neutral-300 pb-3">
                <h3 className="text-base font-black uppercase tracking-wider font-sans">RetailOS Store</h3>
                <p className="text-[11px] text-neutral-500 font-sans">Store Point of Sale Checkout</p>
                <p className="text-[10px] text-neutral-400">{lastReceipt.receiptNumber}</p>
                <p className="text-[10px] text-neutral-400">
                  {new Date(lastReceipt.timestamp).toLocaleString()}
                </p>
              </div>

              <div className="space-y-1.5 py-1">
                {lastReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="truncate max-w-[180px]">
                      {it.quantity}x {it.productName}
                    </span>
                    <span className="font-bold">${it.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-neutral-300 pt-2 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>${lastReceipt.subtotal.toFixed(2)}</span>
                </div>
                {lastReceipt.discount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Discount:</span>
                    <span>-${lastReceipt.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax (8%):</span>
                  <span>${lastReceipt.tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-neutral-950 pt-1 border-t border-neutral-200">
                  <span>Total Paid:</span>
                  <span>${lastReceipt.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-neutral-500">
                  <span>Method:</span>
                  <span>{lastReceipt.paymentMethod}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-neutral-200 font-sans">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setLastReceipt(null)}
                  className="flex-1 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POS Product Edit Modal */}
      <ProductModal
        isOpen={isProductModalOpen}
        onClose={() => {
          setIsProductModalOpen(false);
          setEditingProduct(null);
        }}
        product={editingProduct}
        onOpenUpgradeModal={onOpenUpgradeModal}
      />
    </div>
  );
};
