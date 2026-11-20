import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Plus,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Supplier } from '../../types/retail';
import { formatUsd } from '../../utils/packUtils';
import { toLocalDateKey } from '../../utils/stockReport';
import { computeSupplierDebtSummaries } from '../../utils/supplierDebt';
import {
  EMPTY_SEARCH_FILTERS,
  PaginationBar,
  SearchFilterState,
  SearchPanel,
} from '../common/SearchPanel';

const PAGE_SIZE = 10;

export const PartnersWorkspace: React.FC = () => {
  const {
    customers,
    suppliers,
    products,
    departments,
    sales,
    customerTransactions,
    grns,
    supplierTransactions,
    activePermissions,
    addCustomer,
    recordCustomerPayment,
    addSupplier,
    deleteSupplier,
    recordSupplierPayment,
  } = useRetail();

  const [subTab, setSubTab] = useState<'CUSTOMERS' | 'SUPPLIERS' | 'NEW_SUPPLIER'>(
    activePermissions.canManageCustomers ? 'CUSTOMERS' : 'SUPPLIERS'
  );
  const [banner, setBanner] = useState<string | null>(null);

  // Add Customer
  const [showNewCust, setShowNewCust] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cLimit, setCLimit] = useState('100');

  // Customer Payment / Deposit Modal state
  const [payingCustId, setPayingCustId] = useState<string | null>(null);
  const [cPayType, setCPayType] = useState<'DEBT_PAYMENT' | 'DEPOSIT_TOPUP'>('DEBT_PAYMENT');
  const [cPayAmount, setCPayAmount] = useState('');
  const [cPayMethod, setCPayMethod] = useState('Cash');

  // Add Supplier
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sAddress, setSAddress] = useState('');
  const [sNotes, setSNotes] = useState('');

  // Supplier Debt Reconciliation payment
  const [reconcilingSuppId, setReconcilingSuppId] = useState<string | null>(null);
  const [sPayAmount, setSPayAmount] = useState('');
  const [sPayMethod, setSPayMethod] = useState('Cash');
  const [sPayRef, setSPayRef] = useState('');
  const [confirmDeleteSupp, setConfirmDeleteSupp] = useState<{
    supplier: Supplier;
    linkedCount: number;
  } | null>(null);

  // Customers Search Panel state (no full list on load)
  const [custDraftFilters, setCustDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [custAppliedFilters, setCustAppliedFilters] = useState<SearchFilterState | null>(null);
  const [custPage, setCustPage] = useState(1);

  // Suppliers Search Panel state (no full list on load)
  const [suppDraftFilters, setSuppDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [suppAppliedFilters, setSuppAppliedFilters] = useState<SearchFilterState | null>(null);
  const [suppPage, setSuppPage] = useState(1);

  const productMap = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d) => {
      if (d.name.trim()) set.add(d.name.trim());
    });
    products.forEach((p) => {
      if (p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, products]);

  const supplierSummaries = useMemo(
    () => computeSupplierDebtSummaries(suppliers, grns, supplierTransactions),
    [suppliers, grns, supplierTransactions]
  );

  // Filter Customers strictly on Search submit
  const filteredCustomers = useMemo(() => {
    if (!custAppliedFilters) return [];
    const q = custAppliedFilters.query.trim().toLowerCase();
    return customers.filter((c) => {
      const custDateKey = toLocalDateKey(c.createdAt);
      const custSales = sales.filter((s) => s.customerId === c.id);
      const custTxs = customerTransactions.filter((t) => t.customerId === c.id);

      if (custAppliedFilters.dateFrom || custAppliedFilters.dateTo) {
        const fromKey = custAppliedFilters.dateFrom || '0000-01-01';
        const toKey = custAppliedFilters.dateTo || '9999-12-31';
        const activityDates = [
          custDateKey,
          ...custSales.map((s) => toLocalDateKey(s.createdAt)),
          ...custTxs.map((t) => toLocalDateKey(t.createdAt)),
        ];
        if (!activityDates.some((d) => d >= fromKey && d <= toKey)) return false;
      }

      if (custAppliedFilters.status !== 'ALL') {
        if (custAppliedFilters.status === 'OWES' && c.balanceOwedUsd <= 0) return false;
        if (custAppliedFilters.status === 'HAS_DEPOSIT' && c.advanceDepositUsd <= 0) return false;
        if (
          custAppliedFilters.status === 'SETTLED' &&
          (c.balanceOwedUsd > 0 || c.advanceDepositUsd > 0)
        ) {
          return false;
        }
      }

      if (custAppliedFilters.partyId !== 'ALL' && c.id !== custAppliedFilters.partyId) {
        return false;
      }

      if (custAppliedFilters.department !== 'ALL') {
        const boughtDept = custSales.some((s) =>
          s.items.some(
            (it) =>
              (productMap.get(it.productId)?.category || '').trim() ===
              custAppliedFilters.department
          )
        );
        if (!boughtDept) return false;
      }

      if (q) {
        const haystack = [
          c.name,
          c.phone || '',
          c.id,
          ...custSales.map((s) => s.receiptNumber),
          ...custTxs.map((t) => t.reference || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [custAppliedFilters, customers, sales, customerTransactions, productMap]);

  const pagedCustomers = useMemo(() => {
    const start = (custPage - 1) * PAGE_SIZE;
    return filteredCustomers.slice(start, start + PAGE_SIZE);
  }, [filteredCustomers, custPage]);

  // Filter Suppliers strictly on Search submit
  const filteredSuppliers = useMemo(() => {
    if (!suppAppliedFilters) return [];
    const q = suppAppliedFilters.query.trim().toLowerCase();
    return supplierSummaries.filter((row) => {
      const s = row.supplier;
      const suppGrns = grns.filter((g) => g.supplierId === s.id);
      const suppTxs = supplierTransactions.filter((t) => t.supplierId === s.id);
      const suppProds = products.filter((p) => p.supplierId === s.id);

      if (suppAppliedFilters.dateFrom || suppAppliedFilters.dateTo) {
        const fromKey = suppAppliedFilters.dateFrom || '0000-01-01';
        const toKey = suppAppliedFilters.dateTo || '9999-12-31';
        const activityDates = [
          toLocalDateKey(s.createdAt),
          ...suppGrns.map((g) => toLocalDateKey(g.createdAt)),
          ...suppTxs.map((t) => toLocalDateKey(t.createdAt)),
        ];
        if (!activityDates.some((d) => d >= fromKey && d <= toKey)) return false;
      }

      if (suppAppliedFilters.status !== 'ALL') {
        if (suppAppliedFilters.status === 'OWED' && row.outstandingDebtUsd <= 0) return false;
        if (suppAppliedFilters.status === 'SETTLED' && row.outstandingDebtUsd > 0) return false;
      }

      if (suppAppliedFilters.partyId !== 'ALL' && s.id !== suppAppliedFilters.partyId) {
        return false;
      }

      if (suppAppliedFilters.department !== 'ALL') {
        const matchesDept =
          suppProds.some((p) => p.category.trim() === suppAppliedFilters.department) ||
          suppGrns.some((g) =>
            g.items.some(
              (it) =>
                (productMap.get(it.productId)?.category || '').trim() ===
                suppAppliedFilters.department
            )
          );
        if (!matchesDept) return false;
      }

      if (q) {
        const haystack = [
          s.name,
          s.phone || '',
          s.email || '',
          s.address || '',
          s.notes || '',
          ...suppGrns.map((g) => `${g.grnNumber} ${g.invoiceNumber || ''} ${g.paymentReference || ''}`),
          ...suppTxs.map((t) => t.reference || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [suppAppliedFilters, supplierSummaries, grns, supplierTransactions, products, productMap]);

  const pagedSuppliers = useMemo(() => {
    const start = (suppPage - 1) * PAGE_SIZE;
    return filteredSuppliers.slice(start, start + PAGE_SIZE);
  }, [filteredSuppliers, suppPage]);

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    addCustomer({
      name: cName.trim(),
      phone: cPhone.trim(),
      creditLimitUsd: Number(cLimit) || 0,
    });
    setCName('');
    setCPhone('');
    setShowNewCust(false);
    setBanner('Customer added. Use Search above to view customer records.');
  };

  const handleCustomerPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCustId || !Number(cPayAmount)) return;
    recordCustomerPayment({
      customerId: payingCustId,
      type: cPayType,
      amountUsd: Number(cPayAmount),
      method: cPayMethod,
    });
    setPayingCustId(null);
    setCPayAmount('');
    setBanner(
      cPayType === 'DEBT_PAYMENT' ? 'Customer debt payment recorded.' : 'Advance deposit added.'
    );
  };

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    addSupplier({
      name: sName.trim(),
      phone: sPhone.trim(),
      email: sEmail.trim(),
      address: sAddress.trim(),
      notes: sNotes.trim(),
    });
    setSName('');
    setSPhone('');
    setSEmail('');
    setSAddress('');
    setSNotes('');
    setSubTab('SUPPLIERS');
    setBanner('New supplier created. Use Search below to view supplier records.');
  };

  const handleSupplierDebtPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcilingSuppId || !Number(sPayAmount)) return;
    recordSupplierPayment({
      supplierId: reconcilingSuppId,
      amountUsd: Number(sPayAmount),
      method: sPayMethod,
      reference: sPayRef,
      type: 'DEBT_PAYMENT',
    });
    setReconcilingSuppId(null);
    setSPayAmount('');
    setSPayRef('');
    setBanner('Supplier debt payment reconciled.');
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-[18px] font-bold text-white">Customers &amp; Suppliers</h1>
        <p className="text-[12px] text-neutral-400">
          Customers, advance deposits, supplier directory &amp; supplier debt reconciliation
        </p>
      </div>

      {/* Side-by-side Customers | Suppliers | + New Supplier tabs */}
      <div className="grid grid-cols-3 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        <button
          type="button"
          disabled={!activePermissions.canManageCustomers}
          onClick={() => setSubTab('CUSTOMERS')}
          className={`min-h-[38px] px-2 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            subTab === 'CUSTOMERS' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Customers</span>
        </button>

        <button
          type="button"
          disabled={!activePermissions.canManageSuppliers}
          onClick={() => setSubTab('SUPPLIERS')}
          className={`min-h-[38px] px-2 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            subTab === 'SUPPLIERS' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Suppliers</span>
        </button>

        <button
          type="button"
          disabled={!activePermissions.canManageSuppliers}
          onClick={() => setSubTab('NEW_SUPPLIER')}
          className={`min-h-[38px] px-2 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
            subTab === 'NEW_SUPPLIER' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">New Supp</span>
        </button>
      </div>

      {banner && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] flex justify-between items-center">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {subTab === 'CUSTOMERS' && (
        <div className="space-y-2.5">
          <div className="flex justify-between items-center">
            <span className="text-[13px] font-bold text-neutral-300">
              Customer Directory ({customers.length} total)
            </span>
            <button
              type="button"
              onClick={() => setShowNewCust((v) => !v)}
              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Customer</span>
            </button>
          </div>

          {showNewCust && (
            <form
              onSubmit={handleAddCustomer}
              className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2.5 text-[13px]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Customer Name"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
                <input
                  type="tel"
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="Phone"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
                <input
                  type="number"
                  min="0"
                  value={cLimit}
                  onChange={(e) => setCLimit(e.target.value)}
                  placeholder="Credit Limit USD"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
              </div>
              <button
                type="submit"
                className="min-h-[38px] px-4 bg-emerald-600 text-white rounded-xl text-[12px] font-bold cursor-pointer"
              >
                Save Customer
              </button>
            </form>
          )}

          {/* Customer Search Panel (Do NOT list all customers on load) */}
          <SearchPanel
            title="Search Customers"
            filters={custDraftFilters}
            onChange={setCustDraftFilters}
            onSearch={() => {
              setCustAppliedFilters({ ...custDraftFilters });
              setCustPage(1);
            }}
            onClear={() => {
              setCustDraftFilters(EMPTY_SEARCH_FILTERS);
              setCustAppliedFilters(null);
              setCustPage(1);
            }}
            statusOptions={[
              { value: 'OWES', label: 'Owes Balance' },
              { value: 'HAS_DEPOSIT', label: 'Has Deposit' },
              { value: 'SETTLED', label: 'Settled ($0)' },
            ]}
            departmentOptions={departmentOptions}
            partyLabel="Customer"
            partyOptions={customers.map((c) => ({ value: c.id, label: c.name }))}
            searchPlaceholder="Search Customer Name / Code / Receipt / Ref..."
          />

          {custAppliedFilters !== null && (
            <div className="space-y-2">
              <PaginationBar
                totalResults={filteredCustomers.length}
                page={custPage}
                pageSize={PAGE_SIZE}
                onPageChange={setCustPage}
              />

              {pagedCustomers.length === 0 ? (
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                  No customers match your search filters.
                </div>
              ) : (
                pagedCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[14px] font-bold text-white">{c.name}</div>
                        <div className="text-neutral-400 font-mono">{c.phone || 'No phone'}</div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-amber-400 font-bold">
                          Owed: {formatUsd(c.balanceOwedUsd)}
                        </div>
                        <div className="text-emerald-400">
                          Deposit: {formatUsd(c.advanceDepositUsd)}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayingCustId(c.id);
                          setCPayType('DEBT_PAYMENT');
                        }}
                        className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                        <span>Pay Debt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPayingCustId(c.id);
                          setCPayType('DEPOSIT_TOPUP');
                        }}
                        className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Add Deposit</span>
                      </button>
                    </div>

                    {payingCustId === c.id && (
                      <form
                        onSubmit={handleCustomerPay}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 flex flex-wrap gap-2 items-center"
                      >
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={cPayAmount}
                          onChange={(e) => setCPayAmount(e.target.value)}
                          placeholder="Amount USD"
                          className="w-28 min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white font-mono"
                        />
                        <select
                          value={cPayMethod}
                          onChange={(e) => setCPayMethod(e.target.value)}
                          className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        >
                          <option value="Cash">Cash</option>
                          <option value="EcoCash">EcoCash</option>
                          <option value="Bank Transfer">Bank</option>
                        </select>
                        <button
                          type="submit"
                          className="min-h-[36px] px-3 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </form>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* SUPPLIERS & DEBT RECONCILIATION TAB */}
      {subTab === 'SUPPLIERS' && (
        <div className="space-y-2.5">
          <div className="flex justify-between items-center">
            <span className="text-[13px] font-bold text-neutral-300">
              Supplier Directory ({suppliers.length} total)
            </span>
            <button
              type="button"
              onClick={() => setSubTab('NEW_SUPPLIER')}
              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Supplier</span>
            </button>
          </div>

          {/* Supplier Search Panel (Do NOT list all suppliers on load) */}
          <SearchPanel
            title="Search Suppliers"
            filters={suppDraftFilters}
            onChange={setSuppDraftFilters}
            onSearch={() => {
              setSuppAppliedFilters({ ...suppDraftFilters });
              setSuppPage(1);
            }}
            onClear={() => {
              setSuppDraftFilters(EMPTY_SEARCH_FILTERS);
              setSuppAppliedFilters(null);
              setSuppPage(1);
            }}
            statusOptions={[
              { value: 'OWED', label: 'Balance Owed' },
              { value: 'SETTLED', label: 'Settled ($0)' },
            ]}
            departmentOptions={departmentOptions}
            partyLabel="Supplier"
            partyOptions={suppliers.map((s) => ({ value: s.id, label: s.name }))}
            searchPlaceholder="Search Supplier Name / GRV # / Invoice # / Ref..."
          />

          {suppAppliedFilters !== null && (
            <div className="space-y-2">
              <PaginationBar
                totalResults={filteredSuppliers.length}
                page={suppPage}
                pageSize={PAGE_SIZE}
                onPageChange={setSuppPage}
              />

              {pagedSuppliers.length === 0 ? (
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                  No suppliers match your search filters.
                </div>
              ) : (
                pagedSuppliers.map((row) => (
                  <div
                    key={row.supplier.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[14px] font-bold text-white">{row.supplier.name}</div>
                        <div className="text-neutral-400 font-mono">
                          {row.supplier.phone || 'No phone'}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-neutral-400 text-[11px]">Balance Owed</div>
                        <div
                          className={`text-[15px] font-extrabold ${
                            row.outstandingDebtUsd > 0 ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {formatUsd(row.outstandingDebtUsd)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-neutral-950 border border-neutral-800 rounded-lg p-2 text-[11px] font-mono">
                      <div>
                        <span className="text-neutral-500 block">GRV Billed</span>
                        <span className="text-white font-bold">
                          {formatUsd(row.totalGrnBilledUsd)}
                        </span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Paid GRV</span>
                        <span className="text-emerald-400 font-bold">
                          {formatUsd(row.totalPaidAtGrnUsd)}
                        </span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Debt Paid</span>
                        <span className="text-emerald-400 font-bold">
                          {formatUsd(row.totalDebtPaymentsUsd)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-neutral-500">
                        {row.grnCount} GRV deliveries ·{' '}
                        {products.filter((p) => p.supplierId === row.supplier.id).length} products
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setReconcilingSuppId(
                              reconcilingSuppId === row.supplier.id ? null : row.supplier.id
                            )
                          }
                          className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-bold cursor-pointer"
                        >
                          Reconcile / Pay Debt
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteSupp({
                              supplier: row.supplier,
                              linkedCount: products.filter(
                                (p) => p.supplierId === row.supplier.id
                              ).length,
                            })
                          }
                          className="p-1.5 bg-neutral-800 hover:bg-rose-950/80 text-neutral-400 hover:text-rose-400 rounded-lg cursor-pointer"
                          title="Delete Supplier"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {reconcilingSuppId === row.supplier.id && (
                      <form
                        onSubmit={handleSupplierDebtPay}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2"
                      >
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={sPayAmount}
                          onChange={(e) => setSPayAmount(e.target.value)}
                          placeholder="Amount USD"
                          className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white font-mono"
                        />
                        <select
                          value={sPayMethod}
                          onChange={(e) => setSPayMethod(e.target.value)}
                          className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        >
                          <option value="Cash">Cash</option>
                          <option value="Bank Transfer">Bank</option>
                          <option value="EcoCash">EcoCash</option>
                        </select>
                        <input
                          type="text"
                          value={sPayRef}
                          onChange={(e) => setSPayRef(e.target.value)}
                          placeholder="Reference / Ref #"
                          className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2 text-white"
                        />
                        <button
                          type="submit"
                          className="min-h-[36px] bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
                        >
                          Post Payment
                        </button>
                      </form>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* CREATE NEW SUPPLIER TAB */}
      {subTab === 'NEW_SUPPLIER' && (
        <form
          onSubmit={handleCreateSupplier}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
        >
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[14px] font-bold text-white">Create New Supplier</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Supplier Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="e.g. National Foods Wholesalers"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Phone
              </label>
              <input
                type="tel"
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="0772..."
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={sEmail}
                onChange={(e) => setSEmail(e.target.value)}
                placeholder="orders@supplier.co.zw"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Address (Optional)
              </label>
              <input
                type="text"
                value={sAddress}
                onChange={(e) => setSAddress(e.target.value)}
                placeholder="Workington, Harare"
                className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
              Notes
            </label>
            <input
              type="text"
              value={sNotes}
              onChange={(e) => setSNotes(e.target.value)}
              placeholder="Payment terms, account number..."
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Save New Supplier</span>
          </button>
        </form>
      )}

      {/* Supplier Delete Warning Modal */}
      {confirmDeleteSupp && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setConfirmDeleteSupp(null)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-rose-700/80 rounded-2xl p-4 space-y-3 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <h3 className="text-[15px] font-extrabold text-white">Delete Supplier?</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteSupp(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmDeleteSupp.linkedCount > 0 ? (
              <div className="bg-amber-950/50 border border-amber-700/70 rounded-xl p-3 text-[12px] text-amber-200 leading-relaxed">
                Warning: <strong>{confirmDeleteSupp.linkedCount}</strong> product(s) are currently
                linked to <strong>{confirmDeleteSupp.supplier.name}</strong>. Deleting this supplier
                will NOT delete those products — their Supplier will be set to{' '}
                <strong>&ldquo;No Supplier&rdquo;</strong>.
              </div>
            ) : (
              <p className="text-[12px] text-neutral-300 leading-relaxed">
                Are you sure you want to delete supplier{' '}
                <strong>{confirmDeleteSupp.supplier.name}</strong>?
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSupp(null)}
                className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const supp = confirmDeleteSupp.supplier;
                  const res = deleteSupplier(supp.id);
                  if (reconcilingSuppId === supp.id) setReconcilingSuppId(null);
                  setConfirmDeleteSupp(null);
                  if (res.unlinkedCount > 0) {
                    setBanner(
                      `Deleted supplier "${supp.name}". ${res.unlinkedCount} product(s) kept and set to "No Supplier".`
                    );
                  } else {
                    setBanner(`Deleted supplier "${supp.name}".`);
                  }
                }}
                className="flex-1 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold cursor-pointer"
              >
                Delete Supplier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
