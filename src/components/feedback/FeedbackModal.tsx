import React, { useState } from 'react';
import { MessageCircle, Star, X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { openExternalLinkSafe } from './RateAppModal';

const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.musopos.app';
const WHATSAPP_NUMBER = '263719109755';

export const FeedbackModal: React.FC = () => {
  const {
    isFeedbackModalOpen,
    closeFeedbackModal,
    shopProfile,
    markRatedNow,
  } = useRetail();

  const [stars, setStars] = useState<number>(0);
  const [message, setMessage] = useState('');

  if (!isFeedbackModalOpen) return null;

  const isLowRating = stars >= 1 && stars <= 3;
  const isHighRating = stars >= 4;

  const handleSendWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    const shopLabel = shopProfile.shopName || 'Muso Pos Shop';
    const text = `Muso Pos Feedback (${stars}/5 stars) from ${shopLabel}: ${
      message.trim() || 'Needs improvement'
    }`;
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    openExternalLinkSafe(url);
    setStars(0);
    setMessage('');
    closeFeedbackModal();
  };

  const handlePlayStoreRate = () => {
    openExternalLinkSafe(PLAY_STORE_URL);
    markRatedNow();
    setStars(0);
    setMessage('');
    closeFeedbackModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-3"
      onClick={closeFeedbackModal}
    >
      <div
        className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-extrabold text-white">Send Feedback</h2>
            <p className="text-[12px] text-neutral-400">
              How is your experience with Muso Pos?
            </p>
          </div>
          <button
            type="button"
            onClick={closeFeedbackModal}
            className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive 1-5 Star Selector */}
        <div className="flex items-center justify-center gap-2 py-2">
          {[1, 2, 3, 4, 5].map((value) => {
            const active = value <= stars;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setStars(value)}
                className="p-1 cursor-pointer transition-transform active:scale-95"
                aria-label={`${value} stars`}
              >
                <Star
                  className={`w-9 h-9 ${
                    active
                      ? 'text-emerald-400 fill-emerald-400'
                      : 'text-neutral-600'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {stars === 0 && (
          <p className="text-[12px] text-neutral-400 text-center">
            Tap a star rating above to share your feedback.
          </p>
        )}

        {/* 1-3 Stars -> Ask "What can we improve?" & open WhatsApp +263719109755 */}
        {isLowRating && (
          <form onSubmit={handleSendWhatsApp} className="space-y-3">
            <div>
              <label className="text-[13px] font-bold text-white block mb-1.5">
                What can we improve?
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what didn't work or what feature you need..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl p-3 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send via WhatsApp (+263719109755)</span>
            </button>
          </form>
        )}

        {/* 4-5 Stars -> Open Play Store */}
        {isHighRating && (
          <div className="space-y-3 text-center">
            <p className="text-[13px] text-emerald-300 font-semibold">
              Thank you! Please rate Muso Pos {stars} stars on Google Play to help other
              Zimbabwean shop owners find us.
            </p>
            <button
              type="button"
              onClick={handlePlayStoreRate}
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Star className="w-4 h-4 fill-white" />
              <span>Rate on Google Play</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
