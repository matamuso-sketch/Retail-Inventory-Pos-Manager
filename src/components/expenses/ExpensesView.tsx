import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Lock,
  Plus,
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
import { downloadExpensesToCsv, downloadExpensesToExcel } from '../../utils/excelExport';
import {
  getEffectiveExpenseCode,
  getEffectiveExpenseName,
  getExpenseDateKey,
  isExpenseActiveInReports,
  normalizeExpenseMethodLabel,
} from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadExpensesPdf } from '../../utils/pdfExport';
import { getTodayLocalDateKey } from '../../utils/stockReport';
import { HelpManualButton } from '../legal/PublicLegalManualPages';
import { ReportExportBar } from '../reports/ReportExportBar';

interface ExpensesViewProps {
  embedded?: boolean;
  initialExpenseId?: string | null;
  onClearInitialExpense?: () => void;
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
  initialExpenseId = null,
  onClearInitialExpense,
  onOpenCodesPage,
}) => {
  const {
    expenses,
    expenseCodes,
    departments,
    suppliers,
    shopProfile,
    activeUser,
    activePermissions,
    addExpense,
    approveExpense,
    rejectExpense,
    voidExpense,
    markExpensePaid,
  } = useRetail();

  const today = getTodayLocalDateKey();
  const approvalMode = shopProfile.expenseApprovalMode || 'ALL';
  const approvalLimit = Number(shopProfile.expenseApprovalLimitUsd ?? 20);
  const isAdmin = activeUser?.role === 'ADMIN';
  const isApprover = isAdmin || activePermissions.canApproveExpenses;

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

  // Detail modal + Reject / Void reason state
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const [detailActionMode, setDetailActionMode] = useState<'NONE' | 'REJECT' | 'VOID'>('NONE');
  const [rejectReason, setRejectReason] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    if (initialExpenseId) {
      setDetailExpenseId(initialExpenseId);
      setDetailActionMode('NONE');
      setRejectReason('');
      setVoidReason('');
      setDetailError('');
      onClearInitialExpense?.();
    }
  }, [initialExpenseId, onClearInitialExpense]);

  // Live Search state
  const [draftQuery, setDraftQuery] = useState('');
  const [draftCategory, setDraftCategory] = useState('ALL');
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [draftMethod, setDraftMethod] = useState('ALL');
  const [page, setPage] = useState(1);

  const liveFilters = useMemo<AppliedExpenseFilters>(
    () => ({
      query: draftQuery.trim(),
      category: draftCategory,
      dateFrom: draftDateFrom,
      dateTo: draftDateTo,
      paymentMethod: draftMethod,
    }),
    [draftQuery, draftCategory, draftDateFrom, draftDateTo, draftMethod]
  );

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
        ? `Submitted ${res.expense?.expenseCode} — ${res.expense?.expenseName} (${formatUsd(amt)}) for Approval. Approvers have been notified.`
        : `Approved & saved ${res.expense?.expenseCode} — ${res.expense?.expenseName} (${formatUsd(amt)}).`,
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
    setPage(1);
  };

  const handleClearSearch = () => {
    setDraftQuery('');
    setDraftCategory('ALL');
    setDraftDateFrom('');
    setDraftDateTo('');
    setDraftMethod('ALL');
    setPage(1);
  };

  const scopedExpenses = useMemo(() => {
    if (isApprover) return expenses;
    const myId = activeUser?.id;
    const myName = activeUser?.displayName;
    return expenses.filter((exp) =>
      exp.recordedById ? exp.recordedById === myId : exp.recordedBy === myName
    );
  }, [expenses, isApprover, activeUser?.id, activeUser?.displayName]);

  const filteredExpenses = useMemo(() => {
    const q = liveFilters.query.toLowerCase();
    return scopedExpenses.filter((exp) => {
      const code = getEffectiveExpenseCode(exp).toLowerCase();
      const name = getEffectiveExpenseName(exp).toLowerCase();
      const payee = (exp.supplierOrPayee || '').toLowerCase();
      const ref = (exp.referenceNumber || '').toLowerCase();
      const dateKey = getExpenseDateKey(exp);

      if (q && !code.includes(q) && !name.includes(q) && !payee.includes(q) && !ref.includes(q)) {
        return false;
      }
      if (
        liveFilters.category !== 'ALL' &&
        (exp.category || '').toLowerCase() !== liveFilters.category.toLowerCase()
      ) {
        return false;
      }
      if (liveFilters.dateFrom && dateKey < liveFilters.dateFrom) return false;
      if (liveFilters.dateTo && dateKey > liveFilters.dateTo) return false;

      if (liveFilters.paymentMethod !== 'ALL') {
        if (liveFilters.paymentMethod === 'Unpaid') {
          if (exp.isPaid !== false) return false;
        } else {
          const normalized = normalizeExpenseMethodLabel(exp.paymentMethod);
          if (normalized !== liveFilters.paymentMethod) return false;
        }
      }
      return true;
    });
  }, [scopedExpenses, liveFilters]);

  // Only APPROVED expenses count towards Totals & Category Breakdown (excludes PENDING, REJECTED, VOIDED)
  const summaryStats = useMemo(() => {
    const activeFiltered = filteredExpenses.filter((e) => isExpenseActiveInReports(e));
    const totalAmount = round2(
      activeFiltered.reduce((sum, e) => sum + (Number(e.amountUsd) || 0), 0)
    );
    const byCategory = new Map<string, number>();
    activeFiltered.forEach((e) => {
      const cat = e.category || 'Operations';
      byCategory.set(cat, round2((byCategory.get(cat) || 0) + (Number(e.amountUsd) || 0)));
    });
    return {
      totalAmount,
      count: activeFiltered.length,
      totalRowsCount: filteredExpenses.length,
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
    () => (isApprover ? expenses.filter((e) => e.approvalStatus === 'PENDING') : []),
    [expenses, isApprover]
  );

  const detailExpense = useMemo(
    () => (detailExpenseId ? expenses.find((e) => e.id === detailExpenseId) || null : null),
    [expenses, detailExpenseId]
  );

  const openDetailModal = (exp: ExpenseRecord, mode: 'NONE' | 'REJECT' | 'VOID' = 'NONE') => {
    setDetailExpenseId(exp.id);
    setDetailActionMode(mode);
    setRejectReason('');
    setVoidReason('');
    setDetailError('');
  };

  const handleDetailReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailExpense) return;
    const clean = rejectReason.trim();
    if (!clean) {
      setDetailError('Please enter a reason for rejection.');
      return;
    }
    const res = rejectExpense(detailExpense.id, clean);
    if (!res.ok) {
      setDetailError(res.error || 'Could not reject expense.');
      return;
    }
    setBanner({
      ok: true,
      text: `Rejected ${getEffectiveExpenseCode(detailExpense)} — requester notified.`,
    });
    setDetailActionMode('NONE');
    setRejectReason('');
    setDetailError('');
  };

  const handleDetailVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailExpense) return;
    const clean = voidReason.trim();
    if (!clean) {
      setDetailError('Void reason is required.');
      return;
    }
    const res = voidExpense(detailExpense.id, clean);
    if (!res.ok) {
      setDetailError(res.error || 'Could not void expense.');
      return;
    }
    setBanner({
      ok: true,
      text: `Voided ${getEffectiveExpenseCode(detailExpense)}. Excluded from reports & cash flow.`,
    });
    setDetailActionMode('NONE');
    setVoidReason('');
    setDetailError('');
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

        <ReportExportBar
          compact
          onExportPdf={() => downloadExpensesPdf(filteredExpenses, liveFilters, shopProfile)}
          onExportExcel={() =>
            downloadExpensesToExcel(filteredExpenses, liveFilters, shopProfile.shopName)
          }
          onExportCsv={() =>
            downloadExpensesToCsv(filteredExpenses, liveFilters, shopProfile.shopName)
          }
          getThermalPrintData={() => ({
            title: 'EXPENSES REPORT',
            subtitle: `${summaryStats.count} entries`,
            shopName: shopProfile.shopName || 'Muso Pos',
            shopAddress: shopProfile.address,
            shopPhone: shopProfile.phone,
            lines: [
              ...filteredExpenses.slice(0, 35).map((ex) => ({
                left: `${ex.date || ''} ${ex.category}: ${ex.title}`,
                right: formatUsd(ex.amountUsd),
              })),
              { separator: true, left: '' },
              {
                left: 'TOTAL EXPENSES',
                right: formatUsd(summaryStats.totalAmount),
                bold: true,
              },
            ],
          })}
        />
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
              {approvalMode === 'ALL' ? (
                <span>All expense requests require Approver confirmation</span>
              ) : (
                <span>
                  Approval rule: Over{' '}
                  <span className="font-mono text-amber-300 font-semibold">
                    {formatUsd(approvalLimit)}
                  </span>{' '}
                  requires approval
                </span>
              )}
              {!isApprover && ' · Showing your own requests'}
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-[15px] font-bold text-white">Expenses Register</h2>
            <p className="text-[11px] text-neutral-400">
              {approvalMode === 'ALL'
                ? 'All requests require Approver confirmation'
                : `Approval limit: ${formatUsd(approvalLimit)}`}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <HelpManualButton sectionId="expenses-approvals" />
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
              <span>{showCreateForm ? 'Close Form' : 'Request Expense'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b border-neutral-300 pb-2 mb-2 text-black">
        <h1 className="text-[18px] font-bold">{shopProfile.shopName || 'Muso Pos'} — Expenses Report</h1>
        <p className="text-[12px]">
          Period: {liveFilters.dateFrom || 'Start'} to {liveFilters.dateTo || 'Today'} · Total:{' '}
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

      {/* Pending Approvals Queue — ONLY visible to Approvers / Admin */}
      {isApprover && pendingApprovals.length > 0 && (
        <div className="print:hidden bg-amber-950/25 border border-amber-700/70 rounded-2xl p-3 space-y-2 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Pending Approvals ({pendingApprovals.length})</span>
            </span>
            <span className="text-[11px] text-amber-200/80">
              Excluded from Reports, P&amp;L &amp; Cash Flow until approved
            </span>
          </div>
          <div className="space-y-1.5">
            {pendingApprovals.map((exp: ExpenseRecord) => (
              <div
                key={exp.id}
                className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => openDetailModal(exp)}
                  className="min-w-0 text-left flex-1 cursor-pointer"
                >
                  <div className="font-bold text-white">
                    <span className="font-mono text-amber-300">{getEffectiveExpenseCode(exp)}</span>
                    {' · '}
                    {getEffectiveExpenseName(exp)}
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {getExpenseDateKey(exp)} · {exp.category} · {exp.paymentMethod} · Requested By{' '}
                    <span className="text-white font-semibold">{exp.recordedBy}</span>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-extrabold text-amber-300 text-[14px]">
                    {formatUsd(exp.amountUsd)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openDetailModal(exp)}
                    className="px-2 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = approveExpense(exp.id);
                      setBanner({
                        ok: res.ok,
                        text: res.ok
                          ? `Approved ${getEffectiveExpenseCode(exp)} — requester notified.`
                          : res.error || 'Error',
                      });
                    }}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    APPROVE
                  </button>
                  <button
                    type="button"
                    onClick={() => openDetailModal(exp, 'REJECT')}
                    className="px-2.5 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    REJECT
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Expense Request Form */}
      {showCreateForm && activePermissions.canAddExpenses && (
        <form
          onSubmit={handleCreateExpense}
          className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-white">New Expense Request</h2>
            <div className="flex items-center gap-3">
              <div className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300">
                Requested By:{' '}
                <strong className="text-emerald-300">{activeUser?.displayName || 'Staff'}</strong>
              </div>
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
              Submit for Approval
            </button>
          </div>

          <div className="text-[11px] text-amber-300/90 font-semibold">
            {approvalMode === 'ABOVE_LIMIT' && Number(expAmount) > 0 && Number(expAmount) <= approvalLimit
              ? `Note: Amount is within the ${formatUsd(approvalLimit)} limit and will be approved automatically.`
              : 'Submitted expenses stay Pending Approval until an Approver approves them.'}
          </div>
        </form>
      )}

      {/* Live Search Panel */}
      <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-white text-[13px]">
            <Search className="w-4 h-4 text-emerald-400" />
            <span>Search Expenses</span>
          </div>
          <span className="text-[11px] text-emerald-400/90 font-medium">Live search</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            value={draftQuery}
            onChange={(e) => {
              setDraftQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search Code, Name, Ref..."
            className="sm:col-span-2 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
          />

          <select
            value={draftCategory}
            onChange={(e) => {
              setDraftCategory(e.target.value);
              setPage(1);
            }}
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
            onChange={(e) => {
              setDraftMethod(e.target.value);
              setPage(1);
            }}
            className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
          >
            <option value="ALL">All Payment Methods</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
            <option value="Mobile Money">Mobile Money</option>
            <option value="Unpaid">Unpaid / Accrual</option>
          </select>

          <button
            type="button"
            onClick={handleClearSearch}
            className="min-h-[38px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
          >
            Clear Filters
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label className="text-[11px] text-neutral-400 block mb-0.5">Date From</label>
            <input
              type="date"
              value={draftDateFrom}
              onChange={(e) => {
                setDraftDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] text-neutral-400 block mb-0.5">Date To</label>
            <input
              type="date"
              value={draftDateTo}
              onChange={(e) => {
                setDraftDateTo(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
            />
          </div>
        </div>
      </div>

      {/* Results Section */}
      <div className="space-y-2.5">
        {/* TOP Totals */}
        {renderTotalsStrip()}

        {/* Expenses Table / List */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
          {filteredExpenses.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-neutral-400">
              {scopedExpenses.length === 0
                ? 'No expense requests submitted yet.'
                : '0 expenses match your search criteria.'}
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
                      onClick={() => openDetailModal(exp)}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] print:text-black hover:bg-neutral-800/40 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-emerald-400 print:text-black">
                            {code}
                          </span>
                          <span
                            className={`font-bold print:text-black ${
                              status === 'VOIDED' ? 'line-through text-neutral-500' : 'text-white'
                            }`}
                          >
                            {name}
                          </span>
                          {status === 'PENDING' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-700 text-amber-300">
                              PENDING
                            </span>
                          )}
                          {status === 'APPROVED' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-700 text-emerald-300">
                              APPROVED
                            </span>
                          )}
                          {status === 'REJECTED' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-700 text-rose-300">
                              REJECTED
                            </span>
                          )}
                          {status === 'VOIDED' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-800 border border-neutral-600 text-neutral-400">
                              VOIDED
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
                          {` · Requested by ${exp.recordedBy}`}
                        </div>
                        {status === 'APPROVED' && exp.approvedBy && (
                          <div className="text-[10px] text-emerald-400/90">
                            Approved by {exp.approvedBy}
                            {exp.approvedAt ? ` (${new Date(exp.approvedAt).toLocaleString()})` : ''}
                          </div>
                        )}
                        {status === 'REJECTED' && (
                          <div className="text-[10px] text-rose-300">
                            Rejected{exp.rejectedBy ? ` by ${exp.rejectedBy}` : ''}
                            {exp.rejectionReason ? `: ${exp.rejectionReason}` : ''}
                          </div>
                        )}
                        {status === 'VOIDED' && (
                          <div className="text-[10px] text-neutral-400">
                            Voided{exp.voidedBy ? ` by ${exp.voidedBy}` : ''}
                            {exp.voidReason ? `: ${exp.voidReason}` : ''}
                          </div>
                        )}
                        {exp.note && (
                          <div className="text-[11px] text-neutral-500 italic">{exp.note}</div>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openDetailModal(exp)}
                          className="print:hidden px-2 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[11px] font-semibold text-neutral-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Details</span>
                        </button>
                        {exp.attachmentDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewAttachment(exp.attachmentDataUrl || null)}
                            className="print:hidden px-2 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[11px] font-semibold text-sky-300 cursor-pointer"
                          >
                            Photo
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
                        <span
                          className={`font-mono font-extrabold print:text-black text-[14px] ${
                            status === 'VOIDED' || status === 'REJECTED'
                              ? 'line-through text-neutral-500'
                              : status === 'PENDING'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                          }`}
                        >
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

      {/* Expense Detail, Approval & Immutable Audit Trail Modal */}
      {detailExpense && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setDetailExpenseId(null)}
        >
          <div
            className="w-full max-w-lg bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[12px] max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const status = detailExpense.approvalStatus || 'APPROVED';
              const code = getEffectiveExpenseCode(detailExpense);
              const name = getEffectiveExpenseName(detailExpense);
              return (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-neutral-800 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-emerald-400">{code}</span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                            status === 'APPROVED'
                              ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                              : status === 'PENDING'
                              ? 'bg-amber-950/70 border-amber-700 text-amber-300'
                              : status === 'REJECTED'
                              ? 'bg-rose-950/70 border-rose-700 text-rose-300'
                              : 'bg-neutral-800 border-neutral-600 text-neutral-300'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <h3 className="text-[16px] font-extrabold text-white mt-0.5">{name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailExpenseId(null)}
                      className="p-1.5 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                    <div>
                      <span className="text-[11px] text-neutral-400 block">Amount</span>
                      <span className="text-[18px] font-mono font-extrabold text-rose-400">
                        {formatUsd(detailExpense.amountUsd)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-neutral-400 block">Category</span>
                      <span className="font-bold text-white">{detailExpense.category}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-neutral-400 block">Date</span>
                      <span className="font-mono text-neutral-200">
                        {getExpenseDateKey(detailExpense)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-neutral-400 block">Payment Method</span>
                      <span className="text-neutral-200">
                        {normalizeExpenseMethodLabel(detailExpense.paymentMethod)}{' '}
                        {detailExpense.isPaid === false ? '(Unpaid / Accrual)' : '(Paid)'}
                      </span>
                    </div>
                    {detailExpense.supplierOrPayee && (
                      <div>
                        <span className="text-[11px] text-neutral-400 block">Payee</span>
                        <span className="text-neutral-200">{detailExpense.supplierOrPayee}</span>
                      </div>
                    )}
                    {detailExpense.referenceNumber && (
                      <div>
                        <span className="text-[11px] text-neutral-400 block">Ref #</span>
                        <span className="font-mono text-neutral-200">
                          {detailExpense.referenceNumber}
                        </span>
                      </div>
                    )}
                  </div>

                  {detailExpense.note && (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">
                        Note / Description
                      </span>
                      <div className="text-neutral-200 mt-0.5">{detailExpense.note}</div>
                    </div>
                  )}

                  {detailExpense.attachmentDataUrl && (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-1.5">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">
                        Receipt Photo
                      </span>
                      <img
                        src={detailExpense.attachmentDataUrl}
                        alt="Receipt attachment"
                        onClick={() => setPreviewAttachment(detailExpense.attachmentDataUrl || null)}
                        className="w-full max-h-52 object-contain rounded-lg bg-black cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Permanent Immutable Audit Trail */}
                  <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5">
                    <div className="text-[11px] font-bold text-neutral-300 uppercase tracking-wide flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Audit Trail</span>
                    </div>
                    <div className="space-y-1 text-[11px] font-mono text-neutral-300">
                      <div>
                        Requested By:{' '}
                        <strong className="text-white">{detailExpense.recordedBy}</strong> ·{' '}
                        {new Date(detailExpense.createdAt).toLocaleString()}
                      </div>
                      {detailExpense.approvedBy && (
                        <div className="text-emerald-300">
                          Approved By: <strong>{detailExpense.approvedBy}</strong>
                          {detailExpense.approvedAt
                            ? ` · ${new Date(detailExpense.approvedAt).toLocaleString()}`
                            : ''}
                        </div>
                      )}
                      {status === 'REJECTED' && (
                        <div className="text-rose-300">
                          Rejected By:{' '}
                          <strong>{detailExpense.rejectedBy || 'Approver'}</strong>
                          {detailExpense.rejectedAt
                            ? ` · ${new Date(detailExpense.rejectedAt).toLocaleString()}`
                            : ''}
                          {detailExpense.rejectionReason
                            ? ` — Reason: ${detailExpense.rejectionReason}`
                            : ''}
                        </div>
                      )}
                      {status === 'VOIDED' && (
                        <div className="text-neutral-400">
                          Voided By: <strong>{detailExpense.voidedBy || 'Admin'}</strong>
                          {detailExpense.voidedAt
                            ? ` · ${new Date(detailExpense.voidedAt).toLocaleString()}`
                            : ''}
                          {detailExpense.voidReason ? ` — Reason: ${detailExpense.voidReason}` : ''}
                        </div>
                      )}
                      <div>Status: {status}</div>
                    </div>
                  </div>

                  {detailError && (
                    <div className="bg-rose-950/70 border border-rose-700 text-rose-200 rounded-xl px-3 py-2 font-bold">
                      {detailError}
                    </div>
                  )}

                  {/* Approver Actions (Pending) */}
                  {isApprover && status === 'PENDING' && detailActionMode === 'NONE' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const res = approveExpense(detailExpense.id);
                          if (!res.ok) {
                            setDetailError(res.error || 'Could not approve expense.');
                            return;
                          }
                          setBanner({
                            ok: true,
                            text: `Approved ${code} — requester notified.`,
                          });
                          setDetailError('');
                        }}
                        className="flex-1 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>APPROVE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailActionMode('REJECT');
                          setDetailError('');
                        }}
                        className="flex-1 min-h-[40px] bg-rose-700 hover:bg-rose-600 text-white rounded-xl font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>REJECT</span>
                      </button>
                    </div>
                  )}

                  {isApprover && status === 'PENDING' && detailActionMode === 'REJECT' && (
                    <form onSubmit={handleDetailReject} className="space-y-2 pt-1">
                      <label className="text-[11px] font-bold text-rose-300 block">
                        Rejection Reason (Required)
                      </label>
                      <input
                        type="text"
                        autoFocus
                        required
                        value={rejectReason}
                        onChange={(e) => {
                          setRejectReason(e.target.value);
                          setDetailError('');
                        }}
                        placeholder="e.g. Missing tax invoice or not budgeted"
                        className="w-full min-h-[38px] bg-neutral-950 border border-rose-700 rounded-xl px-3 text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailActionMode('NONE');
                            setDetailError('');
                          }}
                          className="flex-1 min-h-[38px] bg-neutral-800 text-neutral-200 rounded-xl font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 min-h-[38px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold cursor-pointer"
                        >
                          Confirm Reject
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Admin-Only VOID Action on Approved Expenses */}
                  {isAdmin && status === 'APPROVED' && detailActionMode === 'NONE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailActionMode('VOID');
                        setDetailError('');
                      }}
                      className="w-full min-h-[38px] bg-neutral-800 hover:bg-rose-950/70 border border-neutral-700 hover:border-rose-700 text-rose-300 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                      <span>VOID Approved Expense (Admin Only)</span>
                    </button>
                  )}

                  {isAdmin && status === 'APPROVED' && detailActionMode === 'VOID' && (
                    <form onSubmit={handleDetailVoid} className="space-y-2 pt-1">
                      <label className="text-[11px] font-bold text-rose-300 block">
                        Void Reason (Required — removes from all Reports &amp; Cash Flow)
                      </label>
                      <input
                        type="text"
                        autoFocus
                        required
                        value={voidReason}
                        onChange={(e) => {
                          setVoidReason(e.target.value);
                          setDetailError('');
                        }}
                        placeholder="e.g. Duplicate entry or entered in error"
                        className="w-full min-h-[38px] bg-neutral-950 border border-rose-700 rounded-xl px-3 text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailActionMode('NONE');
                            setDetailError('');
                          }}
                          className="flex-1 min-h-[38px] bg-neutral-800 text-neutral-200 rounded-xl font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 min-h-[38px] bg-rose-700 hover:bg-rose-600 text-white rounded-xl font-bold cursor-pointer"
                        >
                          Confirm VOID
                        </button>
                      </div>
                    </form>
                  )}
                </>
              );
            })()}
          </div>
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
