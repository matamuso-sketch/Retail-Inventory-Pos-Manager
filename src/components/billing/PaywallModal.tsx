import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  KeyRound,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { activateSpecialCodeWithSupabase } from '../../lib/supabase';
import { BillingCycle, PLAN_CATALOG, PlanTier } from '../../types/retail';
import { MusoPosMark } from '../branding/MusoPosLogo';

interface PaywallModalProps {
  isOpen: boolean;
  blockingMode?: boolean;
  onClose?: () => void;
}

export const IS_PLAY_STORE_BUILD = true;
export const validateSpecialCode = activateSpecialCodeWithSupabase;

export const PaywallModal: React.FC<PaywallModalProps> = ({
  isOpen,
  blockingMode = false,
  onClose,
}) => {
  const {
    shopProfile,
    subscription,
    upgradePlanDemo,
    activateSpecialCode,
    restorePurchase,
    unlockForTesting,
    closePaywall,
  } = useRetail();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  // Pre-select GROWTH (MOST POPULAR) by default
  const [selectedPlan, setSelectedPlan] = useState<Exclude<PlanTier, 'TRIAL'>>('GROWTH');
  const [showTestUnlock, setShowTestUnlock] = useState(false);
  const [testCode, setTestCode] = useState('');
  const [showSpecialCode, setShowSpecialCode] = useState(false);
  const [specialCode, setSpecialCode] = useState('');
  const [activatingSpecialCode, setActivatingSpecialCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isRestoring, setIsRestoring] = useState(false);

  if (!isOpen) return null;

  const isTestModeEnabled =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('test') === '1';

  const selectedDef =
    PLAN_CATALOG.find((p) => p.tier === selectedPlan) || PLAN_CATALOG[1];
  const selectedProductId =
    billingCycle === 'MONTHLY'
      ? selectedDef.monthlyProductId
      : selectedDef.yearlyProductId;
  const selectedPriceUsd =
    billingCycle === 'MONTHLY' ? selectedDef.priceMonthlyUsd : selectedDef.priceYearlyUsd;
  const selectedPlanLabel = `${selectedDef.name} ($${selectedPriceUsd}/${
    billingCycle === 'MONTHLY' ? 'month' : 'year'
  })`;
  const shopNameForMessage = (shopProfile.shopName || '').trim() || 'My Shop';

  const supportWhatsAppMessage = 'Hello Muso Pos, I need help with my subscription.';
  const supportWhatsAppUrl = `https://wa.me/263719109755?text=${encodeURIComponent(
    supportWhatsAppMessage
  )}`;

  const ecoCashPaymentMessage = `Hello Muso Pos, I want to pay for ${selectedPlanLabel} and get activation code. Shop name: ${shopNameForMessage}`;
  const ecoCashPaymentUrl = `https://wa.me/263719109755?text=${encodeURIComponent(
    ecoCashPaymentMessage
  )}`;

  const handleClose = () => {
    if (blockingMode) return;
    if (onClose) onClose();
    else closePaywall();
  };

  const handleChoosePlan = (tier: Exclude<PlanTier, 'TRIAL'>, productId: string) => {
    setSelectedPlan(tier);
    setStatusMsg({
      type: 'ok',
      text: `Selected ${tier} (${productId}). Tap "Subscribe with Google Play" to activate.`,
    });
  };

  const handleSubscribe = () => {
    upgradePlanDemo(selectedPlan, billingCycle, selectedProductId);
    setStatusMsg({
      type: 'ok',
      text: `${selectedDef.name} plan activated (${selectedProductId}).`,
    });
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    setStatusMsg(null);
    const res = await restorePurchase();
    setIsRestoring(false);
    setStatusMsg({
      type: res.ok ? 'ok' : 'err',
      text: res.message,
    });
  };

  const handleTestUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const res = unlockForTesting(testCode);
    if (!res.ok) {
      setStatusMsg({ type: 'err', text: res.error || 'Invalid code.' });
      return;
    }
    setTestCode('');
    setShowTestUnlock(false);
    setStatusMsg({ type: 'ok', text: 'Unlocked for testing.' });
  };

  const handleActivateSpecialCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activatingSpecialCode) return;
    setActivatingSpecialCode(true);
    setStatusMsg(null);
    const res = await activateSpecialCode(specialCode);
    setActivatingSpecialCode(false);
    setStatusMsg({
      type: res.valid ? 'ok' : 'err',
      text: res.message,
    });
    if (res.valid) {
      setSpecialCode('');
    }
  };

  const containerClass = blockingMode
    ? 'bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4'
    : 'fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-3 overflow-y-auto';

  const cardClass = blockingMode
    ? 'space-y-4'
    : 'w-full max-w-3xl bg-neutral-950 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 space-y-4 max-h-[94vh] overflow-y-auto';

  return (
    <div className={containerClass} onClick={blockingMode ? undefined : handleClose}>
      <div className={cardClass} onClick={(e) => e.stopPropagation()}>
        {/* Top Logo + Headline */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="shrink-0 mt-0.5">
              <MusoPosMark
                size={44}
                customLogoUrl={shopProfile.logoDataUrl || undefined}
              />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 bg-amber-950/60 border border-amber-700/60 px-2.5 py-0.5 rounded-lg">
                {blockingMode ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Crown className="w-3.5 h-3.5" />
                )}
                <span>
                  {blockingMode
                    ? '30-Day Free Trial Ended · POS, Products & Sales Locked'
                    : 'Muso Pos · Upgrade Plan'}
                </span>
              </div>
              <h2 className="text-[18px] sm:text-[22px] font-extrabold text-white leading-tight">
                Your Free Month Is Over. Don&apos;t Stop Selling.
              </h2>
              <p className="text-[12px] sm:text-[13px] text-neutral-300 leading-relaxed">
                You made sales, tracked stock and printed receipts for 30 days FREE. Keep your
                shop running - your data is safe, just choose a plan to continue.
              </p>
            </div>
          </div>
          {!blockingMode && (
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer shrink-0"
              aria-label="Close Upgrade Screen"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Monthly / Yearly Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-xl p-2.5">
          <div className="inline-grid grid-cols-2 gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`min-h-[36px] px-3 rounded-lg text-[12px] font-bold cursor-pointer ${
                billingCycle === 'MONTHLY'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Monthly ($5 / $10 / $20)
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('YEARLY')}
              className={`min-h-[36px] px-3 rounded-lg text-[12px] font-bold cursor-pointer ${
                billingCycle === 'YEARLY'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Yearly ($50 / $100 / $200) · Save 2 Months
            </button>
          </div>
          <span className="text-[11px] font-bold text-emerald-400">
            {billingCycle === 'YEARLY'
              ? 'Save 2 Months FREE with Yearly billing'
              : 'Switch to Yearly to Save 2 Months'}
          </span>
        </div>

        {/* 3 Scrollable Plan Cards */}
        <div className="flex md:grid md:grid-cols-3 gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory">
          {PLAN_CATALOG.map((plan) => {
            const isSelected = selectedPlan === plan.tier;
            const isActivePlan =
              subscription.plan === plan.tier &&
              (subscription.billingCycle || 'MONTHLY') === billingCycle;
            const priceUsd =
              billingCycle === 'MONTHLY' ? plan.priceMonthlyUsd : plan.priceYearlyUsd;
            const periodLabel = billingCycle === 'MONTHLY' ? '/month' : '/year';
            const productId =
              billingCycle === 'MONTHLY' ? plan.monthlyProductId : plan.yearlyProductId;

            return (
              <div
                key={plan.tier}
                onClick={() => setSelectedPlan(plan.tier)}
                className={`min-w-[250px] md:min-w-0 snap-center bg-neutral-900 rounded-2xl p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-colors border-2 ${
                  plan.badge || isSelected
                    ? isSelected
                      ? 'border-emerald-500 bg-emerald-950/15'
                      : 'border-emerald-600/70'
                    : 'border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-extrabold text-white tracking-wide">
                      {plan.name}
                    </span>
                    {plan.badge && (
                      <span className="text-[10px] font-extrabold bg-emerald-600 text-white px-2 py-0.5 rounded">
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-[24px] font-extrabold font-mono text-emerald-400">
                        ${priceUsd}
                      </span>
                      <span className="text-[12px] text-neutral-400 font-semibold">
                        {periodLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-0.5">{plan.tagline}</p>
                  </div>

                  <ul className="space-y-1.5 text-[12px] text-neutral-200 pt-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleChoosePlan(plan.tier, productId);
                    }}
                    className={`w-full min-h-[40px] rounded-xl text-[12px] font-bold cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-100'
                    }`}
                  >
                    {isActivePlan
                      ? `Current Plan (${plan.name})`
                      : `Choose ${plan.name.charAt(0) + plan.name.slice(1).toLowerCase()}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {statusMsg && (
          <div
            className={`rounded-xl px-3 py-2 text-[12px] font-semibold flex items-center gap-2 border ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                : 'bg-rose-950/60 border-rose-700 text-rose-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Google Play Action Buttons */}
        <div
          className={`grid grid-cols-1 ${
            isTestModeEnabled ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          } gap-2`}
        >
          <button
            type="button"
            onClick={handleSubscribe}
            className="sm:col-span-full min-h-[46px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              Subscribe with Google Play · {selectedDef.name} ($
              {selectedPriceUsd}/{billingCycle === 'MONTHLY' ? 'mo' : 'yr'})
            </span>
          </button>

          {/* Support / WhatsApp CTA */}
          {IS_PLAY_STORE_BUILD ? (
            <div className="sm:col-span-full bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[12px] text-neutral-300 font-medium">
                Need help with your plan, subscription, or activation?
              </p>
              <a
                href={supportWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-emerald-300 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>Contact Support</span>
              </a>
            </div>
          ) : (
            <div className="sm:col-span-full bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[12px] text-neutral-200 font-medium">
                Pay on Google Play, or pay EcoCash on WhatsApp and get an activation code.
              </p>
              <a
                href={ecoCashPaymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Pay EcoCash on WhatsApp</span>
              </a>
            </div>
          )}

          {/* OR Divider & Special Code Entry */}
          <div className="sm:col-span-full flex items-center gap-3 py-1">
            <div className="flex-1 h-px bg-neutral-800" />
            <span className="text-[11px] font-extrabold text-neutral-400 tracking-wider">OR</span>
            <div className="flex-1 h-px bg-neutral-800" />
          </div>

          <button
            type="button"
            onClick={() => {
              setShowSpecialCode((v) => !v);
              setStatusMsg(null);
            }}
            className="sm:col-span-full min-h-[42px] bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-xl text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <span>I have a Special Code</span>
          </button>

          {showSpecialCode && (
            <form
              onSubmit={handleActivateSpecialCode}
              className="sm:col-span-full bg-neutral-900 border border-neutral-700 rounded-xl p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
            >
              <input
                type="text"
                value={specialCode}
                onChange={(e) => setSpecialCode(e.target.value)}
                placeholder="XXXX-XXXX-XXXX"
                maxLength={14}
                aria-label="Special Code"
                className="flex-1 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[13px] text-white font-mono uppercase tracking-widest focus:border-emerald-500 focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={activatingSpecialCode}
                className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-[12px] font-bold cursor-pointer shrink-0"
              >
                {activatingSpecialCode ? 'Checking...' : 'Activate'}
              </button>
            </form>
          )}

          <button
            type="button"
            disabled={isRestoring}
            onClick={handleRestore}
            className="min-h-[40px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
            <span>Restore Purchase</span>
          </button>

          <a
            href="https://play.google.com/store/account/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Manage in Google Play</span>
          </a>

          {isTestModeEnabled && (
            <button
              type="button"
              onClick={() => setShowTestUnlock((v) => !v)}
              className="min-h-[40px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-amber-300 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Unlock for Testing</span>
            </button>
          )}
        </div>

        {/* Inline Testing Code Unlock (only visible when ?test=1 is in URL) */}
        {isTestModeEnabled && showTestUnlock && (
          <form
            onSubmit={handleTestUnlock}
            className="bg-neutral-900 border border-neutral-700 rounded-xl p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
          >
            <input
              type="text"
              inputMode="numeric"
              value={testCode}
              onChange={(e) => setTestCode(e.target.value)}
              placeholder="Enter testing unlock code (123456)"
              className="flex-1 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-[13px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
            />
            <button
              type="submit"
              className="min-h-[38px] px-4 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-[12px] font-bold cursor-pointer"
            >
              Unlock Now
            </button>
          </form>
        )}

        {/* Bottom Trust Copy */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-1.5 text-[12px] text-neutral-300">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 font-semibold">
            <div>✓ Cancel anytime in Google Play</div>
            <div>✓ Your stock &amp; sales are never deleted</div>
            <div>
              {IS_PLAY_STORE_BUILD
                ? '✓ Secure in-app billing via Google Play'
                : '✓ Pay via Google Play or EcoCash on WhatsApp'}
            </div>
          </div>
          <div className="pt-1.5 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
            <span>
              {IS_PLAY_STORE_BUILD ? 'Support: WhatsApp us: ' : 'Questions? WhatsApp us: '}
              <a
                href={IS_PLAY_STORE_BUILD ? supportWhatsAppUrl : ecoCashPaymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 font-bold hover:underline inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                +263719109755
              </a>{' '}
              or Email:{' '}
              <a
                href="mailto:matamuso@gmail.com"
                className="text-emerald-400 font-bold hover:underline"
              >
                matamuso@gmail.com
              </a>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
