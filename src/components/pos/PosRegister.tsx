import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  Minus,
  PauseCircle,
  Phone,
  Play,
  Plus,
  Search,
  ShoppingCart,
  StickyNote,
  Tag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CurrencyCode,
  PaymentMethod,
  PosHeldCart,
  Product,
  Sale,
  SaleLineItem,
  SaleTender,
} from '../../types/retail';
import {
  computeLineDiscount,
  computeTotalDiscount,
  DiscountType,
  formatDiscountNumber,
  formatDiscountTag,
} from '../../utils/discountUtils';
import { HelpManualButton } from '../legal/PublicLegalManualPages';
import {
  convertFromUsd,
  convertToUsd,
  findProductAndUnitByQuery,
  formatMoney,
  formatUsd,
  getProductSellingUnits,
  isDecimalUom,
  normalizeUomDisplay,
  ResolvedSellingUnit,
  round2,
  roundQtyForUom,
} from '../../utils/packUtils';
import {
  computeCashTenderSummary,
  formatAmountInCurrency,
} from '../../utils/cashTender';
import { computePromoLinePricing } from '../../utils/promotions';
import { toLocalDateKey } from '../../utils/stockReport';
import { cleanPhoneNumber } from '../../utils/contactPicker';
import { BarcodeScannerModal } from '../common/BarcodeScannerModal';
import { FixedTotalsBar } from '../common/FixedTotalsBar';
import {
  ContactNumberChooserModal,
  PickFromContactsButton,
  useContactPicker,
} from '../common/PickFromContactsControl';
import { ProductModal } from '../inventory/ProductModal';
import { ReceiptModal } from './ReceiptModal';

const LAST_POS_DISCOUNT_TYPE_KEY = 'muso_pos_last_discount_type';

function loadLastDiscountType(): DiscountType {
  try {
    const saved = sessionStorage.getItem(LAST_POS_DISCOUNT_TYPE_KEY);
    return saved === 'AMOUNT' ? 'AMOUNT' : 'PERCENT';
  } catch {
    return 'PERCENT';
  }
}

function saveLastDiscountType(next: DiscountType): void {
  try {
    sessionStorage.setItem(LAST_POS_DISCOUNT_TYPE_KEY, next);
  } catch {
    // ignore storage errors
  }
}

