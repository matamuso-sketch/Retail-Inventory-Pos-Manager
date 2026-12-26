import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Link2,
  MapPin,
  Package,
  Phone,
  Plus,
  Receipt,
  Star,
  Trash2,
  Truck,
  Unlink,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Customer, Supplier } from '../../types/retail';
import { formatUsd, normalizeUomDisplay } from '../../utils/packUtils';
import {
  getLinkedProductsForSupplier,
  getSupplierLinkForProduct,
  isProductLinkedToSupplier,
} from '../../utils/productSuppliers';
import { toLocalDateKey } from '../../utils/stockReport';
import { computeSupplierDebtSummaries } from '../../utils/supplierDebt';
import {
  EMPTY_SEARCH_FILTERS,
  PaginationBar,
  SearchFilterState,
  SearchPanel,
} from '../common/SearchPanel';
import { LinkProductToSupplierModal } from '../common/LinkProductToSupplierModal';
import { PickFromContactsButton } from '../common/PickFromContactsControl';
import { StatementModal } from './StatementModal';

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
    updateCustomer,
    recordCustomerPayment,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    recordSupplierPayment,
    linkProductToSupplier,
    unlinkProductFromSupplier,
    setProductSupplierLinks,
  } = useRetail();

  const [subTab, setSubTab] = useState<'CUSTOMERS' | 'SUPPLIERS' | 'NEW_SUPPLIER'>(
    activePermissions.canManageCustomers ? 'CUSTOMERS' : 'SUPPLIERS'
  );
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Add Customer
  const [showNewCust, setShowNewCust] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cLimit, setCLimit] = useState('100');

  // Customer Payment / Deposit inline state
  const [payingCustId, setPayingCustId] = useState<string | null>(null);
  const [cPayType, setCPayType] = useState<'DEBT_PAYMENT' | 'DEPOSIT_TOPUP'>('DEBT_PAYMENT');
  const [cPayAmount, setCPayAmount] = useState('');
  const [cPayMethod, setCPayMethod] = useState('Cash');

  // Customer Detail Modal & Inline Contact Edit
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [editingCustomerContact, setEditingCustomerContact] = useState(false);
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustAddress, setEditCustAddress] = useState('');
  const [editCustLimit, setEditCustLimit] = useState('');

  // Add Supplier
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sAddress, setSAddress] = useState('');
  const [sNotes, setSNotes] = useState('');

  // Supplier Debt Reconciliation & Detail Modal
  const [detailSupplierId, setDetailSupplierId] = useState<string | null>(null);
  const [editingSupplierContact, setEditingSupplierContact] = useState(false);
  const [editSuppPhone, setEditSuppPhone] = useState('');
  const [editSuppAddress, setEditSuppAddress] = useState('');
  const [reconcilingSuppId, setReconcilingSuppId] = useState<string | null>(null);
  const [sPayAmount, setSPayAmount] = useState('');
  const [sPayMethod, setSPayMethod] = useState('Cash');
  const [sPayRef, setSPayRef] = useState('');
  const [confirmDeleteSupp, setConfirmDeleteSupp] = useState<{
    supplier: Supplier;
    linkedCount: number;
  } | null>(null);
  const [linkProductModalOpen, setLinkProductModalOpen] = useState(false);

  // Customers Live Search state
  const [custDraftFilters, setCustDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [custPage, setCustPage] = useState(1);

  // Suppliers Live Search state
  const [suppDraftFilters, setSuppDraftFilters] = useState<SearchFilterState>(EMPTY_SEARCH_FILTERS);
  const [suppPage, setSuppPage] = useState(1);

  // Statement modal state
  const [statementTarget, setStatementTarget] = useState<{
    type: 'CUSTOMER' | 'SUPPLIER';
    id: string;
  } | null>(null);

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

  // Live filter Customers as user types or changes filters
  const filteredCustomers = useMemo(() => {
    const q = custDraftFilters.query.trim().toLowerCase();
    return customers.filter((c) => {
      const custDateKey = toLocalDateKey(c.createdAt);
      const custSales = sales.filter((s) => s.customerId === c.id);
      const custTxs = customerTransactions.filter((t) => t.customerId === c.id);

      if (custDraftFilters.dateFrom || custDraftFilters.dateTo) {
        const fromKey = custDraftFilters.dateFrom || '0000-01-01';
        const toKey = custDraftFilters.dateTo || '9999-12-31';
        const activityDates = [
          custDateKey,
          ...custSales.map((s) => toLocalDateKey(s.createdAt)),
          ...custTxs.map((t) => toLocalDateKey(t.createdAt)),
        ];
        if (!activityDates.some((d) => d >= fromKey && d <= toKey)) return false;
      }

      if (custDraftFilters.status !== 'ALL') {
        if (
          (custDraftFilters.status === 'OWES_ME' || custDraftFilters.status === 'OWES') &&
          c.balanceOwedUsd <= 0
        ) {
          return false;
        }
        if (
          (custDraftFilters.status === 'I_OWE_THEM' ||
            custDraftFilters.status === 'HAS_DEPOSIT') &&
          c.advanceDepositUsd <= 0
        ) {
          return false;
        }
        if (
          custDraftFilters.status === 'ACTIVE' &&
          c.balanceOwedUsd <= 0 &&
          c.advanceDepositUsd <= 0 &&
          custSales.length === 0 &&
          custTxs.length === 0
        ) {
          return false;
        }
        if (
          custDraftFilters.status === 'SETTLED' &&
          (c.balanceOwedUsd > 0 || c.advanceDepositUsd > 0)
        ) {
          return false;
        }
      }

      if (custDraftFilters.partyId !== 'ALL' && c.id !== custDraftFilters.partyId) {
        return false;
      }

      if (custDraftFilters.department !== 'ALL') {
        const boughtDept = custSales.some((s) =>
          s.items.some(
            (it) =>
              (productMap.get(it.productId)?.category || '').trim() ===
              custDraftFilters.department
          )
        );
        if (!boughtDept) return false;
      }

      if (q) {
        const haystack = [
          c.name,
          c.phone || '',
          c.address || '',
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
  }, [custDraftFilters, customers, sales, customerTransactions, productMap]);

  const pagedCustomers = useMemo(() => {
    const start = (custPage - 1) * PAGE_SIZE;
    return filteredCustomers.slice(start, start + PAGE_SIZE);
  }, [filteredCustomers, custPage]);

  // Live filter Suppliers as user types or changes filters
  const filteredSuppliers = useMemo(() => {
    const q = suppDraftFilters.query.trim().toLowerCase();
    return supplierSummaries.filter((row) => {
      const s = row.supplier;
      const suppGrns = grns.filter(
        (g) =>
          g.supplierId === s.id ||
          (!g.supplierId && g.supplierName.trim().toLowerCase() === s.name.trim().toLowerCase())
      );
      const suppTxs = supplierTransactions.filter((t) => t.supplierId === s.id);
      const suppProds = products.filter((p) => isProductLinkedToSupplier(p, s.id));

      if (suppDraftFilters.dateFrom || suppDraftFilters.dateTo) {
        const fromKey = suppDraftFilters.dateFrom || '0000-01-01';
        const toKey = suppDraftFilters.dateTo || '9999-12-31';
        const activityDates = [
          toLocalDateKey(s.createdAt),
          ...suppGrns.map((g) => toLocalDateKey(g.createdAt)),
          ...suppTxs.map((t) => toLocalDateKey(t.createdAt)),
        ];
        if (!activityDates.some((d) => d >= fromKey && d <= toKey)) return false;
      }

      if (suppDraftFilters.status !== 'ALL') {
        if (suppDraftFilters.status === 'OWES_ME' && row.outstandingDebtUsd >= 0) {
          return false;
        }
        if (
          (suppDraftFilters.status === 'I_OWE_THEM' || suppDraftFilters.status === 'OWED') &&
          row.outstandingDebtUsd <= 0
        ) {
          return false;
        }
        if (
          suppDraftFilters.status === 'ACTIVE' &&
          row.outstandingDebtUsd <= 0 &&
          row.grnCount === 0 &&
          suppTxs.length === 0 &&
          suppProds.length === 0
        ) {
          return false;
        }
        if (suppDraftFilters.status === 'SETTLED' && row.outstandingDebtUsd > 0) return false;
      }

      if (suppDraftFilters.partyId !== 'ALL' && s.id !== suppDraftFilters.partyId) {
        return false;
      }

      if (suppDraftFilters.department !== 'ALL') {
        const matchesDept =
          suppProds.some((p) => p.category.trim() === suppDraftFilters.department) ||
          suppGrns.some((g) =>
            g.items.some(
              (it) =>
                (productMap.get(it.productId)?.category || '').trim() ===
                suppDraftFilters.department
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
          ...suppGrns.map(
            (g) => `${g.grnNumber} ${g.invoiceNumber || ''} ${g.paymentReference || ''}`
          ),
          ...suppTxs.map((t) => t.reference || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [suppDraftFilters, supplierSummaries, grns, supplierTransactions, products, productMap]);

  const pagedSuppliers = useMemo(() => {
    const start = (suppPage - 1) * PAGE_SIZE;
    return filteredSuppliers.slice(start, start + PAGE_SIZE);
  }, [filteredSuppliers, suppPage]);

  const detailCustomer = useMemo(
    () => (detailCustomerId ? customers.find((c) => c.id === detailCustomerId) || null : null),
    [customers, detailCustomerId]
  );

  const detailCustomerSales = useMemo(() => {
    if (!detailCustomer) return [];
    return sales
      .filter((s) => s.customerId === detailCustomer.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sales, detailCustomer]);

  const detailCustomerTxs = useMemo(() => {
    if (!detailCustomer) return [];
    return customerTransactions
      .filter((t) => t.customerId === detailCustomer.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [customerTransactions, detailCustomer]);

  const detailSupplierRow = useMemo(
    () =>
      detailSupplierId
        ? supplierSummaries.find((r) => r.supplier.id === detailSupplierId) || null
        : null,
    [supplierSummaries, detailSupplierId]
  );

  const detailSupplierGrns = useMemo(() => {
    if (!detailSupplierRow) return [];
    const s = detailSupplierRow.supplier;
    return grns
      .filter(
        (g) =>
          g.supplierId === s.id ||
          (!g.supplierId && g.supplierName.trim().toLowerCase() === s.name.trim().toLowerCase())
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [grns, detailSupplierRow]);

  const detailSupplierTxs = useMemo(() => {
    if (!detailSupplierRow) return [];
    return supplierTransactions
      .filter((t) => t.supplierId === detailSupplierRow.supplier.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [supplierTransactions, detailSupplierRow]);

  const detailSupplierLinkedProducts = useMemo(() => {
    if (!detailSupplierRow) return [];
    return getLinkedProductsForSupplier(products, detailSupplierRow.supplier.id).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [products, detailSupplierRow]);

  const openCustomerDetail = (c: Customer, focusEdit = false) => {
    setDetailCustomerId(c.id);
    setEditCustPhone(c.phone || '');
    setEditCustAddress(c.address || '');
    setEditCustLimit(String(c.creditLimitUsd ?? 0));
    setEditingCustomerContact(focusEdit);
  };

  const openSupplierDetail = (row: (typeof supplierSummaries)[number], focusEdit = false) => {
    setDetailSupplierId(row.supplier.id);
    setEditSuppPhone(row.supplier.phone || '');
    setEditSuppAddress(row.supplier.address || '');
    setEditingSupplierContact(focusEdit);
  };

  const startSupplierPay = (suppId: string, suggestedAmount?: number) => {
    setReconcilingSuppId(suppId);
    setSPayAmount(
      suggestedAmount && suggestedAmount > 0 ? suggestedAmount.toFixed(2) : ''
    );
    setSPayRef('');
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    addCustomer({
      name: cName.trim(),
      phone: cPhone.trim(),
      address: cAddress.trim(),
      creditLimitUsd: Number(cLimit) || 0,
    });
    setCName('');
    setCPhone('');
    setCAddress('');
    setShowNewCust(false);
    setBanner({ ok: true, text: 'Customer added' });
  };

  const handleSaveCustomerContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailCustomer) return;
    updateCustomer(detailCustomer.id, {
      phone: editCustPhone.trim(),
      address: editCustAddress.trim(),
      creditLimitUsd: Math.max(0, Number(editCustLimit) || 0),
    });
    setEditingCustomerContact(false);
    setBanner({ ok: true, text: `Updated ${detailCustomer.name} details.` });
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
    setBanner({
      ok: true,
      text:
        cPayType === 'DEBT_PAYMENT' ? 'Customer debt payment recorded.' : 'Advance deposit added.',
    });
  };

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    try {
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
      setBanner({ ok: true, text: 'Supplier added' });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save supplier.',
      });
    }
  };

  const handleSaveSupplierContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailSupplierRow) return;
    updateSupplier(detailSupplierRow.supplier.id, {
      phone: editSuppPhone.trim(),
      address: editSuppAddress.trim(),
    });
    setEditingSupplierContact(false);
    setBanner({ ok: true, text: `Updated ${detailSupplierRow.supplier.name} contact details.` });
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
    setBanner({ ok: true, text: 'Supplier payment recorded.' });
  };

  return (
    <>
      <div className={`space-y-3 ${statementTarget ? 'print:hidden' : ''}`}>
        <div>
          <h1 className="text-[18px] font-bold text-white">Customers &amp; Suppliers</h1>
        <p className="text-[12px] text-neutral-400">
          Customers, advance deposits, supplier directory &amp; supplier debt reconciliation
        </p>
      </div>

      {/* Side-by-side Customers | Suppliers | + Supplier tabs without clipped text */}
      <div className="flex flex-wrap gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        <button
          type="button"
          disabled={!activePermissions.canManageCustomers}
          onClick={() => {
            setSubTab('CUSTOMERS');
            setBanner(null);
          }}
          className={`flex-1 min-w-[95px] min-h-[38px] px-2.5 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
            subTab === 'CUSTOMERS' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>Customers</span>
        </button>

        <button
          type="button"
          disabled={!activePermissions.canManageSuppliers}
          onClick={() => {
            setSubTab('SUPPLIERS');
            setBanner(null);
          }}
          className={`flex-1 min-w-[95px] min-h-[38px] px-2.5 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
            subTab === 'SUPPLIERS' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span>Suppliers</span>
        </button>

        <button
          type="button"
          disabled={!activePermissions.canManageSuppliers}
          onClick={() => {
            setSubTab('NEW_SUPPLIER');
            setBanner(null);
          }}
          className={`flex-1 min-w-[105px] min-h-[38px] px-2.5 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
            subTab === 'NEW_SUPPLIER' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>New Supplier</span>
        </button>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-3 py-2 text-[12px] flex justify-between items-center border ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {subTab === 'CUSTOMERS' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="text-[13px] font-bold text-neutral-300">
              Customer Directory ({customers.length} total)
            </span>
            <button
              type="button"
              onClick={() => setShowNewCust((v) => !v)}
              className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Customer Name *"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="tel"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                  />
                  <PickFromContactsButton
                    onPick={({ phone, name }) => {
                      setCPhone(phone);
                      if (!cName.trim() && name) setCName(name);
                    }}
                    onNameOnly={(name) => {
                      if (!cName.trim()) setCName(name);
                    }}
                  />
                </div>
                <input
                  type="text"
                  value={cAddress}
                  onChange={(e) => setCAddress(e.target.value)}
                  placeholder="Address (Optional)"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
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
                disabled={!cName.trim()}
                className="min-h-[38px] px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-[12px] font-bold cursor-pointer"
              >
                Save Customer
              </button>
            </form>
          )}

          {/* Customer Live Search Panel */}
          <SearchPanel
            title="Search Customers"
            filters={custDraftFilters}
            onChange={(next) => {
              setCustDraftFilters(next);
              setCustPage(1);
            }}
            onClear={() => {
              setCustDraftFilters(EMPTY_SEARCH_FILTERS);
              setCustPage(1);
            }}
            statusOptions={[
              { value: 'OWES_ME', label: 'Owes Me' },
              { value: 'I_OWE_THEM', label: 'I Owe Them' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'SETTLED', label: 'Settled ($0)' },
            ]}
            departmentOptions={departmentOptions}
            partyLabel="Customer"
            partyOptions={customers.map((c) => ({ value: c.id, label: c.name }))}
            searchPlaceholder="Search customer, phone, ref..."
          />

          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'ALL', label: 'All' },
              { value: 'OWES_ME', label: 'Owes Me' },
              { value: 'I_OWE_THEM', label: 'I Owe Them' },
              { value: 'ACTIVE', label: 'Active' },
            ].map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setCustDraftFilters((prev) => ({ ...prev, status: chip.value }));
                  setCustPage(1);
                }}
                className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold cursor-pointer shrink-0 ${
                  custDraftFilters.status === chip.value
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <PaginationBar
              totalResults={filteredCustomers.length}
              page={custPage}
              pageSize={PAGE_SIZE}
              onPageChange={setCustPage}
            />

            {pagedCustomers.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                {customers.length === 0
                  ? 'No customers added yet.'
                  : 'No customers match your search.'}
              </div>
            ) : (
              pagedCustomers.map((c) => (
                <div
                  key={c.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => openCustomerDetail(c)}
                        className="text-left text-[14px] font-bold text-white hover:text-emerald-400 cursor-pointer"
                      >
                        {c.name}
                      </button>

                      <div>
                        {c.phone?.trim() ? (
                          <div className="text-neutral-300 font-mono text-[11px] flex items-center gap-1">
                            <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>{c.phone}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCustomerDetail(c, true)}
                            className="text-[11px] text-amber-300/90 hover:text-amber-200 underline cursor-pointer text-left"
                          >
                            No phone added - Tap to add
                          </button>
                        )}
                      </div>

                      <div>
                        {c.address?.trim() ? (
                          <div className="text-neutral-400 text-[11px] flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-neutral-500 shrink-0" />
                            <span>{c.address}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCustomerDetail(c, true)}
                            className="text-[11px] text-neutral-400 hover:text-neutral-200 underline cursor-pointer text-left"
                          >
                            No address added - Tap to add
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-right font-mono shrink-0">
                      <div
                        className={`font-bold ${
                          c.balanceOwedUsd > 0 ? 'text-amber-400' : 'text-neutral-300'
                        }`}
                      >
                        Owed: {formatUsd(c.balanceOwedUsd)}
                      </div>
                      <div className="text-emerald-400">
                        Deposit: {formatUsd(c.advanceDepositUsd)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openCustomerDetail(c)}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-sky-400" />
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatementTarget({ type: 'CUSTOMER', id: c.id })}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View Statement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayingCustId(payingCustId === c.id && cPayType === 'DEBT_PAYMENT' ? null : c.id);
                        setCPayType('DEBT_PAYMENT');
                      }}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                      <span>Pay Debt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayingCustId(payingCustId === c.id && cPayType === 'DEPOSIT_TOPUP' ? null : c.id);
                        setCPayType('DEPOSIT_TOPUP');
                      }}
                      className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                        className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                      >
                        Save
                      </button>
                    </form>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUPPLIERS & DEBT RECONCILIATION TAB */}
      {subTab === 'SUPPLIERS' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="text-[13px] font-bold text-neutral-300">
              Supplier Directory ({suppliers.length} total)
            </span>
            <button
              type="button"
              onClick={() => setSubTab('NEW_SUPPLIER')}
              className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Supplier</span>
            </button>
          </div>

          {/* Supplier Live Search Panel */}
          <SearchPanel
            title="Search Suppliers"
            filters={suppDraftFilters}
            onChange={(next) => {
              setSuppDraftFilters(next);
              setSuppPage(1);
            }}
            onClear={() => {
              setSuppDraftFilters(EMPTY_SEARCH_FILTERS);
              setSuppPage(1);
            }}
            statusOptions={[
              { value: 'OWES_ME', label: 'Owes Me' },
              { value: 'I_OWE_THEM', label: 'I Owe Them' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'SETTLED', label: 'Settled ($0)' },
            ]}
            departmentOptions={departmentOptions}
            partyLabel="Supplier"
            partyOptions={suppliers.map((s) => ({ value: s.id, label: s.name }))}
            searchPlaceholder="Search supplier, phone, GRV..."
          />

          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'ALL', label: 'All' },
              { value: 'OWES_ME', label: 'Owes Me' },
              { value: 'I_OWE_THEM', label: 'I Owe Them' },
              { value: 'ACTIVE', label: 'Active' },
            ].map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setSuppDraftFilters((prev) => ({ ...prev, status: chip.value }));
                  setSuppPage(1);
                }}
                className={`px-3 min-h-[34px] rounded-xl border text-[12px] font-bold cursor-pointer shrink-0 ${
                  suppDraftFilters.status === chip.value
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <PaginationBar
              totalResults={filteredSuppliers.length}
              page={suppPage}
              pageSize={PAGE_SIZE}
              onPageChange={setSuppPage}
            />

            {pagedSuppliers.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
                {suppliers.length === 0
                  ? 'No suppliers added yet.'
                  : 'No suppliers match your search.'}
              </div>
            ) : (
              pagedSuppliers.map((row) => {
                const suggestedQuickPay =
                  row.outstandingDebtUsd > 0 ? Math.min(20, row.outstandingDebtUsd) : 20;
                return (
                  <div
                    key={row.supplier.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => openSupplierDetail(row)}
                          className="text-left text-[14px] font-bold text-white hover:text-emerald-400 cursor-pointer"
                        >
                          {row.supplier.name}
                        </button>
                        <div>
                          {row.supplier.phone?.trim() ? (
                            <div className="text-neutral-300 font-mono text-[11px] flex items-center gap-1">
                              <Phone className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span>{row.supplier.phone}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSupplierDetail(row, true)}
                              className="text-[11px] text-amber-300/90 hover:text-amber-200 underline cursor-pointer text-left"
                            >
                              No phone added - Tap to add
                            </button>
                          )}
                        </div>
                        <div>
                          {row.supplier.address?.trim() ? (
                            <div className="text-neutral-400 text-[11px] flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-neutral-500 shrink-0" />
                              <span>{row.supplier.address}</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSupplierDetail(row, true)}
                              className="text-[11px] text-neutral-400 hover:text-neutral-200 underline cursor-pointer text-left"
                            >
                              No address added - Tap to add
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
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

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-neutral-400 text-[11px]">
                        {row.grnCount} GRV deliveries ·{' '}
                        {products.filter((p) => isProductLinkedToSupplier(p, row.supplier.id)).length} products
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSupplierDetail(row)}
                          className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-lg font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-400" />
                          <span>Details &amp; GRVs</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setStatementTarget({ type: 'SUPPLIER', id: row.supplier.id })
                          }
                          className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View Statement</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reconcilingSuppId === row.supplier.id
                              ? setReconcilingSuppId(null)
                              : startSupplierPay(row.supplier.id, suggestedQuickPay)
                          }
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer whitespace-nowrap"
                        >
                          Pay {formatUsd(row.outstandingDebtUsd > 0 ? Math.min(20, row.outstandingDebtUsd) : 20)}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteSupp({
                              supplier: row.supplier,
                              linkedCount: products.filter((p) =>
                                isProductLinkedToSupplier(p, row.supplier.id)
                              ).length,
                            })
                          }
                          className="p-2 bg-neutral-800 hover:bg-rose-950/80 text-neutral-400 hover:text-rose-400 rounded-lg cursor-pointer shrink-0"
                          title="Delete Supplier"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {reconcilingSuppId === row.supplier.id && (
                      <form
                        onSubmit={handleSupplierDebtPay}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                          <span className="text-neutral-300 font-semibold">
                            Partial / Full Supplier Payment
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {[10, 20, 50].map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setSPayAmount(String(amt))}
                                className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-mono cursor-pointer"
                              >
                                ${amt}
                              </button>
                            ))}
                            {row.outstandingDebtUsd > 0 && (
                              <button
                                type="button"
                                onClick={() => setSPayAmount(row.outstandingDebtUsd.toFixed(2))}
                                className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 font-mono cursor-pointer"
                              >
                                Full ({formatUsd(row.outstandingDebtUsd)})
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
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
                            className="min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                          >
                            Post Payment
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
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
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="tel"
                  value={sPhone}
                  onChange={(e) => setSPhone(e.target.value)}
                  placeholder="0772..."
                  className="flex-1 min-w-[130px] min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
                <PickFromContactsButton
                  onPick={({ phone, name }) => {
                    setSPhone(phone);
                    if (!sName.trim() && name) setSName(name);
                  }}
                  onNameOnly={(name) => {
                    if (!sName.trim()) setSName(name);
                  }}
                />
              </div>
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
            disabled={!sName.trim()}
            className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Save New Supplier</span>
          </button>
        </form>
      )}

      {/* Customer Detail Modal (Debt, Contact Edit, Sales History, Payment History) */}
      {detailCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setDetailCustomerId(null)}
        >
          <div
            className="w-full max-w-xl bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[12px] max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-800 pb-2.5">
              <div>
                <h3 className="text-[16px] font-extrabold text-white">{detailCustomer.name}</h3>
                <div className="text-neutral-400 text-[11px]">
                  Credit Limit: <span className="font-mono text-white">{formatUsd(detailCustomer.creditLimitUsd)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const custId = detailCustomer.id;
                    setDetailCustomerId(null);
                    setStatementTarget({ type: 'CUSTOMER', id: custId });
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>View Statement</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailCustomerId(null)}
                  className="p-1.5 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Balances */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 font-mono">
                <span className="text-[11px] font-sans text-neutral-400 block">Debt Owed</span>
                <span
                  className={`text-[16px] font-extrabold ${
                    detailCustomer.balanceOwedUsd > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatUsd(detailCustomer.balanceOwedUsd)}
                </span>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 font-mono">
                <span className="text-[11px] font-sans text-neutral-400 block">Advance Deposit</span>
                <span className="text-[16px] font-extrabold text-emerald-400">
                  {formatUsd(detailCustomer.advanceDepositUsd)}
                </span>
              </div>
            </div>

            {/* Contact Info / Inline Editor */}
            {!editingCustomerContact ? (
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div>
                    {detailCustomer.phone?.trim() ? (
                      <span className="font-mono text-neutral-200 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        {detailCustomer.phone}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCustomerContact(true)}
                        className="text-amber-300 underline cursor-pointer"
                      >
                        No phone added - Tap to add
                      </button>
                    )}
                  </div>
                  <div>
                    {detailCustomer.address?.trim() ? (
                      <span className="text-neutral-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                        {detailCustomer.address}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCustomerContact(true)}
                        className="text-neutral-400 underline cursor-pointer"
                      >
                        No address added - Tap to add
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCustomerContact(true)}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Edit Info
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSaveCustomerContact}
                className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] text-neutral-400 block mb-0.5">Phone</label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="tel"
                        value={editCustPhone}
                        onChange={(e) => setEditCustPhone(e.target.value)}
                        placeholder="0772..."
                        className="flex-1 min-w-[130px] min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white font-mono"
                      />
                      <PickFromContactsButton
                        compact
                        onPick={({ phone }) => setEditCustPhone(phone)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-0.5">Address</label>
                    <input
                      type="text"
                      value={editCustAddress}
                      onChange={(e) => setEditCustAddress(e.target.value)}
                      placeholder="Address"
                      className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-0.5">Credit Limit $</label>
                    <input
                      type="number"
                      min="0"
                      value={editCustLimit}
                      onChange={(e) => setEditCustLimit(e.target.value)}
                      className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white font-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCustomerContact(false)}
                    className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Save Info
                  </button>
                </div>
              </form>
            )}

            {/* Sales History */}
            <div className="space-y-1.5">
              <div className="font-bold text-neutral-200 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sales History ({detailCustomerSales.length})</span>
              </div>
              {detailCustomerSales.length === 0 ? (
                <p className="text-neutral-500 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                  No sales recorded for this customer yet.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {detailCustomerSales.map((s) => (
                    <div
                      key={s.id}
                      className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-white">
                          {s.receiptNumber} ·{' '}
                          {s.tenders.map((t) => t.method).join(' + ') ||
                            (s.creditChargedUsd > 0 ? 'Credit' : 'Cash')}
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {new Date(s.createdAt).toLocaleString()} · {s.items.length} items
                        </div>
                        {s.note?.trim() && (
                          <div className="text-[11px] text-amber-300/90 mt-0.5 truncate">
                            Note: {s.note.trim()}
                          </div>
                        )}
                      </div>
                      <span className="font-mono font-bold text-emerald-400 shrink-0">
                        {formatUsd(s.totalUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment History */}
            <div className="space-y-1.5">
              <div className="font-bold text-neutral-200 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                <span>Payment History ({detailCustomerTxs.length})</span>
              </div>
              {detailCustomerTxs.length === 0 ? (
                <p className="text-neutral-500 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                  No payments or deposits recorded yet.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {detailCustomerTxs.map((tx) => (
                    <div
                      key={tx.id}
                      className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">
                          {tx.type === 'CREDIT_SALE'
                            ? 'Credit Sale Charge'
                            : tx.type === 'DEBT_PAYMENT'
                            ? 'Debt Payment'
                            : tx.type === 'DEPOSIT_TOPUP'
                            ? 'Deposit Top-Up'
                            : 'Deposit Applied'}{' '}
                          ({tx.method})
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {new Date(tx.createdAt).toLocaleString()}
                          {tx.reference ? ` · Ref: ${tx.reference}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          tx.type === 'CREDIT_SALE' ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatUsd(tx.amountUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Supplier Detail Modal (Phone, [Pay $XX], GRV History, Payment History) */}
      {detailSupplierRow && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setDetailSupplierId(null)}
        >
          <div
            className="w-full max-w-xl bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[12px] max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-neutral-800 pb-2.5">
              <div>
                <h3 className="text-[16px] font-extrabold text-white">
                  {detailSupplierRow.supplier.name}
                </h3>
                <div className="text-neutral-400 text-[11px]">
                  Balance Owed:{' '}
                  <span
                    className={`font-mono font-bold ${
                      detailSupplierRow.outstandingDebtUsd > 0
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {formatUsd(detailSupplierRow.outstandingDebtUsd)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const suppId = detailSupplierRow.supplier.id;
                    setDetailSupplierId(null);
                    setStatementTarget({ type: 'SUPPLIER', id: suppId });
                  }}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>View Statement</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const quickAmt =
                      detailSupplierRow.outstandingDebtUsd > 0
                        ? Math.min(20, detailSupplierRow.outstandingDebtUsd)
                        : 20;
                    startSupplierPay(detailSupplierRow.supplier.id, quickAmt);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer whitespace-nowrap"
                >
                  Pay{' '}
                  {formatUsd(
                    detailSupplierRow.outstandingDebtUsd > 0
                      ? Math.min(20, detailSupplierRow.outstandingDebtUsd)
                      : 20
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSupplierId(null)}
                  className="p-1.5 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Inline Partial Payment Box right inside Supplier Detail */}
            {reconcilingSuppId === detailSupplierRow.supplier.id && (
              <form
                onSubmit={handleSupplierDebtPay}
                className="bg-neutral-950 border border-emerald-700/70 rounded-xl p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-300">Enter Payment Amount (Partial / Full)</span>
                  <div className="flex flex-wrap gap-1">
                    {[10, 20, 50].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSPayAmount(String(amt))}
                        className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-mono cursor-pointer"
                      >
                        ${amt}
                      </button>
                    ))}
                    {detailSupplierRow.outstandingDebtUsd > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSPayAmount(detailSupplierRow.outstandingDebtUsd.toFixed(2))
                        }
                        className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 font-mono cursor-pointer"
                      >
                        Full ({formatUsd(detailSupplierRow.outstandingDebtUsd)})
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={sPayAmount}
                    onChange={(e) => setSPayAmount(e.target.value)}
                    placeholder="Amount USD"
                    className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white font-mono"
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
                    placeholder="Ref # (optional)"
                    className="min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Post Payment
                  </button>
                </div>
              </form>
            )}

            {/* Supplier Phone & Address */}
            {!editingSupplierContact ? (
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div>
                    {detailSupplierRow.supplier.phone?.trim() ? (
                      <span className="font-mono text-neutral-200 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        {detailSupplierRow.supplier.phone}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingSupplierContact(true)}
                        className="text-amber-300 underline cursor-pointer"
                      >
                        No phone added - Tap to add
                      </button>
                    )}
                  </div>
                  <div>
                    {detailSupplierRow.supplier.address?.trim() ? (
                      <span className="text-neutral-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                        {detailSupplierRow.supplier.address}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingSupplierContact(true)}
                        className="text-neutral-400 underline cursor-pointer"
                      >
                        No address added - Tap to add
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingSupplierContact(true)}
                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Edit Info
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSaveSupplierContact}
                className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-0.5">Phone</label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="tel"
                        value={editSuppPhone}
                        onChange={(e) => setEditSuppPhone(e.target.value)}
                        placeholder="0772..."
                        className="flex-1 min-w-[130px] min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white font-mono"
                      />
                      <PickFromContactsButton
                        compact
                        onPick={({ phone }) => setEditSuppPhone(phone)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-0.5">Address</label>
                    <input
                      type="text"
                      value={editSuppAddress}
                      onChange={(e) => setEditSuppAddress(e.target.value)}
                      placeholder="Address"
                      className="w-full min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSupplierContact(false)}
                    className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Save Info
                  </button>
                </div>
              </form>
            )}

            {/* Linked Products (Multi-Supplier Ring-Fence) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-neutral-200 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-sky-400" />
                  <span>Linked Products ({detailSupplierLinkedProducts.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkProductModalOpen(true)}
                  className="min-h-[32px] px-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Link Product</span>
                </button>
              </div>
              {detailSupplierLinkedProducts.length === 0 ? (
                <p className="text-neutral-500 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                  No products linked to this supplier yet. Tap &ldquo;Link Product&rdquo; to add.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {detailSupplierLinkedProducts.map((p) => {
                    const link = getSupplierLinkForProduct(p, detailSupplierRow.supplier.id);
                    return (
                      <div
                        key={p.id}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold text-white truncate">{p.name}</span>
                            {link?.isPrimary && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-emerald-300 bg-emerald-950/70 border border-emerald-700/70 px-1 py-0.5 rounded shrink-0">
                                <Star className="w-2.5 h-2.5 fill-emerald-300" />
                                <span>Primary</span>
                              </span>
                            )}
                          </div>
                          <div className="text-neutral-400 font-mono truncate">
                            {p.barcode || p.sku || 'No code'} · Stock: {p.stockUnits}{' '}
                            {normalizeUomDisplay(p.baseUnit)}
                            {link?.costPrice !== undefined
                              ? ` · Supplier cost: ${formatUsd(link.costPrice)}`
                              : ''}
                            {link?.supplierProductCode ? ` · Code: ${link.supplierProductCode}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            unlinkProductFromSupplier(p.id, detailSupplierRow.supplier.id);
                            setBanner({
                              ok: true,
                              text: `Unlinked "${p.name}" from ${detailSupplierRow.supplier.name}.`,
                            });
                          }}
                          className="min-h-[30px] px-2 bg-neutral-900 hover:bg-rose-950/70 border border-neutral-700 hover:border-rose-700 text-neutral-300 hover:text-rose-300 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Unlink className="w-3 h-3" />
                          <span>Unlink</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* GRV History */}
            <div className="space-y-1.5">
              <div className="font-bold text-neutral-200 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-emerald-400" />
                <span>GRV History ({detailSupplierGrns.length})</span>
              </div>
              {detailSupplierGrns.length === 0 ? (
                <p className="text-neutral-500 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                  No GRV deliveries recorded for this supplier yet.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {detailSupplierGrns.map((g) => (
                    <div
                      key={g.id}
                      className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-white">
                          {g.grnNumber} · {g.paymentType}
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {g.invoiceNumber ? `Inv: ${g.invoiceNumber} · ` : ''}
                          {new Date(g.createdAt).toLocaleDateString()} · {g.items.length} products
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="font-bold text-white">{formatUsd(g.totalCostUsd)}</div>
                        {g.creditBalanceUsd > 0 && (
                          <div className="text-[11px] text-amber-400">
                            Owed: {formatUsd(g.creditBalanceUsd)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Supplier Payment History */}
            <div className="space-y-1.5">
              <div className="font-bold text-neutral-200 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                <span>Payment History ({detailSupplierTxs.length})</span>
              </div>
              {detailSupplierTxs.length === 0 ? (
                <p className="text-neutral-500 text-[11px] bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                  No supplier payments or credit notes recorded yet.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {detailSupplierTxs.map((tx) => (
                    <div
                      key={tx.id}
                      className="bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">
                          {tx.type === 'GRV_CREDIT' ? 'GRV Credit Balance' : 'Debt Payment'} (
                          {tx.method})
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {new Date(tx.createdAt).toLocaleString()}
                          {tx.reference ? ` · Ref: ${tx.reference}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          tx.type === 'GRV_CREDIT' ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatUsd(tx.amountUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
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
                  if (detailSupplierId === supp.id) setDetailSupplierId(null);
                  setConfirmDeleteSupp(null);
                  if (res.unlinkedCount > 0) {
                    setBanner({
                      ok: true,
                      text: `Deleted supplier "${supp.name}". ${res.unlinkedCount} product(s) kept and set to "No Supplier".`,
                    });
                  } else {
                    setBanner({ ok: true, text: `Deleted supplier "${supp.name}".` });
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

      <StatementModal
        isOpen={Boolean(statementTarget)}
        entityType={statementTarget?.type || 'CUSTOMER'}
        initialEntityId={statementTarget?.id || ''}
        onClose={() => setStatementTarget(null)}
      />

      <LinkProductToSupplierModal
        isOpen={linkProductModalOpen && Boolean(detailSupplierRow)}
        supplier={detailSupplierRow?.supplier || null}
        products={products}
        suppliers={suppliers}
        onLinkProduct={linkProductToSupplier}
        onUpdateProductLinks={setProductSupplierLinks}
        onClose={() => setLinkProductModalOpen(false)}
      />
    </>
  );
};
