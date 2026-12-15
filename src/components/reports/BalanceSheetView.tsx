import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileImage,
  History,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  BALANCE_ADJUSTMENT_REASONS,
  BalanceAccountType,
  BalanceAdjustmentReasonCategory,
  BalanceAdjustmentRecord,
} from '../../types/retail';
import {
  buildAdjustmentPreview,
  CashChannelAccount,
  CorrectionOppositeAccount,
  formatBalanceAccountLabel,
  isReversibleAdjustment,
} from '../../utils/balanceLedger';
import {
  downloadBalanceAuditToCsv,
  downloadBalanceAuditToExcel,
  downloadBalanceSheetToCsv,
  downloadBalanceSheetToExcel,
} from '../../utils/excelExport';
import { BalanceChannelBreakdown, computeBalanceSheetReport } from '../../utils/financialReports';
import { formatUsd, round2 } from '../../utils/packUtils';
import { downloadBalanceAuditPdf, downloadBalanceSheetPdf } from '../../utils/pdfExport';
import { getTodayLocalDateKey } from '../../utils/stockReport';
import { ReportExportBar } from './ReportExportBar';

interface BalanceSheetViewProps {
  embedded?: boolean;
}

type ActiveBalanceTab = 'SHEET' | 'AUDIT';

async function compressReceiptPhoto(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') return rawDataUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 900;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function isTransferCategory(cat: BalanceAdjustmentReasonCategory): boolean {
  return (
    cat === 'Cash Deposit to Bank' ||
    cat === 'Bank Withdrawal to Cash' ||
    cat === 'EcoCash to Cash' ||
    cat === 'Cash to EcoCash'
  );
}

function isChannelChoiceCategory(cat: BalanceAdjustmentReasonCategory): boolean {
  return (
    cat === 'Owner Capital Injection' ||
    cat === 'Owner Drawings' ||
    cat === 'Loan Received' ||
    cat === 'Loan Repayment'
  );
}

