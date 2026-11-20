import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  X,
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
  findProductAndUnitByQuery,
  formatMoney,
  formatUsd,
  getProductSellingUnits,
  isDecimalUom,
  ResolvedSellingUnit,
  round2,
  roundQtyForUom,
} from '../../utils/packUtils';
import { computePromoLinePricing } from '../../utils/promotions';
import { toLocalDateKey } from '../../utils/stockReport';
import { ReceiptModal } from './ReceiptModal';

interface CartRow {
  lineKey: string;
  product: Product;
  selectedUnit: ResolvedSellingUnit;
  displayQty: number;
  manualDiscountInput: string;
}

export const PosRegister: React.FC = () => {
  const {
    products,
    customers,
    promotions,
    heldSales,
    shopProfile,
    activeUser,
    activePermissions,
    recordSale,
    holdSaleForDiscountApproval,
    approveHeldSaleWithPin,
    rejectHeldSale,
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

  // Discount Approval Modal state
  const [approvalHeldId, setApprovalHeldId] = useState<string | null>(null);
  const [approverPin, setApproverPin] = useState('');
  const [approverError, setApproverError] = useState('');

  useEffect(() => {
    setIsInMiddleOfSale(cart.length > 0);
    return () => setIsInMiddleOfSale(false);
  }, [cart.length, setIsInMiddleOfSale]);

  const rates = shopProfile.currencyRates;
  const todayKey = toLocalDateKey(new Date().toISOString());

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 40);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.sellingUnits || []).some((su) => (su.barcode || '').toLowerCase().includes(q))
    );
  }, [products, query]);

  const addToCart = (product: Product, unitOverride?: ResolvedSellingUnit) => {
    setErrorMsg(null);
    const units = getProductSellingUnits(product);
    const chosenUnit = unitOverride || units[0];
    const lineKey = `${product.id}::${chosenUnit.id}`;
    setCart((prev) => {
      const idx = prev.findIndex((r) => r.lineKey === lineKey);
      if (idx >= 0) {
        const nextQty = roundQtyForUom(prev[idx].displayQty + 1, chosenUnit.unitName);
        return prev.map((r, i) => (i === idx ? { ...r, displayQty: nextQty } : r));
      }
      return [
        ...prev,
        {
          lineKey,
          product,
          selectedUnit: chosenUnit,
          displayQty: 1,
          manualDiscountInput: '',
        },
      ];
    });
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
    setCart((prev) =>
      prev
        .map((r) => {
          if (r.lineKey !== lineKey) return r;
          const unitAllowsDec = isDecimalUom(r.selectedUnit.unitName);
          if (nextRawQty <= 0) return { ...r, displayQty: 0 };
          const cleaned = unitAllowsDec
            ? Math.round(nextRawQty * 1000) / 1000
            : Math.round(nextRawQty);
          return { ...r, displayQty: cleaned };
        })
        .filter((r) => r.displayQty > 0)
    );
  };

  const changeRowUnit = (lineKey: string, newUnitId: string) => {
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
      const rawManualDisc = Math.max(0, Number(r.manualDiscountInput) || 0);
      const lineDiscountUsd = round2(Math.min(pricing.lineTotalBeforeManualDiscount, rawManualDisc));
      const lineTotal = round2(Math.max(0, pricing.lineTotalBeforeManualDiscount - lineDiscountUsd));
      return {
        ...r,
        pricing,
        baseUnitsCount,
        lineDiscountUsd,
        lineTotal,
      };
    });
  }, [cart, promotions, todayKey]);

  const subtotalAfterPromoUsd = round2(
    computedCartRows.reduce((s, r) => s + r.pricing.lineTotalBeforeManualDiscount, 0)
  );
  const totalLineDiscountsUsd = round2(
    computedCartRows.reduce((s, r) => s + r.lineDiscountUsd, 0)
  );
  const afterLineDiscountsUsd = round2(Math.max(0, subtotalAfterPromoUsd - totalLineDiscountsUsd));
  const cartDiscountVal = round2(
    Math.min(afterLineDiscountsUsd, Math.max(0, Number(discountUsd) || 0))
  );
  const totalManualDiscountUsd = round2(totalLineDiscountsUsd + cartDiscountVal);
  const totalUsd = round2(Math.max(0, afterLineDiscountsUsd - cartDiscountVal));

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

  const resetCartState = () => {
    setCart([]);
    setDiscountUsd('');
    setSplitTenders([]);
    setTenderInput('');
    setUseCustomerDeposit(false);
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
        lineDiscountUsd: r.lineDiscountUsd > 0 ? r.lineDiscountUsd : undefined,
        unitCost: r.product.unitCost,
        lineTotal,
        lineProfit,
      };
    });

    // If any manual discount > 0, place sale on hold as "Waiting Discount Approval"
    if (totalManualDiscountUsd > 0) {
      const held = holdSaleForDiscountApproval({
        customerId: selectedCustomer?.id || '',
        customerName: selectedCustomer?.name || 'Walk-in Customer',
        items: lineItems,
        subtotalUsd: subtotalAfterPromoUsd,
        cartDiscountUsd: cartDiscountVal,
        totalDiscountUsd: totalManualDiscountUsd,
        totalUsd,
        tenders: finalTenders,
        creditChargedUsd,
        depositUsedUsd: depositAppliedUsd,
      });
      resetCartState();
      setApprovalHeldId(held.id);
      setApproverPin('');
      setApproverError('');
      return;
    }

    const sale = recordSale({
      items: lineItems,
      discountUsd: 0,
      tenders: finalTenders,
      customerId: selectedCustomer?.id || '',
      creditChargedUsd,
      depositUsedUsd: depositAppliedUsd,
    });

    setCompletedSale(sale);
    resetCartState();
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left: Product Search & Tap Grid */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Scan barcode (press Enter) or search product..."
              className="w-full min-h-[42px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
            />
          </div>

          {products.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
              No products in inventory yet. Add products under Stock, Orders, or GRV.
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
                const baseLabel = p.baseUnit || 'Units';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-600/60 rounded-xl p-2.5 text-left space-y-1 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="text-[13px] font-bold text-white line-clamp-2 leading-snug">
                        {p.name}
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
                        {p.stockUnits} {baseLabel === 'Units' ? 'u' : baseLabel}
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
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[14px] font-bold text-white">
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>Cart ({cart.length} lines)</span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={resetCartState}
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
            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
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
                          <span>/ {row.selectedUnit.unitName}</span>
                          {row.pricing.hasActivePromo && row.pricing.promo?.type === 'BUY_X_GET_Y' && (
                            <span className="text-emerald-400">({row.pricing.promoLabel})</span>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
                        <div className="text-[13px] font-extrabold text-emerald-400">
                          {formatUsd(row.lineTotal)}
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          -{row.baseUnitsCount} {row.product.baseUnit || 'Units'}
                        </div>
                      </div>
                    </div>

                    {/* Unit Selector + Qty Controls + Manual Line Discount */}
                    <div className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                      <div className="col-span-4">
                        <select
                          aria-label={`Sell unit for ${row.product.name}`}
                          value={row.selectedUnit.id}
                          onChange={(e) => changeRowUnit(row.lineKey, e.target.value)}
                          className="w-full h-8 bg-neutral-900 border border-neutral-700 rounded-lg px-1.5 text-white font-semibold"
                        >
                          {unitOptions.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.unitName} ({formatUsd(u.sellingPrice)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateRowQty(row.lineKey, row.displayQty - stepSize)}
                          className="w-7 h-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          step={allowsDec ? '0.01' : '1'}
                          min={allowsDec ? '0.01' : '1'}
                          value={row.displayQty}
                          onChange={(e) => updateRowQty(row.lineKey, Number(e.target.value) || 0)}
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

                      <div className="col-span-3 flex items-center gap-1">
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
                          placeholder="-Disc $"
                          title="Manual line discount (requires Approver PIN)"
                          className="w-full h-8 bg-neutral-900 border border-neutral-700 rounded-lg px-1.5 font-mono text-[11px] text-amber-300"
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
                );
              })}
            </div>
          )}

          {/* Customer + Extra Cart Discount */}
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
              <label className="text-neutral-400 block mb-1">Cart Discount (USD)</label>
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

          {/* Totals */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1">
            {totalManualDiscountUsd > 0 && (
              <div className="flex justify-between items-center text-[11px] text-amber-300 font-mono">
                <span>Manual Discount</span>
                <span>-{formatUsd(totalManualDiscountUsd)}</span>
              </div>
            )}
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
            className={`w-full min-h-[44px] rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer text-white ${
              totalManualDiscountUsd > 0
                ? 'bg-amber-600 hover:bg-amber-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {totalManualDiscountUsd > 0 ? (
              <>
                <Lock className="w-4 h-4" />
                <span>Hold &amp; Request Discount Approval</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Complete Sale &amp; Receipt</span>
              </>
            )}
          </button>
        </div>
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
    </div>
  );
};
