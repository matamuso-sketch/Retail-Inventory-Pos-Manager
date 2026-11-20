import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  DEFAULT_CATEGORIES,
  ExpensePaymentMethod,
  ExpenseRecord,
} from '../../types/retail';
import { downloadExpensesToExcel } from '../../utils/excelExport';
import {
  getEffectiveExpenseCode,
  getEffectiveExpenseName,
  getExpenseDateKey,
  normalizeExpenseMethodLabel,
} from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadExpensesPdf } from '../../utils/pdfExport';
import { getTodayLocalDateKey } from '../../utils/stockReport';

interface ExpensesViewProps {
  embedded?: boolean;
  onOpenCodesPage?: () => void;
}

interface AppliedExpenseFilters {
  query: string;
  category: string;
  dateFrom: string;
  dateTo: string;
  paymentMethod: string;
}

const STANDARD_EXPENSE_CATEGORIES = [
  'Rent & Utilities',
  'Salaries & Wages',
  'Transport & Fuel',
  'Airtime & Internet',
  'Repairs & Maintenance',
  'Packaging & Supplies',
  'Marketing',
  'Operations',
];

const PAGE_SIZE = 10;

async function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const scale = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  embedded = false,
  onOpenCodesPage,
}) => {
  const {
    expenses,
    expenseCodes,
    departments,
    suppliers,
    shopProfile,
    activePermissions,
    addExpense,
    approveExpense,
    rejectExpense,
    markExpensePaid,
  } = useRetail();

  const today = getTodayLocalDateKey();
  const approvalLimit = Number(shopProfile.expenseApprovalLimitUsd ?? 100);

  // Create form toggle & state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [useCustomCode, setUseCustomCode] = useState(expenseCodes.length === 0);
  const [selectedCodeId, setSelectedCodeId] = useState(expenseCodes[0]?.id || '');
  const [expCode, setExpCode] = useState(expenseCodes[0]?.code || '');
  const [expName, setExpName] = useState(expenseCodes[0]?.name || '');
  const [expCategory, setExpCategory] = useState(expenseCodes[0]?.category || 'Rent & Utilities');
  const [expDate, setExpDate] = useState(today);
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<ExpensePaymentMethod>('Cash');
  const [expUnpaid, setExpUnpaid] = useState(false);
  const [expPayee, setExpPayee] = useState('');
  const [expRef, setExpRef] = useState('');
  const [expNote, setExpNote] = useState('');
  const [expAttachment, setExpAttachment] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  // PIN authorization prompt for non-approver approving a pending expense
  const [pinTargetId, setPinTargetId] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [approverPin, setApproverPin] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [pinError, setPinError] = useState('');

  // Search Panel state (DO NOT list on load — only after Search click)
  const [draftQuery, setDraftQuery] = useState('');
  const [draftCategory, setDraftCategory] = useState('ALL');
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [draftMethod, setDraftMethod] = useState('ALL');
  const [appliedFilters, setAppliedFilters] = useState<AppliedExpenseFilters | null>(null);
  const [page, setPage] = useState(1);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...STANDARD_EXPENSE_CATEGORIES,
      ...departments.map((d) => d.name),
      ...DEFAULT_CATEGORIES,
      ...expenseCodes.map((c) => c.category),
      ...expenses.map((e) => e.category),
    ]);
    return Array.from(set).filter(Boolean);
  }, [departments, expenseCodes, expenses]);

  const handleSelectExistingCode = (codeId: string) => {
    setSelectedCodeId(codeId);
    const found = expenseCodes.find((c) => c.id === codeId);
    if (found) {
      setExpCode(found.code);
      setExpName(found.name);
      setExpCategory(found.category || 'Operations');
    }
  };

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setExpAttachment(compressed);
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to process attachment.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const codeToUse = useCustomCode
      ? expCode.trim().toUpperCase()
      : (expenseCodes.find((c) => c.id === selectedCodeId)?.code || expCode).trim().toUpperCase();
    const nameToUse = useCustomCode
      ? expName.trim()
      : (expName.trim() || expenseCodes.find((c) => c.id === selectedCodeId)?.name || '').trim();

    const amt = Number(expAmount);
    const res = addExpense({
      expenseCodeId: useCustomCode ? undefined : selectedCodeId || undefined,
      expenseCode: codeToUse,
      expenseName: nameToUse,
      category: expCategory,
      date: expDate || today,
      amountUsd: amt,
      paymentMethod: expMethod,
      isPaid: !expUnpaid,
      supplierOrPayee: expPayee.trim(),
      referenceNumber: expRef.trim(),
      note: expNote.trim(),
      attachmentDataUrl: expAttachment || undefined,
    });

    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Could not save expense.' });
      return;
    }

    const isPending = res.expense?.approvalStatus === 'PENDING';
    setBanner({
      ok: true,
      text: isPending
        ? `Saved ${res.expense?.expenseCode} (${formatUsd(amt)}) as Pending Approval — amount exceeds limit (${formatUsd(approvalLimit)}).`
        : `Saved ${res.expense?.expenseCode} — ${res.expense?.expenseName} (${formatUsd(amt)}).`,
    });

    setExpAmount('');
    setExpPayee('');
    setExpRef('');
    setExpNote('');
    setExpAttachment('');
    setExpUnpaid(false);
    if (useCustomCode) {
      setExpCode('');
      setExpName('');
    }
    setShowCreateForm(false);

    // Refresh search view automatically if user already performed a search
    if (appliedFilters) {
      setPage(1);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedFilters({
      query: draftQuery.trim(),
      category: draftCategory,
      dateFrom: draftDateFrom,
      dateTo: draftDateTo,
      paymentMethod: draftMethod,
    });
    setPage(1);
  };

  const handleClearSearch = () => {
    setDraftQuery('');
    setDraftCategory('ALL');
    setDraftDateFrom('');
    setDraftDateTo('');
    setDraftMethod('ALL');
    setAppliedFilters(null);
    setPage(1);
  };

  const filteredExpenses = useMemo(() => {
    if (!appliedFilters) return [];
    const q = appliedFilters.query.toLowerCase();
    return expenses.filter((exp) => {
      const code = getEffectiveExpenseCode(exp).toLowerCase();
      const name = getEffectiveExpenseName(exp).toLowerCase();
      const payee = (exp.supplierOrPayee || '').toLowerCase();
      const ref = (exp.referenceNumber || '').toLowerCase();
      const dateKey = getExpenseDateKey(exp);

      if (q && !code.includes(q) && !name.includes(q) && !payee.includes(q) && !ref.includes(q)) {
        return false;
      }
      if (
        appliedFilters.category !== 'ALL' &&
        (exp.category || '').toLowerCase() !== appliedFilters.category.toLowerCase()
      ) {
        return false;
      }
      if (appliedFilters.dateFrom && dateKey < appliedFilters.dateFrom) return false;
      if (appliedFilters.dateTo && dateKey > appliedFilters.dateTo) return false;

      if (appliedFilters.paymentMethod !== 'ALL') {
        if (appliedFilters.paymentMethod === 'Unpaid') {
          if (exp.isPaid !== false) return false;
        } else {
          const normalized = normalizeExpenseMethodLabel(exp.paymentMethod);
          if (normalized !== appliedFilters.paymentMethod) return false;
        }
      }
      return true;
    });
  }, [expenses, appliedFilters]);

  const summaryStats = useMemo(() => {
    const totalAmount = round2(
      filteredExpenses.reduce((sum, e) => sum + (Number(e.amountUsd) || 0), 0)
    );
    const byCategory = new Map<string, number>();
    filteredExpenses.forEach((e) => {
      const cat = e.category || 'Operations';
      byCategory.set(cat, round2((byCategory.get(cat) || 0) + (Number(e.amountUsd) || 0)));
    });
    return {
      totalAmount,
      count: filteredExpenses.length,
      categories: Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [filteredExpenses]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedExpenses = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, safePage]);

  const pendingApprovals = useMemo(
    () => expenses.filter((e) => e.approvalStatus === 'PENDING'),
    [expenses]
  );

  const handlePinDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTargetId) return;
    setPinError('');
    if (pinMode === 'APPROVE') {
      const res = approveExpense(pinTargetId, approverPin);
      if (!res.ok) {
        setPinError(res.error || 'Could not approve.');
        return;
      }
      setBanner({ ok: true, text: 'Expense approved.' });
    } else {
      const res = rejectExpense(pinTargetId, rejectReason, approverPin);
      if (!res.ok) {
        setPinError(res.error || 'Could not reject.');
        return;
      }
      setBanner({ ok: true, text: 'Expense rejected.' });
    }
    setPinTargetId(null);
    setApproverPin('');
    setRejectReason('');
  };

  const renderTotalsStrip = () => (
    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-[11px] text-neutral-400 block">Total Expenses</span>
            <span className="text-[16px] font-extrabold font-mono text-rose-400">
              {formatUsd(summaryStats.totalAmount)}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-neutral-400 block">Count</span>
            <span className="text-[16px] font-extrabold font-mono text-white">
              {summaryStats.count}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={filteredExpenses.length === 0}
            className="min-h-[34px] px-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() =>
              appliedFilters && downloadExpensesPdf(filteredExpenses, appliedFilters, shopProfile)
            }
            disabled={filteredExpenses.length === 0}
            className="min-h-[34px] px-2.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-emerald-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save as PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              appliedFilters &&
              downloadExpensesToExcel(filteredExpenses, appliedFilters, shopProfile.shopName)
            }
            disabled={filteredExpenses.length === 0}
            className="min-h-[34px] px-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Save as Excel</span>
          </button>
        </div>
      </div>

      {summaryStats.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-neutral-800">
          <span className="text-[11px] font-semibold text-neutral-400 mr-1 self-center">
            Total by Category:
          </span>
          {summaryStats.categories.map(([cat, amt]) => (
            <span
              key={cat}
              className="px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-200 font-mono"
            >
              {cat}: <strong className="text-white">{formatUsd(amt)}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <div>
            <h1 className="text-[18px] font-bold text-white">Expenses</h1>
            <p className="text-[12px] text-neutral-400">
              Code &amp; Name tracked · Approval limit:{' '}
              <span className="font-mono text-amber-300 font-semibold">
                {formatUsd(approvalLimit)}
              </span>{' '}
              (over limit requires &ldquo;Approve Expenses&rdquo;)
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-[15px] font-bold text-white">Expenses Register</h2>
            <p className="text-[11px] text-neutral-400">
              Approval limit:{' '}
              <span className="font-mono text-amber-300 font-semibold">
                {formatUsd(approvalLimit)}
              </span>
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {onOpenCodesPage && (
            <button
              type="button"
              onClick={onOpenCodesPage}
              className="min-h-[38px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-emerald-400" />
              <span>Manage Expense Codes</span>
            </button>
          )}
          {activePermissions.canAddExpenses && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="min-h-[38px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showCreateForm ? 'Close Form' : 'Record Expense'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-neutral-300 pb-2 mb-2 text-black">
        <h1 className="text-[18px] font-bold">{shopProfile.shopName || 'Muso Pos'} — Expenses Report</h1>
        <p className="text-[12px]">
          Period: {appliedFilters?.dateFrom || 'Start'} to {appliedFilters?.dateTo || 'Today'} · Total:{' '}
          {formatUsd(summaryStats.totalAmount)} ({summaryStats.count} items)
        </p>
      </div>

      {banner && (
        <div
          className={`print:hidden rounded-xl px-3 py-2.5 text-[12px] font-semibold flex items-center justify-between gap-2 border ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-0.5 text-neutral-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {!activePermissions.canAddExpenses && (
        <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-[12px] text-amber-300 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Your role does not have &ldquo;Add Expenses&rdquo; permission.</span>
        </div>
      )}

      {/* Pending Approvals Queue */}
      {pendingApprovals.length > 0 && (
        <div className="print:hidden bg-amber-950/25 border border-amber-700/70 rounded-2xl p-3 space-y-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Pending Expense Approvals ({pendingApprovals.length})</span>
            </span>
            <span className="text-[11px] text-amber-200/80">
              Over limit ({formatUsd(approvalLimit)}) — excluded from P&amp;L until approved
            </span>
          </div>
          <div className="space-y-1.5">
            {pendingApprovals.map((exp: ExpenseRecord) => (
              <div
                key={exp.id}
                className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white">
                    <span className="font-mono text-amber-300">{getEffectiveExpenseCode(exp)}</span>
                    {' · '}
                    {getEffectiveExpenseName(exp)}
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {getExpenseDateKey(exp)} · {exp.category} · {exp.paymentMethod} · By{' '}
                    {exp.recordedBy}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-extrabold text-amber-300 text-[14px]">
                    {formatUsd(exp.amountUsd)}
                  </span>
                  {activePermissions.canApproveExpenses ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const res = approveExpense(exp.id);
                          setBanner({
                            ok: res.ok,
                            text: res.ok ? `Approved ${getEffectiveExpenseCode(exp)}.` : res.error || 'Error',
                          });
                        }}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = rejectExpense(exp.id, 'Rejected by approver');
                          setBanner({
                            ok: res.ok,
                            text: res.ok ? `Rejected ${getEffectiveExpenseCode(exp)}.` : res.error || 'Error',
                          });
                        }}
                        className="px-2.5 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPinTargetId(exp.id);
                          setPinMode('APPROVE');
                          setApproverPin('');
                          setPinError('');
                        }}
                        className="px-2.5 py-1 bg-emerald-900/70 border border-emerald-700 text-emerald-200 rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Approve w/ PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPinTargetId(exp.id);
                          setPinMode('REJECT');
                          setApproverPin('');
                          setPinError('');
                        }}
                        className="px-2.5 py-1 bg-rose-900/60 border border-rose-700 text-rose-200 rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Reject w/ PIN
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Expense Form */}
      {showCreateForm && activePermissions.canAddExpenses && (
        <form
          onSubmit={handleCreateExpense}
          className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-white">Create Expense</h2>
            {expenseCodes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setUseCustomCode((v) => !v);
                  if (!useCustomCode) {
                    setExpCode('');
                    setExpName('');
                  } else if (expenseCodes[0]) {
                    handleSelectExistingCode(expenseCodes[0].id);
                  }
                }}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                {useCustomCode ? 'Pick Saved Expense Code' : '+ Enter New Custom Code'}
              </button>
            )}
          </div>

          {!useCustomCode && expenseCodes.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  Expense Code &amp; Name *
                </label>
                <select
                  value={selectedCodeId}
                  onChange={(e) => handleSelectExistingCode(e.target.value)}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  {expenseCodes.map((ec) => (
                    <option key={ec.id} value={ec.id}>
                      {ec.code} — {ec.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  Expense Name Override (optional)
                </label>
                <input
                  type="text"
                  required
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="e.g. Monthly Rent"
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  Expense Code * (e.g. RENT-001, ELEC-001)
                </label>
                <input
                  type="text"
                  required
                  value={expCode}
                  onChange={(e) => setExpCode(e.target.value.toUpperCase())}
                  placeholder="EXP-001"
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                  Expense Name * (e.g. Rent, Electricity)
                </label>
                <input
                  type="text"
                  required
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="Electricity"
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Category / Department *
              </label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Amount (USD) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Payment Method *
              </label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
                <option value="Mobile Money">Mobile Money</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Supplier / Payee (optional)
              </label>
              <input
                type="text"
                list="expense-payees-list"
                value={expPayee}
                onChange={(e) => setExpPayee(e.target.value)}
                placeholder="e.g. ZESA, Landlord"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
              <datalist id="expense-payees-list">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Reference / Receipt #
              </label>
              <input
                type="text"
                value={expRef}
                onChange={(e) => setExpRef(e.target.value)}
                placeholder="RCPT-1042"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                Notes
              </label>
              <input
                type="text"
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="Optional note"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-[12px] text-neutral-200">
                <input
                  type="checkbox"
                  checked={expUnpaid}
                  onChange={(e) => setExpUnpaid(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>Unpaid / Accrual (flows to Balance Sheet Liabilities)</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[34px] px-2.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{expAttachment ? 'Change Receipt Photo' : 'Attach Receipt Photo'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAttachmentChange}
                  className="hidden"
                />
                {expAttachment && (
                  <button
                    type="button"
                    onClick={() => setExpAttachment('')}
                    className="text-[11px] text-rose-400 font-semibold cursor-pointer"
                  >
                    Remove Photo
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[40px] px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Save Expense
            </button>
          </div>

          {Number(expAmount) > approvalLimit && !activePermissions.canApproveExpenses && (
            <div className="text-[11px] text-amber-300 font-semibold">
              Note: Amount exceeds {formatUsd(approvalLimit)}. It will be saved as Pending Approval until approved by a user with &ldquo;Approve Expenses&rdquo;.
            </div>
          )}
        </form>
      )}

      {/* Search Panel — Does NOT list expenses until user clicks Search */}
      <form
        onSubmit={handleSearch}
        className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]"
      >
        <div className="flex items-center gap-1.5 font-bold text-white text-[13px]">
          <Search className="w-4 h-4 text-emerald-400" />
          <span>Search Expenses</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            value={draftQuery}
            onChange={(e) => setDraftQuery(e.target.value)}
            placeholder="Code, Name, Ref # or Payee"
            className="sm:col-span-2 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
          />

          <select
            value={draftCategory}
            onChange={(e) => setDraftCategory(e.target.value)}
            className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Categories</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={draftMethod}
            onChange={(e) => setDraftMethod(e.target.value)}
            className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Payment Methods</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
            <option value="Mobile Money">Mobile Money</option>
            <option value="Unpaid">Unpaid / Accrual</option>
          </select>

          <div className="flex gap-1.5">
            <button
              type="submit"
              className="flex-1 min-h-[38px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
            <button
              type="button"
              onClick={handleClearSearch}
              className="min-h-[38px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label className="text-[11px] text-neutral-400 block mb-0.5">Date From</label>
            <input
              type="date"
              value={draftDateFrom}
              onChange={(e) => setDraftDateFrom(e.target.value)}
              className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] text-neutral-400 block mb-0.5">Date To</label>
            <input
              type="date"
              value={draftDateTo}
              onChange={(e) => setDraftDateTo(e.target.value)}
              className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
        </div>
      </form>

      {/* Results Section */}
      {!appliedFilters ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[12px] text-neutral-400 space-y-1">
          <Search className="w-6 h-6 mx-auto text-neutral-500" />
          <div className="font-semibold text-neutral-200">
            Use the Search Panel above to view Expenses
          </div>
          <div>
            Enter Code, Name, Category, Date range, or Payment Method and click{' '}
            <strong className="text-white">Search</strong>.
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* TOP Totals */}
          {renderTotalsStrip()}

          {/* Expenses Table / List */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
            {filteredExpenses.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-neutral-400">
                0 expenses match your search criteria.
              </div>
            ) : (
              <div className="divide-y divide-neutral-800 print:divide-neutral-300">
                {paginatedExpenses.map((exp) => {
                  const code = getEffectiveExpenseCode(exp);
                  const name = getEffectiveExpenseName(exp);
                  const dateKey = getExpenseDateKey(exp);
                  const methodLabel = normalizeExpenseMethodLabel(exp.paymentMethod);
                  const status = exp.approvalStatus || 'APPROVED';
                  return (
                    <div
                      key={exp.id}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] print:text-black"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-emerald-400 print:text-black">
                            {code}
                          </span>
                          <span className="font-bold text-white print:text-black">{name}</span>
                          {status === 'PENDING' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-700 text-amber-300">
                              PENDING
                            </span>
                          )}
                          {status === 'REJECTED' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-700 text-rose-300">
                              REJECTED
                            </span>
                          )}
                          {exp.isPaid === false && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-800 text-amber-200">
                              UNPAID
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-neutral-400 print:text-neutral-700">
                          {dateKey} · {exp.category} · {methodLabel}
                          {exp.supplierOrPayee ? ` · Payee: ${exp.supplierOrPayee}` : ''}
                          {exp.referenceNumber ? ` · Ref: ${exp.referenceNumber}` : ''}
                          {` · By ${exp.recordedBy}`}
                        </div>
                        {exp.note && (
                          <div className="text-[11px] text-neutral-500 italic">{exp.note}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {exp.attachmentDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewAttachment(exp.attachmentDataUrl || null)}
                            className="print:hidden px-2 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[11px] font-semibold text-sky-300 cursor-pointer"
                          >
                            Receipt Photo
                          </button>
                        )}
                        {exp.isPaid === false && status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              markExpensePaid(exp.id, exp.paymentMethod);
                              setBanner({
                                ok: true,
                                text: `Marked ${code} as Paid (${methodLabel}).`,
                              });
                            }}
                            className="print:hidden px-2 py-1 bg-emerald-950/70 border border-emerald-700 text-emerald-300 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        <span className="font-mono font-extrabold text-rose-400 print:text-black text-[14px]">
                          {formatUsd(exp.amountUsd)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          {filteredExpenses.length > PAGE_SIZE && (
            <div className="print:hidden flex items-center justify-between bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-[12px]">
              <span className="text-neutral-400">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredExpenses.length)} of{' '}
                {filteredExpenses.length} results
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 bg-neutral-800 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-white px-2">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 bg-neutral-800 rounded-lg disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* BOTTOM Totals */}
          {renderTotalsStrip()}
        </div>
      )}

      {/* Approver PIN Modal */}
      {pinTargetId && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={() => setPinTargetId(null)}
        >
          <form
            onSubmit={handlePinDecision}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[13px]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white">
                {pinMode === 'APPROVE' ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400" />
                )}
                <span>
                  {pinMode === 'APPROVE' ? 'Approve Expense with PIN' : 'Reject Expense with PIN'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPinTargetId(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pinMode === 'REJECT' && (
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
              />
            )}

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              autoFocus
              value={approverPin}
              onChange={(e) => {
                setApproverPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                setPinError('');
              }}
              placeholder="Approver 4-digit PIN"
              className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest"
            />

            {pinError && <p className="text-[12px] font-semibold text-rose-400">{pinError}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPinTargetId(null)}
                className="flex-1 min-h-[38px] bg-neutral-800 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`flex-1 min-h-[38px] text-white rounded-xl font-bold cursor-pointer ${
                  pinMode === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receipt Photo Attachment Preview Modal */}
      {previewAttachment && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="max-w-lg w-full bg-neutral-900 border border-neutral-700 rounded-2xl p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-[13px] font-bold text-white">
              <span>Expense Receipt Photo</span>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewAttachment}
              alt="Expense receipt"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
