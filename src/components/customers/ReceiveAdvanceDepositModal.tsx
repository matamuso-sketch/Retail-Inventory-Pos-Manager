import React, { useState, useEffect } from 'react';
import { useRetail } from '../../context/RetailContext';
import { Customer, CustomerDeposit, DepositPaymentMethod } from '../../types';
import {
  DollarSign,
  Wallet,
  ArrowRight,
  Printer,
  X,
  CheckCircle2,
  UserPlus,
  Plus,
  Receipt,
  Sparkles,
  CreditCard,
  Building,
  FileCheck,
  Smartphone,
} from 'lucide-react';

interface ReceiveAdvanceDepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedCustomerId?: string;
  onSuccess?: (deposit: CustomerDeposit) => void;
}

export const ReceiveAdvanceDepositModal: React.FC<ReceiveAdvanceDepositModalProps> = ({
  isOpen,
  onClose,
  preselectedCustomerId,
  onSuccess,
}) => {
  const { customers, addCustomer, receiveAdvanceCash } = useRetail();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    preselectedCustomerId || (customers[0]?.id ?? '')
  );
  const [depositAmount, setDepositAmount] = useState<string>('100.00');
  const [paymentMethod, setPaymentMethod] = useState<DepositPaymentMethod>('CASH');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [cashierName, setCashierName] = useState<string>('Alex Rivera');

  // Inline Quick Add Customer
  const [isAddingNewCustomer, setIsAddingNewCustomer] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCreditLimit, setNewCreditLimit] = useState('500');

  // Completed Deposit Receipt State
  const [completedDeposit, setCompletedDeposit] = useState<CustomerDeposit | null>(null);

  useEffect(() => {
    if (preselectedCustomerId) {
      setSelectedCustomerId(preselectedCustomerId);
    } else if (!selectedCustomerId && customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
  }, [preselectedCustomerId, customers]);

  if (!isOpen) return null;

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const amountNum = parseFloat(depositAmount) || 0;
  const currentAdvance = selectedCustomer ? selectedCustomer.advanceBalance : 0;
  const newProjectedBalance = +(currentAdvance + amountNum).toFixed(2);

  const handleQuickAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const created = addCustomer({
      name: newName.trim(),
      phone: newPhone.trim() || '+1 (555) 000-0000',
      email: newEmail.trim() || undefined,
      creditLimit: parseFloat(newCreditLimit) || 0,
      notes: 'Created during advance cash intake',
    });

    setSelectedCustomerId(created.id);
    setIsAddingNewCustomer(false);
    setNewName('');
    setNewPhone('');
    setNewEmail('');
  };

  const handleSubmitDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || amountNum <= 0) return;

    const deposit = receiveAdvanceCash({
      customerId: selectedCustomerId,
      amount: amountNum,
      paymentMethod,
      referenceNumber: referenceNumber.trim() || undefined,
      notes: notes.trim() || undefined,
      receivedBy: cashierName,
    });

    setCompletedDeposit(deposit);
    if (onSuccess) {
      onSuccess(deposit);
    }
  };

  const handleClose = () => {
    setCompletedDeposit(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-lg w-full text-neutral-100 overflow-hidden">
        {/* Modal Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Receive Advance Cash</h3>
              <p className="text-[11px] text-neutral-400">
                Deposit cash in advance to credit customer account
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* RECEIPT VIEW (Shown after successful deposit) */}
        {completedDeposit ? (
          <div className="p-6 space-y-4">
            <div className="bg-emerald-950/40 border border-emerald-800/80 rounded-2xl p-4 text-center space-y-1">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-emerald-300">
                Advance Deposit Received Successfully!
              </h4>
              <p className="text-xs text-neutral-300">
                Cashflow balance updated &bull; Customer advance balance credited
              </p>
            </div>

            {/* Printable Voucher Card */}
            <div className="bg-white rounded-2xl p-5 text-neutral-900 font-mono text-xs shadow-md border border-neutral-200 space-y-3">
              <div className="text-center border-b border-dashed border-neutral-300 pb-3 font-sans">
                <h5 className="font-black text-sm uppercase tracking-wider">RetailOS Store</h5>
                <p className="text-[10px] text-neutral-500 font-semibold uppercase">
                  Customer Advance Cash Deposit Voucher
                </p>
                <div className="text-xs font-mono font-bold text-emerald-700 mt-1">
                  {completedDeposit.depositNumber}
                </div>
                <div className="text-[10px] text-neutral-400 font-mono">
                  {new Date(completedDeposit.date).toLocaleString()}
                </div>
              </div>

              <div className="space-y-1.5 font-sans text-xs">
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Customer Name:</span>
                  <span className="font-bold text-neutral-900">{completedDeposit.customerName}</span>
                </div>
                {completedDeposit.customerPhone && (
                  <div className="flex justify-between py-0.5 border-b border-neutral-100 font-mono">
                    <span className="text-neutral-500 font-sans">Phone Contact:</span>
                    <span>{completedDeposit.customerPhone}</span>
                  </div>
                )}
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Payment Tender:</span>
                  <span className="font-semibold">{completedDeposit.paymentMethod}</span>
                </div>
                {completedDeposit.referenceNumber && (
                  <div className="flex justify-between py-0.5 border-b border-neutral-100 font-mono">
                    <span className="text-neutral-500 font-sans">Ref / Voucher #:</span>
                    <span>{completedDeposit.referenceNumber}</span>
                  </div>
                )}
                <div className="flex justify-between py-0.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Received By:</span>
                  <span>{completedDeposit.receivedBy}</span>
                </div>
              </div>

              {/* Balance Accounting Section */}
              <div className="bg-neutral-50 rounded-xl p-3 border border-neutral-200 space-y-1 font-mono text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Previous Advance:</span>
                  <span>${completedDeposit.previousBalance.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-600 text-sm">
                  <span>+ Cash Deposited:</span>
                  <span>+${completedDeposit.amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-neutral-950 text-sm pt-1 border-t border-neutral-300">
                  <span>New Advance Balance:</span>
                  <span>${completedDeposit.newBalance.toFixed(2)}</span>
                </div>
              </div>

              {completedDeposit.notes && (
                <div className="text-[10px] text-neutral-500 font-sans italic bg-neutral-50 p-2 rounded-lg">
                  Note: {completedDeposit.notes}
                </div>
              )}

              <div className="text-center pt-1 text-[9px] text-neutral-400 font-sans">
                Official store receipt for customer pre-payment deposit. Can be redeemed at checkout.
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-emerald-400" />
                <span>Print Voucher Receipt</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* FORM VIEW */
          <form onSubmit={handleSubmitDeposit} className="p-6 space-y-4 text-xs">
            {/* Customer Selector / Inline New Customer */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-neutral-300 font-semibold">Credit Customer</label>
                <button
                  type="button"
                  onClick={() => setIsAddingNewCustomer(!isAddingNewCustomer)}
                  className="text-emerald-400 hover:text-emerald-300 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isAddingNewCustomer ? 'Select Existing' : '+ New Customer'}</span>
                </button>
              </div>

              {isAddingNewCustomer ? (
                <div className="bg-neutral-850 p-3.5 rounded-xl border border-neutral-700 space-y-2.5 mb-2">
                  <div className="text-[11px] font-bold text-emerald-400 flex items-center space-x-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Create Credit Customer Account</span>
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="Customer or Business Name *"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Phone Number"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className="bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="email"
                      placeholder="Email (optional)"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="flex justify-end space-x-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsAddingNewCustomer(false)}
                      className="px-3 py-1 bg-neutral-800 text-neutral-300 rounded-lg text-[11px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickAddCustomer}
                      disabled={!newName.trim()}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold rounded-lg text-[11px]"
                    >
                      Save &amp; Select
                    </button>
                  </div>
                </div>
              ) : (
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2.5 text-white font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Advance Balance: ${c.advanceBalance.toFixed(2)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Advance Balance Preview Banner */}
            {selectedCustomer && !isAddingNewCustomer && (
              <div className="bg-neutral-850/80 border border-neutral-700/80 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-neutral-400 uppercase font-mono block">
                    Current Advance Balance
                  </span>
                  <span className="text-base font-black text-emerald-400 font-mono">
                    ${selectedCustomer.advanceBalance.toFixed(2)}
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500" />
                <div className="text-right">
                  <span className="text-[10px] text-neutral-400 uppercase font-mono block">
                    New Balance After Intake
                  </span>
                  <span className="text-base font-black text-emerald-300 font-mono">
                    ${newProjectedBalance.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {/* Amount & Quick Denominations */}
            <div>
              <label className="text-neutral-300 font-semibold block mb-1">
                Advance Deposit Amount ($)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl pl-9 pr-4 py-2.5 text-white font-mono text-base font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  placeholder="100.00"
                />
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex space-x-1.5 mt-2">
                {[50, 100, 200, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDepositAmount(preset.toFixed(2))}
                    className={`px-3 py-1 rounded-lg font-mono text-xs font-semibold cursor-pointer transition-colors ${
                      amountNum === preset
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                    }`}
                  >
                    +${preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Tender Method */}
            <div>
              <label className="text-neutral-300 font-semibold block mb-1.5">
                Payment Tender Method
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('CASH')}
                  className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                    paymentMethod === 'CASH'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                  }`}
                >
                  <Wallet className="w-4 h-4" />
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

                <button
                  type="button"
                  onClick={() => setPaymentMethod('MOBILE_PAY')}
                  className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                    paymentMethod === 'MOBILE_PAY'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Mobile Money</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('BANK_TRANSFER')}
                  className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                    paymentMethod === 'BANK_TRANSFER'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                  }`}
                >
                  <Building className="w-4 h-4" />
                  <span>Bank Wire</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('CHECK')}
                  className={`col-span-2 sm:col-span-1 py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer ${
                    paymentMethod === 'CHECK'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : 'bg-neutral-850 border-neutral-700 text-neutral-300'
                  }`}
                >
                  <FileCheck className="w-4 h-4" />
                  <span>Check / Voucher</span>
                </button>
              </div>
            </div>

            {/* Reference & Cashier */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-neutral-300 font-semibold block mb-1">
                  Reference # (optional)
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="e.g. CSH-DEP-052"
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-neutral-300 font-semibold block mb-1">Cashier / Staff</label>
                <input
                  type="text"
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-neutral-300 font-semibold block mb-1">
                Advance Purpose / Memo
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Pre-payment for weekly bakery and milk orders"
                className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white"
              />
            </div>

            {/* Cashflow Inflow Notice */}
            <div className="p-3 bg-emerald-950/40 border border-emerald-800/80 rounded-xl text-[11px] text-emerald-300 flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Cashflow Effect:</strong> This advance deposit adds{' '}
                <strong>+${amountNum.toFixed(2)}</strong> as cash inflow to the store cashflow balance.
              </span>
            </div>

            {/* Action buttons */}
            <div className="pt-2 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={amountNum <= 0 || !selectedCustomerId}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Receive Cash &amp; Issue Voucher</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
