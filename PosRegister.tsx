import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Product, PaymentMethod, Transaction, SplitTender, CurrencyCode } from '../../types';
import { ProductModal } from '../inventory/ProductModal';
import { ReceiveAdvanceDepositModal } from '../customers/ReceiveAdvanceDepositModal';
import { ExchangeRateModal } from '../currency/ExchangeRateModal';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';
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
  Users,
  Wallet,
  AlertCircle,
  Smartphone,
  Building,
  FileCheck,
  Split,
  QrCode,
  ArrowRight,
  Receipt,
  Check,
  Coins,
  RefreshCw,
  ArrowRightLeft,
  Clock,
  RotateCcw,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { playScannerBeep, playSuccessChime } from '../../utils/audio';

interface PosRegisterProps {
  onOpenQuickScan: () => void;
  onNavigateToOrders?: (tab: any) => void;
  onOpenUpgradeModal?: () => void;
  onOpenPinSwitch?: () => void;
}

export const PosRegister: React.FC<PosRegisterProps> = ({
  onOpenQuickScan,
  onNavigateToOrders,
  onOpenUpgradeModal,
  onOpenPinSwitch,
}) => {
  const {
    products,
    cart,
    customers,
    transactions,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    processTransaction,
    processRefund,
    subscriptionLevel,
    exchangeRates,
    selectedCurrency,
    setSelectedCurrency,
    convertAmount,
    formatCurrency,
    activeStoreUser,
    hasPermission,
    activeShift,
    pendingZReadShift,
  } = useRetail();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const cashierName = activeStoreUser.displayName;

  // Refund Modal state
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundTxId, setRefundTxId] = useState<string>('MANUAL');
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('CASH');
  const [refundReason, setRefundReason] = useState<string>('Customer return');
  const [refundRestoreStock, setRefundRestoreStock] = useState<boolean>(true);
  const [refundError, setRefundError] = useState<string | null>(null);

  // Product editing modal on POS Tab
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  // Receive Advance Cash modal from POS
  const [isAdvanceDepositModalOpen, setIsAdvanceDepositModalOpen] = useState(false);

  // Multi-Currency & Exchange Rate state
  const [tenderCurrency, setTenderCurrency] = useState<CurrencyCode>('USD');
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);

  // Checkout modal
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashTendered, setCashTendered] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [lastReceipt, setLastReceipt] = useState<Transaction | null>(null);

  // Different Payment Options state
  const [cardBrand, setCardBrand] = useState<'Visa' | 'Mastercard' | 'Amex' | 'Debit Card'>('Visa');
  const [cardAuthRef, setCardAuthRef] = useState('');
  const [mobileWalletType, setMobileWalletType] = useState<
    | 'EcoCash USD'
    | 'EcoCash ZiG'
    | 'OneMoney'
    | 'Innbucks'
    | 'M-Pesa'
    | 'MTN MoMo'
    | 'Airtel Money'
    | 'Apple Pay'
    | 'Google Pay'
    | 'Cash App'
    | 'Venmo'
  >('EcoCash USD');
  const [mobilePhoneOrRef, setMobilePhoneOrRef] = useState('');
  const [bankWireRef, setBankWireRef] = useState('');
  const [checkNumber, setCheckNumber] = useState('');
  const [checkBankName, setCheckBankName] = useState('');

  // Split Multi-Tender Payment state
  const [splitTenders, setSplitTenders] = useState<SplitTender[]>([]);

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
    }
  };

  // Cart Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const discountAmount = +(subtotal * (discountPercent / 100)).toFixed(2);
  const taxableSubtotal = subtotal - discountAmount;
  const tax = +(taxableSubtotal * 0.08).toFixed(2);
  const grandTotal = +(taxableSubtotal + tax).toFixed(2);

  // Active Exchange Rate for Tender Currency
  const activeRateObj = useMemo(() => {
    return (
      exchangeRates.find((r) => r.code === tenderCurrency) || {
        code: 'USD' as CurrencyCode,
        symbol: '$',
        rate: 1.0,
        name: 'US Dollar',
      }
    );
  }, [exchangeRates, tenderCurrency]);

  const activeRate = activeRateObj.rate || 1.0;
  const payableInTenderCurrency = +(grandTotal * activeRate).toFixed(2);

  // Cash tendered calculations
  const tenderedNum = parseFloat(cashTendered) || 0;

  const changeDueInTenderCurrency = useMemo(() => {
    if (tenderCurrency === 'USD') {
      return tenderedNum > grandTotal ? +(tenderedNum - grandTotal).toFixed(2) : 0;
    }
    return tenderedNum > payableInTenderCurrency ? +(tenderedNum - payableInTenderCurrency).toFixed(2) : 0;
  }, [tenderCurrency, tenderedNum, grandTotal, payableInTenderCurrency]);

  const changeDueBaseUSD = useMemo(() => {
    if (tenderCurrency === 'USD') return changeDueInTenderCurrency;
    return activeRate > 0 ? +(changeDueInTenderCurrency / activeRate).toFixed(2) : 0;
  }, [tenderCurrency, changeDueInTenderCurrency, activeRate]);

  const tenderedBaseUSD = useMemo(() => {
    if (tenderCurrency === 'USD') return tenderedNum;
    return activeRate > 0 ? +(tenderedNum / activeRate).toFixed(2) : 0;
  }, [tenderCurrency, tenderedNum, activeRate]);

  const changeDue = changeDueBaseUSD;

  // Live conversion rates for quick display
  const zigRate = exchangeRates.find((r) => r.code === 'ZiG')?.rate || 27.5;
  const zarRate = exchangeRates.find((r) => r.code === 'ZAR')?.rate || 18.25;

  // Split calculation helper
  const splitTotal = useMemo(() => {
    return +splitTenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0).toFixed(2);
  }, [splitTenders]);

  const splitDifference = useMemo(() => {
    return +(grandTotal - splitTotal).toFixed(2);
  }, [grandTotal, splitTotal]);

  const isSplitBalanced = Math.abs(splitDifference) < 0.01;

  const handleCompleteSale = () => {
    if (cart.length === 0 || !activeShift || pendingZReadShift) return;

    let options: {
      splitDetails?: SplitTender[];
      paymentReference?: string;
      paymentProvider?: string;
      currency?: CurrencyCode;
      exchangeRate?: number;
      tenderedCurrencyAmount?: number;
      changeDueInCurrency?: number;
    } = {};
    let customerIdToPass: string | undefined = undefined;

    if (paymentMethod === 'CASH') {
      options = {
        paymentProvider:
          tenderCurrency === 'USD'
            ? 'Cash Drawer (USD)'
            : `Cash Drawer (${tenderCurrency} @ ${activeRate.toFixed(2)})`,
      };
    } else if (paymentMethod === 'CARD') {
      const auth = cardAuthRef.trim() || `AUTH-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      options = { paymentProvider: `${cardBrand} Terminal`, paymentReference: auth };
    } else if (paymentMethod === 'MOBILE_PAY') {
      const ref = mobilePhoneOrRef.trim() || `ECO-${Date.now().toString().slice(-6)}`;
      let provider = `${mobileWalletType} (Contactless)`;
      if (mobileWalletType === 'EcoCash ZiG' || tenderCurrency === 'ZiG') {
        const zigAmt = (grandTotal * zigRate).toFixed(2);
        provider = `EcoCash ZiG (${zigAmt} ZiG @ ${zigRate.toFixed(2)})`;
      } else if (mobileWalletType === 'EcoCash USD') {
        provider = `EcoCash USD ($${grandTotal.toFixed(2)})`;
      }
      options = { paymentProvider: provider, paymentReference: ref };
    } else if (paymentMethod === 'BANK_TRANSFER') {
      const ref = bankWireRef.trim() || `EFT-${Date.now().toString().slice(-6)}`;
      options = { paymentProvider: 'Direct Bank Wire / Instant EFT', paymentReference: ref };
    } else if (paymentMethod === 'CHECK') {
      const chk = checkNumber.trim() || '1001';
      const bnk = checkBankName.trim() || 'First Commercial Bank';
      options = { paymentProvider: `Check #${chk} (${bnk})`, paymentReference: chk };
    } else if (paymentMethod === 'STORE_CREDIT') {
      customerIdToPass = selectedCustomerId;
      options = { paymentProvider: 'Customer Advance Store Credit' };
    } else if (paymentMethod === 'SPLIT') {
      const usesCredit = splitTenders.some((s) => s.method === 'STORE_CREDIT');
      if (usesCredit) customerIdToPass = selectedCustomerId;
      options = {
        splitDetails: splitTenders,
        paymentProvider: `Split Multi-Tender (${splitTenders.length} methods)`,
      };
    }

    const tx = processTransaction(
      paymentMethod,
      paymentMethod === 'CASH' ? (tenderedBaseUSD || grandTotal) : grandTotal,
      discountPercent,
      cashierName,
      customerIdToPass,
      {
        ...options,
        currency: tenderCurrency,
        exchangeRate: activeRate,
        tenderedCurrencyAmount: tenderedNum > 0 ? tenderedNum : payableInTenderCurrency,
        changeDueInCurrency: changeDueInTenderCurrency > 0 ? changeDueInTenderCurrency : undefined,
      }
    );

    setLastReceipt(tx);
    setIsCheckoutOpen(false);
    setCashTendered('');
    setDiscountPercent(0);
    setCardAuthRef('');
    setMobilePhoneOrRef('');
    setBankWireRef('');
    setCheckNumber('');
    setCheckBankName('');
  };

  const handleOpenCheckout = () => {
    if (cart.length === 0 || !activeShift || pendingZReadShift) return;
    if (!selectedCustomerId && customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
    // Default 50/50 split initialization
    const half = +(grandTotal / 2).toFixed(2);
    const remainder = +(grandTotal - half).toFixed(2);
    const currentZigRate = exchangeRates.find((r) => r.code === 'ZiG')?.rate || 27.5;
    setSplitTenders([
      { method: 'CASH', amount: half, reference: 'Cash USD', currency: 'USD' },
      {
        method: 'MOBILE_PAY',
        amount: remainder,
        reference: `EcoCash ZiG (${(remainder * currentZigRate).toFixed(2)} ZiG)`,
        currency: 'ZiG',
        currencyAmount: +(remainder * currentZigRate).toFixed(2),
        exchangeRate: currentZigRate,
      },
    ]);
    setCashTendered('');
    setTenderCurrency('USD');
    setIsCheckoutOpen(true);
  };

  const handleAddSplitTender = () => {
    const unallocated = Math.max(0, splitDifference);
    setSplitTenders((prev) => [
      ...prev,
      { method: 'CARD', amount: unallocated, reference: '' }
    ]);
  };

  const handleRemoveSplitTender = (idx: number) => {
    if (splitTenders.length <= 1) return;
    setSplitTenders((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateSplitTender = (idx: number, updates: Partial<SplitTender>) => {
    setSplitTenders((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, ...updates };
        const curCode = updated.currency || 'USD';
        const rate = exchangeRates.find((r) => r.code === curCode)?.rate || 1.0;
        updated.exchangeRate = rate;
        if ('currencyAmount' in updates && updates.currencyAmount !== undefined) {
          updated.amount = rate > 0 ? +(updates.currencyAmount / rate).toFixed(2) : 0;
        } else if ('amount' in updates && updates.amount !== undefined) {
          updated.currencyAmount = +(updates.amount * rate).toFixed(2);
        }
        return updated;
      })
    );
  };

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId);
  const creditSplitItem = splitTenders.find((s) => s.method === 'STORE_CREDIT');
  const creditAmountNeeded = paymentMethod === 'STORE_CREDIT' ? grandTotal : (creditSplitItem ? Number(creditSplitItem.amount) || 0 : 0);
  const isCreditExceeded = activeCustomer
    ? creditAmountNeeded > (activeCustomer.advanceBalance + activeCustomer.creditLimit)
    : creditAmountNeeded > 0;


  const saleTransactions = useMemo(() => {
    return transactions.filter((t) => t.type !== 'REFUND').slice(0, 30);
  }, [transactions]);

  const handleOpenRefundModal = () => {
    setRefundError(null);
    setRefundTxId('MANUAL');
    setRefundAmount('');
    setRefundMethod('CASH');
    setRefundReason('Customer return');
    setRefundRestoreStock(true);
    setIsRefundModalOpen(true);
  };

  const handleSelectRefundTx = (txId: string) => {
    setRefundTxId(txId);
    if (txId === 'MANUAL') {
      setRefundAmount('');
    } else {
      const tx = saleTransactions.find((t) => t.id === txId);
      if (tx) {
        setRefundAmount(tx.total.toFixed(2));
        if (tx.paymentMethod === 'CASH' || tx.paymentMethod === 'MOBILE_PAY' || tx.paymentMethod === 'CARD' || tx.paymentMethod === 'BANK_TRANSFER') {
          setRefundMethod(tx.paymentMethod);
        }
      }
    }
  };

  const handleSubmitRefund = (e: React.FormEvent) => {
    e.preventDefault();
    setRefundError(null);
    if (!activeShift) {
      setRefundError('Start of Day shift must be open to record a shift refund.');
      return;
    }
    const amt = parseFloat(refundAmount) || 0;
    if (amt <= 0) {
      setRefundError('Refund amount must be greater than $0.00.');
      return;
    }
    if (!refundReason.trim()) {
      setRefundError('Please enter a refund reason.');
      return;
    }
    try {
      const originalTx = refundTxId !== 'MANUAL' ? saleTransactions.find((t) => t.id === refundTxId) : undefined;
      const receipt = processRefund({
        originalTxId: originalTx?.receiptNumber,
        amount: amt,
        paymentMethod: refundMethod,
        reason: refundReason.trim(),
        items: originalTx && refundRestoreStock ? originalTx.items : undefined,
      });
      setIsRefundModalOpen(false);
      setLastReceipt(receipt);
    } catch (err: any) {
      setRefundError(err?.message || 'Unable to process refund.');
    }
  };

  return (
    <div className="space-y-4">
      {/* SHIFT / START OF DAY / Z-READ STATUS STRIP */}
      {pendingZReadShift ? (
        <div className="bg-rose-950/50 border border-rose-700/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start space-x-3">
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                POS Locked: Previous Z-Read ({pendingZReadShift.shiftNumber}) Awaiting Manager Approval
              </h3>
              <p className="text-xs text-rose-200/80 mt-0.5">
                Sales are disabled until a Manager or Admin approves the pending End of Day Z-Read and a new Start of Day shift is opened.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateToOrders?.('shifts')}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-xs"
          >
            <Clock className="w-4 h-4" />
            <span>Approve Pending Z-Read</span>
          </button>
        </div>
      ) : !activeShift ? (
        <div className="bg-amber-950/50 border border-amber-700/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start space-x-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Start of Day Required Before Making Sales
              </h3>
              <p className="text-xs text-amber-200/80 mt-0.5">
                Select a Till and enter Opening Cash Float, Opening EcoCash, Card, and Bank balances to unlock register sales.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateToOrders?.('shifts')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shrink-0 cursor-pointer shadow-xs"
          >
            <Clock className="w-4 h-4" />
            <span>Open Start of Day</span>
          </button>
        </div>
      ) : (
        <div className="bg-neutral-900 border border-emerald-800/60 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center space-x-1.5 text-emerald-400 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Shift Active: {activeShift.shiftNumber}</span>
            </span>
            <span className="text-neutral-400">&bull;</span>
            <span className="text-neutral-200 font-semibold">{activeShift.tillName}</span>
            <span className="text-neutral-400">&bull;</span>
            <span className="text-neutral-300">
              Cashier: <strong className="text-white">{cashierName}</strong>
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleOpenRefundModal}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-colors cursor-pointer ${
                hasPermission('canRefund')
                  ? 'bg-rose-950/60 hover:bg-rose-900 text-rose-200 border-rose-700/70'
                  : 'bg-neutral-850 hover:bg-neutral-800 text-neutral-400 border-neutral-700'
              }`}
              title={hasPermission('canRefund') ? 'Issue a customer refund or return' : 'Requires Can Refund permission'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Refund / Return</span>
              {!hasPermission('canRefund') && <Lock className="w-3 h-3 text-rose-400" />}
            </button>

            <button
              onClick={() => onNavigateToOrders?.('shifts')}
              className="px-3 py-1.5 bg-amber-950/60 hover:bg-amber-900 text-amber-200 border border-amber-700/70 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>End of Day / Z-Read</span>
            </button>
          </div>
        </div>
      )}

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Product Catalog & Search (7 Cols) */}
      <div className="lg:col-span-7 space-y-4">
        {/* Search, Barcode Input, Quick Add Product & Quick Receive Advance button */}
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
            <form onSubmit={handleBarcodeSubmit} className="relative sm:w-44 flex-shrink-0">
              <ScanBarcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode [Enter]"
                className="w-full bg-neutral-850 border border-neutral-700/80 rounded-xl pl-9 pr-2 py-2 text-xs text-white font-mono placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </form>

            {/* Quick Receive Advance Cash from POS */}
            <button
              onClick={() => setIsAdvanceDepositModalOpen(true)}
              className="px-3 py-2 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 rounded-xl text-xs font-bold border border-emerald-700/80 flex items-center justify-center space-x-1 shrink-0 transition-colors cursor-pointer shadow-xs"
              title="Receive advance cash deposit from a credit customer"
            >
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden xl:inline">Advance Cash</span>
            </button>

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
                    ${(Number(prod.sellingPrice) || 0).toFixed(2)}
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
                    ${(Number(item.unitPrice) || 0).toFixed(2)} each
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
                    ${(Number(item.total) || 0).toFixed(2)}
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

          <div className="pt-2 border-t border-neutral-800 space-y-2">
            <div className="flex justify-between items-baseline text-base font-black text-white">
              <span>Total Payable:</span>
              <span className="text-emerald-400 font-mono text-xl">${grandTotal.toFixed(2)}</span>
            </div>

            {/* Live Multi-Currency & EcoCash Equivalents Strip */}
            {grandTotal > 0 && (
              <div className="bg-neutral-850/90 border border-neutral-750/80 rounded-xl p-2.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-neutral-400 font-medium flex items-center space-x-1">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    <span>Live Currency Rates</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsRateModalOpen(true)}
                    className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center space-x-0.5 cursor-pointer"
                    title="Edit exchange rates"
                  >
                    <span>1$ = {zigRate} ZiG</span>
                    <RefreshCw className="w-2.5 h-2.5 ml-0.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <div className="bg-neutral-900/90 rounded-lg px-2 py-1.5 border border-neutral-750 flex items-center justify-between">
                    <span className="text-amber-300 font-bold text-[10px] flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>EcoCash ZiG:</span>
                    </span>
                    <span className="font-mono font-bold text-white text-[11px]">
                      {(grandTotal * zigRate).toFixed(2)} ZiG
                    </span>
                  </div>
                  <div className="bg-neutral-900/90 rounded-lg px-2 py-1.5 border border-neutral-750 flex items-center justify-between">
                    <span className="text-cyan-300 font-bold text-[10px] flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                      <span>Rand (ZAR):</span>
                    </span>
                    <span className="font-mono font-bold text-white text-[11px]">
                      R {(grandTotal * zarRate).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Quick Tender Options */}
          <div className="pt-2 space-y-2">
            {(!activeShift || pendingZReadShift) && (
              <div className="p-2.5 bg-amber-950/50 border border-amber-800/80 rounded-xl text-[11px] text-amber-200 flex items-center justify-between gap-2">
                <span>
                  {pendingZReadShift
                    ? 'Pending Z-Read approval required before new sales.'
                    : 'Start of Day required before completing sales.'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateToOrders?.('shifts')}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-neutral-950 font-bold rounded-lg shrink-0 cursor-pointer"
                >
                  Open Shift
                </button>
              </div>
            )}
            <button
              disabled={cart.length === 0 || !activeShift || Boolean(pendingZReadShift)}
              onClick={handleOpenCheckout}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold transition-all shadow-md flex items-center justify-center space-x-2 cursor-pointer"
            >
              {!activeShift || pendingZReadShift ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Start of Day Required to Sell</span>
                </>
              ) : (
                <>
                  <DollarSign className="w-4 h-4" />
                  <span>Proceed to Payment (${grandTotal.toFixed(2)})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* CHECKOUT TENDER MODAL */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-xl w-full text-neutral-100 max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-neutral-950 px-6 py-3.5 border-b border-neutral-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">Complete Sale Checkout</h4>
              </div>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              {/* Total Payable Banner & Multi-Currency Tender Selector */}
              <div className="p-3.5 bg-neutral-850 rounded-xl border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-neutral-400 block text-[11px]">Total Balance Due</span>
                    <span className="text-xs text-neutral-500">{cart.length} items &bull; 8% Tax included</span>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-emerald-400 font-mono">
                      ${grandTotal.toFixed(2)} <span className="text-xs font-normal text-neutral-400">USD</span>
                    </div>
                    {tenderCurrency !== 'USD' && (
                      <div className="text-xs font-mono font-bold text-amber-300">
                        &asymp; {activeRateObj.symbol} {payableInTenderCurrency.toFixed(2)} {tenderCurrency}
                        <span className="text-[10px] text-neutral-400 font-normal ml-1">(@ {activeRate})</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Currency Selection Tabs */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-neutral-300 font-semibold text-[11px] flex items-center space-x-1">
                      <Coins className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tender Settlement Currency:</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsRateModalOpen(true)}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Edit Rates</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['USD', 'ZiG', 'ZAR', 'BWP'] as CurrencyCode[]).map((cur) => {
                      const r = exchangeRates.find((ex) => ex.code === cur);
                      const isSelected = tenderCurrency === cur;
                      return (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => {
                            setTenderCurrency(cur);
                            const curRate = r?.rate || 1.0;
                            if (paymentMethod === 'CASH') {
                              setCashTendered(cur === 'USD' ? grandTotal.toFixed(2) : (grandTotal * curRate).toFixed(2));
                            }
                          }}
                          className={`py-1.5 px-2 rounded-xl text-center border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold shadow-xs'
                              : 'bg-neutral-900 border-neutral-750 text-neutral-400 hover:text-white hover:border-neutral-700'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight flex items-center justify-center space-x-1">
                            <span>{cur}</span>
                            {cur === 'ZiG' && <span className="text-[9px] px-1 bg-amber-500/30 text-amber-200 rounded">EcoCash</span>}
                          </div>
                          <div className="text-[10px] text-neutral-400 font-mono">
                            {cur === 'USD' ? '$1.00' : `1$ = ${r?.rate}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Payment Method Selector Grid */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-neutral-300 font-semibold">Select Payment Tender</label>
                  <span className="text-[10px] text-neutral-500">Choose single method or Split</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'CASH'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <DollarSign className="w-4 h-4" />
                    <span className="text-[11px]">Cash Drawer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CARD')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'CARD'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span className="text-[11px]">Card Terminal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('MOBILE_PAY')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'MOBILE_PAY'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span className="text-[11px]">Mobile Money</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('STORE_CREDIT')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'STORE_CREDIT'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span className="text-[11px]">Credit Sale</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Building className="w-4 h-4" />
                    <span className="text-[11px]">Bank Wire / EFT</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CHECK')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center justify-center space-y-1 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'CHECK'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-neutral-300 hover:bg-neutral-800'
                    }`}
                  >
                    <FileCheck className="w-4 h-4" />
                    <span className="text-[11px]">Check / Voucher</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('SPLIT')}
                    className={`col-span-2 py-2 px-2 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-all cursor-pointer text-center ${
                      paymentMethod === 'SPLIT'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-neutral-850 border-neutral-750 text-amber-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Split className="w-4 h-4" />
                    <span className="text-[11px]">Split Multi-Payment (Combine Tenders)</span>
                  </button>
                </div>
              </div>

              {/* 1. CASH DRAWER PANEL */}
              {paymentMethod === 'CASH' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-neutral-300 font-semibold">
                        Cash Tendered in {tenderCurrency} ({activeRateObj.symbol})
                      </label>
                      {tenderCurrency !== 'USD' && (
                        <span className="text-[10px] text-amber-300 font-mono">
                          Total Due: {activeRateObj.symbol} {payableInTenderCurrency.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span className="text-neutral-400 font-bold absolute left-3 top-1/2 -translate-y-1/2 text-sm">
                        {activeRateObj.symbol}
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        placeholder={tenderCurrency === 'USD' ? grandTotal.toFixed(2) : payableInTenderCurrency.toFixed(2)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl pl-9 pr-3 py-2.5 text-white font-mono text-base font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  {/* Preset Quick Denominations */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCashTendered(
                          tenderCurrency === 'USD'
                            ? grandTotal.toFixed(2)
                            : payableInTenderCurrency.toFixed(2)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-neutral-750 text-emerald-300 border border-neutral-700 cursor-pointer"
                    >
                      Exact (
                      {tenderCurrency === 'USD'
                        ? `$${grandTotal.toFixed(2)}`
                        : `${activeRateObj.symbol} ${payableInTenderCurrency.toFixed(2)}`}
                      )
                    </button>
                    {(tenderCurrency === 'USD'
                      ? [10, 20, 50, 100]
                      : tenderCurrency === 'ZiG'
                      ? [50, 100, 200, 500, 1000]
                      : tenderCurrency === 'ZAR'
                      ? [50, 100, 200, 500]
                      : [20, 50, 100, 200]
                    ).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setCashTendered(d.toFixed(2))}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-neutral-750 text-neutral-200 border border-neutral-700 cursor-pointer"
                      >
                        {activeRateObj.symbol} {d}
                      </button>
                    ))}
                  </div>

                  {/* Change Calculation */}
                  {((tenderCurrency === 'USD' && tenderedNum >= grandTotal) ||
                    (tenderCurrency !== 'USD' && tenderedNum >= payableInTenderCurrency)) && (
                    <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-xl space-y-1 text-emerald-300">
                      <div className="flex justify-between items-center font-bold">
                        <span className="text-xs">Change to Return:</span>
                        <span className="font-mono text-base">
                          {activeRateObj.symbol} {changeDueInTenderCurrency.toFixed(2)} {tenderCurrency}
                        </span>
                      </div>
                      {tenderCurrency !== 'USD' && (
                        <div className="flex justify-between items-center text-[11px] text-emerald-400/80 border-t border-emerald-900/60 pt-1">
                          <span>Equivalent in Base USD:</span>
                          <span className="font-mono font-bold">${changeDueBaseUSD.toFixed(2)} USD</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 2. CARD TERMINAL PANEL */}
              {paymentMethod === 'CARD' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1.5">Card Type</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['Visa', 'Mastercard', 'Amex', 'Debit Card'] as const).map((brand) => (
                        <button
                          key={brand}
                          type="button"
                          onClick={() => setCardBrand(brand)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            cardBrand === brand
                              ? 'bg-neutral-750 border-emerald-500 text-white shadow-xs'
                              : 'bg-neutral-900 border-neutral-750 text-neutral-400 hover:text-white'
                          }`}
                        >
                          {brand}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 bg-neutral-900 rounded-xl border border-neutral-750 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-neutral-300 text-xs">Terminal Reader Ready &bull; Tap, Chip or Swipe</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-400">${grandTotal.toFixed(2)}</span>
                  </div>

                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Auth / Terminal Approval Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={cardAuthRef}
                      onChange={(e) => setCardAuthRef(e.target.value)}
                      placeholder="e.g. AUTH-928401"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* 3. MOBILE MONEY / DIGITAL WALLET PANEL (ECOCASH & OTHERS) */}
              {paymentMethod === 'MOBILE_PAY' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1.5">
                      Select Mobile Money Network / Wallet
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          'EcoCash USD',
                          'EcoCash ZiG',
                          'OneMoney',
                          'Innbucks',
                          'M-Pesa',
                          'MTN MoMo',
                          'Airtel Money',
                          'Apple Pay',
                        ] as const
                      ).map((wallet) => (
                        <button
                          key={wallet}
                          type="button"
                          onClick={() => setMobileWalletType(wallet)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer text-center ${
                            mobileWalletType === wallet
                              ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-xs'
                              : 'bg-neutral-900 border-neutral-750 text-neutral-400 hover:text-white'
                          }`}
                        >
                          {wallet.includes('EcoCash') ? (
                            <span className="flex items-center justify-center space-x-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              <span>{wallet}</span>
                            </span>
                          ) : (
                            wallet
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* EcoCash Specific USSD & Conversion Banner */}
                  {(mobileWalletType === 'EcoCash USD' || mobileWalletType === 'EcoCash ZiG') && (
                    <div className="p-3 bg-amber-950/30 rounded-xl border border-amber-800/60 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Smartphone className="w-4 h-4 text-amber-400" />
                          <span className="font-bold text-amber-300 text-xs">
                            {mobileWalletType} Merchant Prompt
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-200">
                          {mobileWalletType === 'EcoCash ZiG'
                            ? `${(grandTotal * zigRate).toFixed(2)} ZiG`
                            : `$${grandTotal.toFixed(2)} USD`}
                        </span>
                      </div>

                      {mobileWalletType === 'EcoCash ZiG' && (
                        <div className="text-[11px] text-amber-200/80 flex items-center justify-between">
                          <span>Applied Exchange Rate:</span>
                          <span className="font-mono font-bold">1 USD = {zigRate.toFixed(2)} ZiG</span>
                        </div>
                      )}

                      <div className="bg-neutral-900/90 p-2.5 rounded-lg border border-neutral-800 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div>
                          <span className="text-neutral-400 block text-[10px]">Merchant USSD Dial String:</span>
                          <span className="font-mono text-emerald-400 font-bold select-all text-xs">
                            *151*2*2*084921*
                            {mobileWalletType === 'EcoCash ZiG'
                              ? (grandTotal * zigRate).toFixed(2)
                              : grandTotal.toFixed(2)}
                            #
                          </span>
                        </div>
                        <span className="text-[10px] bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded self-start sm:self-center">
                          EcoCash Merchant: #084921
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Standard prompt for other mobile money */}
                  {!mobileWalletType.includes('EcoCash') && (
                    <div className="p-3 bg-neutral-900 rounded-xl border border-neutral-750 flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <QrCode className="w-5 h-5 text-emerald-400" />
                        <div>
                          <span className="text-neutral-200 font-semibold block text-xs">
                            {mobileWalletType} Instant Push / QR Prompt
                          </span>
                          <span className="text-neutral-400 text-[10px]">Customer approves transaction on handset</span>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-emerald-400">${grandTotal.toFixed(2)}</span>
                    </div>
                  )}

                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Customer Phone Number or Mobile Money Approval Ref
                    </label>
                    <input
                      type="text"
                      value={mobilePhoneOrRef}
                      onChange={(e) => setMobilePhoneOrRef(e.target.value)}
                      placeholder={
                        mobileWalletType.includes('EcoCash')
                          ? 'e.g. 077 234 5678 or MP-994821'
                          : 'e.g. +254 712 345 678 or TXN-99482'
                      }
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* 4. CREDIT SALE / ADVANCE DEPOSIT PANEL */}
              {paymentMethod === 'STORE_CREDIT' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-neutral-300 font-semibold">Select Credit Customer</label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCheckoutOpen(false);
                          setIsAdvanceDepositModalOpen(true);
                        }}
                        className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                      >
                        <DollarSign className="w-3 h-3" />
                        <span>Receive Advance First</span>
                      </button>
                    </div>

                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-sans text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} &bull; Available Advance: ${(Number(c.advanceBalance) || 0).toFixed(2)} (Credit Limit: ${(Number(c.creditLimit) || 0).toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeCustomer && (
                    <div className="bg-neutral-900 p-3 rounded-xl border border-neutral-750 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-400">Current Cash in Advance:</span>
                        <span className="font-mono font-bold text-emerald-400">
                          ${(Number(activeCustomer.advanceBalance) || 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-400">Total Purchase:</span>
                        <span className="font-mono font-bold text-rose-400">
                          -${grandTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-xs pt-1.5 border-t border-neutral-800 font-bold">
                        <span className="text-neutral-300">Remaining Advance:</span>
                        <span
                          className={`font-mono ${
                            (Number(activeCustomer.advanceBalance) || 0) - grandTotal >= 0 ? 'text-emerald-300' : 'text-amber-400'
                          }`}
                        >
                          ${((Number(activeCustomer.advanceBalance) || 0) - grandTotal).toFixed(2)}
                        </span>
                      </div>

                      {(Number(activeCustomer.advanceBalance) || 0) < grandTotal && !isCreditExceeded && (
                        <div className="p-2 bg-amber-950/40 border border-amber-800/80 rounded-lg text-[10px] text-amber-200 flex items-center space-x-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>
                            Exceeds advance deposit by ${(grandTotal - (Number(activeCustomer.advanceBalance) || 0)).toFixed(2)}, covered by approved credit facility (${(Number(activeCustomer.creditLimit) || 0).toFixed(2)} limit).
                          </span>
                        </div>
                      )}

                      {isCreditExceeded && (
                        <div className="p-2 bg-rose-950/40 border border-rose-800/80 rounded-lg text-[10px] text-rose-200 flex items-center space-x-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span>
                            Sale exceeds customer's available advance deposit + credit limit by $
                            {(grandTotal - ((Number(activeCustomer.advanceBalance) || 0) + (Number(activeCustomer.creditLimit) || 0))).toFixed(2)}. Please receive advance cash first.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 5. BANK WIRE / INSTANT EFT PANEL */}
              {paymentMethod === 'BANK_TRANSFER' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div className="p-3 bg-neutral-900 rounded-xl border border-neutral-750 space-y-1 text-neutral-300 text-[11px]">
                    <div className="text-xs font-bold text-white flex items-center space-x-1.5">
                      <Building className="w-3.5 h-3.5 text-emerald-400" />
                      <span>RetailOS Operating Account Details</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Beneficiary:</span>
                      <span className="font-mono text-neutral-200">RetailOS Store Ops</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Bank &amp; Account #:</span>
                      <span className="font-mono text-neutral-200">National Bank &bull; 9021-4820-11</span>
                    </div>
                    <div className="flex justify-between text-neutral-400">
                      <span>Routing / Swift:</span>
                      <span className="font-mono text-neutral-200">RETLUS33</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Bank Wire / EFT Reference #
                    </label>
                    <input
                      type="text"
                      value={bankWireRef}
                      onChange={(e) => setBankWireRef(e.target.value)}
                      placeholder="e.g. WIRE-884920"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              {/* 6. CHECK / VOUCHER PANEL */}
              {paymentMethod === 'CHECK' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-neutral-300 font-semibold block mb-1">Check / Voucher #</label>
                      <input
                        type="text"
                        value={checkNumber}
                        onChange={(e) => setCheckNumber(e.target.value)}
                        placeholder="e.g. 4082"
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="text-neutral-300 font-semibold block mb-1">Issuing Bank Name</label>
                      <input
                        type="text"
                        value={checkBankName}
                        onChange={(e) => setCheckBankName(e.target.value)}
                        placeholder="e.g. Chase / Barclays"
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-white font-sans text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div className="text-[10px] text-neutral-400 italic">
                    Paper check/voucher will be logged for store ledger reconciliation.
                  </div>
                </div>
              )}

              {/* 7. SPLIT MULTI-TENDER PANEL */}
              {paymentMethod === 'SPLIT' && (
                <div className="bg-neutral-850/60 border border-neutral-750 p-3.5 rounded-xl space-y-3">
                  {/* Split Allocation Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-neutral-300 font-semibold">Tender Allocation Meter</span>
                      <span className="font-mono font-bold text-neutral-200">
                        ${splitTotal.toFixed(2)} / ${grandTotal.toFixed(2)}
                      </span>
                    </div>

                    <div className="h-2 w-full bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          isSplitBalanced
                            ? 'bg-emerald-400'
                            : splitDifference > 0
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, (splitTotal / grandTotal) * 100))}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[11px]">
                      {isSplitBalanced ? (
                        <span className="text-emerald-400 font-bold flex items-center space-x-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Exact Balance Matched &bull; Ready to finalize</span>
                        </span>
                      ) : splitDifference > 0 ? (
                        <span className="text-amber-400 font-semibold">
                          ${splitDifference.toFixed(2)} remaining to allocate
                        </span>
                      ) : (
                        <span className="text-rose-400 font-semibold">
                          ${(-splitDifference).toFixed(2)} over allocated
                        </span>
                      )}

                      {!isSplitBalanced && splitDifference > 0 && splitTenders.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const lastIdx = splitTenders.length - 1;
                            const current = Number(splitTenders[lastIdx].amount) || 0;
                            handleUpdateSplitTender(lastIdx, { amount: +(current + splitDifference).toFixed(2) });
                          }}
                          className="text-[10px] text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
                        >
                          Auto-Balance to Last Tender
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Split Tender Rows */}
                  <div className="space-y-2 pt-1">
                    {splitTenders.map((tender, idx) => {
                      const cur = tender.currency || 'USD';
                      const rate = tender.exchangeRate || exchangeRates.find((r) => r.code === cur)?.rate || 1.0;
                      return (
                        <div
                          key={idx}
                          className="p-2.5 bg-neutral-900 rounded-xl border border-neutral-750 flex flex-col sm:flex-row sm:items-center gap-2"
                        >
                          {/* Tender Method Selector */}
                          <div className="sm:w-36 shrink-0">
                            <select
                              value={tender.method}
                              onChange={(e) =>
                                handleUpdateSplitTender(idx, {
                                  method: e.target.value as SplitTender['method'],
                                })
                              }
                              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-hidden"
                            >
                              <option value="CASH">Cash Drawer</option>
                              <option value="MOBILE_PAY">EcoCash / Mobile</option>
                              <option value="CARD">Card Terminal</option>
                              <option value="STORE_CREDIT">Customer Credit</option>
                              <option value="BANK_TRANSFER">Bank Wire</option>
                              <option value="CHECK">Check</option>
                            </select>
                          </div>

                          {/* Currency Selector */}
                          <div className="sm:w-28 shrink-0">
                            <select
                              value={cur}
                              onChange={(e) => {
                                const newCur = e.target.value as CurrencyCode;
                                const newRate = exchangeRates.find((r) => r.code === newCur)?.rate || 1.0;
                                const baseAmt = Number(tender.amount) || 0;
                                handleUpdateSplitTender(idx, {
                                  currency: newCur,
                                  exchangeRate: newRate,
                                  currencyAmount: +(baseAmt * newRate).toFixed(2),
                                });
                              }}
                              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-amber-300 font-bold focus:outline-hidden"
                            >
                              <option value="USD">USD ($)</option>
                              <option value="ZiG">ZiG (EcoCash)</option>
                              <option value="ZAR">ZAR (R)</option>
                              <option value="BWP">BWP (P)</option>
                            </select>
                          </div>

                          {/* Amount Input */}
                          <div className="relative sm:w-32 shrink-0">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={cur === 'USD' ? tender.amount : (tender.currencyAmount ?? +(Number(tender.amount) * rate).toFixed(2))}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                if (cur === 'USD') {
                                  handleUpdateSplitTender(idx, { amount: val });
                                } else {
                                  handleUpdateSplitTender(idx, { currencyAmount: val });
                                }
                              }}
                              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono font-bold focus:outline-hidden"
                            />
                            {cur !== 'USD' && (
                              <span className="block text-[9px] text-neutral-400 font-mono mt-0.5">
                                &asymp; ${(Number(tender.amount) || 0).toFixed(2)} USD
                              </span>
                            )}
                          </div>

                          {/* Reference / Notes */}
                          <div className="flex-1">
                            <input
                              type="text"
                              placeholder="Ref #, phone or note (optional)"
                              value={tender.reference || ''}
                              onChange={(e) =>
                                handleUpdateSplitTender(idx, {
                                  reference: e.target.value,
                                })
                              }
                              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-hidden"
                            />
                          </div>

                          {/* Remove Button */}
                          {splitTenders.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSplitTender(idx)}
                              className="p-1.5 text-neutral-500 hover:text-rose-400 rounded-lg transition-colors cursor-pointer self-end sm:self-center"
                              title="Remove tender"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Tender Button */}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleAddSplitTender}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-750 text-emerald-400 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer border border-neutral-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Another Payment Method</span>
                    </button>

                    <span className="text-[10px] text-neutral-500">
                      {splitTenders.length} methods configured
                    </span>
                  </div>

                  {/* Customer account selection if any split uses STORE_CREDIT */}
                  {splitTenders.some((s) => s.method === 'STORE_CREDIT') && (
                    <div className="mt-3 p-3 bg-neutral-900 border border-neutral-750 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-neutral-300 font-semibold text-xs">
                          Customer for Credit Portion (${creditAmountNeeded.toFixed(2)})
                        </label>
                        {activeCustomer && (
                          <span className="text-[11px] font-mono text-emerald-400">
                            Avail: ${(Number(activeCustomer.advanceBalance) || 0).toFixed(2)}
                          </span>
                        )}
                      </div>
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                        className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      >
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} &bull; Available Advance: ${(Number(c.advanceBalance) || 0).toFixed(2)} (Limit: ${(Number(c.creditLimit) || 0).toFixed(2)})
                          </option>
                        ))}
                      </select>

                      {isCreditExceeded && (
                        <div className="p-2 bg-rose-950/40 border border-rose-800 rounded-lg text-[10px] text-rose-200">
                          Credit portion (${creditAmountNeeded.toFixed(2)}) exceeds available deposit + limit.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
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
                  disabled={
                    cart.length === 0 ||
                    (paymentMethod === 'SPLIT' && !isSplitBalanced) ||
                    (paymentMethod === 'STORE_CREDIT' && isCreditExceeded) ||
                    (paymentMethod === 'SPLIT' && creditAmountNeeded > 0 && isCreditExceeded)
                  }
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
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

              {lastReceipt.customerName && (
                <div className="bg-neutral-50 p-2 rounded-lg border border-neutral-200 text-[11px] font-sans">
                  <span className="text-neutral-500 block text-[10px]">Customer Account:</span>
                  <span className="font-bold text-neutral-900">{lastReceipt.customerName}</span>
                </div>
              )}

              <div className="space-y-1.5 py-1">
                {lastReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="truncate max-w-[180px]">
                      {it.quantity}x {it.productName}
                    </span>
                    <span className="font-bold">${(Number(it.total) || 0).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-neutral-300 pt-2 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>${(Number(lastReceipt.subtotal) || 0).toFixed(2)}</span>
                </div>
                {(Number(lastReceipt.discount) || 0) > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Discount:</span>
                    <span>-${(Number(lastReceipt.discount) || 0).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax (8%):</span>
                  <span>${(Number(lastReceipt.tax) || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-neutral-950 pt-1 border-t border-neutral-200">
                  <span>Total Paid (USD Base):</span>
                  <span>${(Number(lastReceipt.total) || 0).toFixed(2)}</span>
                </div>

                {/* Multi-Currency Applied Rates */}
                {lastReceipt.currency && lastReceipt.currency !== 'USD' && (
                  <div className="bg-neutral-50 p-2 rounded-lg border border-neutral-200 text-[10px] space-y-1">
                    <div className="flex justify-between font-bold text-neutral-800">
                      <span>Tender Settlement:</span>
                      <span>{lastReceipt.currency} (Rate: 1 USD = {lastReceipt.exchangeRate})</span>
                    </div>
                    {lastReceipt.tenderedCurrencyAmount !== undefined && lastReceipt.tenderedCurrencyAmount > 0 && (
                      <div className="flex justify-between text-neutral-600">
                        <span>Tendered in {lastReceipt.currency}:</span>
                        <span className="font-mono font-bold">
                          {lastReceipt.tenderedCurrencyAmount.toFixed(2)} {lastReceipt.currency}
                        </span>
                      </div>
                    )}
                    {lastReceipt.changeDueInCurrency !== undefined && lastReceipt.changeDueInCurrency > 0 && (
                      <div className="flex justify-between text-emerald-700 font-bold border-t border-neutral-200 pt-1">
                        <span>Change Returned:</span>
                        <span className="font-mono">
                          {lastReceipt.changeDueInCurrency.toFixed(2)} {lastReceipt.currency} (~${(lastReceipt.changeDue || 0).toFixed(2)} USD)
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Tender Breakdown for Split or Single Method */}
                {lastReceipt.paymentMethod === 'SPLIT' && lastReceipt.splitDetails ? (
                  <div className="py-1.5 space-y-1 border-t border-dashed border-neutral-200 text-[10px]">
                    <span className="font-bold text-neutral-800 uppercase block">
                      Multi-Tender Payment Split:
                    </span>
                    {lastReceipt.splitDetails.map((s, idx) => (
                      <div key={idx} className="flex justify-between pl-1">
                        <span className="text-neutral-600">
                          &bull; {s.method === 'STORE_CREDIT' ? 'Customer Credit' : s.method === 'MOBILE_PAY' ? 'Mobile Money / EcoCash' : s.method === 'BANK_TRANSFER' ? 'Bank Wire' : s.method}
                          {s.reference ? ` (${s.reference})` : ''}:
                        </span>
                        <span className="font-bold text-neutral-800">
                          {s.currency && s.currency !== 'USD' && s.currencyAmount
                            ? `${s.currencyAmount.toFixed(2)} ${s.currency} (~$${Number(s.amount).toFixed(2)})`
                            : `$${Number(s.amount).toFixed(2)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex justify-between text-[10px] text-neutral-500">
                    <span>Payment Method:</span>
                    <span className="font-bold text-neutral-800">
                      {lastReceipt.paymentMethod === 'STORE_CREDIT'
                        ? 'Customer Credit / Advance'
                        : lastReceipt.paymentMethod === 'MOBILE_PAY'
                        ? 'Mobile Money / EcoCash'
                        : lastReceipt.paymentMethod === 'BANK_TRANSFER'
                        ? 'Bank Wire / EFT'
                        : lastReceipt.paymentMethod === 'CHECK'
                        ? 'Check / Voucher'
                        : lastReceipt.paymentMethod}
                    </span>
                  </div>
                )}

                {lastReceipt.paymentProvider && lastReceipt.paymentMethod !== 'SPLIT' && (
                  <div className="flex justify-between text-[10px] text-neutral-500">
                    <span>Provider / Terminal:</span>
                    <span>{lastReceipt.paymentProvider}</span>
                  </div>
                )}

                {lastReceipt.paymentReference && (
                  <div className="flex justify-between text-[10px] text-neutral-500">
                    <span>Reference / Auth:</span>
                    <span className="font-mono">{lastReceipt.paymentReference}</span>
                  </div>
                )}

                {(!lastReceipt.currency || lastReceipt.currency === 'USD') &&
                  lastReceipt.changeDue !== undefined &&
                  lastReceipt.changeDue > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Change Due:</span>
                      <span>${lastReceipt.changeDue.toFixed(2)}</span>
                    </div>
                  )}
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

      {/* Fast Receive Advance Deposit Modal from POS Register */}
      <ReceiveAdvanceDepositModal
        isOpen={isAdvanceDepositModalOpen}
        onClose={() => setIsAdvanceDepositModalOpen(false)}
      />

      {/* Live Exchange Rate & EcoCash Calculator Modal */}
      <ExchangeRateModal
        isOpen={isRateModalOpen}
        onClose={() => setIsRateModalOpen(false)}
      />

      {/* PROCESS REFUND MODAL */}
      {isRefundModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          {!hasPermission('canRefund') ? (
            <div className="relative max-w-xl w-full">
              <button
                onClick={() => setIsRefundModalOpen(false)}
                className="absolute top-12 right-4 text-neutral-400 hover:text-white p-1.5 rounded-lg bg-neutral-800/80 z-10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <AccessDeniedCard
                screenName="Customer Refunds & Returns"
                requiredPermissionLabel="Can Refund"
                onOpenPinSwitch={() => {
                  setIsRefundModalOpen(false);
                  onOpenPinSwitch?.();
                }}
              />
            </div>
          ) : (
            <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
              <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <RotateCcw className="w-4 h-4 text-rose-400" />
                  <h4 className="text-sm font-bold text-white">Process Customer Refund</h4>
                </div>
                <button
                  onClick={() => setIsRefundModalOpen(false)}
                  className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitRefund} className="p-6 space-y-4 text-xs">
                {refundError && (
                  <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{refundError}</span>
                  </div>
                )}

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">
                    Original Sale Receipt (Optional)
                  </label>
                  <select
                    value={refundTxId}
                    onChange={(e) => handleSelectRefundTx(e.target.value)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  >
                    <option value="MANUAL">-- Manual / Unlinked Refund Amount --</option>
                    {saleTransactions.map((tx) => (
                      <option key={tx.id} value={tx.id}>
                        {tx.receiptNumber} &bull; ${(Number(tx.total) || 0).toFixed(2)} ({tx.paymentMethod}) &bull; {new Date(tx.timestamp).toLocaleTimeString()}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Refund Amount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono font-bold focus:ring-1 focus:ring-rose-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="text-neutral-300 font-semibold block mb-1">
                      Refund Tender
                    </label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-rose-500 focus:outline-hidden"
                    >
                      <option value="CASH">Cash Drawer (Z-Read Deducted)</option>
                      <option value="MOBILE_PAY">EcoCash / Mobile Pay</option>
                      <option value="CARD">Card Terminal Reversal</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                {refundTxId !== 'MANUAL' && (
                  <label className="flex items-center space-x-2 text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={refundRestoreStock}
                      onChange={(e) => setRefundRestoreStock(e.target.checked)}
                      className="rounded border-neutral-700 bg-neutral-900 text-emerald-500"
                    />
                    <span>Restore returned receipt items back into inventory stock</span>
                  </label>
                )}

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">
                    Refund Reason <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="e.g. Damaged item, wrong size, duplicate charge"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-rose-500 focus:outline-hidden"
                  />
                </div>

                <div className="pt-2 flex justify-end space-x-2 border-t border-neutral-800">
                  <button
                    type="button"
                    onClick={() => setIsRefundModalOpen(false)}
                    className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    Confirm &amp; Issue Refund
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
    </div>
  );
};
