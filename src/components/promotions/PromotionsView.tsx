import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Plus,
  Search,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Promotion, PromotionStatus, PromotionType } from '../../types/retail';
import { formatUsd } from '../../utils/packUtils';
import { isPromoActiveOnDate, resolveEffectivePromoStatus } from '../../utils/promotions';
import { toLocalDateKey } from '../../utils/stockReport';

const addDaysToDateKey = (baseKey: string, days: number): string => {
  const parts = baseKey.split('-').map(Number);
  if (parts.length !== 3) return baseKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return toLocalDateKey(d.toISOString());
};

const STATUS_BADGE: Record<PromotionStatus, { label: string; cls: string }> = {
  PENDING: {
    label: 'Pending Approval',
    cls: 'bg-amber-950/70 border-amber-700 text-amber-300',
  },
  APPROVED: {
    label: 'Approved',
    cls: 'bg-emerald-950/70 border-emerald-700 text-emerald-300',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-rose-950/70 border-rose-700 text-rose-300',
  },
  EXPIRED: {
    label: 'Expired',
    cls: 'bg-neutral-800 border-neutral-700 text-neutral-400',
  },
};

export const PromotionsView: React.FC = () => {
  const {
    promotions,
    products,
    departments,
    activeUser,
    activePermissions,
    createPromotion,
    approvePromotion,
    rejectPromotion,
    deletePromotion,
  } = useRetail();

  const todayKey = useMemo(() => toLocalDateKey(new Date().toISOString()), []);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [subDeptFilter, setSubDeptFilter] = useState('ALL');
  const [productQuery, setProductQuery] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [promoType, setPromoType] = useState<PromotionType>('PERCENT_DISCOUNT');
  const [discountValue, setDiscountValue] = useState('10');
  const [buyQty, setBuyQty] = useState('2');
  const [getQty, setGetQty] = useState('1');
  const [dateFrom, setDateFrom] = useState(todayKey);
  const [dateTo, setDateTo] = useState(() => addDaysToDateKey(todayKey, 7));
  const [formError, setFormError] = useState('');
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | PromotionStatus>('ALL');
  const [listSearch, setListSearch] = useState('');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const productMap = useMemo(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    return map;
  }, [products]);

  const departmentNames = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d) => {
      if (d.name.trim()) set.add(d.name.trim());
    });
    products.forEach((p) => {
      if (p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products]);

  const subDepartmentNames = useMemo(() => {
    if (deptFilter === 'ALL') return [];
    const set = new Set<string>();
    const deptObj = departments.find(
      (d) => d.name.trim().toLowerCase() === deptFilter.trim().toLowerCase()
    );
    deptObj?.subDepartments.forEach((sd) => {
      if (sd.name.trim()) set.add(sd.name.trim());
    });
    products.forEach((p) => {
      if (
        p.category.trim().toLowerCase() === deptFilter.trim().toLowerCase() &&
        p.subCategory?.trim()
      ) {
        set.add(p.subCategory.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products, deptFilter]);

  const filteredSelectableProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (
        deptFilter !== 'ALL' &&
        (p.category || '').trim().toLowerCase() !== deptFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        subDeptFilter !== 'ALL' &&
        (p.subCategory || '').trim().toLowerCase() !== subDeptFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, deptFilter, subDeptFilter, productQuery]);

  const counts = useMemo(() => {
    let pending = 0;
    let activeNow = 0;
    let approved = 0;
    let rejectedOrExpired = 0;
    promotions.forEach((p) => {
      const eff = resolveEffectivePromoStatus(p, todayKey);
      if (eff === 'PENDING') pending += 1;
      else if (eff === 'APPROVED') {
        approved += 1;
        if (isPromoActiveOnDate(p, todayKey)) activeNow += 1;
      } else {
        rejectedOrExpired += 1;
      }
    });
    return { pending, activeNow, approved, rejectedOrExpired };
  }, [promotions, todayKey]);

  const filteredPromotions = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return promotions.filter((promo) => {
      const eff = resolveEffectivePromoStatus(promo, todayKey);
      if (statusFilter !== 'ALL' && eff !== statusFilter) return false;
      if (!q) return true;
      const prodNames = promo.productIds
        .map((id) => productMap.get(id)?.name || '')
        .join(' ');
      const haystack = `${promo.name} ${promo.departmentFilter || ''} ${promo.subDepartmentFilter || ''} ${promo.createdByName} ${prodNames}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [promotions, statusFilter, listSearch, todayKey, productMap]);

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBanner(null);

    if (!name.trim()) {
      setFormError('Enter a promotion name.');
      return;
    }
    if (selectedProductIds.length === 0 && deptFilter === 'ALL') {
      setFormError('Select at least one Product or choose a Department filter.');
      return;
    }
    if (!dateFrom || !dateTo || dateTo < dateFrom) {
      setFormError('Valid From / To date range is required (Date To cannot be before Date From).');
      return;
    }

    let numericDiscount = 0;
    let parsedBuy = 2;
    let parsedGet = 1;

    if (promoType === 'PERCENT_DISCOUNT') {
      numericDiscount = Number(discountValue);
      if (!Number.isFinite(numericDiscount) || numericDiscount <= 0 || numericDiscount > 100) {
        setFormError('Enter a discount percentage between 1 and 100.');
        return;
      }
    } else if (promoType === 'FIXED_PRICE') {
      numericDiscount = Number(discountValue);
      if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
        setFormError('Enter a valid fixed promotional price (> 0).');
        return;
      }
    } else {
      parsedBuy = Math.floor(Number(buyQty) || 0);
      parsedGet = Math.floor(Number(getQty) || 0);
      if (parsedBuy < 1 || parsedGet < 1) {
        setFormError('Buy Qty and Get Qty must each be at least 1.');
        return;
      }
    }

    const created = createPromotion({
      name: name.trim(),
      productIds: selectedProductIds,
      departmentFilter: deptFilter,
      subDepartmentFilter: subDeptFilter,
      type: promoType,
      discountValue: numericDiscount,
      buyQty: promoType === 'BUY_X_GET_Y' ? parsedBuy : undefined,
      getQty: promoType === 'BUY_X_GET_Y' ? parsedGet : undefined,
      dateFrom,
      dateTo,
    });

    setName('');
    setSelectedProductIds([]);
    setDiscountValue('10');
    setShowForm(false);
    setBanner({
      ok: true,
      text: `Promotion "${created.name}" created with status Pending Approval. An approver must approve it before POS applies the discount.`,
    });
  };

  const handleApprove = (promo: Promotion) => {
    const res = approvePromotion(promo.id);
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Could not approve promotion.' });
      return;
    }
    setBanner({
      ok: true,
      text: `Approved promotion "${promo.name}". Active dates: ${promo.dateFrom} to ${promo.dateTo}.`,
    });
  };

  const handleRejectSubmit = (promoId: string) => {
    const res = rejectPromotion(promoId, rejectReason);
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Could not reject promotion.' });
      return;
    }
    setRejectTargetId(null);
    setRejectReason('');
    setBanner({ ok: true, text: 'Promotion marked as Rejected.' });
  };

  const describePromoDeal = (promo: Promotion): string => {
    if (promo.type === 'PERCENT_DISCOUNT') return `${promo.discountValue}% Discount`;
    if (promo.type === 'FIXED_PRICE') return `Fixed Price: ${formatUsd(promo.discountValue)}`;
    return `Buy ${promo.buyQty || 1} Get ${promo.getQty || 1} Free`;
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white flex items-center gap-2">
            <Tag className="w-5 h-5 text-emerald-400" />
            <span>Promotions &amp; Discount Approvals</span>
          </h1>
          <p className="text-[12px] text-neutral-400">
            Create special offers by product or department. Only authorised approvers can approve promotions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setFormError('');
          }}
          className="min-h-[38px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'Create Promotion'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 text-[12px]">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <div className="text-[11px] text-neutral-400">Pending Approval</div>
          <div className="text-[18px] font-extrabold text-amber-300 font-mono">
            {counts.pending}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <div className="text-[11px] text-neutral-400">Active on POS Today</div>
          <div className="text-[18px] font-extrabold text-emerald-400 font-mono">
            {counts.activeNow}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <div className="text-[11px] text-neutral-400">Rejected / Expired</div>
          <div className="text-[18px] font-extrabold text-neutral-300 font-mono">
            {counts.rejectedOrExpired}
          </div>
        </div>
      </div>

      {banner && (
        <div
          className={`px-3 py-2.5 rounded-xl border text-[12px] font-semibold flex items-center justify-between gap-2 ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create Promotion Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[12px]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold text-white">New Promotion</h2>
            <span className="text-[11px] text-amber-300 font-semibold">
              Starts as Pending Approval
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-1">
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Promotion Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Oil Promo"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Department Filter
              </label>
              <select
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setSubDeptFilter('ALL');
                }}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="ALL">All Departments</option>
                {departmentNames.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {deptFilter !== 'ALL' && subDepartmentNames.length > 0 && (
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  Sub-Department Filter
                </label>
                <select
                  value={subDeptFilter}
                  onChange={(e) => setSubDeptFilter(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  <option value="ALL">All Sub-Departments</option>
                  {subDepartmentNames.map((sd) => (
                    <option key={sd} value={sd}>
                      {sd}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Multi-select Products */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-neutral-200">
                Select Product(s) ({selectedProductIds.length} selected)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const visibleIds = filteredSelectableProducts.map((p) => p.id);
                    setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                  }}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 font-semibold text-[11px] cursor-pointer"
                >
                  Select Filtered ({filteredSelectableProducts.length})
                </button>
                {selectedProductIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[11px] cursor-pointer"
                  >
                    Clear Selected
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Search product, SKU, barcode..."
                className="w-full min-h-[34px] bg-neutral-900 border border-neutral-700 rounded-lg pl-8 pr-2.5 text-white"
              />
            </div>

            <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filteredSelectableProducts.length === 0 ? (
                <div className="col-span-2 text-center py-3 text-neutral-500">
                  No products match current Department / search filter.
                </div>
              ) : (
                filteredSelectableProducts.map((p) => {
                  const checked = selectedProductIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                        checked
                          ? 'bg-emerald-950/50 border-emerald-700 text-white'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProduct(p.id)}
                          className="accent-emerald-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{p.name}</div>
                          <div className="text-[10px] text-neutral-400 truncate">
                            {p.category}
                            {p.subCategory ? ` › ${p.subCategory}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-emerald-400 shrink-0">
                        {formatUsd(p.sellingPrice)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            {selectedProductIds.length === 0 && deptFilter !== 'ALL' && (
              <p className="text-[11px] text-emerald-300">
                Tip: Leaving individual products unchecked applies this promotion to all products in{' '}
                <b>{deptFilter}</b>
                {subDeptFilter !== 'ALL' ? ` › ${subDeptFilter}` : ''}.
              </p>
            )}
          </div>

          {/* Promotion Rule & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Promotion Type
              </label>
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as PromotionType)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="PERCENT_DISCOUNT">% Discount</option>
                <option value="FIXED_PRICE">Fixed Price (USD)</option>
                <option value="BUY_X_GET_Y">Buy X Get Y</option>
              </select>
            </div>

            {promoType === 'BUY_X_GET_Y' ? (
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                    Buy Qty (X)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={buyQty}
                    onChange={(e) => setBuyQty(e.target.value)}
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                    Get Free (Y)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={getQty}
                    onChange={(e) => setGetQty(e.target.value)}
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  {promoType === 'PERCENT_DISCOUNT' ? 'Discount Value (%)' : 'Fixed Promo Price ($)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={promoType === 'PERCENT_DISCOUNT' ? '100' : undefined}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Date From *
              </label>
              <input
                type="date"
                required
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Date To *
              </label>
              <input
                type="date"
                required
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
          </div>

          {formError && <p className="text-[12px] font-semibold text-rose-400">{formError}</p>}

          <button
            type="submit"
            className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
          >
            Submit Promotion for Approval
          </button>
        </form>
      )}

      {/* Filter Tabs & Search */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['ALL', 'All'],
              ['PENDING', 'Pending Approval'],
              ['APPROVED', 'Approved'],
              ['REJECTED', 'Rejected'],
              ['EXPIRED', 'Expired'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                statusFilter === key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
            placeholder="Search promotions..."
            className="w-full min-h-[34px] bg-neutral-950 border border-neutral-700 rounded-lg pl-8 pr-2.5 text-white"
          />
        </div>
      </div>

      {/* Promotions List */}
      {filteredPromotions.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[12px] text-neutral-400">
          No promotions found for this filter. Tap &ldquo;Create Promotion&rdquo; to add a new offer.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredPromotions.map((promo) => {
            const effStatus = resolveEffectivePromoStatus(promo, todayKey);
            const activeNow = isPromoActiveOnDate(promo, todayKey);
            const badge = STATUS_BADGE[effStatus];
            const isCreatorNonAdmin =
              promo.createdByUserId === activeUser?.id && activeUser?.role !== 'ADMIN';
            const canDecide = activePermissions.canApprovePromotions && !isCreatorNonAdmin;

            const prodNames = promo.productIds
              .map((id) => productMap.get(id)?.name)
              .filter(Boolean) as string[];

            return (
              <div
                key={promo.id}
                className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2 text-[12px]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-bold text-white">{promo.name}</span>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {activeNow && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold">
                          LIVE ON POS
                        </span>
                      )}
                    </div>
                    <div className="text-emerald-400 font-bold">{describePromoDeal(promo)}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[11px] text-neutral-300 bg-neutral-950 border border-neutral-800 px-2 py-1 rounded-lg">
                      {promo.dateFrom} → {promo.dateTo}
                    </span>
                    {(activePermissions.canApprovePromotions ||
                      promo.createdByUserId === activeUser?.id) && (
                      <button
                        type="button"
                        onClick={() => deletePromotion(promo.id)}
                        className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-950 text-rose-400 cursor-pointer"
                        title="Delete Promotion"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scope & Audit */}
                <div className="text-[11px] text-neutral-300 space-y-0.5">
                  <div>
                    <span className="text-neutral-400">Applies to: </span>
                    {prodNames.length > 0 ? (
                      <span>
                        {prodNames.length} product{prodNames.length > 1 ? 's' : ''} (
                        {prodNames.slice(0, 4).join(', ')}
                        {prodNames.length > 4 ? ` +${prodNames.length - 4} more` : ''})
                      </span>
                    ) : (
                      <span>
                        Department: <b>{promo.departmentFilter || 'All'}</b>
                        {promo.subDepartmentFilter && promo.subDepartmentFilter !== 'ALL'
                          ? ` › ${promo.subDepartmentFilter}`
                          : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-neutral-400 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>Created by: {promo.createdByName}</span>
                    {promo.approvedByName && (
                      <span>
                        {promo.status === 'REJECTED' ? 'Rejected' : 'Approved'} by:{' '}
                        <b className="text-neutral-200">{promo.approvedByName}</b>
                      </span>
                    )}
                    {promo.rejectionReason && (
                      <span className="text-rose-300">Reason: {promo.rejectionReason}</span>
                    )}
                  </div>
                </div>

                {/* Approval Controls */}
                {effStatus === 'PENDING' && (
                  <div className="pt-1.5 border-t border-neutral-800">
                    {canDecide ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(promo)}
                            className="min-h-[34px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTargetId((id) => (id === promo.id ? null : promo.id));
                              setRejectReason('');
                            }}
                            className="min-h-[34px] px-3 bg-rose-950/70 hover:bg-rose-900 border border-rose-700 text-rose-200 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                        {rejectTargetId === promo.id && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Optional rejection reason..."
                              className="flex-1 min-h-[34px] bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 text-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleRejectSubmit(promo.id)}
                              className="min-h-[34px] px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold cursor-pointer"
                            >
                              Confirm Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isCreatorNonAdmin
                            ? 'Staff cannot approve their own promotion — ask Admin or another Approver.'
                            : 'Requires "Approve Promotions / Discounts" permission to Approve or Reject.'}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