function loadHeldCartsForShop(shopId: string): PosHeldCart[] {
  try {
    const raw = localStorage.getItem(`muso_pos_held_carts_v1_${shopId || 'default'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHeldCartsForShop(shopId: string, list: PosHeldCart[]): void {
  try {
    localStorage.setItem(
      `muso_pos_held_carts_v1_${shopId || 'default'}`,
      JSON.stringify(list)
    );
  } catch {
    // ignore storage errors
  }
}

interface CartRow {
  lineKey: string;
  product: Product;
  selectedUnit: ResolvedSellingUnit;
  displayQty: number;
  qtyInput: string;
  manualDiscountType: DiscountType;
  manualDiscountInput: string;
}

export interface PosRegisterProps {
  posOnlyMode?: boolean;
}

export const PosRegister: React.FC<PosRegisterProps> = ({ posOnlyMode = false }) => {
  const {
    products,
    customers,
    promotions,
    heldSales,
    shopProfile,
    activeUser,
    deviceTill,
    activePermissions,
    recordSale,
    holdSaleForDiscountApproval,
    approveHeldSaleWithPin,
    rejectHeldSale,
    setIsInMiddleOfSale,
    addProduct,
    addCustomer,
    updateCustomer,
  } = useRetail();

  const canCreateProductFromPos = !posOnlyMode && activePermissions.canManageProducts;
  const shopStorageId = shopProfile.shopId || 'default';

  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [heldCarts, setHeldCarts] = useState<PosHeldCart[]>(() =>
    loadHeldCartsForShop(shopStorageId)
  );
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [lastDiscountType, setLastDiscountType] = useState<DiscountType>(() =>
    loadLastDiscountType()
  );
  const [cartDiscountType, setCartDiscountType] = useState<DiscountType>(() =>
    loadLastDiscountType()
  );
  const [discountUsd, setDiscountUsd] = useState('');
  const [saleNote, setSaleNote] = useState('');
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteHighlightError, setNoteHighlightError] = useState(false);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const modalNoteRef = useRef<HTMLTextAreaElement>(null);
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [showQuickCustModal, setShowQuickCustModal] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcAddress, setQcAddress] = useState('');
  const [creditCustomerPhone, setCreditCustomerPhone] = useState('');
  const [posNotice, setPosNotice] = useState<string | null>(null);
  const customersRef = useRef(customers);
  customersRef.current = customers;

  useEffect(() => {
    const matched = customersRef.current.find((c) => c.id === customerId);
    setCreditCustomerPhone(matched?.phone || '');
  }, [customerId]);

  const dropdownContactPicker = useContactPicker({
    onPick: ({ phone, name }) => {
      const cleaned = cleanPhoneNumber(phone);
      const match = customersRef.current.find(
        (c) => cleanPhoneNumber(c.phone || '') === cleaned && cleaned.length > 0
      );
      if (match) {
        setCustomerId(match.id);
        setCustomerSearch(match.name);
        setCreditCustomerPhone(match.phone || cleaned);
        setPosNotice(`Selected customer: ${match.name}`);
      } else {
        setQcPhone(cleaned);
        setQcName((prev) => (prev.trim() ? prev : name || customerSearch.trim()));
        setShowQuickCustModal(true);
      }
    },
    onNameOnly: (name) => {
      setQcName((prev) => (prev.trim() ? prev : name || customerSearch.trim()));
      setShowQuickCustModal(true);
    },
  });

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [tenderInput, setTenderInput] = useState('');
  const [splitTenders, setSplitTenders] = useState<SaleTender[]>([]);
  const [useCustomerDeposit, setUseCustomerDeposit] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Barcode scanner + Not Found add product flow
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null);
  const [newProductBarcode, setNewProductBarcode] = useState<string | null>(null);

  // Discount Approval Modal state
  const [approvalHeldId, setApprovalHeldId] = useState<string | null>(null);
  const [approverPin, setApproverPin] = useState('');
  const [approverError, setApproverError] = useState('');

  const updatePreferredDiscountType = (next: DiscountType) => {
    setLastDiscountType(next);
    saveLastDiscountType(next);
  };

  useEffect(() => {
    setHeldCarts(loadHeldCartsForShop(shopStorageId));
  }, [shopStorageId]);

  const persistHeldCarts = (next: PosHeldCart[]) => {
    setHeldCarts(next);
    saveHeldCartsForShop(shopStorageId, next);
  };

  useEffect(() => {
    setIsInMiddleOfSale(cart.length > 0);
    return () => setIsInMiddleOfSale(false);
  }, [cart.length, setIsInMiddleOfSale]);

  const rates = shopProfile.currencyRates;
  const todayKey = toLocalDateKey(new Date().toISOString());
  const allowNegativeStock = Boolean(shopProfile.allowNegativeStock);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.sellingUnits || []).some((su) => (su.barcode || '').toLowerCase().includes(q))
    );
  }, [products, query]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const getCartProductBaseUnits = (rows: CartRow[], prodId: string, excludeLineKey?: string) =>
    rows
      .filter((r) => r.product.id === prodId && r.lineKey !== excludeLineKey)
      .reduce((sum, r) => sum + r.displayQty * r.selectedUnit.conversionFactor, 0);

  const addToCart = (product: Product, unitOverride?: ResolvedSellingUnit) => {
    setErrorMsg(null);
    const units = getProductSellingUnits(product);
    const chosenUnit = unitOverride || units[0];
    const lineKey = `${product.id}::${chosenUnit.id}`;
    const currentInCart = getCartProductBaseUnits(cart, product.id);
    const needed = roundQtyForUom(currentInCart + chosenUnit.conversionFactor, product.baseUnit);

    if (!allowNegativeStock && needed > product.stockUnits + 1e-6) {
      setErrorMsg(
        `Not enough stock - Have ${Math.max(0, product.stockUnits)}, Need ${needed}`
      );
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((r) => r.lineKey === lineKey);
      if (idx >= 0) {
        const nextQty = roundQtyForUom(prev[idx].displayQty + 1, chosenUnit.unitName);
        return prev.map((r, i) =>
          i === idx ? { ...r, displayQty: nextQty, qtyInput: String(nextQty) } : r
        );
      }
      return [
        ...prev,
        {
          lineKey,
          product,
          selectedUnit: chosenUnit,
          displayQty: 1,
          qtyInput: '1',
          manualDiscountType: lastDiscountType,
          manualDiscountInput: '',
        },
      ];
    });
  };

  const handleBarcodeLookup = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const match = findProductAndUnitByQuery(products, code);
    if (match) {
      addToCart(match.product, match.unit);
      setQuery('');
    } else {
      setNotFoundBarcode(code);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const match = findProductAndUnitByQuery(products, query);
    if (match) {
      e.preventDefault();
      addToCart(match.product, match.unit);
      setQuery('');
    }
  };

  const updateRowQty = (lineKey: string, nextRawQty: number) => {
    setErrorMsg(null);
    const target = cart.find((r) => r.lineKey === lineKey);
    if (target && nextRawQty > 0 && !allowNegativeStock) {
      const unitAllowsDec = isDecimalUom(target.selectedUnit.unitName);
      const cleanedQty = unitAllowsDec
        ? Math.round(nextRawQty * 1000) / 1000
        : Math.round(nextRawQty);
      const otherUnits = getCartProductBaseUnits(cart, target.product.id, lineKey);
      const needed = roundQtyForUom(
        otherUnits + cleanedQty * target.selectedUnit.conversionFactor,
        target.product.baseUnit
      );
      if (needed > target.product.stockUnits + 1e-6) {
        setErrorMsg(
          `Not enough stock - Have ${Math.max(0, target.product.stockUnits)}, Need ${needed}`
        );
        return;
      }
    }

    setCart((prev) =>
      prev
        .map((r) => {
          if (r.lineKey !== lineKey) return r;
          const unitAllowsDec = isDecimalUom(r.selectedUnit.unitName);
          if (nextRawQty <= 0) return { ...r, displayQty: 0, qtyInput: '0' };
          const cleaned = unitAllowsDec
            ? Math.round(nextRawQty * 1000) / 1000
            : Math.round(nextRawQty);
          return { ...r, displayQty: cleaned, qtyInput: String(cleaned) };
        })
        .filter((r) => r.displayQty > 0)
    );
  };

  const handleCartQtyInput = (lineKey: string, rawText: string) => {
    setErrorMsg(null);
    const target = cart.find((r) => r.lineKey === lineKey);
    if (!target) return;
    const allowsDec = isDecimalUom(target.selectedUnit.unitName);

    if (
      rawText.trim() === '' ||
      (allowsDec && (rawText.endsWith('.') || rawText === '0'))
    ) {
      setCart((prev) =>
        prev.map((r) => (r.lineKey === lineKey ? { ...r, qtyInput: rawText } : r))
      );
      return;
    }

    const parsed = Number(rawText);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    if (parsed === 0) {
      setCart((prev) =>
        prev.map((r) => (r.lineKey === lineKey ? { ...r, qtyInput: rawText } : r))
      );
      return;
    }

    const cleaned = allowsDec
      ? Math.max(0.001, Math.round(parsed * 1000) / 1000)
      : Math.max(1, Math.round(parsed));

    if (!allowNegativeStock) {
      const otherUnits = getCartProductBaseUnits(cart, target.product.id, lineKey);
      const needed = roundQtyForUom(
        otherUnits + cleaned * target.selectedUnit.conversionFactor,
        target.product.baseUnit
      );
      if (needed > target.product.stockUnits + 1e-6) {
        setErrorMsg(
          `Not enough stock - Have ${Math.max(0, target.product.stockUnits)}, Need ${needed}`
        );
        return;
      }
    }

    setCart((prev) =>
      prev.map((r) =>
        r.lineKey === lineKey
          ? {
              ...r,
              displayQty: cleaned,
              qtyInput: allowsDec ? rawText : String(cleaned),
            }
          : r
      )
    );
  };

  const commitCartQtyBlur = (lineKey: string) => {
    setCart((prev) =>
      prev.map((r) => {
        if (r.lineKey !== lineKey) return r;
        const allowsDec = isDecimalUom(r.selectedUnit.unitName);
        const parsed = Number(r.qtyInput);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return { ...r, qtyInput: String(r.displayQty) };
        }
        const cleaned = allowsDec
          ? Math.max(0.001, Math.round(parsed * 1000) / 1000)
          : Math.max(1, Math.round(parsed));
        return { ...r, displayQty: cleaned, qtyInput: String(cleaned) };
      })
    );
  };

  const changeRowUnit = (lineKey: string, newUnitId: string) => {
    setErrorMsg(null);
    const target = cart.find((r) => r.lineKey === lineKey);
    if (target && !allowNegativeStock) {
      const allUnits = getProductSellingUnits(target.product);
      const found = allUnits.find((u) => u.id === newUnitId);
      if (found) {
        const safeQty = isDecimalUom(found.unitName)
          ? Math.max(0.01, Math.round(target.displayQty * 1000) / 1000)
          : Math.max(1, Math.round(target.displayQty));
        const otherUnits = getCartProductBaseUnits(cart, target.product.id, lineKey);
        const needed = roundQtyForUom(
          otherUnits + safeQty * found.conversionFactor,
          target.product.baseUnit
        );
        if (needed > target.product.stockUnits + 1e-6) {
          setErrorMsg(
            `Not enough stock - Have ${Math.max(0, target.product.stockUnits)}, Need ${needed}`
          );
          return;
        }
      }
    }

    setCart((prev) =>
      prev.map((r) => {
        if (r.lineKey !== lineKey) return r;
        const allUnits = getProductSellingUnits(r.product);
        const found = allUnits.find((u) => u.id === newUnitId);
        if (!found) return r;
        const safeQty = isDecimalUom(found.unitName)
          ? Math.max(0.01, Math.round(r.displayQty * 1000) / 1000)
          : Math.max(1, Math.round(r.displayQty));
        return {
          ...r,
          lineKey: `${r.product.id}::${found.id}`,
          selectedUnit: found,
          displayQty: safeQty,
          qtyInput: String(safeQty),
        };
      })
    );
  };

  const computedCartRows = useMemo(() => {
    return cart.map((r) => {
      const pricing = computePromoLinePricing({
        product: r.product,
        unitSellingPrice: r.selectedUnit.sellingPrice,
        qtyInSelectedUnit: r.displayQty,
        conversionFactor: r.selectedUnit.conversionFactor,
        promotions,
        todayKey,
      });
      const baseUnitsCount = roundQtyForUom(
        r.displayQty * r.selectedUnit.conversionFactor,
        r.product.baseUnit
      );
      const rawInput = r.manualDiscountInput.trim();
      const rawVal = rawInput === '' ? 0 : Number(rawInput);
      const discountResult = computeLineDiscount(
        pricing.lineTotalBeforeManualDiscount,
        r.manualDiscountType,
        rawVal
      );
      return {
        ...r,
        pricing,
        baseUnitsCount,
        discountResult,
        lineDiscountUsd: discountResult.discountUsd,
        lineTotal: discountResult.netTotal,
      };
    });
  }, [cart, promotions, todayKey]);

  const firstInvalidLineError =
    computedCartRows.find((r) => !r.discountResult.valid)?.discountResult.error || null;

  const subtotalAfterLineDiscountsUsd = round2(
    computedCartRows.reduce((s, r) => s + r.lineTotal, 0)
  );
  const totalLineDiscountsUsd = round2(
    computedCartRows.reduce((s, r) => s + r.lineDiscountUsd, 0)
  );
  const rawCartDiscountNum = discountUsd.trim() === '' ? 0 : Number(discountUsd);
  const totalDiscResult = computeTotalDiscount(
    subtotalAfterLineDiscountsUsd,
    cartDiscountType,
    rawCartDiscountNum
  );
  const cartDiscountVal = totalDiscResult.discountUsd;
  const totalManualDiscountUsd = round2(totalLineDiscountsUsd + cartDiscountVal);
  const vatUsd = 0;
  const totalUsd = round2(Math.max(0, subtotalAfterLineDiscountsUsd - cartDiscountVal + vatUsd));
  const discountValidationError =
    firstInvalidLineError || (!totalDiscResult.valid ? totalDiscResult.error || null : null);

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;
  const depositAppliedUsd =
    selectedCustomer && useCustomerDeposit
      ? round2(Math.min(selectedCustomer.advanceDepositUsd, totalUsd))
      : 0;

  const splitSumUsd = round2(splitTenders.reduce((s, t) => s + t.amountUsd, 0));
  const remainingDueUsd = round2(Math.max(0, totalUsd - depositAppliedUsd - splitSumUsd));
  const cashTenderSummary = useMemo(
    () =>
      computeCashTenderSummary({
        remainingDueUsd,
        method,
        currency,
        tenderInput,
        rates,
      }),
    [remainingDueUsd, method, currency, tenderInput, rates]
  );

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

  const resetCartState = () => {
    setCart([]);
    setDiscountUsd('');
    setCartDiscountType(lastDiscountType);
    setSaleNote('');
    setNoteHighlightError(false);
    setSplitTenders([]);
    setTenderInput('');
    setUseCustomerDeposit(false);
  };

  const handleHoldCurrentCart = () => {
    if (cart.length === 0) {
      setErrorMsg('Add at least one item before putting a sale on hold.');
      return;
    }
    const entry: PosHeldCart = {
      id: `hold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tillId: deviceTill?.tillId || 'till-1',
      tillName: deviceTill?.tillName || 'Till 1',
      cashierId: activeUser?.id || '',
      cashierName: activeUser?.displayName || 'Cashier',
      customerId: selectedCustomer?.id || '',
      customerName: selectedCustomer?.name || 'Walk-in Customer',
      items: cart.map((r) => ({
        productId: r.product.id,
        selectedUnitId: r.selectedUnit.id,
        displayQty: r.displayQty,
        manualDiscountType: r.manualDiscountType,
        manualDiscountInput: r.manualDiscountInput,
      })),
      cartDiscountType,
      cartDiscountInput: discountUsd,
      note: saleNote,
      createdAt: new Date().toISOString(),
    };
    persistHeldCarts([entry, ...heldCarts]);
    resetCartState();
    setCustomerId('');
    setCustomerSearch('');
    setPosNotice(`Sale held (${entry.customerName}). Tap "Held Bills" anytime to resume.`);
  };

  const handleResumeHeldCart = (held: PosHeldCart) => {
    const restored: CartRow[] = [];
    held.items.forEach((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return;
      const units = getProductSellingUnits(product);
      const selectedUnit =
        units.find((u) => u.id === item.selectedUnitId) || units[0];
      if (!selectedUnit) return;
      const safeQty = roundQtyForUom(item.displayQty, selectedUnit.unitName);
      restored.push({
        lineKey: `${product.id}::${selectedUnit.id}`,
        product,
        selectedUnit,
        displayQty: safeQty,
        qtyInput: String(safeQty),
        manualDiscountType: item.manualDiscountType,
        manualDiscountInput: item.manualDiscountInput,
      });
    });
    if (restored.length === 0) {
      setErrorMsg('Items in this held bill are no longer available.');
      persistHeldCarts(heldCarts.filter((h) => h.id !== held.id));
      return;
    }
    setCart(restored);
    setCustomerId(held.customerId || '');
    setCustomerSearch(held.customerId ? held.customerName : '');
    setCartDiscountType(held.cartDiscountType || lastDiscountType);
    setDiscountUsd(held.cartDiscountInput || '');
    setSaleNote(held.note || '');
    setHeldDrawerOpen(false);
    persistHeldCarts(heldCarts.filter((h) => h.id !== held.id));
    setPosNotice(`Resumed held bill (${held.customerName}).`);
  };

  const handleDiscardHeldCart = (heldId: string) => {
    persistHeldCarts(heldCarts.filter((h) => h.id !== heldId));
  };

  const handleCheckout = () => {
    setErrorMsg(null);
    setNoteHighlightError(false);
    if (cart.length === 0) {
      setErrorMsg('Add at least one item to the cart.');
      return;
    }

    if (discountValidationError) {
      setErrorMsg(discountValidationError);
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

    const isCreditSale = method === 'Credit' || creditChargedUsd > 0;
    if (isCreditSale && !saleNote.trim()) {
      setNoteHighlightError(true);
      setErrorMsg(
        'Credit Sale needs a note. Who picked up the goods? Enter name and ID number.'
      );
      noteInputRef.current?.focus();
      return;
    }

    if (method === 'Cash' && cashTenderSummary.isShortForCash) {
      setErrorMsg(
        `Short by ${formatAmountInCurrency(cashTenderSummary.shortByInCurrency, currency)}`
      );
      return;
    }

    const paidTotal = round2(
      finalTenders.reduce((s, t) => s + t.amountUsd, 0) + depositAppliedUsd + creditChargedUsd
    );
    if (paidTotal + 0.009 < totalUsd) {
      setErrorMsg(`Payment is short by ${formatUsd(totalUsd - paidTotal)}.`);
      return;
    }

    const lineItems: SaleLineItem[] = computedCartRows.map((r) => {
      const lineTotal = r.lineTotal;
      const lineProfit = round2(lineTotal - r.baseUnitsCount * r.product.unitCost);
      const effectivePerBaseUnit =
        r.baseUnitsCount > 0 ? round2(lineTotal / r.baseUnitsCount) : r.product.sellingPrice;
      return {
        productId: r.product.id,
        productName: r.product.name,
        packSize: r.product.packSize,
        qtyUnits: r.baseUnitsCount,
        unitName: r.selectedUnit.unitName,
        conversionFactor: r.selectedUnit.conversionFactor,
        displayQty: r.displayQty,
        unitPrice: effectivePerBaseUnit,
        originalUnitPrice: r.pricing.hasActivePromo ? r.selectedUnit.sellingPrice : undefined,
        promoName: r.pricing.hasActivePromo ? r.pricing.promo?.name : undefined,
        discountType: r.lineDiscountUsd > 0 ? r.manualDiscountType : undefined,
        discountValue:
          r.lineDiscountUsd > 0 ? Number(r.manualDiscountInput || 0) : undefined,
        lineDiscountUsd: r.lineDiscountUsd > 0 ? r.lineDiscountUsd : undefined,
        unitCost: r.product.unitCost,
        lineTotal,
        lineProfit,
      };
    });

    // Enforce available stock before completing or holding sale
    if (!allowNegativeStock) {
      const totalsByProd = new Map<string, number>();
      computedCartRows.forEach((r) => {
        totalsByProd.set(
          r.product.id,
          (totalsByProd.get(r.product.id) || 0) + r.baseUnitsCount
        );
      });
      for (const [prodId, needed] of totalsByProd.entries()) {
        const prod = products.find((p) => p.id === prodId);
        if (prod && needed > prod.stockUnits + 1e-6) {
          setErrorMsg(
            `Not enough stock - Have ${Math.max(0, prod.stockUnits)}, Need ${needed}`
          );
          return;
        }
      }
    }

    const cleanSaleNote = saleNote.trim();
    const cleanCreditPhone = creditCustomerPhone.trim();
    if (
      isCreditSale &&
      selectedCustomer &&
      cleanCreditPhone &&
      cleanCreditPhone !== (selectedCustomer.phone || '').trim()
    ) {
      updateCustomer(selectedCustomer.id, { phone: cleanCreditPhone });
    }

    // If any manual discount > 0, place sale on hold as "Waiting Discount Approval"
    if (totalManualDiscountUsd > 0) {
      const held = holdSaleForDiscountApproval({
        customerId: selectedCustomer?.id || '',
        customerName: selectedCustomer?.name || 'Walk-in Customer',
        items: lineItems,
        subtotalUsd: subtotalAfterLineDiscountsUsd,
        cartDiscountType: cartDiscountVal > 0 ? cartDiscountType : undefined,
        cartDiscountValue: cartDiscountVal > 0 ? Number(discountUsd || 0) : undefined,
        cartDiscountUsd: cartDiscountVal,
        totalDiscountUsd: totalManualDiscountUsd,
        vatUsd,
        totalUsd,
        tenders: finalTenders,
        creditChargedUsd,
        depositUsedUsd: depositAppliedUsd,
        note: cleanSaleNote,
      });
      resetCartState();
      setApprovalHeldId(held.id);
      setApproverPin('');
      setApproverError('');
      return;
    }

    try {
      const sale = recordSale({
        items: lineItems,
        cartDiscountType: cartDiscountVal > 0 ? cartDiscountType : undefined,
        cartDiscountValue: cartDiscountVal > 0 ? Number(discountUsd || 0) : undefined,
        discountUsd: 0,
        vatUsd,
        tenders: finalTenders,
        customerId: selectedCustomer?.id || '',
        creditChargedUsd,
        depositUsedUsd: depositAppliedUsd,
        note: cleanSaleNote,
      });

      setCompletedSale(sale);
      resetCartState();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete sale. Check stock levels.'
      );
    }
  };

  const handleSubmitApproverPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalHeldId) return;
    setApproverError('');
    const res = approveHeldSaleWithPin({
      heldSaleId: approvalHeldId,
      approverPin,
    });
    if (!res.ok || !res.sale) {
      setApproverError(res.error || 'Approver PIN denied.');
      return;
    }
    setApprovalHeldId(null);
    setApproverPin('');
    setCompletedSale(res.sale);
  };

  const activeApprovalHeld = approvalHeldId
    ? heldSales.find((h) => h.id === approvalHeldId) || null
    : null;

  return (
    <>
      <div
        className={`flex flex-col ${
          posOnlyMode ? 'h-full' : 'h-screen max-h-full'
        } print:h-auto print:overflow-visible`}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 pb-2">
          <div>
            <h1 className="text-[18px] font-bold text-white">POS Register</h1>
            <p className="text-[12px] text-neutral-400">
              Cashier: {activeUser?.displayName} · Next Receipt: {activeUser?.initials}-
              {String(activeUser?.nextReceiptSeq || 1).padStart(4, '0')}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {heldCarts.length > 0 && (
              <button
                type="button"
                onClick={() => setHeldDrawerOpen((v) => !v)}
                className="h-8 px-2.5 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 border border-amber-700/80 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Held ({heldCarts.length})</span>
              </button>
            )}
            <HelpManualButton sectionId="pos-sales" />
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
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5 pb-3">

      {/* Waiting Discount Approval Queue */}
      {heldSales.length > 0 && (
        <div className="bg-amber-950/35 border border-amber-700/70 rounded-2xl p-3 space-y-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-300">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Waiting Discount Approval ({heldSales.length})</span>
            </div>
            <span className="text-[11px] text-amber-200/80">
              Approver PIN required before completing sale
            </span>
          </div>
          <div className="space-y-1.5">
            {heldSales.map((h) => (
              <div
                key={h.id}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {h.customerName} · {h.items.length} item(s) ·{' '}
                    <span className="font-mono text-emerald-400">{formatUsd(h.totalUsd)}</span>
                  </div>
                  <div className="text-[11px] text-amber-300 font-mono">
                    Cashier: {h.cashierName} · Discount: -{formatUsd(h.totalDiscountUsd)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setApprovalHeldId(h.id);
                      setApproverPin('');
                      setApproverError('');
                    }}
                    className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {activePermissions.canApprovePromotions ? 'Approve (PIN)' : 'Approver PIN'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectHeldSale(h.id)}
                    className="h-8 px-2 bg-neutral-800 hover:bg-rose-950 text-rose-300 rounded-lg font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {heldDrawerOpen && heldCarts.length > 0 && (
        <div className="bg-neutral-900 border border-amber-700/70 rounded-2xl p-3 space-y-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-300">
              <PauseCircle className="w-4 h-4 shrink-0" />
              <span>Held Bills ({heldCarts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setHeldDrawerOpen(false)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {heldCarts.map((h) => (
              <div
                key={h.id}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {h.customerName} · {h.items.length} item(s)
                  </div>
                  <div className="text-[11px] text-neutral-400 font-mono">
                    {h.tillName || 'Till 1'} · {new Date(h.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {h.note ? ` · ${h.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleResumeHeldCart(h)}
                    className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDiscardHeldCart(h.id)}
                    className="h-8 px-2 bg-neutral-800 hover:bg-rose-950 text-rose-300 rounded-lg font-semibold cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {posNotice && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] font-bold flex items-center justify-between gap-2">
          <span>{posNotice}</span>
          <button
            type="button"
            onClick={() => setPosNotice(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left: Product Search, Scan Barcode & Tap Grid */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search product..."
                autoComplete="off"
                className="w-full min-h-[42px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-9 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setQuery('')}
                  className="w-7 h-7 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[42px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Barcode</span>
            </button>
          </div>

          {products.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
              No products in inventory yet. Add products under Stock, Orders, or GRV.
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
              <p className="text-[14px] font-bold text-white">No product found</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[12px] font-semibold cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredProducts.map((p) => {
                const cardPricing = computePromoLinePricing({
                  product: p,
                  unitSellingPrice: p.sellingPrice,
                  qtyInSelectedUnit: 1,
                  conversionFactor: 1,
                  promotions,
                  todayKey,
                });
                const baseLabel = normalizeUomDisplay(p.baseUnit);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-600/60 rounded-xl p-2.5 text-left space-y-1 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="text-[13px] font-bold text-white line-clamp-2 leading-snug">
                        {p.name} - {baseLabel}
                      </div>
                      {cardPricing.hasActivePromo && (
                        <span className="text-[10px] font-extrabold bg-emerald-600 text-white px-1.5 py-0.5 rounded shrink-0">
                          PROMO
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <div className="min-w-0">
                        {cardPricing.hasActivePromo && cardPricing.promo?.type !== 'BUY_X_GET_Y' ? (
                          <div className="flex items-baseline gap-1 flex-wrap">
                            <span className="text-[11px] font-mono line-through text-neutral-500">
                              {formatMoney(p.sellingPrice, currency, rates)}
                            </span>
                            <span className="text-[14px] font-extrabold font-mono text-emerald-400">
                              {formatMoney(cardPricing.effectiveUnitPrice, currency, rates)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[14px] font-extrabold font-mono text-emerald-400">
                            {formatMoney(p.sellingPrice, currency, rates)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          p.stockUnits <= p.reorderLevel ? 'text-amber-400' : 'text-neutral-400'
                        }`}
                      >
                        {p.stockUnits} {baseLabel}
                      </span>
                    </div>
                    {cardPricing.hasActivePromo && (
                      <div className="text-[10px] text-emerald-300 font-semibold flex items-center gap-1 truncate">
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>{cardPricing.promoLabel}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Cart & Payment */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5 text-[14px] font-bold text-white">
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>Cart ({cart.length} lines)</span>
            </div>
            {cart.length > 0 && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleHoldCurrentCart}
                  className="text-[12px] text-amber-300 hover:text-amber-200 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  <span>Hold</span>
                </button>
                <button
                  type="button"
                  onClick={resetCartState}
                  className="text-[12px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="text-[12px] text-neutral-500 py-4 text-center">
              Tap products or scan barcode to add to bill.
            </p>
          ) : (
            <div className="space-y-2">
              {computedCartRows.map((row) => {
                const unitOptions = getProductSellingUnits(row.product);
                const allowsDec = isDecimalUom(row.selectedUnit.unitName);
                const stepSize = allowsDec ? 0.5 : 1;
                return (
                  <div
                    key={row.lineKey}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13px] font-bold text-white truncate">
                            {row.product.name}
                          </span>
                          {row.pricing.hasActivePromo && (
                            <span className="text-[10px] font-extrabold bg-emerald-600 text-white px-1.5 py-0.5 rounded">
                              PROMO
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400 flex items-center gap-1.5 flex-wrap">
                          {row.pricing.hasActivePromo &&
                          row.pricing.promo?.type !== 'BUY_X_GET_Y' ? (
                            <>
                              <span className="line-through text-neutral-500">
                                {formatUsd(row.selectedUnit.sellingPrice)}
                              </span>
                              <span className="text-emerald-400 font-bold">
                                {formatUsd(row.pricing.effectiveUnitPrice)}
                              </span>
                            </>
                          ) : (
                            <span>{formatUsd(row.selectedUnit.sellingPrice)}</span>
                          )}
                          <span>/ {normalizeUomDisplay(row.selectedUnit.unitName)}</span>
                          {row.pricing.hasActivePromo && row.pricing.promo?.type === 'BUY_X_GET_Y' && (
                            <span className="text-emerald-400">({row.pricing.promoLabel})</span>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
                        <div className="text-[13px] font-extrabold text-emerald-400">
                          {formatUsd(row.lineTotal)}
                        </div>
                        {row.lineDiscountUsd > 0 && (
                          <div className="text-[10px] font-bold text-amber-300">
                            {formatDiscountTag(
                              row.manualDiscountType,
                              Number(row.manualDiscountInput || 0),
                              row.lineDiscountUsd
                            )}
                          </div>
                        )}
                        <div className="text-[10px] text-neutral-500">
                          -{row.baseUnitsCount} {normalizeUomDisplay(row.product.baseUnit)}
                        </div>
                      </div>
                    </div>

                    {/* Unit Selector + Qty Controls + %/$ Line Discount */}
                    <div className="grid grid-cols-12 gap-1.5 items-end text-[11px]">
                      <div className="col-span-4">
                        <select
                          aria-label={`Sell unit for ${row.product.name}`}
                          value={row.selectedUnit.id}
                          onChange={(e) => changeRowUnit(row.lineKey, e.target.value)}
                          className="w-full h-8 bg-neutral-900 border border-neutral-700 rounded-lg px-1.5 text-white font-semibold"
                        >
                          {unitOptions.map((u) => (
                            <option key={u.id} value={u.id}>
                              {normalizeUomDisplay(u.unitName)} ({formatUsd(u.sellingPrice)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-4">
                        <div className="text-[9px] text-neutral-400 leading-none mb-0.5 truncate">
                          Qty ({normalizeUomDisplay(row.selectedUnit.unitName)})
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateRowQty(row.lineKey, row.displayQty - stepSize)}
                            className="w-7 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            aria-label={`Quantity in ${normalizeUomDisplay(row.selectedUnit.unitName)} for ${row.product.name}`}
                            step={allowsDec ? '0.01' : '1'}
                            min={allowsDec ? '0.01' : '1'}
                            value={row.qtyInput}
                            onChange={(e) => handleCartQtyInput(row.lineKey, e.target.value)}
                            onBlur={() => commitCartQtyBlur(row.lineKey)}
                            className="w-full min-w-0 h-8 bg-neutral-900 border border-neutral-700 rounded-lg px-1 text-center font-mono font-bold text-[12px] text-white"
                          />
                          <button
                            type="button"
                            onClick={() => updateRowQty(row.lineKey, row.displayQty + stepSize)}
                            className="w-7 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="col-span-4">
                        <div className="text-[9px] text-neutral-400 leading-none mb-0.5 flex items-center justify-between">
                          <span>Discount</span>
                          {row.lineDiscountUsd > 0 && (
                            <span className="text-amber-300 font-mono">
                              -{formatUsd(row.lineDiscountUsd)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="flex rounded-lg overflow-hidden border border-neutral-700 shrink-0 h-8">
                            {(['AMOUNT', 'PERCENT'] as DiscountType[]).map((dt) => (
                              <button
                                key={dt}
                                type="button"
                                onClick={() => {
                                  updatePreferredDiscountType(dt);
                                  setCart((prev) =>
                                    prev.map((x) =>
                                      x.lineKey === row.lineKey
                                        ? { ...x, manualDiscountType: dt }
                                        : x
                                    )
                                  );
                                }}
                                className={`px-1.5 text-[10px] font-extrabold cursor-pointer ${
                                  row.manualDiscountType === dt
                                    ? 'bg-amber-500 text-neutral-950'
                                    : 'bg-neutral-900 text-neutral-400 hover:text-white'
                                }`}
                              >
                                {dt === 'AMOUNT' ? '$' : '%'}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.manualDiscountInput}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((x) =>
                                  x.lineKey === row.lineKey
                                    ? { ...x, manualDiscountInput: e.target.value }
                                    : x
                                )
                              )
                            }
                            placeholder={row.manualDiscountType === 'PERCENT' ? '0%' : '$0'}
                            title="Line discount ($ or %)"
                            className={`w-full min-w-0 h-8 bg-neutral-900 border rounded-lg px-1.5 font-mono text-[11px] text-amber-300 ${
                              row.discountResult.valid ? 'border-neutral-700' : 'border-rose-500'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) => prev.filter((r) => r.lineKey !== row.lineKey))
                            }
                            className="w-7 h-8 rounded-lg bg-neutral-900 hover:bg-rose-950 text-neutral-400 hover:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                    {!row.discountResult.valid && (
                      <div className="text-[11px] font-semibold text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{row.discountResult.error}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Customer (Live Searchable) + Extra Cart Discount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px] shrink-0">
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-neutral-400">Customer</label>
                <button
                  type="button"
                  onClick={() => setShowQuickCustModal(true)}
                  className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>+ Add</span>
                </button>
              </div>
              <input
                type="text"
                value={
                  selectedCustomer && !customerDropdownOpen
                    ? selectedCustomer.name
                    : customerSearch
                }
                onFocus={() => {
                  setCustomerDropdownOpen(true);
                  if (selectedCustomer) setCustomerSearch('');
                }}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setCustomerDropdownOpen(true);
                  if (!e.target.value) setCustomerId('');
                }}
                placeholder="Search customer or Walk-in..."
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 text-white focus:border-emerald-500 focus:outline-hidden"
              />
              {customerDropdownOpen && (
                <div className="absolute left-0 right-0 bottom-full mb-1 max-h-56 overflow-y-auto bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl z-30 divide-y divide-neutral-800">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerId('');
                      setCustomerSearch('');
                      setCreditCustomerPhone('');
                      setCustomerDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-[12px] text-neutral-300 hover:bg-neutral-800 cursor-pointer"
                  >
                    Walk-in Customer
                  </button>
                  {filteredCustomers.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-neutral-500">
                      No matching customer in shop list
                    </div>
                  ) : (
                    filteredCustomers.slice(0, 20).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCustomerId(c.id);
                          setCustomerSearch(c.name);
                          setCreditCustomerPhone(c.phone || '');
                          setCustomerDropdownOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left text-[12px] hover:bg-neutral-800 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-white truncate">{c.name}</span>
                        {c.phone && (
                          <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                            {c.phone}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerDropdownOpen(false);
                      void dropdownContactPicker.triggerPick();
                    }}
                    className="w-full px-3 py-2 text-left text-[12px] font-semibold text-emerald-300 hover:bg-emerald-950/50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Pick from Phone Contacts</span>
                  </button>
                  {customerSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const typed = customerSearch.trim();
                        setQcName((prev) => (prev.trim() ? prev : typed));
                        setCustomerDropdownOpen(false);
                        setShowQuickCustModal(true);
                      }}
                      className="w-full px-3 py-2 text-left text-[12px] font-semibold text-neutral-200 hover:bg-neutral-800 flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">+ Add &ldquo;{customerSearch.trim()}&rdquo;</span>
                    </button>
                  )}
                </div>
              )}
              {dropdownContactPicker.notice && (
                <p className="text-[11px] text-amber-300 font-medium mt-1">
                  {dropdownContactPicker.notice}
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-neutral-400">Total Discount</label>
                <div className="flex rounded-lg overflow-hidden border border-neutral-700 h-6">
                  {(['AMOUNT', 'PERCENT'] as DiscountType[]).map((dt) => (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => {
                        setCartDiscountType(dt);
                        updatePreferredDiscountType(dt);
                      }}
                      className={`px-2 text-[11px] font-extrabold cursor-pointer ${
                        cartDiscountType === dt
                          ? 'bg-amber-500 text-neutral-950'
                          : 'bg-neutral-900 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {dt === 'AMOUNT' ? '$' : '%'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountUsd}
                onChange={(e) => setDiscountUsd(e.target.value)}
                placeholder={cartDiscountType === 'PERCENT' ? '0%' : '0.00'}
                className={`w-full min-h-[38px] bg-neutral-950 border rounded-xl px-2.5 text-white font-mono ${
                  totalDiscResult.valid ? 'border-neutral-800' : 'border-rose-500'
                }`}
              />
              {!totalDiscResult.valid && (
                <p className="text-[11px] text-rose-400 font-semibold mt-1">
                  {totalDiscResult.error}
                </p>
              )}
            </div>
          </div>

          {totalManualDiscountUsd > 0 && (
            <div className="bg-amber-950/40 border border-amber-700/70 rounded-xl px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Manual Discount of{' '}
                <strong className="font-mono">{formatUsd(totalManualDiscountUsd)}</strong> places
                sale as <strong>Waiting Discount Approval</strong> until an Approver enters PIN.
              </span>
            </div>
          )}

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

          {/* Payment Method + Amount */}
          <div className="pt-2 border-t border-neutral-800 space-y-2 text-[12px]">
            {splitTenders.length > 0 && (
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-0.5 text-[11px]">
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
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={tenderInput}
                    onChange={(e) => {
                      setTenderInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={`Amount in ${currency} (blank = exact)`}
                    className="flex-1 min-w-0 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[13px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleAddSplitTender}
                    className="px-3 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[12px] font-bold cursor-pointer shrink-0"
                  >
                    + Split
                  </button>
                </div>

                {method === 'Cash' && remainingDueUsd > 0 && (
                  <>
                    {/* Quick tender buttons */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTenderInput(cashTenderSummary.dueInCurrency.toFixed(2));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        className="px-2.5 min-h-[34px] bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-[11px] font-bold text-emerald-300 cursor-pointer shrink-0"
                      >
                        Exact
                      </button>
                      {[1, 2, 5, 10, 20, 50].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setTenderInput(String(amt));
                            if (errorMsg) setErrorMsg(null);
                          }}
                          className="px-2.5 min-h-[34px] bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-[11px] font-bold font-mono text-white cursor-pointer shrink-0"
                        >
                          {currency === 'USD' ? `$${amt}` : `${currency} ${amt}`}
                        </button>
                      ))}
                    </div>

                    {/* Live Cash Tender & Change Breakdown */}
                    {(cashTenderSummary.status === 'CHANGE' ||
                      cashTenderSummary.status === 'EXACT' ||
                      cashTenderSummary.status === 'SHORT') && (
                      <div
                        className={`rounded-xl border p-3 space-y-1.5 ${
                          cashTenderSummary.status === 'SHORT'
                            ? 'bg-rose-950/60 border-rose-600'
                            : 'bg-emerald-950/50 border-emerald-600/80'
                        }`}
                      >
                        <div className="flex justify-between items-center text-[12px] text-neutral-200 font-mono">
                          <span>Tendered:</span>
                          <span className="font-bold text-white">
                            {formatAmountInCurrency(
                              cashTenderSummary.tenderedInCurrency,
                              currency
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-[12px] text-neutral-200 font-mono">
                          <span>
                            {splitTenders.length > 0 || depositAppliedUsd > 0
                              ? 'Remaining Cash Due:'
                              : 'Total:'}
                          </span>
                          <span className="font-bold text-white">
                            {formatAmountInCurrency(
                              cashTenderSummary.dueInCurrency,
                              currency
                            )}
                          </span>
                        </div>

                        {cashTenderSummary.status === 'CHANGE' && (
                          <div className="pt-1.5 border-t border-emerald-700/60 flex items-center justify-between gap-2">
                            <span className="text-[13px] font-extrabold text-emerald-300 uppercase tracking-wide">
                              CHANGE TO GIVE:
                            </span>
                            <span className="text-[20px] font-extrabold font-mono text-emerald-400">
                              {formatAmountInCurrency(
                                cashTenderSummary.changeInCurrency,
                                currency
                              )}
                            </span>
                          </div>
                        )}

                        {cashTenderSummary.status === 'EXACT' && (
                          <div className="pt-1.5 border-t border-emerald-700/60 text-[14px] font-extrabold font-mono text-emerald-300">
                            Change: {formatAmountInCurrency(0, currency)} - Exact cash
                          </div>
                        )}

                        {cashTenderSummary.status === 'SHORT' && (
                          <div className="pt-1.5 border-t border-rose-700/70 text-[15px] font-extrabold font-mono text-rose-400">
                            Short by{' '}
                            {formatAmountInCurrency(
                              cashTenderSummary.shortByInCurrency,
                              currency
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {(method === 'Credit' || splitTenders.some((t) => t.method === 'Credit')) && (
              <div className="pt-1 space-y-1">
                <label className="text-[12px] text-neutral-300 font-semibold block">
                  Customer Phone (Credit Sale)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="tel"
                    value={creditCustomerPhone}
                    onChange={(e) => setCreditCustomerPhone(e.target.value)}
                    placeholder="Customer phone (0772...)"
                    className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                  <PickFromContactsButton
                    compact
                    onPick={({ phone, name }) => {
                      const cleaned = cleanPhoneNumber(phone);
                      setCreditCustomerPhone(cleaned);
                      if (!selectedCustomer) {
                        const match = customersRef.current.find(
                          (c) => cleanPhoneNumber(c.phone || '') === cleaned && cleaned.length > 0
                        );
                        if (match) {
                          setCustomerId(match.id);
                          setCustomerSearch(match.name);
                          setPosNotice(`Selected customer: ${match.name}`);
                        } else if (name) {
                          setQcPhone(cleaned);
                          setQcName((prev) => (prev.trim() ? prev : name));
                          setShowQuickCustModal(true);
                        }
                      }
                    }}
                    onNameOnly={(name) => {
                      if (!selectedCustomer && name) {
                        setQcName((prev) => (prev.trim() ? prev : name));
                        setShowQuickCustModal(true);
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {/* Sale Note / Remark */}
            <div className="pt-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12px] text-neutral-300 font-semibold flex items-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Sale Note / Remark</span>
                  {method === 'Credit' && (
                    <span className="text-[10px] font-bold text-amber-300 bg-amber-950/60 border border-amber-700/70 px-1.5 py-0.5 rounded">
                      Required for Credit
                    </span>
                  )}
                </label>
                {saleNote.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setSaleNote('');
                      setNoteHighlightError(false);
                    }}
                    className="text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                  >
                    Clear Note
                  </button>
                )}
              </div>
              <textarea
                ref={noteInputRef}
                rows={2}
                value={saleNote}
                onChange={(e) => {
                  setSaleNote(e.target.value);
                  if (noteHighlightError && e.target.value.trim()) {
                    setNoteHighlightError(false);
                    setErrorMsg(null);
                  }
                }}
                placeholder="e.g. Picked up by Tendai, ID 63-..., To pay Friday"
                className={`w-full bg-neutral-950 border rounded-xl px-2.5 py-2 text-[12px] text-white focus:border-emerald-500 focus:outline-hidden resize-none ${
                  noteHighlightError
                    ? 'border-rose-500 ring-1 ring-rose-500'
                    : method === 'Credit'
                    ? 'border-amber-600/70'
                    : 'border-neutral-800'
                }`}
              />
            </div>
          </div>
        </div>
      </div>
        </div>

        <FixedTotalsBar
          errorMessage={errorMsg || discountValidationError}
          metrics={[
            { label: 'Subtotal', value: formatUsd(subtotalAfterLineDiscountsUsd) },
            {
              label: 'Discount',
              value:
                cartDiscountType === 'PERCENT' && Number(discountUsd || 0) > 0
                  ? `-${formatDiscountNumber(Number(discountUsd))}% (-${formatUsd(cartDiscountVal)})`
                  : `-${formatUsd(cartDiscountVal)}`,
              tone: cartDiscountVal > 0 ? 'negative' : 'default',
            },
            { label: 'VAT', value: formatUsd(vatUsd) },
            {
              label: 'Total',
              value:
                currency !== 'USD'
                  ? `${formatUsd(totalUsd)} (${formatMoney(totalUsd, currency, rates)})`
                  : formatUsd(totalUsd),
              tone: 'total',
            },
          ]}
          secondaryAction={
            <button
              type="button"
              onClick={() => setNoteModalOpen(true)}
              title="Add quick Sale Note / Remark"
              className={`min-h-[44px] px-3 rounded-xl text-[12px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                saleNote.trim()
                  ? 'bg-amber-50 border-amber-400 text-amber-800'
                  : 'bg-neutral-100 hover:bg-neutral-200 border-neutral-300 text-neutral-800'
              }`}
            >
              <StickyNote className="w-4 h-4 shrink-0" />
              <span>Note</span>
            </button>
          }
          actionLabel={totalManualDiscountUsd > 0 ? 'PAY (APPROVAL)' : 'PAY'}
          actionVariant={totalManualDiscountUsd > 0 ? 'amber' : 'emerald'}
          actionIcon={
            totalManualDiscountUsd > 0 ? (
              <Lock className="w-4 h-4" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )
          }
          actionDisabled={
            Boolean(discountValidationError) ||
            (method === 'Cash' && cashTenderSummary.isShortForCash)
          }
          onAction={handleCheckout}
        />
      </div>

      {/* Discount Approval PIN Modal */}
      {activeApprovalHeld && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <div className="w-full max-w-sm bg-neutral-900 border border-amber-600/80 rounded-2xl p-4 space-y-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <h3 className="text-[15px] font-bold text-white">Waiting Discount Approval</h3>
              </div>
              <button
                type="button"
                onClick={() => setApprovalHeldId(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1 text-[12px] font-mono">
              <div className="text-neutral-300 font-sans font-semibold">
                Customer: {activeApprovalHeld.customerName}
              </div>
              <div className="flex justify-between text-amber-300">
                <span>Manual Discount</span>
                <span>-{formatUsd(activeApprovalHeld.totalDiscountUsd)}</span>
              </div>
              <div className="flex justify-between text-emerald-400 font-bold text-[14px]">
                <span>Final Sale Total</span>
                <span>{formatUsd(activeApprovalHeld.totalUsd)}</span>
              </div>
            </div>

            <form onSubmit={handleSubmitApproverPin} className="space-y-3">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Enter Approver 4-Digit PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  required
                  value={approverPin}
                  onChange={(e) => {
                    setApproverPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setApproverError('');
                  }}
                  placeholder="••••"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest text-center text-[16px] focus:border-emerald-500 focus:outline-hidden"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Requires user with &ldquo;Approve Promotions / Discounts&rdquo; permission.
                </p>
              </div>

              {approverError && (
                <p className="text-[12px] font-semibold text-rose-400">{approverError}</p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setApprovalHeldId(null)}
                  className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
                >
                  Keep on Hold
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
                >
                  Approve &amp; Complete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        sale={completedSale}
        shopProfile={shopProfile}
        onClose={() => setCompletedSale(null)}
      />

      <BarcodeScannerModal
        isOpen={scannerOpen}
        title="Scan Product Barcode"
        onDetected={(code) => handleBarcodeLookup(code)}
        onClose={() => setScannerOpen(false)}
      />

      {notFoundBarcode && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[13px]">
            <h3 className="text-[15px] font-bold text-white">Barcode Not Found</h3>
            {canCreateProductFromPos ? (
              <>
                <p className="text-neutral-300">
                  Barcode <span className="font-mono text-emerald-400">{notFoundBarcode}</span> is not
                  in stock. Not found - Add as new product?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNotFoundBarcode(null)}
                    className="flex-1 min-h-[40px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold cursor-pointer"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const b = notFoundBarcode;
                      setNotFoundBarcode(null);
                      setNewProductBarcode(b);
                    }}
                    className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                  >
                    Yes
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-neutral-300">
                  Barcode <span className="font-mono text-emerald-400">{notFoundBarcode}</span> was not
                  found in shop stock. Ask your manager to add new products in Back Office.
                </p>
                <button
                  type="button"
                  onClick={() => setNotFoundBarcode(null)}
                  className="w-full min-h-[40px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold cursor-pointer"
                >
                  OK
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showQuickCustModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!qcName.trim()) return;
              const created = addCustomer({
                name: qcName.trim(),
                phone: qcPhone.trim(),
                address: qcAddress.trim(),
              });
              setCustomerId(created.id);
              setCustomerSearch(created.name);
              setQcName('');
              setQcPhone('');
              setQcAddress('');
              setShowQuickCustModal(false);
              setPosNotice('Customer added');
            }}
            className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">Add Customer</h3>
              <button
                type="button"
                onClick={() => setShowQuickCustModal(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={qcName}
              onChange={(e) => setQcName(e.target.value)}
              placeholder="Customer Name *"
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="tel"
                value={qcPhone}
                onChange={(e) => setQcPhone(e.target.value)}
                placeholder="Phone Number"
                className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
              <PickFromContactsButton
                compact
                onPick={({ phone, name }) => {
                  setQcPhone(phone);
                  if (!qcName.trim() && name) setQcName(name);
                }}
                onNameOnly={(name) => {
                  if (!qcName.trim()) setQcName(name);
                }}
              />
            </div>
            <input
              type="text"
              value={qcAddress}
              onChange={(e) => setQcAddress(e.target.value)}
              placeholder="Address (Optional)"
              className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
            <button
              type="submit"
              className="w-full min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Save Customer
            </button>
          </form>
        </div>
      )}

      <ContactNumberChooserModal
        multiContact={dropdownContactPicker.multiContact}
        onSelect={dropdownContactPicker.selectMultiNumber}
        onClose={dropdownContactPicker.closeMultiModal}
      />

      {/* Quick Sale Note Popup Modal */}
      {noteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setNoteModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-white">
                <StickyNote className="w-4 h-4 text-emerald-400" />
                <span>Sale Note / Remark</span>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Picked up by: ',
                'ID Number: ',
                'To pay on: ',
                'Driver: ',
                'Vehicle: ',
              ].map((prefix) => (
                <button
                  key={prefix}
                  type="button"
                  onClick={() => {
                    setSaleNote((prev) => {
                      const trimmedEnd = prev.replace(/\s+$/, '');
                      return trimmedEnd ? `${trimmedEnd}\n${prefix}` : prefix;
                    });
                    setNoteHighlightError(false);
                    setTimeout(() => modalNoteRef.current?.focus(), 20);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-emerald-700 text-neutral-100 text-[11px] font-bold cursor-pointer"
                >
                  {prefix.trim()}
                </button>
              ))}
            </div>

            <textarea
              ref={modalNoteRef}
              rows={4}
              autoFocus
              value={saleNote}
              onChange={(e) => {
                setSaleNote(e.target.value);
                if (noteHighlightError && e.target.value.trim()) {
                  setNoteHighlightError(false);
                  setErrorMsg(null);
                }
              }}
              placeholder="e.g. Picked up by Tendai, ID 63-..., To pay Friday"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
            />

            <div className="flex gap-2">
              {saleNote.trim() && (
                <button
                  type="button"
                  onClick={() => setSaleNote('')}
                  className="px-3 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl font-semibold cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {canCreateProductFromPos && (
        <ProductModal
          isOpen={newProductBarcode !== null}
          initialBarcode={newProductBarcode || ''}
          onClose={() => setNewProductBarcode(null)}
          onSave={(data) => {
            const created = addProduct(data);
            addToCart(created);
            setPosNotice(`Added "${created.name}" to catalog & cart.`);
            setNewProductBarcode(null);
          }}
        />
      )}
    </>
  );
};
