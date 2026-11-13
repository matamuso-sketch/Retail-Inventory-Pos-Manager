import React, { useState, useEffect } from 'react';
import { X, Sparkles, ExternalLink, ShieldCheck, Zap, ArrowRight } from 'lucide-react';

interface ReportAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade: () => void;
}

const AD_CREATIVES = [
  {
    sponsor: 'OmniPOS Hardware Systems',
    tag: 'SPONSORED PROMOTION',
    title: 'High-Speed Bluetooth & USB Barcode Scanners',
    subtitle: 'Rugged 2D QR & Barcode Handheld Scanners for high-volume retail checkout lanes.',
    cta: 'Claim 25% Off Hardware Bundle',
    badge: 'Hardware Partner',
    color: 'from-amber-500 to-orange-600',
  },
  {
    sponsor: 'RetailFlow Merchant Services',
    tag: 'SPONSORED PROMOTION',
    title: 'Next-Day Card Settlement with 0.8% Flat Processing',
    subtitle: 'Integrated payment terminals for countertop POS and mobile tableside tap-to-pay.',
    cta: 'Get Free Countertop Terminal',
    badge: 'Payment Partner',
    color: 'from-emerald-500 to-teal-600',
  },
  {
    sponsor: 'ThermalPaper Direct Bulk Rolls',
    tag: 'SPONSORED PROMOTION',
    title: '50-Roll Box of 80mm BPA-Free Receipt Paper',
    subtitle: 'Crisp printing guaranteed without fading. Free 2-day delivery to your retail storefront.',
    cta: 'Order Supplies at $18.99/Box',
    badge: 'Store Supplies',
    color: 'from-sky-500 to-indigo-600',
  },
];

export const ReportAdModal: React.FC<ReportAdModalProps> = ({ isOpen, onClose, onUpgrade }) => {
  const [adIndex, setAdIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [canClose, setCanClose] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCountdown(3);
      setCanClose(false);
      return;
    }
    // Random creative each time
    setAdIndex(Math.floor(Math.random() * AD_CREATIVES.length));
    setCountdown(3);
    setCanClose(false);

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setCanClose(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const currentAd = AD_CREATIVES[adIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden text-neutral-100 relative">
        {/* Ad Tag Header */}
        <div className="bg-neutral-950 px-4 py-2 border-b border-neutral-800 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <span className="bg-amber-500/20 text-amber-400 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-500/30">
              {currentAd.tag}
            </span>
            <span className="text-neutral-400 font-medium">{currentAd.sponsor}</span>
          </div>

          <div className="flex items-center space-x-2">
            {canClose ? (
              <button
                onClick={onClose}
                className="text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 px-2 py-0.5 rounded text-xs font-semibold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <span>Skip Ad</span>
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-neutral-400 text-xs font-mono">
                Skip in {countdown}s...
              </span>
            )}
          </div>
        </div>

        {/* Ad Creative Body */}
        <div className="p-6">
          <div className={`h-28 rounded-xl bg-gradient-to-r ${currentAd.color} p-4 flex flex-col justify-between text-white shadow-md relative overflow-hidden mb-4`}>
            <div className="absolute right-[-20px] bottom-[-20px] opacity-15 text-white">
              <Sparkles className="w-32 h-32" />
            </div>
            <div>
              <span className="text-[11px] font-semibold bg-black/30 backdrop-blur-xs px-2 py-0.5 rounded-full uppercase tracking-wider">
                {currentAd.badge}
              </span>
              <h3 className="text-lg font-black mt-1 leading-tight">{currentAd.title}</h3>
            </div>
            <p className="text-xs text-white/90 line-clamp-2 max-w-md">{currentAd.subtitle}</p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              onClick={() => {
                alert(`Redirecting to sponsored partner: ${currentAd.sponsor}`);
                onClose();
              }}
              className="flex-1 py-2.5 px-4 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center space-x-1.5 cursor-pointer border border-neutral-700"
            >
              <span>{currentAd.cta}</span>
              <ExternalLink className="w-3.5 h-3.5 text-neutral-400" />
            </button>

            {canClose && (
              <button
                onClick={onClose}
                className="py-2.5 px-4 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer border border-neutral-700 transition-colors"
              >
                Close &amp; View Report
              </button>
            )}
          </div>
        </div>

        {/* Upgrade Banner footer */}
        <div className="bg-emerald-950/40 border-t border-emerald-900/60 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2 text-emerald-200">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Tired of ads? <strong>Level 2 ($5.00/mo)</strong> removes all pop-up ads + unlocks Stocktake audits.
            </span>
          </div>
          <button
            onClick={() => {
              onClose();
              onUpgrade();
            }}
            className="w-full sm:w-auto px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center justify-center space-x-1 shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <span>Upgrade to Level 2</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
