import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Edit2,
  Eye,
  MessageCircle,
  PackagePlus,
  Phone,
  Plus,
  Printer,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  CommissionDispatch,
  CommissionDispatchStatus,
  CommissionSeller,
} from '../../types/retail';
import {
  buildWhatsAppShareUrl,
  formatSellerBalanceStatus,
  getDispatchOutstandingValueUsd,
} from '../../utils/commissionUtils';
import { formatUsd } from '../../utils/packUtils';
import { CommissionIssueOutView } from './CommissionIssueOutView';
import { CommissionReturnBalanceView } from './CommissionReturnBalanceView';
import { CommissionSellerAccountModal } from './CommissionSellerAccountModal';
import { CommissionSellerModal } from './CommissionSellerModal';
import { CommissionSlipModal, CommissionSlipPayload } from './CommissionSlipModal';

type CommissionTab = 'SELLERS' | 'DISPATCHES' | 'NEW_ISSUE';

export const CommissionWorkspace: React.FC = () => {
  const { shopProfile, commissionSellers, commissionDispatches } = useRetail();

  const [activeTab, setActiveTab] = useState<CommissionTab>('SELLERS');
  const [sellerSearch, setSellerSearch] = useState('');
  const [dispatchSearch, setDispatchSearch] = useState('');
  const [dispatchFilter, setDispatchFilter] = useState<'ALL' | CommissionDispatchStatus>('ALL');

  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [editingSeller, setEditingSeller] = useState<CommissionSeller | null>(null);
  const [preselectedIssueSellerId, setPreselectedIssueSellerId] = useState<string>('');

  const [returningDispatchId, setReturningDispatchId] = useState<string | null>(null);
  const [accountSellerId, setAccountSellerId] = useState<string | null>(null);
  const [pickerSellerForReturn, setPickerSellerForReturn] = useState<CommissionSeller | null>(null);
  const [noOpenNotice, setNoOpenNotice] = useState<string | null>(null);
  const [slipModal, setSlipModal] = useState<CommissionSlipPayload | null>(null);

  const returningDispatch = useMemo(
    () => commissionDispatches.find((d) => d.id === returningDispatchId) || null,
    [commissionDispatches, returningDispatchId]
  );

  const accountSeller = useMemo(
    () => commissionSellers.find((s) => s.id === accountSellerId) || null,
    [commissionSellers, accountSellerId]
  );

  const filteredSellers = useMemo(() => {
    const q = sellerSearch.trim().toLowerCase();
    if (!q) return commissionSellers;
    return commissionSellers.filter(
      (s) => s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q)
    );
  }, [commissionSellers, sellerSearch]);

  const filteredDispatches = useMemo(() => {
    const q = dispatchSearch.trim().toLowerCase();
    return commissionDispatches.filter((d) => {
      if (dispatchFilter !== 'ALL' && d.status !== dispatchFilter) return false;
      if (!q) return true;
      return (
        d.dispatchNumber.toLowerCase().includes(q) ||
        d.sellerName.toLowerCase().includes(q) ||
        d.sellerPhone.toLowerCase().includes(q)
      );
    });
  }, [commissionDispatches, dispatchFilter, dispatchSearch]);

  const handleSellerReturnClick = (seller: CommissionSeller) => {
    setNoOpenNotice(null);
    const openDispatches = commissionDispatches.filter(
      (d) => d.sellerId === seller.id && d.status !== 'CLOSED'
    );
    if (openDispatches.length === 0) {
      setNoOpenNotice(`${seller.name} has no open dispatches to return.`);
      return;
    }
    if (openDispatches.length === 1) {
      setReturningDispatchId(openDispatches[0].id);
      return;
    }
    setPickerSellerForReturn(seller);
  };

  if (returningDispatch) {
    return (
      <CommissionReturnBalanceView
        dispatch={returningDispatch}
        onBack={() => setReturningDispatchId(null)}
        onDone={() => {
          setReturningDispatchId(null);
          setActiveTab('DISPATCHES');
        }}
      />
    );
  }

  if (accountSeller) {
    return (
      <CommissionSellerAccountModal
        seller={accountSeller}
        onClose={() => setAccountSellerId(null)}
        onOpenReturnBalance={(dsp) => {
          setAccountSellerId(null);
          setReturningDispatchId(dsp.id);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Section Header + 3 Tabs */}
      <div className="shrink-0 space-y-2.5 pb-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h1 className="text-[18px] font-black text-white leading-tight">
              Commission Sellers
            </h1>
            <p className="text-[11px] text-neutral-400">
              Issue out stock to runners, record returns, deduct shortages & pay commission.
            </p>
          </div>
          {activeTab === 'SELLERS' && (
            <button
              type="button"
              onClick={() => {
                setEditingSeller(null);
                setSellerModalOpen(true);
              }}
              className="min-h-[38px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ New Seller</span>
            </button>
          )}
        </div>

        {/* 3 Navigation Tabs: [Sellers] [Dispatches] [New Issue Out] */}
        <div className="grid grid-cols-3 gap-1.5 bg-neutral-900 border border-neutral-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => {
              setNoOpenNotice(null);
              setActiveTab('SELLERS');
            }}
            className={`min-h-[38px] rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'SELLERS'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Sellers ({commissionSellers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNoOpenNotice(null);
              setActiveTab('DISPATCHES');
            }}
            className={`min-h-[38px] rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'DISPATCHES'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Dispatches ({commissionDispatches.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNoOpenNotice(null);
              setActiveTab('NEW_ISSUE');
            }}
            className={`min-h-[38px] rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'NEW_ISSUE'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>New Issue Out</span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'NEW_ISSUE' ? (
        <CommissionIssueOutView
          key={preselectedIssueSellerId || 'default-issue'}
          initialSellerId={preselectedIssueSellerId}
          onDone={() => {
            setPreselectedIssueSellerId('');
            setActiveTab('DISPATCHES');
          }}
        />
      ) : activeTab === 'SELLERS' ? (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-4 pr-0.5">
          {noOpenNotice && (
            <div className="bg-amber-950/60 border border-amber-700 text-amber-200 rounded-xl px-3 py-2 text-[12px] font-semibold flex items-center justify-between gap-2">
              <span>{noOpenNotice}</span>
              <button
                type="button"
                onClick={() => setNoOpenNotice(null)}
                className="text-amber-300 hover:text-white cursor-pointer font-bold"
              >
                OK
              </button>
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sellerSearch}
              onChange={(e) => setSellerSearch(e.target.value)}
              placeholder="Search seller name or phone..."
              className="w-full min-h-[42px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
            />
          </div>

          {filteredSellers.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
              <p className="text-[13px] text-neutral-400">
                {commissionSellers.length === 0
                  ? 'No commission sellers yet. Add your first runner or outside seller.'
                  : 'No sellers match your search.'}
              </p>
              {commissionSellers.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSeller(null);
                    setSellerModalOpen(true);
                  }}
                  className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Commission Seller</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSellers.map((s) => {
                const balStatus = formatSellerBalanceStatus(s.balanceOwedUsd);
                const openCount = commissionDispatches.filter(
                  (d) => d.sellerId === s.id && d.status !== 'CLOSED'
                ).length;

                return (
                  <div
                    key={s.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-extrabold text-white truncate">
                            {s.name}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-400">
                            {s.commissionPct}% comm
                          </span>
                        </div>
                        <div className="text-[12px] font-mono text-neutral-400">
                          {s.phone}
                          {openCount > 0
                            ? ` · ${openCount} open ${
                                openCount === 1 ? 'dispatch' : 'dispatches'
                              }`
                            : ''}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingSeller(s);
                          setSellerModalOpen(true);
                        }}
                        className="w-8 h-8 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label={`Edit ${s.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stock Holding (Yellow) & Balance Owed (Red / Green) */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-amber-950/30 border border-amber-700/60 rounded-xl px-2.5 py-1.5">
                        <span className="text-[10px] uppercase tracking-wide font-semibold text-amber-200 block">
                          Stock Holding
                        </span>
                        <span className="text-[14px] font-mono font-extrabold text-amber-400">
                          {formatUsd(s.stockHoldingValueUsd)}
                        </span>
                      </div>

                      <div
                        className={`rounded-xl px-2.5 py-1.5 border ${
                          balStatus.tone === 'red'
                            ? 'bg-rose-950/40 border-rose-700'
                            : balStatus.tone === 'green'
                            ? 'bg-emerald-950/40 border-emerald-700'
                            : 'bg-neutral-950 border-neutral-800'
                        }`}
                      >
                        <span className="text-[10px] uppercase tracking-wide font-semibold text-neutral-300 block">
                          Balance Owed
                        </span>
                        <span
                          className={`text-[13px] font-mono font-extrabold ${
                            balStatus.tone === 'red'
                              ? 'text-rose-400'
                              : balStatus.tone === 'green'
                              ? 'text-emerald-400'
                              : 'text-neutral-200'
                          }`}
                        >
                          {balStatus.label}
                        </span>
                      </div>
                    </div>

                    {/* Buttons per seller: Issue Out, Return / Balance, View Account, Call, WhatsApp */}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreselectedIssueSellerId(s.id);
                          setActiveTab('NEW_ISSUE');
                        }}
                        className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>Issue Out</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSellerReturnClick(s)}
                        className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Return / Balance</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAccountSellerId(s.id)}
                        className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Account</span>
                      </button>

                      <a
                        href={`tel:${s.phone}`}
                        className="h-9 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[12px] font-semibold flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Call</span>
                      </a>

                      <a
                        href={buildWhatsAppShareUrl(
                          s.phone,
                          `Hello ${s.name}, Commission Account: Stock Holding ${formatUsd(
                            s.stockHoldingValueUsd
                          )}, Balance: ${balStatus.label}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-2.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 text-[12px] font-semibold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* DISPATCHES TAB */
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pb-4 pr-0.5">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dispatchSearch}
                onChange={(e) => setDispatchSearch(e.target.value)}
                placeholder="Search DSP-0001 or seller..."
                className="w-full min-h-[40px] bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="flex gap-1 bg-neutral-900 border border-neutral-800 rounded-xl p-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'OPEN', label: 'Open' },
                  { id: 'PARTIALLY_RETURNED', label: 'Partial' },
                  { id: 'CLOSED', label: 'Closed' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDispatchFilter(f.id)}
                  className={`px-2.5 h-8 rounded-lg text-[11px] font-bold cursor-pointer ${
                    dispatchFilter === f.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-neutral-300 hover:bg-neutral-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDispatches.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
              <p className="text-[13px] text-neutral-400">
                No commission dispatches found.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('NEW_ISSUE')}
                className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>New Issue Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredDispatches.map((d) => {
                const outstanding = getDispatchOutstandingValueUsd(d);
                return (
                  <div
                    key={d.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-mono font-black text-white">
                            {d.dispatchNumber}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                              d.status === 'OPEN'
                                ? 'bg-amber-950/70 border border-amber-700 text-amber-300'
                                : d.status === 'PARTIALLY_RETURNED'
                                ? 'bg-sky-950/70 border border-sky-700 text-sky-300'
                                : 'bg-emerald-950/70 border border-emerald-700 text-emerald-300'
                            }`}
                          >
                            {d.status === 'PARTIALLY_RETURNED' ? 'PARTIAL' : d.status}
                          </span>
                        </div>
                        <div className="text-[13px] font-bold text-neutral-200">
                          {d.sellerName} ·{' '}
                          <span className="font-mono text-neutral-400 text-[12px]">
                            {d.sellerPhone}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400">
                          {new Date(d.createdAt).toLocaleString()} · {d.totalQty} items · By{' '}
                          {d.issuedBy}
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
                        <div className="text-[15px] font-extrabold text-white">
                          {formatUsd(d.totalValueUsd)}
                        </div>
                        {d.status !== 'CLOSED' && (
                          <div className="text-[11px] text-amber-400 font-bold">
                            Out: {formatUsd(outstanding)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-neutral-800/80">
                      {d.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => setReturningDispatchId(d.id)}
                          className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Return / Balance</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setSlipModal({ type: 'DISPATCH', dispatch: d })}
                        className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Dispatch Slip</span>
                      </button>

                      {d.balances && d.balances.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSlipModal({ type: 'BALANCE', record: d.balances[0] })
                          }
                          className="h-9 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-emerald-300 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Balance Slip</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Open Dispatches Picker Modal when seller has multiple open dispatches */}
      {pickerSellerForReturn && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">
                Select Dispatch to Return ({pickerSellerForReturn.name})
              </h3>
              <button
                type="button"
                onClick={() => setPickerSellerForReturn(null)}
                className="w-7 h-7 rounded-lg bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {commissionDispatches
                .filter(
                  (d) =>
                    d.sellerId === pickerSellerForReturn.id && d.status !== 'CLOSED'
                )
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setPickerSellerForReturn(null);
                      setReturningDispatchId(d.id);
                    }}
                    className="w-full bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-xl p-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="text-[14px] font-mono font-bold text-white">
                        {d.dispatchNumber}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-400">
                        {new Date(d.createdAt).toLocaleString()} · {d.totalQty} items
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-[13px] font-bold text-amber-400">
                        {formatUsd(getDispatchOutstandingValueUsd(d))} out
                      </div>
                      <div className="text-[10px] text-neutral-400">
                        of {formatUsd(d.totalValueUsd)}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      <CommissionSellerModal
        open={sellerModalOpen}
        editingSeller={editingSeller}
        onClose={() => {
          setSellerModalOpen(false);
          setEditingSeller(null);
        }}
      />

      <CommissionSlipModal
        slip={slipModal}
        shopProfile={shopProfile}
        onClose={() => setSlipModal(null)}
      />
    </div>
  );
};
