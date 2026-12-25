import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  DollarSign,
  Lock,
  LogOut,
  Monitor,
  Play,
  Receipt,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { Sale } from '../../types/retail';
import { getSalePaymentMeta } from '../../utils/cashTender';
import { formatUsd, round2 } from '../../utils/packUtils';
import { navigateToAppRoute } from '../../utils/publicRoutes';
import { getTodayLocalDateKey, toLocalDateKey } from '../../utils/stockReport';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { PosRegister } from './PosRegister';
import { ReceiptModal } from './ReceiptModal';

type PosTabKey = 'SELL' | 'MY_RECEIPTS' | 'MY_SHIFT';

interface PosWorkspaceProps {
  deniedNotice?: string | null;
  onDismissDenied?: () => void;
}

export const PosWorkspace: React.FC<PosWorkspaceProps> = ({
  deniedNotice,
  onDismissDenied,
}) => {
  const {
    shopProfile,
    activeUser,
    deviceTill,
    saveDeviceTillName,
    sales,
    shifts,
    isOnline,
    isSyncing,
    pendingSync,
    openShift,
    closeShift,
    switchLoginMode,
    logoutUser,
  } = useRetail();

  const [tab, setTab] = useState<PosTabKey>('SELL');
  const [tillInput, setTillInput] = useState(deviceTill?.tillName || '');
  const [tillError, setTillError] = useState('');
  const [receiptQuery, setReceiptQuery] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<Sale | null>(null);

  // My Shift / Cash-Up state
  const [openingDrawerInput, setOpeningDrawerInput] = useState('0');
  const [openingFloatInput, setOpeningFloatInput] = useState('0');
  const [closingCountedInput, setClosingCountedInput] = useState('');
  const [shortageReason, setShortageReason] = useState('');
  const [shiftError, setShiftError] = useState('');
  const [shiftNotice, setShiftNotice] = useState('');

  const canSwitchToBackOffice =
    activeUser?.role === 'ADMIN' || activeUser?.role === 'MANAGER';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const updateHeight = () => {
      const nextHeight = vv ? Math.round(vv.height) : window.innerHeight;
      document.documentElement.style.setProperty('--pos-vvh', `${nextHeight}px`);
    };
    updateHeight();
    vv?.addEventListener('resize', updateHeight);
    vv?.addEventListener('scroll', updateHeight);
    window.addEventListener('resize', updateHeight);
    return () => {
      vv?.removeEventListener('resize', updateHeight);
      vv?.removeEventListener('scroll', updateHeight);
      window.removeEventListener('resize', updateHeight);
      document.documentElement.style.removeProperty('--pos-vvh');
    };
  }, []);

  const pendingCount = pendingSync.length;
  const syncStatus = !isOnline
    ? {
        badgeClass: 'bg-rose-950/70 border-rose-700/80 text-rose-200',
        dotClass: 'bg-rose-500',
        label:
          pendingCount > 0
            ? `Offline - sales will sync (${pendingCount})`
            : 'Offline - sales will sync',
      }
    : isSyncing || pendingCount > 0
    ? {
        badgeClass: 'bg-amber-950/60 border-amber-700/70 text-amber-300',
        dotClass: 'bg-amber-400 animate-pulse',
        label: pendingCount > 0 ? `Syncing (${pendingCount})` : 'Syncing',
      }
    : {
        badgeClass: 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300',
        dotClass: 'bg-emerald-400',
        label: 'Online',
      };

  // Strictly this cashier's receipts ONLY (no cost, no profit, no other cashiers)
  const myReceipts = useMemo(() => {
    if (!activeUser) return [];
    const q = receiptQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (s.cashierId !== activeUser.id) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        (s.note || '').toLowerCase().includes(q) ||
        (s.tillName || '').toLowerCase().includes(q)
      );
    });
  }, [sales, activeUser, receiptQuery]);

  // Strictly this cashier's shifts & shift totals ONLY
  const myShifts = useMemo(() => {
    if (!activeUser) return [];
    return shifts.filter((sh) => sh.cashierId === activeUser.id);
  }, [shifts, activeUser]);

  const myOpenShift = useMemo(
    () => myShifts.find((sh) => sh.status === 'OPEN') || null,
    [myShifts]
  );

  const myShiftSales = useMemo(() => {
    if (!activeUser || !myOpenShift) return [];
    return sales.filter(
      (s) => s.cashierId === activeUser.id && s.shiftId === myOpenShift.id
    );
  }, [sales, activeUser, myOpenShift]);

  const myShiftSummary = useMemo(() => {
    let cashSalesUsd = 0;
    let ecoCashSalesUsd = 0;
    let cardSalesUsd = 0;
    let bankSalesUsd = 0;
    let creditSalesUsd = 0;
    let totalSalesUsd = 0;
    let cashTenderedUsd = 0;
    let cashChangeGivenUsd = 0;

    myShiftSales.forEach((s) => {
      totalSalesUsd = round2(totalSalesUsd + s.totalUsd);
      creditSalesUsd = round2(creditSalesUsd + (s.creditChargedUsd || 0));
      let cashTenders = 0;
      (s.tenders || []).forEach((t) => {
        if (t.method === 'Cash') {
          cashTenders = round2(cashTenders + t.amountUsd);
        } else if (t.method === 'EcoCash') {
          ecoCashSalesUsd = round2(ecoCashSalesUsd + t.amountUsd);
        } else if (t.method === 'Card') {
          cardSalesUsd = round2(cardSalesUsd + t.amountUsd);
        } else if (t.method === 'Bank Transfer') {
          bankSalesUsd = round2(bankSalesUsd + t.amountUsd);
        }
      });
      const saleChangeUsd = round2(Math.max(0, s.changeUsd || 0));
      const netCashForSale = round2(Math.max(0, cashTenders - saleChangeUsd));
      cashTenderedUsd = round2(cashTenderedUsd + cashTenders);
      cashChangeGivenUsd = round2(cashChangeGivenUsd + saleChangeUsd);
      cashSalesUsd = round2(cashSalesUsd + netCashForSale);
    });

    const openingFloat = myOpenShift ? myOpenShift.openingFloatUsd : 0;
    const expectedCashInDrawerUsd = round2(openingFloat + cashSalesUsd);

    return {
      cashSalesUsd,
      cashTenderedUsd,
      cashChangeGivenUsd,
      ecoCashSalesUsd,
      cardSalesUsd,
      bankSalesUsd,
      creditSalesUsd,
      totalSalesUsd,
      expectedCashInDrawerUsd,
    };
  }, [myShiftSales, myOpenShift]);

  const handleSaveTillName = (e: React.FormEvent) => {
    e.preventDefault();
    setTillError('');
    const res = saveDeviceTillName(tillInput);
    if (!res.ok) {
      setTillError(res.error || 'Enter a till name.');
      return;
    }
  };

  const handleBackToBackOffice = () => {
    if (!canSwitchToBackOffice) return;
    const res = switchLoginMode('backoffice');
    if (res.ok) {
      navigateToAppRoute('BACKOFFICE');
    }
  };

  const handleLogout = () => {
    logoutUser();
    navigateToAppRoute('LOGIN');
  };

  const handleStartMyShift = (e: React.FormEvent) => {
    e.preventDefault();
    setShiftError('');
    setShiftNotice('');
    openShift({
      openingCashInDrawerUsd: Math.max(0, Number(openingDrawerInput) || 0),
      floatChangeUsd: Math.max(0, Number(openingFloatInput) || 0),
      businessDate: getTodayLocalDateKey(),
    });
    setOpeningDrawerInput('0');
    setOpeningFloatInput('0');
    setShiftNotice('Shift started for this till.');
  };

  const parsedCounted = closingCountedInput === '' ? NaN : Number(closingCountedInput);
  const hasCounted = !Number.isNaN(parsedCounted) && parsedCounted >= 0;
  const shiftDiffUsd =
    myOpenShift && hasCounted
      ? round2(parsedCounted - myShiftSummary.expectedCashInDrawerUsd)
      : 0;
  const isShiftShort = hasCounted && shiftDiffUsd < -0.009;

  const handleCloseMyShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOpenShift) return;
    if (!hasCounted) {
      setShiftError('Enter counted cash in drawer before closing your shift.');
      return;
    }
    if (isShiftShort && !shortageReason.trim()) {
      setShiftError('Cash is short. Please enter a reason note.');
      return;
    }
    setShiftError('');
    closeShift(myOpenShift.id, parsedCounted, shortageReason.trim());
    setClosingCountedInput('');
    setShortageReason('');
    setShiftNotice('Shift closed and cash-up recorded.');
  };

  const needsTillSetup = !deviceTill?.tillName?.trim();

  return (
    <div className="h-[var(--pos-vvh,100dvh)] overflow-hidden print:h-auto print:overflow-visible bg-neutral-950 print:bg-white text-neutral-100 print:text-black flex flex-col">
      {/* Ultra-compact Single-Row POS Header */}
      <header className="print:hidden shrink-0 bg-neutral-950/95 backdrop-blur-xs border-b border-neutral-800 px-2 sm:px-3 py-1.5 space-y-1.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {canSwitchToBackOffice && (
              <button
                type="button"
                onClick={handleBackToBackOffice}
                aria-label="Back to Back Office"
                title="Back to Back Office"
                className="w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
            <MusoPosMark size={22} customLogoUrl={shopProfile.logoDataUrl || undefined} />
            <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">
              <span className="text-[12px] sm:text-[13px] font-extrabold text-white truncate max-w-[115px] sm:max-w-[220px]">
                {shopProfile.shopName || 'Muso Pos'}
              </span>
              <span className="text-[10px] text-neutral-500 shrink-0">·</span>
              <span className="text-[10px] sm:text-[11px] text-neutral-300 font-semibold truncate max-w-[88px] sm:max-w-[160px]">
                {activeUser?.displayName}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/70 text-[10px] font-bold text-emerald-300 shrink-0">
                <Monitor className="w-2.5 h-2.5 shrink-0" />
                <span>{deviceTill?.tillName || 'Till 1'}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div
              title={syncStatus.label}
              className={`h-7 px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap ${syncStatus.badgeClass}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${syncStatus.dotClass}`} />
              <span className="hidden sm:inline">{syncStatus.label}</span>
              <span className="sm:hidden">
                {!isOnline ? 'Off' : isSyncing || pendingCount > 0 ? `${pendingCount || ''}` : 'On'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
              className="w-7 h-7 sm:w-auto sm:px-2 rounded-lg bg-neutral-900 hover:bg-rose-950/60 border border-neutral-700 hover:border-rose-700 text-[11px] font-bold text-neutral-200 hover:text-rose-200 flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Single-Row Non-Wrapping Tabs */}
        <div className="max-w-6xl mx-auto grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setTab('SELL')}
            className={`h-8 px-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 border cursor-pointer transition-colors whitespace-nowrap overflow-hidden ${
              tab === 'SELL'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <ShoppingCart className="w-3 h-3 shrink-0" />
            <span className="truncate">Sell</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('MY_RECEIPTS')}
            className={`h-8 px-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 border cursor-pointer transition-colors whitespace-nowrap overflow-hidden ${
              tab === 'MY_RECEIPTS'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Receipt className="w-3 h-3 shrink-0" />
            <span className="truncate">My Receipts ({myReceipts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('MY_SHIFT')}
            className={`h-8 px-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 border cursor-pointer transition-colors whitespace-nowrap overflow-hidden ${
              tab === 'MY_SHIFT'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Clock className="w-3 h-3 shrink-0" />
            <span className="truncate">My Shift</span>
          </button>
        </div>
      </header>

      {/* Access Denied Notice Banner (e.g. if Cashier tried /backoffice) */}
      {deniedNotice && (
        <div className="print:hidden shrink-0 bg-rose-950/75 border-b border-rose-700 px-3 py-1.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 text-[11px] font-bold text-rose-200">
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{deniedNotice}</span>
            </div>
            {onDismissDenied && (
              <button
                type="button"
                onClick={onDismissDenied}
                className="p-0.5 text-rose-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Workspace Body */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col w-full max-w-6xl mx-auto px-2 sm:px-3 pt-1.5 print:overflow-visible">
        {tab === 'SELL' && <PosRegister posOnlyMode />}

        {tab === 'MY_RECEIPTS' && (
          <div className="flex-1 min-h-0 overflow-y-auto pb-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-extrabold text-white">
                  My Receipts ({myReceipts.length})
                </h2>
                <p className="text-[12px] text-neutral-400">
                  Showing only sales made by {activeUser?.displayName}. Tap any receipt to print or share.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={receiptQuery}
                  onChange={(e) => setReceiptQuery(e.target.value)}
                  placeholder="Search receipt #, customer..."
                  className="w-full min-h-[38px] bg-neutral-900 border border-neutral-700 rounded-xl pl-9 pr-3 text-[12px] text-white focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            {myReceipts.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center text-[13px] text-neutral-400">
                No receipts recorded under your login yet.
              </div>
            ) : (
              <div className="space-y-2">
                {myReceipts.slice(0, 100).map((s) => {
                  const meta = getSalePaymentMeta(s);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedReceipt(s)}
                      className="w-full text-left bg-neutral-900 hover:bg-neutral-800/80 border border-neutral-800 hover:border-emerald-600/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-[13px] text-white">
                            {s.receiptNumber}
                          </span>
                          <span className="text-[11px] text-neutral-400 font-mono">
                            {new Date(s.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {s.tillName && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 font-semibold">
                              {s.tillName}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-neutral-300 truncate">
                          {s.customerName || 'Walk-in Customer'} · {s.items.length}{' '}
                          {s.items.length === 1 ? 'item' : 'items'} · {meta.methodsLabel} ·{' '}
                          {meta.currencyLabel}
                        </div>
                        {(s.tenders?.length || 0) > 0 && (
                          <div className="text-[11px] font-mono text-neutral-400 truncate">
                            Tendered: {meta.tenderedDisplay}
                            {(s.changeUsd > 0 || meta.hasCashTender) && (
                              <span
                                className={
                                  s.changeUsd > 0 ? 'text-emerald-400 font-semibold' : ''
                                }
                              >
                                {' '}
                                · Change: {meta.changeDisplay}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono font-extrabold text-[14px] text-emerald-400">
                          {formatUsd(s.totalUsd)}
                        </div>
                        <div className="text-[11px] font-semibold text-neutral-400">
                          Reprint / Share &rarr;
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'MY_SHIFT' && (
          <div className="flex-1 min-h-0 overflow-y-auto pb-6 space-y-3">
            <div>
              <h2 className="text-[16px] font-extrabold text-white">My Shift / Cash-Up</h2>
              <p className="text-[12px] text-neutral-400">
                Till: <span className="text-neutral-200 font-semibold">{deviceTill?.tillName || 'Till 1'}</span> · Cashier:{' '}
                <span className="text-neutral-200 font-semibold">{activeUser?.displayName}</span>
              </p>
            </div>

            {shiftNotice && (
              <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-xl px-3 py-2 text-[12px] font-bold">
                {shiftNotice}
              </div>
            )}

            {!myOpenShift ? (
              <form
                onSubmit={handleStartMyShift}
                className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 max-w-md"
              >
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-[14px]">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>Start My Shift</span>
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Opening Cash in Drawer ($)
                  </label>
                  <div className="relative">
                    <DollarSign className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={openingDrawerInput}
                      onChange={(e) => setOpeningDrawerInput(e.target.value)}
                      className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-3 text-white font-mono text-[14px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Float / Change ($)
                  </label>
                  <div className="relative">
                    <DollarSign className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={openingFloatInput}
                      onChange={(e) => setOpeningFloatInput(e.target.value)}
                      className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-8 pr-3 text-white font-mono text-[14px]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold text-[13px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Open My Shift</span>
                </button>
              </form>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
                <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-bold text-white">
                      Current Shift Summary
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-700 text-emerald-300 text-[11px] font-bold">
                      OPEN
                    </span>
                  </div>
                  <div className="text-[12px] text-neutral-400">
                    Opened:{' '}
                    <span className="font-mono text-neutral-200">
                      {new Date(myOpenShift.openedAt).toLocaleString()}
                    </span>{' '}
                    · Date:{' '}
                    <span className="font-mono text-neutral-200">
                      {myOpenShift.businessDate || toLocalDateKey(myOpenShift.openedAt)}
                    </span>
                  </div>

                  <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1.5 text-[12px] font-mono">
                    <div className="flex justify-between text-neutral-300">
                      <span>Opening Float / Drawer</span>
                      <span className="text-white font-bold">
                        {formatUsd(myOpenShift.openingFloatUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-300">
                      <span>My Cash Sales (Net Drawer +)</span>
                      <span className="text-white font-bold">
                        {formatUsd(myShiftSummary.cashSalesUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-400 text-[11px]">
                      <span>Cash Tendered / Change Given</span>
                      <span>
                        {formatUsd(myShiftSummary.cashTenderedUsd)} /{' '}
                        {formatUsd(myShiftSummary.cashChangeGivenUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-300">
                      <span>My EcoCash Sales</span>
                      <span className="text-white font-bold">
                        {formatUsd(myShiftSummary.ecoCashSalesUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-300">
                      <span>My Card / Bank Sales</span>
                      <span className="text-white font-bold">
                        {formatUsd(
                          round2(myShiftSummary.cardSalesUsd + myShiftSummary.bankSalesUsd)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-300">
                      <span>My Credit Sales</span>
                      <span className="text-amber-300 font-bold">
                        {formatUsd(myShiftSummary.creditSalesUsd)}
                      </span>
                    </div>
                    <div className="border-t border-neutral-800 pt-1.5 flex justify-between text-emerald-400 font-bold text-[13px]">
                      <span>My Total Sales ({myShiftSales.length} receipts)</span>
                      <span>{formatUsd(myShiftSummary.totalSalesUsd)}</span>
                    </div>
                    <div className="border-t border-neutral-800 pt-1.5 flex justify-between text-white font-extrabold text-[13px]">
                      <span>Expected Cash in Drawer</span>
                      <span>{formatUsd(myShiftSummary.expectedCashInDrawerUsd)}</span>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleCloseMyShift}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-white font-bold text-[14px]">
                    <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Cash-Up &amp; Close My Shift</span>
                  </div>

                  <div>
                    <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                      Cash Counted in Drawer ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={closingCountedInput}
                      onChange={(e) => {
                        setClosingCountedInput(e.target.value);
                        setShiftError('');
                      }}
                      placeholder="0.00"
                      className="w-full min-h-[44px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono text-[15px]"
                    />
                  </div>

                  {hasCounted && (
                    <div
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between text-[12px] font-mono font-bold ${
                        shiftDiffUsd < -0.009
                          ? 'bg-rose-950/60 border-rose-700 text-rose-300'
                          : 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
                      }`}
                    >
                      <span>Difference ({shiftDiffUsd >= 0 ? 'Over' : 'Short'})</span>
                      <span>
                        {shiftDiffUsd >= 0 ? '+' : ''}
                        {formatUsd(shiftDiffUsd)}
                      </span>
                    </div>
                  )}

                  {isShiftShort && (
                    <div>
                      <label className="text-[12px] text-rose-300 font-semibold block mb-1">
                        Shortage Note *
                      </label>
                      <input
                        type="text"
                        required
                        value={shortageReason}
                        onChange={(e) => {
                          setShortageReason(e.target.value);
                          setShiftError('');
                        }}
                        placeholder="Explain cash shortage..."
                        className="w-full min-h-[40px] bg-neutral-950 border border-rose-700 rounded-xl px-3 text-white text-[13px]"
                      />
                    </div>
                  )}

                  {shiftError && (
                    <div className="text-[12px] font-bold text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl px-3 py-2">
                      {shiftError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold text-[13px] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Close My Shift</span>
                  </button>
                </form>
              </div>
            )}

            {myShifts.filter((s) => s.status === 'CLOSED').length > 0 && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2">
                <h3 className="text-[13px] font-bold text-neutral-200">
                  My Recent Closed Shifts
                </h3>
                <div className="space-y-1.5">
                  {myShifts
                    .filter((s) => s.status === 'CLOSED')
                    .slice(0, 10)
                    .map((sh) => (
                      <div
                        key={sh.id}
                        className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {sh.tillName || 'Till 1'} ·{' '}
                            <span className="font-mono text-neutral-400">
                              {sh.businessDate || toLocalDateKey(sh.openedAt)}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono">
                            Closed {new Date(sh.closedAt || sh.openedAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold text-emerald-400">
                            {formatUsd(sh.closingCountedUsd)}
                          </div>
                          <div className="text-[10px] text-neutral-400">Counted</div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* First-time POS Device Till Name Setup Modal */}
      {needsTillSetup && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3">
          <form
            onSubmit={handleSaveTillName}
            className="w-full max-w-sm bg-neutral-900 border border-emerald-700/80 rounded-2xl p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[16px] font-extrabold text-white">Name This POS Till</h2>
                <p className="text-[12px] text-neutral-400">
                  First time setting up POS on this device.
                </p>
              </div>
            </div>

            <div>
              <label className="text-[12px] font-semibold text-neutral-300 block mb-1">
                Till Name *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={tillInput}
                onChange={(e) => {
                  setTillInput(e.target.value);
                  setTillError('');
                }}
                placeholder="e.g. Till 1, Main Counter, Domboshava Till"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            {tillError && (
              <div className="text-[12px] font-semibold text-rose-400">{tillError}</div>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold text-[14px] cursor-pointer"
            >
              Save Till &amp; Open POS
            </button>
          </form>
        </div>
      )}

      <ReceiptModal
        sale={selectedReceipt}
        shopProfile={shopProfile}
        onClose={() => setSelectedReceipt(null)}
      />
    </div>
  );
};
