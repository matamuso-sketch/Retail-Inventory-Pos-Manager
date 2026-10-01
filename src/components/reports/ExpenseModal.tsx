import React, { useState, useEffect } from 'react';
import { Expense, ExpenseCategory, ExpensePaymentMethod } from '../../types';
import { X, DollarSign, Calendar, Tag, CreditCard, Building2, FileText, CheckCircle2 } from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (expenseData: Omit<Expense, 'id' | 'expenseNumber'>) => void;
  initialExpense?: Expense | null;
}

const CATEGORY_OPTIONS: { value: ExpenseCategory; label: string }[] = [
  { value: 'RENT_LEASE', label: 'Rent & Store Lease' },
  { value: 'UTILITIES', label: 'Utilities (Power, Water, Gas, Internet)' },
  { value: 'PAYROLL_WAGES', label: 'Payroll, Wages & Staffing' },
  { value: 'PACKAGING_SUPPLIES', label: 'Packaging & Store Supplies' },
  { value: 'MAINTENANCE_REPAIRS', label: 'Maintenance, Repairs & Equipment' },
  { value: 'MARKETING_ADS', label: 'Marketing & Advertising' },
  { value: 'INSURANCE_FEES', label: 'Insurance, Permits & Licences' },
  { value: 'SHIPPING_FREIGHT', label: 'Logistics, Freight & Shipping' },
  { value: 'SOFTWARE_SUBSCRIPTION', label: 'Software, POS & Cloud Systems' },
  { value: 'MISCELLANEOUS', label: 'Miscellaneous & Other' },
];

const PAYMENT_METHOD_OPTIONS: { value: ExpensePaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash (Register Drawer)' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer / EFT' },
  { value: 'CARD', label: 'Credit / Debit Card' },
  { value: 'DIRECT_DEBIT', label: 'Direct Debit' },
];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialExpense,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('PACKAGING_SUPPLIES');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('CASH');
  const [paidTo, setPaidTo] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [taxDeductible, setTaxDeductible] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialExpense) {
      setTitle(initialExpense.title);
      setCategory(initialExpense.category);
      setAmount(initialExpense.amount.toString());
      setDate(
        initialExpense.date ? initialExpense.date.substring(0, 10) : new Date().toISOString().substring(0, 10)
      );
      setPaymentMethod(initialExpense.paymentMethod);
      setPaidTo(initialExpense.paidTo || '');
      setReferenceNumber(initialExpense.referenceNumber || '');
      setTaxDeductible(initialExpense.taxDeductible ?? true);
      setNotes(initialExpense.notes || '');
    } else {
      setTitle('');
      setCategory('PACKAGING_SUPPLIES');
      setAmount('');
      setDate(new Date().toISOString().substring(0, 10));
      setPaymentMethod('CASH');
      setPaidTo('');
      setReferenceNumber('');
      setTaxDeductible(true);
      setNotes('');
    }
    setError(null);
  }, [initialExpense, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a descriptive title for this expense.');
      return;
    }
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid expense amount greater than $0.');
      return;
    }

    const isoDate = date
      ? new Date(date + 'T12:00:00Z').toISOString()
      : new Date().toISOString();

    onSave({
      title: title.trim(),
      category,
      amount: parsedAmount,
      date: isoDate,
      paymentMethod,
      paidTo: paidTo.trim() || undefined,
      referenceNumber: referenceNumber.trim() || undefined,
      taxDeductible,
      notes: notes.trim() || undefined,
      recordedBy: 'Store Manager',
    });

    playSuccessChime();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-neutral-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-600 flex items-center justify-center text-white font-bold">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {initialExpense ? 'Edit Operating Expense' : 'Record Operating Expense'}
              </h2>
              <p className="text-xs text-neutral-400">
                Outflow tracking for cash flow statement and P&amp;L reporting
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg font-medium">
              {error}
            </div>
          )}

          {/* Expense Title */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
              Expense Title / Description <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Weekly Cashier Wages, Storefront Power Bill, Kraft Bags"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-sm text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
            />
          </div>

          {/* Amount & Date Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Amount ($ USD) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-neutral-500 font-semibold text-sm">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-7 pr-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-sm font-semibold text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Date of Expense <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-sm text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              />
            </div>
          </div>

          {/* Category & Payment Method Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Expense Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Paid Via
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              >
                {PAYMENT_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Vendor / Payee & Reference # */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Paid To / Payee
              </label>
              <input
                type="text"
                placeholder="e.g. Landlord, Utility Co, Staff"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                Receipt / Invoice #
              </label>
              <input
                type="text"
                placeholder="e.g. INV-99214, RCPT-331"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          {/* Tax Deductible */}
          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="taxDeductible"
              checked={taxDeductible}
              onChange={(e) => setTaxDeductible(e.target.checked)}
              className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-neutral-300"
            />
            <label htmlFor="taxDeductible" className="text-xs text-neutral-700 font-medium cursor-pointer">
              Tax-deductible business operating expense
            </label>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
              Internal Notes / Audit Memo
            </label>
            <textarea
              rows={2}
              placeholder="Additional details, approval memos, or warranty info..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-neutral-200 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg shadow-xs transition-colors flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{initialExpense ? 'Update Expense' : 'Save Expense'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
