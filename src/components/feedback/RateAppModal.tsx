import React from 'react';
import { Star } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';

const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.musopos.app';

export const openExternalLinkSafe = (url: string) => {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
};

export const RateAppModal: React.FC = () => {
  const {
    shouldShowAutoRatePopup,
    isRateModalOpen,
    closeRateModal,
    markRatedNow,
    snoozeRateLater,
    dismissRateForever,
  } = useRetail();

  const visible = isRateModalOpen || shouldShowAutoRatePopup;
  if (!visible) return null;

  const handleRateNow = () => {
    // Attempt native Google Play In-App Review bridge if running inside Android wrapper
    const win = window as unknown as {
      Android?: { requestInAppReview?: () => boolean };
    };
    let launchedNative = false;
    try {
      if (typeof win.Android?.requestInAppReview === 'function') {
        launchedNative = Boolean(win.Android.requestInAppReview());
      }
    } catch {
      launchedNative = false;
    }

    if (!launchedNative) {
      openExternalLinkSafe(PLAY_STORE_URL);
    }
    markRatedNow();
  };

  const handleLater = () => {
    snoozeRateLater();
    closeRateModal();
  };

  const handleNoThanks = () => {
    dismissRateForever();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-3"
      onClick={handleLater}
    >
      <div
        className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 5 Big Green Stars */}
        <div className="flex items-center justify-center gap-1.5">
          {[1, 2, 3, 4, 5].map((idx) => (
            <Star
              key={idx}
              className="w-8 h-8 text-emerald-400 fill-emerald-400"
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-[19px] font-extrabold text-white">Love Muso Pos?</h2>
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            You made sales, printed receipts and tracked your stock. Help other shop
            owners in Zimbabwe find Muso Pos - rate us on Google Play, it takes 10
            seconds.
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleRateNow}
            className="w-full min-h-[46px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Star className="w-4 h-4 fill-white" />
            <span>Rate Now</span>
          </button>

          <button
            type="button"
            onClick={handleLater}
            className="w-full min-h-[42px] bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-xl text-[13px] font-bold cursor-pointer"
          >
            Later
          </button>

          <button
            type="button"
            onClick={handleNoThanks}
            className="w-full py-1.5 text-[12px] text-neutral-500 hover:text-neutral-300 font-semibold cursor-pointer"
          >
            No Thanks
          </button>
        </div>
      </div>
    </div>
  );
};
