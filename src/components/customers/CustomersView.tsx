import React, { useState, useMemo } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Customer, CustomerDeposit } from '../../types';
import { ReceiveAdvanceDepositModal } from './ReceiveAdvanceDepositModal';
import {
  Users,
  DollarSign,
  Plus,
  Search,
  Wallet,
  Phone,
  Mail,
  MapPin,
  FileText,
  Printer,
  History,
  CheckCircle2,
  ArrowUpRight,
  Receipt,
  X,
  CreditCard,
  Edit2,
  Trash2,
  Building,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface CustomersViewProps {
  onOpenReceiveDeposit?: (customerId?: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = () => {
  const {
    customers,
    customerDeposits,
    transactions,
    addCustomer,
    updateCustomer,
    deleteCustomer,
  } = useRetail();

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'ALL' | 'WITH_BALANCE' | 'ZERO'>('ALL');
  const [activeSubTab, setActiveSubTab] = useState<'CUSTOMERS' | 'DEPOSIT_VOUCHERS'>('CUSTOMERS');

  // Modals state
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [selectedCustomerIdForDeposit, setSelectedCustomerIdForDeposit] = useState<string | undefined>(undefined);

  // New / Edit Customer Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCreditLimit, setFormCreditLimit] = useState('500');
  const [formNotes, setFormNotes] = useState('');

  // Customer Ledger Modal
  const [viewingLedgerCustomer, setViewingLedgerCustomer] = useState<Customer | null>(null);

  // Historical Voucher Print Modal
  const [printedVoucher, setPrintedVoucher] = useState<CustomerDeposit | null>(null);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    return customers.filter((cust) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        cust.name.toLowerCase().includes(q) ||
        cust.phone.toLowerCase().includes(q) ||
        (cust.email && cust.email.toLowerCase().includes(q)) ||
        (cust.notes && cust.notes.toLowerCase().includes(q));

      const matchFilter =
        balanceFilter === 'ALL' ||
        (balanceFilter === 'WITH_BALANCE' && cust.advanceBalance > 0) ||
        (balanceFilter === 'ZERO' && cust.advanceBalance <= 0);

      return matchSearch && matchFilter;
    });
  }, [customers, searchQuery, balanceFilter]);

  // Calculations
  const totalAdvanceCashHeld = useMemo(() => {
    return customers.reduce((sum, c) => sum + (c.advanceBalance > 0 ? c.advanceBalance : 0), 0);
  }, [customers]);

  const totalAdvanceDepositsSum = useMemo(() => {
    return customerDeposits.reduce((sum, d) => sum + d.amount, 0);
  }, [customerDeposits]);

  const openNewCustomerModal = () => {
    setEditingCustomer(null);
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormAddress('');
    setFormCreditLimit('500');
    setFormNotes('');
    setIsCustomerModalOpen(true);
  };

  const openEditCustomerModal = (c: Customer) => {
    setEditingCustomer(c);
    setFormName(c.name);
    setFormPhone(c.phone);
    setFormEmail(c.email || '');
    setFormAddress(c.address || '');
    setFormCreditLimit(String(c.creditLimit));
    setFormNotes(c.notes || '');
    setIsCustomerModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    if (editingCustomer) {
      updateCustomer(editingCustomer.id, {
        name: formName.trim(),
        phone: formPhone.trim(),
        email: formEmail.trim() || undefined,
        address: formAddress.trim() || undefined,
        creditLimit: parseFloat(formCreditLimit) || 0,
        notes: formNotes.trim() || undefined,
      });
    } else {
      addCustomer({
        name: formName.trim(),
        phone: formPhone.trim() || '+1 (555) 000-0000',
        email: formEmail.trim() || undefined,
        address: formAddress.trim() || undefined,
        creditLimit: parseFloat(formCreditLimit) || 0,
        notes: formNotes.trim() || undefined,
      });
    }

    playSuccessChime();
    setIsCustomerModalOpen(false);
  };

  const handleOpenReceiveAdvance = (customerId?: string) => {
    setSelectedCustomerIdForDeposit(customerId);
    setIsDepositModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Bar */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-400" />
            <span>Credit Customers &amp; Advance Cash Deposits</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Receive and hold cash in advance for loyal credit customers. Customers can redeem balances at POS.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleOpenReceiveAdvance()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <DollarSign className="w-4 h-4" />
            <span>Receive Advance Cash</span>
          </button>

          <button
            onClick={openNewCustomerModal}
            className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>New Customer</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
            Total Advance Cash Held
          </span>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-emerald-400 font-mono">
              ${totalAdvanceCashHeld.toFixed(2)}
            </span>
          </div>
          <p className="text-[10px] text-neutral-500">
            Pre-paid customer deposits available for store purchases
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
            Advance Deposits Inflow
          </span>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-sky-400 font-mono">
              +${totalAdvanceDepositsSum.toFixed(2)}
            </span>
          </div>
          <p className="text-[10px] text-neutral-500">
            Lifetime cash collected across {customerDeposits.length} deposit vouchers
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
            Credit Customer Accounts
          </span>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-white font-mono">
              {customers.length}
            </span>
            <span className="text-xs text-neutral-400">accounts</span>
          </div>
          <p className="text-[10px] text-neutral-500">
            {customers.filter((c) => c.advanceBalance > 0).length} holding positive advance credit
          </p>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm space-y-1.5">
          <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
            Average Advance Balance
          </span>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-neutral-200 font-mono">
              ${customers.length > 0 ? (totalAdvanceCashHeld / customers.length).toFixed(2) : '0.00'}
            </span>
          </div>
          <p className="text-[10px] text-neutral-500">
            Per active customer account
          </p>
        </div>
      </div>

      {/* Sub Tabs: Customer Accounts vs Advance Deposit Vouchers */}
      <div className="flex items-center space-x-2 border-b border-neutral-800 pb-2">
        <button
          onClick={() => setActiveSubTab('CUSTOMERS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            activeSubTab === 'CUSTOMERS'
              ? 'bg-neutral-800 text-white shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-850'
          }`}
        >
          <Users className="w-4 h-4 text-emerald-400" />
          <span>Customer Accounts ({customers.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('DEPOSIT_VOUCHERS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 ${
            activeSubTab === 'DEPOSIT_VOUCHERS'
              ? 'bg-neutral-800 text-white shadow-xs'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-850'
          }`}
        >
          <Receipt className="w-4 h-4 text-sky-400" />
          <span>Advance Deposit Vouchers ({customerDeposits.length})</span>
        </button>
      </div>

      {/* VIEW 1: CUSTOMER ACCOUNTS TABLE */}
      {activeSubTab === 'CUSTOMERS' && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers by name, phone, notes..."
                className="w-full bg-neutral-850 border border-neutral-700/80 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-neutral-500 focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center space-x-1.5 w-full sm:w-auto text-xs">
              <button
                onClick={() => setBalanceFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                  balanceFilter === 'ALL'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-850 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                All Accounts ({customers.length})
              </button>
              <button
                onClick={() => setBalanceFilter('WITH_BALANCE')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                  balanceFilter === 'WITH_BALANCE'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-850 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Has Advance Cash ({customers.filter((c) => c.advanceBalance > 0).length})
              </button>
              <button
                onClick={() => setBalanceFilter('ZERO')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                  balanceFilter === 'ZERO'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-850 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Zero Balance ({customers.filter((c) => c.advanceBalance <= 0).length})
              </button>
            </div>
          </div>

          {/* Customers Table */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-neutral-300">
                <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
                  <tr>
                    <th className="px-4 py-3">Customer / Organization</th>
                    <th className="px-4 py-3">Contact Details</th>
                    <th className="px-4 py-3">Advance Balance</th>
                    <th className="px-4 py-3">Credit Limit</th>
                    <th className="px-4 py-3">Notes &amp; Details</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-neutral-500 font-sans">
                        No customer accounts match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((cust) => {
                      const hasAdvance = cust.advanceBalance > 0;
                      return (
                        <tr key={cust.id} className="hover:bg-neutral-850/60 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-bold text-white text-xs">{cust.name}</div>
                            {cust.address && (
                              <div className="text-[10px] text-neutral-400 flex items-center space-x-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-neutral-500" />
                                <span>{cust.address}</span>
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-mono text-neutral-300 flex items-center space-x-1">
                              <Phone className="w-3 h-3 text-neutral-500" />
                              <span>{cust.phone}</span>
                            </div>
                            {cust.email && (
                              <div className="text-[10px] text-neutral-400 flex items-center space-x-1 mt-0.5">
                                <Mail className="w-3 h-3 text-neutral-500" />
                                <span>{cust.email}</span>
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 font-mono">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-black ${
                                hasAdvance
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/80'
                                  : 'bg-neutral-800 text-neutral-400 border border-neutral-700'
                              }`}
                            >
                              ${cust.advanceBalance.toFixed(2)}
                            </span>
                          </td>

                          <td className="px-4 py-3 font-mono text-neutral-400">
                            ${cust.creditLimit.toFixed(2)}
                          </td>

                          <td className="px-4 py-3 max-w-[200px]">
                            <p className="text-[11px] text-neutral-400 line-clamp-2">
                              {cust.notes || '—'}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {/* Receive Cash Button */}
                              <button
                                onClick={() => handleOpenReceiveAdvance(cust.id)}
                                className="px-2.5 py-1.5 bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center space-x-1 shadow-xs"
                                title="Receive advance cash into this customer account"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>Receive Advance</span>
                              </button>

                              {/* Ledger Button */}
                              <button
                                onClick={() => setViewingLedgerCustomer(cust)}
                                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                                title="View transaction & deposit history"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>

                              {/* Edit Customer */}
                              <button
                                onClick={() => openEditCustomerModal(cust)}
                                className="p-1.5 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                                title="Edit customer details"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete Customer */}
                              <button
                                onClick={() => {
                                  if (confirm(`Delete account for ${cust.name}?`)) {
                                    deleteCustomer(cust.id);
                                  }
                                }}
                                className="p-1.5 text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                                title="Delete customer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: ADVANCE DEPOSIT VOUCHERS LEDGER */}
      {activeSubTab === 'DEPOSIT_VOUCHERS' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Customer Advance Cash Receipts &amp; Vouchers ({customerDeposits.length} Records)
            </h3>
            <button
              onClick={() => handleOpenReceiveAdvance()}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record New Advance</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-neutral-300">
              <thead className="bg-neutral-950 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
                <tr>
                  <th className="px-4 py-3">Voucher #</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Payment Method</th>
                  <th className="px-4 py-3">Cash Inflow ($)</th>
                  <th className="px-4 py-3">Balance Progression</th>
                  <th className="px-4 py-3">Cashier / Staff</th>
                  <th className="px-4 py-3 text-right">Voucher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80 font-mono">
                {customerDeposits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-neutral-500 font-sans">
                      No advance cash deposits recorded yet.
                    </td>
                  </tr>
                ) : (
                  customerDeposits.map((dep) => (
                    <tr key={dep.id} className="hover:bg-neutral-850/60 transition-colors">
                      <td className="px-4 py-3 font-bold text-emerald-400">{dep.depositNumber}</td>
                      <td className="px-4 py-3 text-neutral-400">
                        {new Date(dep.date).toLocaleDateString()}{' '}
                        <span className="text-[10px] text-neutral-500">
                          {new Date(dep.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-sans text-white font-semibold">
                        {dep.customerName}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                          {dep.paymentMethod}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-400 text-sm">
                        +${dep.amount.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-neutral-400 text-[11px]">
                        ${dep.previousBalance.toFixed(2)} &rarr;{' '}
                        <span className="text-emerald-300 font-bold">
                          ${dep.newBalance.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-sans text-neutral-400">{dep.receivedBy}</td>
                      <td className="px-4 py-3 text-right font-sans">
                        <button
                          onClick={() => setPrintedVoucher(dep)}
                          className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[11px] font-semibold flex items-center space-x-1 ml-auto transition-colors cursor-pointer"
                        >
                          <Printer className="w-3 h-3 text-emerald-400" />
                          <span>Receipt</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: RECEIVE ADVANCE CASH DEPOSIT MODAL */}
      <ReceiveAdvanceDepositModal
        isOpen={isDepositModalOpen}
        onClose={() => setIsDepositModalOpen(false)}
        preselectedCustomerId={selectedCustomerIdForDeposit}
      />

      {/* MODAL 2: ADD / EDIT CUSTOMER ACCOUNT */}
      {isCustomerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-md w-full text-neutral-100 overflow-hidden">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                {editingCustomer ? 'Edit Customer Account' : 'New Credit Customer'}
              </h4>
              <button
                onClick={() => setIsCustomerModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-6 space-y-4 text-xs font-sans">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">
                  Customer / Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Jonathan Vance or Vance Cafe"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Credit Limit ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formCreditLimit}
                    onChange={(e) => setFormCreditLimit(e.target.value)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Email Address</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Store / Street Address</label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="Street address, unit, city..."
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Account Notes / Terms</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Trade customer terms, preferred pre-payment cycle..."
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {editingCustomer ? 'Update Account' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CUSTOMER LEDGER & ACCOUNT HISTORY */}
      {viewingLedgerCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-2xl w-full text-neutral-100 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white">{viewingLedgerCustomer.name}</h4>
                <p className="text-[11px] text-neutral-400">Account History &amp; Advance Balance Ledger</p>
              </div>
              <button
                onClick={() => setViewingLedgerCustomer(null)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Account Balance Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-mono block">
                    Current Advance Cash Balance
                  </span>
                  <span className="text-xl font-black text-emerald-400 font-mono">
                    ${viewingLedgerCustomer.advanceBalance.toFixed(2)}
                  </span>
                </div>
                <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-mono block">
                    Approved Credit Limit
                  </span>
                  <span className="text-xl font-black text-neutral-200 font-mono">
                    ${viewingLedgerCustomer.creditLimit.toFixed(2)}
                  </span>
                </div>
                <div className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-neutral-400 uppercase font-mono block">
                    Total Advance Deposits Received
                  </span>
                  <span className="text-xl font-black text-sky-400 font-mono">
                    $
                    {customerDeposits
                      .filter((d) => d.customerId === viewingLedgerCustomer.id)
                      .reduce((sum, d) => sum + d.amount, 0)
                      .toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Advance Cash Deposits Section */}
              <div>
                <h5 className="text-xs font-bold text-white mb-2 flex items-center justify-between">
                  <span>Advance Cash Deposit History</span>
                  <button
                    onClick={() => {
                      const custId = viewingLedgerCustomer.id;
                      setViewingLedgerCustomer(null);
                      handleOpenReceiveAdvance(custId);
                    }}
                    className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                  >
                    + Receive Advance Cash
                  </button>
                </h5>

                <div className="bg-neutral-850 rounded-xl border border-neutral-800 overflow-hidden font-mono">
                  <table className="w-full text-left text-xs text-neutral-300">
                    <thead className="bg-neutral-900 text-neutral-400 text-[10px] uppercase border-b border-neutral-800">
                      <tr>
                        <th className="px-3 py-2">Voucher #</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Method</th>
                        <th className="px-3 py-2">Amount</th>
                        <th className="px-3 py-2">New Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/80">
                      {customerDeposits.filter((d) => d.customerId === viewingLedgerCustomer.id).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-neutral-500 font-sans">
                            No advance cash deposits on record.
                          </td>
                        </tr>
                      ) : (
                        customerDeposits
                          .filter((d) => d.customerId === viewingLedgerCustomer.id)
                          .map((d) => (
                            <tr key={d.id}>
                              <td className="px-3 py-2 text-emerald-400 font-bold">{d.depositNumber}</td>
                              <td className="px-3 py-2 text-neutral-400">
                                {new Date(d.date).toLocaleDateString()}
                              </td>
                              <td className="px-3 py-2 font-sans">{d.paymentMethod}</td>
                              <td className="px-3 py-2 font-bold text-emerald-400">+${d.amount.toFixed(2)}</td>
                              <td className="px-3 py-2 text-neutral-200">${d.newBalance.toFixed(2)}</td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transactions paid using store credit */}
              <div>
                <h5 className="text-xs font-bold text-white mb-2">POS Purchases &amp; Redemptions</h5>
                <div className="bg-neutral-850 rounded-xl border border-neutral-800 overflow-hidden font-mono">
                  <table className="w-full text-left text-xs text-neutral-300">
                    <thead className="bg-neutral-900 text-neutral-400 text-[10px] uppercase border-b border-neutral-800">
                      <tr>
                        <th className="px-3 py-2">Receipt #</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Items</th>
                        <th className="px-3 py-2">Payment Method</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/80">
                      {transactions.filter((t) => t.customerId === viewingLedgerCustomer.id).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-neutral-500 font-sans">
                            No POS purchases recorded under this customer yet.
                          </td>
                        </tr>
                      ) : (
                        transactions
                          .filter((t) => t.customerId === viewingLedgerCustomer.id)
                          .map((t) => (
                            <tr key={t.id}>
                              <td className="px-3 py-2 text-neutral-200 font-bold">{t.receiptNumber}</td>
                              <td className="px-3 py-2 text-neutral-400">
                                {new Date(t.timestamp).toLocaleDateString()}
                              </td>
                              <td className="px-3 py-2 font-sans">
                                {t.items.reduce((s, it) => s + it.quantity, 0)} items
                              </td>
                              <td className="px-3 py-2 font-sans">
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300">
                                  {t.paymentMethod === 'STORE_CREDIT'
                                    ? 'CREDIT'
                                    : t.paymentMethod === 'MOBILE_PAY'
                                    ? 'MOBILE MONEY'
                                    : t.paymentMethod === 'SPLIT'
                                    ? `SPLIT (${t.splitDetails?.length || 2})`
                                    : t.paymentMethod}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-white">
                                ${t.total.toFixed(2)}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end">
              <button
                onClick={() => setViewingLedgerCustomer(null)}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: HISTORICAL PRINTABLE VOUCHER RECEIPT */}
      {printedVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full text-neutral-900 overflow-hidden font-mono text-xs">
            <div className="p-6 space-y-4">
              <div className="text-center space-y-1 border-b border-dashed border-neutral-300 pb-3 font-sans">
                <h4 className="text-base font-black uppercase tracking-wider">RetailOS Store</h4>
                <p className="text-[10px] text-neutral-500 font-semibold uppercase">
                  Advance Cash Deposit Voucher
                </p>
                <div className="text-xs font-mono font-bold text-emerald-700 mt-1">
                  {printedVoucher.depositNumber}
                </div>
                <div className="text-[10px] text-neutral-400 font-mono">
                  {new Date(printedVoucher.date).toLocaleString()}
                </div>
              </div>

              <div className="space-y-1.5 font-sans text-xs">
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Customer:</span>
                  <span className="font-bold">{printedVoucher.customerName}</span>
                </div>
                {printedVoucher.customerPhone && (
                  <div className="flex justify-between py-0.5 border-b border-neutral-100 font-mono">
                    <span className="text-neutral-500 font-sans">Phone:</span>
                    <span>{printedVoucher.customerPhone}</span>
                  </div>
                )}
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Method:</span>
                  <span>{printedVoucher.paymentMethod}</span>
                </div>
                {printedVoucher.referenceNumber && (
                  <div className="flex justify-between py-0.5 border-b border-neutral-100 font-mono">
                    <span className="text-neutral-500 font-sans">Reference:</span>
                    <span>{printedVoucher.referenceNumber}</span>
                  </div>
                )}
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Received By:</span>
                  <span>{printedVoucher.receivedBy}</span>
                </div>
              </div>

              <div className="bg-neutral-50 rounded-xl p-3 border border-neutral-200 space-y-1 font-mono text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Previous Advance:</span>
                  <span>${printedVoucher.previousBalance.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-600 text-sm">
                  <span>+ Cash Deposited:</span>
                  <span>+${printedVoucher.amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-neutral-950 text-sm pt-1 border-t border-neutral-300">
                  <span>New Advance Balance:</span>
                  <span>${printedVoucher.newBalance.toFixed(2)}</span>
                </div>
              </div>

              {printedVoucher.notes && (
                <div className="text-[10px] text-neutral-500 font-sans italic bg-neutral-50 p-2 rounded-lg">
                  Memo: {printedVoucher.notes}
                </div>
              )}

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-neutral-200 font-sans">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setPrintedVoucher(null)}
                  className="flex-1 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