export const BalanceSheetView: React.FC<BalanceSheetViewProps> = ({ embedded = false }) => {
  const {
    products,
    sales,
    customers,
    customerTransactions,
    suppliers,
    grns,
    supplierTransactions,
    stockwalks,
    stockAdjustments,
    departments,
    expenses,
    shopProfile,
    balanceAdjustments,
    activeUser,
    activePermissions,
    lockOpeningBalances,
    unlockOpeningBalances,
    createBalanceAdjustment,
    approveBalanceAdjustment,
    rejectBalanceAdjustment,
    reverseBalanceAdjustment,
  } = useRetail();

  const isOwnerAdmin = activeUser?.role === 'ADMIN';
  const [subTab, setSubTab] = useState<ActiveBalanceTab>('SHEET');
  const [asAtDate, setAsAtDate] = useState(getTodayLocalDateKey);
  const [expandedChannel, setExpandedChannel] = useState<'CASH' | 'BANK' | 'MOBILE' | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Opening Balances Lock / Setup state
  const [showOpeningSetup, setShowOpeningSetup] = useState(!shopProfile.openingBalancesLocked);
  const [openCash, setOpenCash] = useState(String(shopProfile.openingCashUsd ?? 0));
  const [openBank, setOpenBank] = useState(String(shopProfile.openingBankUsd ?? 0));
  const [openMobile, setOpenMobile] = useState(String(shopProfile.openingMobileMoneyUsd ?? 0));
  const [openCap, setOpenCap] = useState(String(shopProfile.openingCapitalUsd ?? 0));
  const [openDraw, setOpenDraw] = useState(String(shopProfile.drawingsUsd ?? 0));
  const [lockError, setLockError] = useState('');

  // Unlock modal state
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockErr, setUnlockErr] = useState('');

  // New Adjustment modal state
  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjDate, setAdjDate] = useState(getTodayLocalDateKey);
  const [adjCategory, setAdjCategory] =
    useState<BalanceAdjustmentReasonCategory>('Owner Capital Injection');
  const [adjAccount, setAdjAccount] = useState<BalanceAccountType>('CASH');
  const [adjDirection, setAdjDirection] = useState<'INCREASE' | 'DECREASE'>('INCREASE');
  const [adjOpposite, setAdjOpposite] = useState<CorrectionOppositeAccount>('CAPITAL');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [adjRef, setAdjRef] = useState('');
  const [adjReceipt, setAdjReceipt] = useState('');
  const [adjPin, setAdjPin] = useState('');
  const [adjError, setAdjError] = useState('');

  // Audit Trail filters & action modals
  const [filterAccount, setFilterAccount] = useState<string>('ALL');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterUserId, setFilterUserId] = useState<string>('ALL');
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  const [approvalModal, setApprovalModal] = useState<{
    mode: 'APPROVE' | 'REJECT' | 'REVERSE';
    record: BalanceAdjustmentRecord;
  } | null>(null);
  const [actionPin, setActionPin] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionErr, setActionErr] = useState('');

  const bs = useMemo(
    () =>
      computeBalanceSheetReport({
        asAtDate,
        products,
        sales,
        customers,
        customerTransactions,
        suppliers,
        grns,
        supplierTransactions,
        stockwalks,
        stockAdjustments,
        departments,
        expenses,
        shopProfile,
        balanceAdjustments,
      }),
    [
      asAtDate,
      products,
      sales,
      customers,
      customerTransactions,
      suppliers,
      grns,
      supplierTransactions,
      stockwalks,
      stockAdjustments,
      departments,
      expenses,
      shopProfile,
      balanceAdjustments,
    ]
  );

  // Live preview inside + New Adjustment modal (using effectiveDate balance sheet)
  const effectiveBs = useMemo(() => {
    if (adjDate === asAtDate) return bs;
    return computeBalanceSheetReport({
      asAtDate: adjDate || asAtDate,
      products,
      sales,
      customers,
      customerTransactions,
      suppliers,
      grns,
      supplierTransactions,
      stockwalks,
      stockAdjustments,
      departments,
      expenses,
      shopProfile,
      balanceAdjustments,
    });
  }, [
    adjDate,
    asAtDate,
    bs,
    products,
    sales,
    customers,
    customerTransactions,
    suppliers,
    grns,
    supplierTransactions,
    stockwalks,
    stockAdjustments,
    departments,
    expenses,
    shopProfile,
    balanceAdjustments,
  ]);

  const adjPreview = useMemo(
    () =>
      buildAdjustmentPreview(effectiveBs, {
        reasonCategory: adjCategory,
        primaryAccount: adjAccount,
        direction: adjDirection,
        amountUsd: Number(adjAmount) || 0,
        oppositeAccount: adjOpposite,
      }),
    [effectiveBs, adjCategory, adjAccount, adjDirection, adjAmount, adjOpposite]
  );

  // Opening balances equation live check
  const openingDraftCheck = useMemo(() => {
    const c = round2(Number(openCash) || 0);
    const b = round2(Number(openBank) || 0);
    const m = round2(Number(openMobile) || 0);
    const cap = round2(Number(openCap) || 0);
    const draw = round2(Math.max(0, Number(openDraw) || 0));
    const assets = round2(c + b + m);
    const equity = round2(cap - draw);
    const diff = round2(assets - equity);
    return {
      assets,
      equity,
      diff,
      isBalanced: Math.abs(diff) < 0.01,
    };
  }, [openCash, openBank, openMobile, openCap, openDraw]);

  const pendingRecords = useMemo(
    () => balanceAdjustments.filter((r) => r.approvalStatus === 'PENDING'),
    [balanceAdjustments]
  );

  const uniqueActors = useMemo(() => {
    const map = new Map<string, string>();
    balanceAdjustments.forEach((r) => {
      if (r.doneById && !map.has(r.doneById)) {
        map.set(r.doneById, `${r.doneByName} (${r.doneByRole})`);
      }
    });
    return Array.from(map.entries());
  }, [balanceAdjustments]);

  const filteredAuditRecords = useMemo(() => {
    return balanceAdjustments.filter((rec) => {
      if (filterAccount !== 'ALL') {
        const matchesMain = rec.account === filterAccount;
        const matchesLeg = (rec.legs || []).some((l) => l.account === filterAccount);
        if (!matchesMain && !matchesLeg) return false;
      }
      if (filterDateFrom && rec.effectiveDate < filterDateFrom) return false;
      if (filterDateTo && rec.effectiveDate > filterDateTo) return false;
      if (filterUserId !== 'ALL' && rec.doneById !== filterUserId) return false;
      return true;
    });
  }, [balanceAdjustments, filterAccount, filterDateFrom, filterDateTo, filterUserId]);

  const handleOpenSetupToggle = () => {
    setOpenCash(String(shopProfile.openingCashUsd ?? 0));
    setOpenBank(String(shopProfile.openingBankUsd ?? 0));
    setOpenMobile(String(shopProfile.openingMobileMoneyUsd ?? 0));
    setOpenCap(String(shopProfile.openingCapitalUsd ?? 0));
    setOpenDraw(String(shopProfile.drawingsUsd ?? 0));
    setLockError('');
    setShowOpeningSetup((v) => !v);
  };

  const handleLockOpeningSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLockError('');
    const res = lockOpeningBalances({
      openingCashUsd: Number(openCash) || 0,
      openingBankUsd: Number(openBank) || 0,
      openingMobileMoneyUsd: Number(openMobile) || 0,
      openingCapitalUsd: Number(openCap) || 0,
      drawingsUsd: Number(openDraw) || 0,
    });
    if (!res.ok) {
      setLockError(res.error || 'Could not lock opening balances.');
      return;
    }
    setBannerMsg({
      ok: true,
      text: `Opening balances saved & locked (${res.record?.adjustmentNumber || 'Audit recorded'}).`,
    });
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockErr('');
    const res = unlockOpeningBalances({
      ownerPin: unlockPin,
      reason: unlockReason,
    });
    if (!res.ok) {
      setUnlockErr(res.error || 'Failed to unlock opening balances.');
      return;
    }
    setOpenCash(String(shopProfile.openingCashUsd ?? 0));
    setOpenBank(String(shopProfile.openingBankUsd ?? 0));
    setOpenMobile(String(shopProfile.openingMobileMoneyUsd ?? 0));
    setOpenCap(String(shopProfile.openingCapitalUsd ?? 0));
    setOpenDraw(String(shopProfile.drawingsUsd ?? 0));
    setUnlockOpen(false);
    setUnlockPin('');
    setUnlockReason('');
    setShowOpeningSetup(true);
    setBannerMsg({
      ok: true,
      text: `Opening balances unlocked for correction (${res.record?.adjustmentNumber || 'Audit recorded'}). Remember to Save & Lock after editing.`,
    });
  };

  const openNewAdjustmentModal = () => {
    setAdjDate(getTodayLocalDateKey());
    setAdjCategory('Owner Capital Injection');
    setAdjAccount('CASH');
    setAdjDirection('INCREASE');
    setAdjOpposite('CAPITAL');
    setAdjAmount('');
    setAdjNote('');
    setAdjRef('');
    setAdjReceipt('');
    setAdjPin('');
    setAdjError('');
    setAdjModalOpen(true);
  };

  const handleReasonCategoryChange = (nextCat: BalanceAdjustmentReasonCategory) => {
    setAdjCategory(nextCat);
    setAdjError('');
    if (nextCat === 'Owner Capital Injection') {
      setAdjAccount('CASH');
      setAdjDirection('INCREASE');
    } else if (nextCat === 'Owner Drawings') {
      setAdjAccount('CASH');
      setAdjDirection('DECREASE');
    } else if (nextCat === 'Cash Deposit to Bank') {
      setAdjAccount('CASH');
      setAdjDirection('DECREASE');
    } else if (nextCat === 'Bank Withdrawal to Cash') {
      setAdjAccount('BANK');
      setAdjDirection('DECREASE');
    } else if (nextCat === 'EcoCash to Cash') {
      setAdjAccount('MOBILE');
      setAdjDirection('DECREASE');
    } else if (nextCat === 'Cash to EcoCash') {
      setAdjAccount('CASH');
      setAdjDirection('DECREASE');
    } else if (nextCat === 'Loan Received') {
      setAdjAccount('BANK');
      setAdjDirection('INCREASE');
    } else if (nextCat === 'Loan Repayment') {
      setAdjAccount('BANK');
      setAdjDirection('DECREASE');
    } else {
      setAdjOpposite('CAPITAL');
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptPhoto(file);
      setAdjReceipt(compressed);
    } catch {
      setAdjError('Failed to process receipt photo.');
    }
  };

  const needsOwnerPinInModal = isOwnerAdmin || adjPreview.goesNegativeAccounts.length > 0;

  const handleCreateAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdjError('');
    const res = createBalanceAdjustment({
      effectiveDate: adjDate,
      reasonCategory: adjCategory,
      primaryAccount: adjAccount,
      direction: adjDirection,
      amountUsd: Number(adjAmount) || 0,
      oppositeAccount: adjOpposite,
      note: adjNote,
      referenceNo: adjRef,
      receiptPhotoDataUrl: adjReceipt || undefined,
      ownerPin: adjPin,
    });
    if (!res.ok) {
      setAdjError(res.error || 'Could not save adjustment.');
      return;
    }
    setAdjModalOpen(false);
    setBannerMsg({
      ok: true,
      text:
        res.record?.approvalStatus === 'APPROVED'
          ? `Adjustment ${res.record.adjustmentNumber} saved and applied to Balance Sheet.`
          : `Adjustment ${res.record?.adjustmentNumber} submitted for Owner approval (pending).`,
    });
  };

  const handleAuditActionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalModal) return;
    setActionErr('');
    if (approvalModal.mode === 'APPROVE') {
      const res = approveBalanceAdjustment(approvalModal.record.id, actionPin);
      if (!res.ok) {
        setActionErr(res.error || 'Approval failed.');
        return;
      }
      setBannerMsg({
        ok: true,
        text: `${approvalModal.record.adjustmentNumber} approved and applied to Balance Sheet.`,
      });
    } else if (approvalModal.mode === 'REJECT') {
      if (!actionReason.trim()) {
        setActionErr('Rejection reason is required.');
        return;
      }
      const res = rejectBalanceAdjustment(approvalModal.record.id, actionPin, actionReason);
      if (!res.ok) {
        setActionErr(res.error || 'Rejection failed.');
        return;
      }
      setBannerMsg({
        ok: true,
        text: `${approvalModal.record.adjustmentNumber} rejected (audit record kept).`,
      });
    } else {
      const res = reverseBalanceAdjustment(approvalModal.record.id, actionPin, actionReason);
      if (!res.ok) {
        setActionErr(res.error || 'Reversal failed.');
        return;
      }
      setBannerMsg({
        ok: true,
        text: `Reversed ${approvalModal.record.adjustmentNumber} via ${res.record?.adjustmentNumber}. Balances restored.`,
      });
    }
    setApprovalModal(null);
    setActionPin('');
    setActionReason('');
  };

  const renderChannelRow = (
    key: 'CASH' | 'BANK' | 'MOBILE',
    label: string,
    breakdown: BalanceChannelBreakdown
  ) => {
    const isOpen = expandedChannel === key;
    return (
      <div className="border border-neutral-800 print:border-neutral-300 rounded-xl overflow-hidden bg-neutral-950/60 print:bg-white">
        <button
          type="button"
          onClick={() => setExpandedChannel((prev) => (prev === key ? null : key))}
          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-neutral-900/80 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-neutral-200 print:text-black">{label}</span>
              {isOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-emerald-400 print:hidden" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500 print:hidden" />
              )}
            </div>
            <div className="text-[11px] text-neutral-400 print:text-neutral-600 font-mono tabular-nums mt-0.5">
              Open {formatUsd(breakdown.opening)} · +{formatUsd(breakdown.increases)} · -
              {formatUsd(breakdown.decreases)}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div
              className={`font-mono tabular-nums font-bold ${
                breakdown.closing < 0
                  ? 'text-rose-400 print:text-black'
                  : 'text-white print:text-black'
              }`}
            >
              {formatUsd(breakdown.closing)}
            </div>
            <div className="text-[10px] text-emerald-400/90 print:hidden">
              {isOpen ? 'Hide breakdown' : 'Tap for breakdown'}
            </div>
          </div>
        </button>

        {isOpen && (
          <div className="px-3 pb-3 pt-2 border-t border-neutral-800/80 bg-neutral-900/70 text-[11px] space-y-1">
            <div className="flex justify-between text-neutral-300">
              <span>Opening Balance (Locked Setup)</span>
              <span className="font-mono">{formatUsd(breakdown.opening)}</span>
            </div>
            <div className="flex justify-between text-emerald-300">
              <span>+ Sales Receipts</span>
              <span className="font-mono">+{formatUsd(breakdown.salesReceipts)}</span>
            </div>
            <div className="flex justify-between text-emerald-300">
              <span>+ Customer Debt Payments Received</span>
              <span className="font-mono">+{formatUsd(breakdown.customerPayments)}</span>
            </div>
            <div className="flex justify-between text-emerald-300">
              <span>+ Approved Adjustments / Transfers In</span>
              <span className="font-mono">+{formatUsd(breakdown.adjustmentsIn)}</span>
            </div>
            <div className="flex justify-between text-rose-300">
              <span>- Supplier Payments Paid</span>
              <span className="font-mono">-{formatUsd(breakdown.supplierPayments)}</span>
            </div>
            <div className="flex justify-between text-rose-300">
              <span>- Paid Expenses</span>
              <span className="font-mono">-{formatUsd(breakdown.expensesPaid)}</span>
            </div>
            <div className="flex justify-between text-rose-300">
              <span>- Owner Drawings Out</span>
              <span className="font-mono">-{formatUsd(breakdown.drawingsOut)}</span>
            </div>
            <div className="flex justify-between text-rose-300">
              <span>- Other Adjustments / Transfers Out</span>
              <span className="font-mono">-{formatUsd(breakdown.adjustmentsOut)}</span>
            </div>
            <div className="flex justify-between font-bold text-white border-t border-neutral-800 pt-1.5 mt-1">
              <span>= Calculated Closing Balance</span>
              <span className="font-mono text-emerald-400">{formatUsd(breakdown.closing)}</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Header & Exports */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        {!embedded ? (
          <div>
            <h1 className="text-[18px] font-bold text-white">Balance Sheet</h1>
            <p className="text-[12px] text-neutral-400">
              Locked Opening Balances, Verified Adjustments &amp; Permanent Audit Trail
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <h2 className="text-[15px] font-bold text-white">Balance Sheet</h2>
          </div>
        )}

        <ReportExportBar
          onExportPdf={() =>
            subTab === 'AUDIT'
              ? downloadBalanceAuditPdf(
                  filteredAuditRecords,
                  shopProfile,
                  `Filtered Audit Records: ${filteredAuditRecords.length}`
                )
              : downloadBalanceSheetPdf(bs, shopProfile, balanceAdjustments)
          }
          onExportExcel={() =>
            subTab === 'AUDIT'
              ? downloadBalanceAuditToExcel(filteredAuditRecords, shopProfile.shopName)
              : downloadBalanceSheetToExcel(bs, shopProfile.shopName, balanceAdjustments)
          }
          onExportCsv={() =>
            subTab === 'AUDIT'
              ? downloadBalanceAuditToCsv(filteredAuditRecords, shopProfile.shopName)
              : downloadBalanceSheetToCsv(bs, shopProfile.shopName)
          }
        />
      </div>

      {/* Sub-Tabs & Primary Action */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-2xl p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('SHEET')}
            className={`min-h-[36px] px-3 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'SHEET'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Balance Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('AUDIT')}
            className={`min-h-[36px] px-3 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === 'AUDIT'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-950 text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Adjustment History / Audit Trail</span>
            <span className="px-1.5 py-0.5 rounded-md bg-neutral-800 text-[10px] font-mono text-neutral-300">
              {balanceAdjustments.length}
            </span>
            {pendingRecords.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-extrabold">
                {pendingRecords.length} Pending
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={openNewAdjustmentModal}
          className="min-h-[36px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Adjustment</span>
        </button>
      </div>

      {bannerMsg && (
        <div
          className={`print:hidden rounded-xl px-3 py-2 text-[12px] flex items-center justify-between gap-2 border ${
            bannerMsg.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {bannerMsg.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {subTab === 'SHEET' ? (
        <>
          {/* Date Filter, Opening Setup Toggle & Balance Status */}
          <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-end justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="text-[11px] text-neutral-400 block mb-1">As At Date</label>
                <input
                  type="date"
                  value={asAtDate}
                  onChange={(e) => setAsAtDate(e.target.value)}
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>

              {(activePermissions.canManageSettings || shopProfile.openingBalancesLocked) && (
                <button
                  type="button"
                  onClick={handleOpenSetupToggle}
                  className="min-h-[38px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {shopProfile.openingBalancesLocked ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {shopProfile.openingBalancesLocked
                      ? 'Opening Balances (Locked)'
                      : 'Set & Lock Opening Balances'}
                  </span>
                </button>
              )}
            </div>

            {/* Balance Status Indicator */}
            <div
              className={`px-3 py-2 rounded-xl border font-bold flex items-center gap-2 ${
                bs.isBalanced
                  ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-600 text-rose-300'
              }`}
            >
              {bs.isBalanced ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>BALANCED</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>NOT BALANCED (Diff: {formatUsd(Math.abs(bs.difference))})</span>
                </>
              )}
            </div>
          </div>

          {/* Opening Balances Setup / Locked Read-Only Panel */}
          {showOpeningSetup && (
            <div className="print:hidden bg-neutral-900 border border-neutral-700 rounded-2xl p-3.5 space-y-3 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {shopProfile.openingBalancesLocked ? (
                    <Lock className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Unlock className="w-4 h-4 text-amber-400" />
                  )}
                  <span className="font-bold text-white">
                    Opening Balances, Capital &amp; Drawings
                  </span>
                </div>

                {shopProfile.openingBalancesLocked ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-300 text-[11px] font-bold">
                    Locked by {shopProfile.openingBalancesLockedBy || 'Owner'} on{' '}
                    {shopProfile.openingBalancesLockedAt
                      ? new Date(shopProfile.openingBalancesLockedAt).toLocaleString()
                      : '—'}
                  </span>
                ) : (
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                      openingDraftCheck.isBalanced
                        ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                        : 'bg-rose-950/70 border-rose-700 text-rose-300'
                    }`}
                  >
                    {openingDraftCheck.isBalanced
                      ? `OPENING BALANCED ($${openingDraftCheck.assets.toFixed(2)})`
                      : `NOT BALANCED (Assets $${openingDraftCheck.assets.toFixed(2)} vs Equity $${openingDraftCheck.equity.toFixed(2)} · Diff $${Math.abs(openingDraftCheck.diff).toFixed(2)})`}
                  </span>
                )}
              </div>

              {shopProfile.openingBalancesLocked || !isOwnerAdmin ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      { label: 'Opening Cash', val: Number(shopProfile.openingCashUsd ?? 0) },
                      { label: 'Opening Bank', val: Number(shopProfile.openingBankUsd ?? 0) },
                      {
                        label: 'Opening Mobile Money',
                        val: Number(shopProfile.openingMobileMoneyUsd ?? 0),
                      },
                      {
                        label: 'Opening Capital',
                        val: Number(shopProfile.openingCapitalUsd ?? 0),
                      },
                      { label: 'Opening Drawings', val: Number(shopProfile.drawingsUsd ?? 0) },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] text-neutral-400">
                          <span>{item.label}</span>
                          <Lock className="w-3 h-3 text-neutral-500" />
                        </div>
                        <div className="font-mono font-bold text-white mt-0.5 text-[13px]">
                          {formatUsd(item.val)}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
                    <span>
                      {shopProfile.openingBalancesLocked
                        ? 'Opening balances are locked. Use "+ New Adjustment" to record new capital, drawings, loans, or transfers.'
                        : 'Only the Shop Owner / Admin can set and lock initial opening balances.'}
                    </span>

                    {shopProfile.openingBalancesLocked && isOwnerAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockPin('');
                          setUnlockReason('');
                          setUnlockErr('');
                          setUnlockOpen(true);
                        }}
                        className="min-h-[34px] px-3 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-600/60 text-amber-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock for Correction (Owner PIN)</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLockOpeningSubmit} className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Opening Cash
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={openCash}
                        onChange={(e) => setOpenCash(e.target.value)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Opening Bank
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={openBank}
                        onChange={(e) => setOpenBank(e.target.value)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Opening Mobile Money
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={openMobile}
                        onChange={(e) => setOpenMobile(e.target.value)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Opening Capital
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={openCap}
                        onChange={(e) => setOpenCap(e.target.value)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-400 block mb-1">
                        Opening Drawings
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={openDraw}
                        onChange={(e) => setOpenDraw(e.target.value)}
                        className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                  </div>

                  {lockError && (
                    <div className="bg-rose-950/60 border border-rose-700 rounded-xl px-3 py-2 text-rose-200 font-semibold">
                      {lockError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-neutral-400">
                      First-time setup: Opening Cash + Bank + Mobile must equal Opening Capital
                      {Number(openDraw) > 0 ? ' less Opening Drawings' : ''}. Locking protects
                      opening figures from accidental edits.
                    </span>
                    <button
                      type="submit"
                      disabled={!openingDraftCheck.isBalanced}
                      className={`min-h-[38px] px-4 rounded-xl font-bold flex items-center gap-1.5 ${
                        openingDraftCheck.isBalanced
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                          : 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Save &amp; Lock</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Print-only Header */}
          <div className="hidden print:block border-b border-neutral-300 pb-2 text-black">
            <h1 className="text-[18px] font-bold">
              {shopProfile.shopName || 'Muso Pos'} — Balance Sheet
            </h1>
            <p className="text-[12px]">
              As At: {bs.asAtDate} · Status:{' '}
              {bs.isBalanced
                ? 'BALANCED'
                : `NOT BALANCED (Diff: ${formatUsd(Math.abs(bs.difference))})`}
            </p>
          </div>

          {/* Balance Sheet Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[13px] print:text-black">
            {/* ASSETS */}
            <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-neutral-800 print:border-neutral-300 pb-2">
                <span className="text-[13px] font-extrabold uppercase tracking-wide text-emerald-400 print:text-black">
                  Assets
                </span>
                <span className="text-[11px] text-neutral-400 print:hidden">
                  Calculated (tap row for breakdown)
                </span>
              </div>

              <div className="space-y-2">
                {renderChannelRow('CASH', 'Cash on Hand', bs.cashBreakdown)}
                {renderChannelRow('BANK', 'Bank', bs.bankBreakdown)}
                {renderChannelRow('MOBILE', 'Mobile Money', bs.mobileBreakdown)}

                <div className="flex justify-between px-1 pt-1">
                  <span className="text-neutral-300 print:text-black">
                    Stock at Cost (Closing Stock)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-white print:text-black">
                    {formatUsd(bs.stockAtCost)}
                  </span>
                </div>
                <div className="flex justify-between px-1">
                  <span className="text-neutral-300 print:text-black">
                    Customer Balances (what customers owe you)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-300 print:text-black">
                    {formatUsd(bs.customerBalances)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[15px]">
                <span className="font-extrabold text-white print:text-black">Total Assets</span>
                <span className="font-mono tabular-nums font-extrabold text-emerald-400 print:text-black">
                  {formatUsd(bs.totalAssets)}
                </span>
              </div>
            </div>

            {/* LIABILITIES + EQUITY */}
            <div className="space-y-3">
              <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
                <div className="text-[13px] font-extrabold uppercase tracking-wide text-amber-400 print:text-black border-b border-neutral-800 print:border-neutral-300 pb-2">
                  Liabilities
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">
                      Supplier Balances (what you owe suppliers)
                    </span>
                    <span className="font-mono tabular-nums font-bold text-amber-300 print:text-black">
                      {formatUsd(bs.supplierBalances)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">
                      Unpaid Expenses / Accruals
                    </span>
                    <span className="font-mono tabular-nums font-bold text-amber-300 print:text-black">
                      {formatUsd(bs.unpaidExpensesAccruals)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">Loans Payable</span>
                    <span className="font-mono tabular-nums font-bold text-amber-300 print:text-black">
                      {formatUsd(bs.loansPayable)}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[14px]">
                  <span className="font-extrabold text-white print:text-black">
                    Total Liabilities
                  </span>
                  <span className="font-mono tabular-nums font-extrabold text-amber-400 print:text-black">
                    {formatUsd(bs.totalLiabilities)}
                  </span>
                </div>
              </div>

              <div className="bg-neutral-900 print:bg-white border border-neutral-800 print:border-neutral-300 rounded-2xl p-4 space-y-2.5">
                <div className="text-[13px] font-extrabold uppercase tracking-wide text-sky-400 print:text-black border-b border-neutral-800 print:border-neutral-300 pb-2">
                  Equity
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">Opening Capital</span>
                    <span className="font-mono tabular-nums font-bold text-white print:text-black">
                      {formatUsd(bs.openingCapital)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">
                      Add: Capital Injections
                    </span>
                    <span className="font-mono tabular-nums font-bold text-emerald-300 print:text-black">
                      +{formatUsd(bs.capitalInjections)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">Less: Drawings</span>
                    <span className="font-mono tabular-nums font-bold text-rose-300 print:text-black">
                      ({formatUsd(bs.drawings)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-300 print:text-black">
                      Add: Net Profit (from P&amp;L)
                    </span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        bs.netProfitForPeriod >= 0
                          ? 'text-emerald-400 print:text-black'
                          : 'text-rose-400'
                      }`}
                    >
                      {formatUsd(bs.netProfitForPeriod)}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between items-center border-t border-neutral-800 print:border-neutral-400 pt-2.5 text-[14px]">
                  <span className="font-extrabold text-white print:text-black">
                    Closing Capital (Total Equity)
                  </span>
                  <span className="font-mono tabular-nums font-extrabold text-sky-400 print:text-black">
                    {formatUsd(bs.closingCapital)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Equation Check Summary Row */}
          <div
            className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-2 text-[14px] ${
              bs.isBalanced
                ? 'bg-emerald-950/35 border-emerald-700/70'
                : 'bg-rose-950/35 border-rose-700/70'
            } print:bg-neutral-100 print:border-neutral-400 print:text-black`}
          >
            <div className="space-y-0.5">
              <div className="font-extrabold text-white print:text-black">
                Check: Total Assets ({formatUsd(bs.totalAssets)}) = Total Liabilities + Equity (
                {formatUsd(bs.totalLiabilitiesAndEquity)})
              </div>
              {!bs.isBalanced && (
                <div className="text-[12px] text-rose-300 print:text-black font-semibold">
                  Difference: {formatUsd(bs.difference)} (Create a correction adjustment or lock
                  opening balances so Assets = Liabilities + Equity)
                </div>
              )}
            </div>
            <div
              className={`text-[15px] font-extrabold font-mono ${
                bs.isBalanced
                  ? 'text-emerald-400 print:text-black'
                  : 'text-rose-400 print:text-black'
              }`}
            >
              {bs.isBalanced
                ? 'BALANCED'
                : `NOT BALANCED (Diff: ${formatUsd(Math.abs(bs.difference))})`}
            </div>
          </div>
        </>
      ) : (
        /* AUDIT TRAIL / ADJUSTMENT HISTORY TAB */
        <div className="space-y-3">
          {/* Pending Approvals Queue */}
          {pendingRecords.length > 0 && (
            <div className="bg-amber-950/25 border border-amber-700/70 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-bold text-amber-300">
                  <Clock className="w-4 h-4" />
                  <span>Pending Approvals ({pendingRecords.length})</span>
                </div>
                <span className="text-[11px] text-amber-200/80">
                  Pending adjustments do NOT affect balances until Owner approves with PIN.
                </span>
              </div>

              <div className="space-y-2">
                {pendingRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-[12px]"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-amber-300">
                          {rec.adjustmentNumber}
                        </span>
                        <span className="font-bold text-white">{rec.reasonCategory}</span>
                        <span className="font-mono font-extrabold text-emerald-400">
                          {formatUsd(rec.amountUsd)}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-300">
                        {rec.legs.map((l) => (
                          <span key={l.account} className="mr-3">
                            {formatBalanceAccountLabel(l.account)}{' '}
                            <strong
                              className={
                                l.direction === 'INCREASE' ? 'text-emerald-400' : 'text-rose-400'
                              }
                            >
                              {l.direction === 'INCREASE' ? '+' : '-'}
                              {formatUsd(l.amountUsd)}
                            </strong>
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        Note: {rec.note} · Submitted by {rec.doneByName} ({rec.doneByRole}) on{' '}
                        {new Date(rec.createdAt).toLocaleString()}
                      </div>
                    </div>

                    {isOwnerAdmin ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActionPin('');
                            setActionReason('');
                            setActionErr('');
                            setApprovalModal({ mode: 'APPROVE', record: rec });
                          }}
                          className="min-h-[34px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionPin('');
                            setActionReason('');
                            setActionErr('');
                            setApprovalModal({ mode: 'REJECT', record: rec });
                          }}
                          className="min-h-[34px] px-3 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-700 text-rose-200 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-900/40 border border-amber-700 text-amber-300 text-[11px] font-bold">
                        Awaiting Owner Approval
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="print:hidden bg-neutral-900 border border-neutral-800 rounded-2xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Account</label>
              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="ALL">All Accounts</option>
                <option value="CASH">Cash</option>
                <option value="BANK">Bank</option>
                <option value="MOBILE">Mobile Money</option>
                <option value="CAPITAL">Capital</option>
                <option value="DRAWINGS">Drawings</option>
                <option value="LOANS_PAYABLE">Loans Payable</option>
                <option value="OPENING_LOCK">Opening Lock / Unlock</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">From Date</label>
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => setFilterDateFrom(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">To Date</label>
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => setFilterDateTo(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Done By User</label>
              <select
                value={filterUserId}
                onChange={(e) => setFilterUserId(e.target.value)}
                className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              >
                <option value="ALL">All Users</option>
                {uniqueActors.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Permanent Audit Ledger */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                <span>Permanent Audit Trail ({filteredAuditRecords.length})</span>
              </div>
              <span className="text-[11px] text-neutral-400">
                Audit records cannot be edited or deleted. Use Reverse with Owner PIN if needed.
              </span>
            </div>

            {filteredAuditRecords.length === 0 ? (
              <div className="text-center py-8 text-[12px] text-neutral-500">
                No audit trail entries match your filter yet.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredAuditRecords.map((rec) => {
                  const reversible = isOwnerAdmin && isReversibleAdjustment(rec);
                  return (
                    <div
                      key={rec.id}
                      className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2 text-[12px]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-extrabold text-emerald-400">
                            {rec.adjustmentNumber}
                          </span>
                          <span className="font-bold text-white">{rec.reasonCategory}</span>

                          {rec.eventType === 'LOCK_OPENING' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-700 text-emerald-300 text-[10px] font-bold">
                              LOCK
                            </span>
                          )}
                          {rec.eventType === 'UNLOCK_OPENING' && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-950/70 border border-amber-700 text-amber-300 text-[10px] font-bold">
                              UNLOCK
                            </span>
                          )}
                          {rec.eventType === 'REVERSAL' && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-950/70 border border-sky-700 text-sky-300 text-[10px] font-bold">
                              REVERSAL of {rec.reversalOfAdjNumber}
                            </span>
                          )}
                          {rec.approvalStatus === 'PENDING' && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-950/70 border border-amber-700 text-amber-300 text-[10px] font-bold">
                              PENDING
                            </span>
                          )}
                          {rec.approvalStatus === 'REJECTED' && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-950/70 border border-rose-700 text-rose-300 text-[10px] font-bold">
                              REJECTED
                            </span>
                          )}
                          {rec.isReversed && (
                            <span className="px-2 py-0.5 rounded-md bg-neutral-800 border border-neutral-600 text-neutral-300 text-[10px] font-bold">
                              Reversed by {rec.reversedByAdjNumber}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-[14px] text-white">
                            {formatUsd(rec.amountUsd || 0)}
                          </span>
                          {reversible && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionPin('');
                                setActionReason('');
                                setActionErr('');
                                setApprovalModal({ mode: 'REVERSE', record: rec });
                              }}
                              className="min-h-[30px] px-2.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3 text-amber-400" />
                              <span>Reverse</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Account Legs Before -> After */}
                      {rec.legs && rec.legs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {rec.legs.map((leg, idx) => (
                            <div
                              key={`${rec.id}-${leg.account}-${idx}`}
                              className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-1.5">
                                {leg.direction === 'INCREASE' ? (
                                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <ArrowDownLeft className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                )}
                                <span className="font-semibold text-neutral-200">
                                  {formatBalanceAccountLabel(leg.account)}
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    leg.direction === 'INCREASE'
                                      ? 'text-emerald-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {leg.direction === 'INCREASE' ? '+' : '-'}
                                  {formatUsd(leg.amountUsd)}
                                </span>
                              </div>
                              <div className="font-mono text-neutral-400">
                                {formatUsd(leg.balanceBeforeUsd)} →{' '}
                                <span className="text-white font-bold">
                                  {formatUsd(leg.balanceAfterUsd)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="text-neutral-300">
                        <span className="text-neutral-500">Note:</span> {rec.note}
                        {rec.referenceNo && (
                          <span className="ml-2 text-neutral-400 font-mono">
                            [Ref: {rec.referenceNo}]
                          </span>
                        )}
                      </div>

                      {rec.rejectionReason && (
                        <div className="text-rose-300 text-[11px]">
                          Rejection Reason: {rec.rejectionReason}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400 border-t border-neutral-900 pt-1.5">
                        <div>
                          Effective: <span className="font-mono">{rec.effectiveDate}</span> · Recorded:{' '}
                          {new Date(rec.createdAt).toLocaleString()} · Done by:{' '}
                          <span className="text-neutral-200 font-semibold">
                            {rec.doneByName} ({rec.doneByRole})
                          </span>
                          {rec.approvedByName && (
                            <>
                              {' '}
                              · Approved by:{' '}
                              <span className="text-emerald-300 font-semibold">
                                {rec.approvedByName}
                              </span>
                            </>
                          )}
                        </div>

                        {rec.receiptPhotoDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceiptUrl(rec.receiptPhotoDataUrl || null)}
                            className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-sky-300 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Receipt</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* UNLOCK OPENING BALANCES MODAL */}
      {unlockOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleUnlockSubmit}
            className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[12px]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white text-[14px]">
                <Unlock className="w-4 h-4 text-amber-400" />
                <span>Unlock Opening Balances for Correction</span>
              </div>
              <button
                type="button"
                onClick={() => setUnlockOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-neutral-400">
              Unlocking opening balances requires Owner PIN and a written reason. An immutable
              audit record will be created.
            </p>
            <div>
              <label className="text-[11px] text-neutral-300 block mb-1">
                Written Reason for Unlock (Required)
              </label>
              <textarea
                rows={2}
                required
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="e.g. Initial bank statement showed $1,250 instead of $1,200"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-300 block mb-1">Owner PIN</label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={unlockPin}
                onChange={(e) => setUnlockPin(e.target.value)}
                placeholder="Enter Owner PIN"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>
            {unlockErr && (
              <div className="bg-rose-950/60 border border-rose-700 rounded-xl px-3 py-2 text-rose-200 font-semibold">
                {unlockErr}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUnlockOpen(false)}
                className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[36px] px-4 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer"
              >
                Unlock &amp; Record Audit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* + NEW ADJUSTMENT MODAL */}
      {adjModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleCreateAdjustmentSubmit}
            className="w-full max-w-lg bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[12px] my-auto"
          >
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <div className="font-bold text-white text-[14px] flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                <span>New Balance Adjustment</span>
              </div>
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">Date</label>
                <input
                  type="date"
                  value={adjDate}
                  onChange={(e) => setAdjDate(e.target.value)}
                  className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">Reason Category</label>
                <select
                  value={adjCategory}
                  onChange={(e) =>
                    handleReasonCategoryChange(e.target.value as BalanceAdjustmentReasonCategory)
                  }
                  className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  {BALANCE_ADJUSTMENT_REASONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Account / Direction / Opposite Account Controls */}
            {isChannelChoiceCategory(adjCategory) && (
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">
                  {adjCategory === 'Owner Capital Injection' || adjCategory === 'Loan Received'
                    ? 'Money Received Into'
                    : 'Money Paid Out From'}
                </label>
                <select
                  value={adjAccount as CashChannelAccount}
                  onChange={(e) => setAdjAccount(e.target.value as CashChannelAccount)}
                  className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                >
                  <option value="CASH">Cash on Hand</option>
                  <option value="BANK">Bank</option>
                  <option value="MOBILE">Mobile Money</option>
                </select>
              </div>
            )}

            {isTransferCategory(adjCategory) && (
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-[11px] text-neutral-300">
                Transfer entry automatically decreases source channel and increases destination
                channel without changing Capital.
              </div>
            )}

            {!isChannelChoiceCategory(adjCategory) && !isTransferCategory(adjCategory) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-neutral-300 block mb-1">Account</label>
                  <select
                    value={adjAccount}
                    onChange={(e) => setAdjAccount(e.target.value as BalanceAccountType)}
                    className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK">Bank</option>
                    <option value="MOBILE">Mobile Money</option>
                    <option value="CAPITAL">Capital</option>
                    <option value="DRAWINGS">Drawings</option>
                    <option value="LOANS_PAYABLE">Loans Payable</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-neutral-300 block mb-1">Type</label>
                  <select
                    value={adjDirection}
                    onChange={(e) => setAdjDirection(e.target.value as 'INCREASE' | 'DECREASE')}
                    className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                  >
                    <option value="INCREASE">Increase (+)</option>
                    <option value="DECREASE">Decrease (-)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-neutral-300 block mb-1">
                    Opposite Account
                  </label>
                  <select
                    value={adjOpposite}
                    onChange={(e) => setAdjOpposite(e.target.value as CorrectionOppositeAccount)}
                    className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                  >
                    <option value="CAPITAL">Capital (Balanced)</option>
                    <option value="CASH">Cash (Balanced)</option>
                    <option value="BANK">Bank (Balanced)</option>
                    <option value="MOBILE">Mobile Money (Balanced)</option>
                    <option value="DRAWINGS">Drawings (Balanced)</option>
                    <option value="LOANS_PAYABLE">Loans Payable (Balanced)</option>
                    <option value="NONE">Single-Sided (Reconciliation)</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">Amount (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">
                  Reference No (Optional)
                </label>
                <input
                  type="text"
                  value={adjRef}
                  onChange={(e) => setAdjRef(e.target.value)}
                  placeholder="e.g. DEP-2041 / EC-992"
                  className="w-full min-h-[36px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 block mb-1">
                Note / Documentation (Required)
              </label>
              <textarea
                rows={2}
                required
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                placeholder="Explain why this balance is being increased or decreased..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-neutral-300 block mb-1">
                Receipt / Supporting Photo (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[34px] px-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer">
                  <FileImage className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{adjReceipt ? 'Replace Photo' : 'Attach Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptUpload}
                    className="hidden"
                  />
                </label>
                {adjReceipt && (
                  <>
                    <img
                      src={adjReceipt}
                      alt="Receipt preview"
                      className="h-9 w-9 rounded-lg object-cover border border-neutral-700"
                    />
                    <button
                      type="button"
                      onClick={() => setAdjReceipt('')}
                      className="text-rose-400 text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Live Impact Preview */}
            {adjPreview.legs.length > 0 && (
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-neutral-300">
                    Live Balance Preview
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                      adjPreview.projectedIsBalanced
                        ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700'
                        : 'bg-rose-950/70 text-rose-300 border border-rose-700'
                    }`}
                  >
                    {adjPreview.projectedIsBalanced
                      ? 'BALANCED'
                      : `NOT BALANCED (Diff: ${formatUsd(Math.abs(adjPreview.projectedDifference))})`}
                  </span>
                </div>

                {adjPreview.legs.map((leg, i) => (
                  <div
                    key={`${leg.account}-${i}`}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="text-neutral-300">
                      {formatBalanceAccountLabel(leg.account)} (
                      <span
                        className={
                          leg.direction === 'INCREASE' ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {leg.direction === 'INCREASE' ? '+' : '-'}
                        {formatUsd(leg.amountUsd)}
                      </span>
                      )
                    </span>
                    <span className="font-mono">
                      {formatUsd(leg.balanceBeforeUsd)} →{' '}
                      <strong
                        className={
                          leg.balanceAfterUsd < 0 ? 'text-rose-400' : 'text-emerald-300'
                        }
                      >
                        {formatUsd(leg.balanceAfterUsd)}
                      </strong>
                    </span>
                  </div>
                ))}

                {adjPreview.goesNegativeAccounts.length > 0 && (
                  <div className="text-[11px] text-amber-300 font-semibold pt-1">
                    Warning: Balance would go negative (
                    {adjPreview.goesNegativeAccounts
                      .map((g) => `${formatBalanceAccountLabel(g.account)}: ${formatUsd(g.newBalance)}`)
                      .join(', ')}
                    ). Owner PIN required.
                  </div>
                )}
              </div>
            )}

            {needsOwnerPinInModal ? (
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">
                  Owner PIN (Required)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={adjPin}
                  onChange={(e) => setAdjPin(e.target.value)}
                  placeholder="Enter Owner PIN to confirm"
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
              </div>
            ) : (
              <div className="bg-amber-950/30 border border-amber-700/60 rounded-xl px-3 py-2 text-[11px] text-amber-200">
                Staff submission: This adjustment will be saved as{' '}
                <strong>PENDING Approval</strong> and will update Balance Sheet totals after Owner
                approves with PIN.
              </div>
            )}

            {adjError && (
              <div className="bg-rose-950/60 border border-rose-700 rounded-xl px-3 py-2 text-rose-200 font-semibold">
                {adjError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                className="min-h-[38px] px-3.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
              >
                {isOwnerAdmin ? 'Save Adjustment' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* APPROVE / REJECT / REVERSE PIN MODAL */}
      {approvalModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleAuditActionSubmit}
            className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[12px]"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-white text-[14px]">
                {approvalModal.mode === 'APPROVE'
                  ? `Approve ${approvalModal.record.adjustmentNumber}`
                  : approvalModal.mode === 'REJECT'
                  ? `Reject ${approvalModal.record.adjustmentNumber}`
                  : `Reverse ${approvalModal.record.adjustmentNumber}`}
              </div>
              <button
                type="button"
                onClick={() => setApprovalModal(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-[11px] space-y-1">
              <div className="font-bold text-white">
                {approvalModal.record.reasonCategory} · {formatUsd(approvalModal.record.amountUsd)}
              </div>
              <div className="text-neutral-400">Note: {approvalModal.record.note}</div>
            </div>

            {(approvalModal.mode === 'REJECT' || approvalModal.mode === 'REVERSE') && (
              <div>
                <label className="text-[11px] text-neutral-300 block mb-1">
                  {approvalModal.mode === 'REVERSE'
                    ? 'Reason for Reversal (Required)'
                    : 'Reason for Rejection (Required)'}
                </label>
                <textarea
                  rows={2}
                  required
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder={
                    approvalModal.mode === 'REVERSE'
                      ? 'e.g. Entered duplicate capital injection by mistake'
                      : 'e.g. Wrong receipt attached'
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 py-2 text-white"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] text-neutral-300 block mb-1">Owner PIN</label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={actionPin}
                onChange={(e) => setActionPin(e.target.value)}
                placeholder="Enter Owner PIN"
                className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
              />
            </div>

            {actionErr && (
              <div className="bg-rose-950/60 border border-rose-700 rounded-xl px-3 py-2 text-rose-200 font-semibold">
                {actionErr}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApprovalModal(null)}
                className="min-h-[36px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`min-h-[36px] px-4 rounded-xl font-bold text-white cursor-pointer ${
                  approvalModal.mode === 'REJECT'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : approvalModal.mode === 'REVERSE'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {approvalModal.mode === 'APPROVE'
                  ? 'Confirm & Approve'
                  : approvalModal.mode === 'REJECT'
                  ? 'Confirm Rejection'
                  : 'Confirm Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RECEIPT PHOTO PREVIEW MODAL */}
      {previewReceiptUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewReceiptUrl(null)}
        >
          <div
            className="bg-neutral-900 border border-neutral-700 rounded-2xl p-3 max-w-lg w-full space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-white">Supporting Receipt</span>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewReceiptUrl}
              alt="Supporting receipt"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
