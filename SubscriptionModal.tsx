import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { SUBSCRIPTION_PLANS, SubscriptionLevel } from '../../types';
import {
  ShieldCheck,
  Check,
  X,
  Zap,
  Sparkles,
  Layers,
  ArrowRight,
  CreditCard,
  Crown,
  CheckCircle2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { playSuccessChime } from '../../utils/audio';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetLevel?: SubscriptionLevel;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  targetLevel,
}) => {
  const { subscriptionLevel, setSubscriptionLevel, products } = useRetail();
  const [selectedLevel, setSelectedLevel] = useState<SubscriptionLevel>(targetLevel || subscriptionLevel);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  if (!isOpen) return null;

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];
  const totalProducts = products.length;

  const handleSelectPlan = (level: SubscriptionLevel) => {
    if (level === subscriptionLevel) return;
    setIsProcessing(true);

    setTimeout(() => {
      setSubscriptionLevel(level);
      setIsProcessing(false);
      setShowSuccess(true);
      playSuccessChime();
      try {
        confetti({
          particleCount: 75,
          spread: 60,
          origin: { y: 0.6 },
        });
      } catch {
        // ignore
      }

      setTimeout(() => {
        setShowSuccess(false);
        onClose();
      }, 1600);
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-5xl w-full text-neutral-100 overflow-hidden my-6">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-emerald-500 flex items-center justify-center text-white shadow-xs">
              <Crown className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>RetailOS Subscription Plans</span>
                <span className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded font-mono">
                  Level {subscriptionLevel} Active
                </span>
              </h2>
              <p className="text-xs text-neutral-400">
                Choose the right operational scale for your retail storefront. Upgrades take effect immediately.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Catalog Usage Meter */}
        <div className="bg-neutral-850 px-6 py-3 border-b border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <div className="flex items-center space-x-2 text-neutral-300">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Current Catalog Usage:</span>
              <strong className="text-white font-mono">{totalProducts}</strong>
              <span className="text-neutral-400">
                / {currentPlan.productLimit >= 99999 ? 'Unlimited' : `${currentPlan.productLimit} max`}
              </span>
            </div>
          </div>

          <div className="w-full sm:w-64 bg-neutral-800 rounded-full h-2 overflow-hidden border border-neutral-700">
            <div
              className={`h-full transition-all duration-500 ${
                totalProducts >= currentPlan.productLimit
                  ? 'bg-rose-500'
                  : totalProducts >= currentPlan.productLimit * 0.8
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{
                width: `${Math.min(100, (totalProducts / (currentPlan.productLimit || 1)) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Success Banner upon plan change */}
        {showSuccess && (
          <div className="bg-emerald-600 text-white px-6 py-3 text-center text-xs font-bold animate-in fade-in flex items-center justify-center space-x-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Successfully updated subscription to Level {subscriptionLevel}! New entitlements are now active.</span>
          </div>
        )}

        {/* 4 Tier Pricing Grid */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {([1, 2, 3, 4] as SubscriptionLevel[]).map((level) => {
            const plan = SUBSCRIPTION_PLANS[level];
            const isCurrent = subscriptionLevel === level;
            const isPopular = level === 2;
            const isBestValue = level === 4;

            return (
              <div
                key={level}
                className={`rounded-2xl border p-5 flex flex-col justify-between transition-all relative ${
                  isCurrent
                    ? 'bg-emerald-950/20 border-emerald-500 ring-1 ring-emerald-500/50'
                    : 'bg-neutral-850/70 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                {/* Badges */}
                {isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white font-extrabold text-[10px] uppercase tracking-wider px-3 py-0.5 rounded-full shadow-xs">
                    Most Popular
                  </div>
                )}
                {isBestValue && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-neutral-950 font-black text-[10px] uppercase tracking-wider px-3 py-0.5 rounded-full shadow-xs">
                    All Access
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold font-mono text-neutral-400">
                      LEVEL {level}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] bg-emerald-500 text-neutral-950 font-bold px-2 py-0.5 rounded-full">
                        Active Plan
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-white">{plan.name}</h3>
                  <p className="text-[11px] text-neutral-400 mt-1 min-h-[32px] leading-tight">
                    {plan.tagline}
                  </p>

                  {/* Price */}
                  <div className="my-4 py-3 border-y border-neutral-800">
                    <div className="flex items-baseline space-x-1">
                      <span className="text-3xl font-black text-white">
                        {plan.monthlyPrice === 0 ? 'Free' : `$${plan.monthlyPrice.toFixed(2)}`}
                      </span>
                      {plan.monthlyPrice > 0 && (
                        <span className="text-xs text-neutral-400 font-medium">/ month</span>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-400 mt-1 flex items-center space-x-1">
                      <Sparkles className="w-3 h-3" />
                      <span>
                        {plan.productLimit >= 99999 ? 'Unlimited Products' : `Up to ${plan.productLimit} Products`}
                      </span>
                    </div>
                  </div>

                  {/* Feature Checklist */}
                  <ul className="space-y-2 text-xs text-neutral-300 mb-6">
                    <li className="flex items-start space-x-2">
                      {plan.hasPopUpAds ? (
                        <span className="text-amber-400 text-[11px] shrink-0 font-bold mt-0.5">⚠️</span>
                      ) : (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <span className={plan.hasPopUpAds ? 'text-amber-300 font-medium' : 'text-neutral-200'}>
                        {plan.hasPopUpAds ? 'Ad-supported reports' : 'Removes all pop-up ads'}
                      </span>
                    </li>

                    <li className="flex items-start space-x-2">
                      {plan.stocktakeEnabled ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <X className="w-3.5 h-3.5 text-neutral-600 shrink-0 mt-0.5" />
                      )}
                      <span className={plan.stocktakeEnabled ? 'text-neutral-200 font-medium' : 'text-neutral-500 line-through'}>
                        Stocktake &amp; Audit Option
                      </span>
                    </li>

                    {plan.features.slice(2).map((feat, fIdx) => (
                      <li key={fIdx} className="flex items-start space-x-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="text-neutral-300">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Switch / Action Button */}
                <button
                  disabled={isCurrent || isProcessing}
                  onClick={() => handleSelectPlan(level)}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                    isCurrent
                      ? 'bg-neutral-800 text-neutral-400 cursor-not-allowed border border-neutral-700'
                      : level === 4
                      ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-black shadow-md'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                  }`}
                >
                  {isProcessing ? (
                    <span>Switching...</span>
                  ) : isCurrent ? (
                    <span>Current Plan</span>
                  ) : level > subscriptionLevel ? (
                    <>
                      <span>Upgrade to Level {level}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <span>Downgrade to Level {level}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer Guarantee */}
        <div className="bg-neutral-950 px-6 py-4 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-400">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Secure billing simulation. Subscriptions can be upgraded or downgraded anytime without losing catalog records.
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
