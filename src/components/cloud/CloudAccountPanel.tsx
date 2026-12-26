import React, { useState } from 'react';
import { Cloud, LogOut, RefreshCw, X } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';

interface CloudAccountPanelProps {
  onSignedIn?: () => void;
  onError?: (message: string) => void;
  onSignedOut?: () => void;
  connectLabel?: string;
  compact?: boolean;
}

export const CloudAccountPanel: React.FC<CloudAccountPanelProps> = ({
  onSignedIn,
  onError,
  onSignedOut,
  connectLabel = 'Connect Google Account',
  compact = false,
}) => {
  const { cloudUser, isOnline, signInWithGoogleCloud, signOutCloud } = useRetail();
  const [confirmMode, setConfirmMode] = useState<'CHANGE_EMAIL' | 'SIGN_OUT' | null>(null);
  const [busy, setBusy] = useState(false);

  const handleConnect = async () => {
    setBusy(true);
    try {
      await signInWithGoogleCloud();
      onSignedIn?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setBusy(true);
    try {
      await signOutCloud();
      setConfirmMode(null);
      onSignedOut?.();
    } finally {
      setBusy(false);
    }
  };

  const activeEmail = cloudUser?.email || 'your account';

  return (
    <>
      {!cloudUser ? (
        <div
          className={`rounded-xl bg-neutral-950 border border-neutral-800 ${
            compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'
          }`}
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-neutral-300">
            <Cloud className="w-4 h-4 text-neutral-500 shrink-0" />
            <span>Not connected</span>
          </div>
          <button
            type="button"
            disabled={!isOnline || busy}
            onClick={() => void handleConnect()}
            className="w-full min-h-[46px] bg-white hover:bg-neutral-200 disabled:opacity-50 text-neutral-950 rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Cloud className="w-4 h-4 shrink-0" />
            <span>{busy ? 'Opening Google...' : connectLabel}</span>
          </button>
        </div>
      ) : (
        <div
          className={`rounded-xl bg-emerald-950/40 border border-emerald-800/80 ${
            compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'
          }`}
        >
          <div className="flex items-center gap-2 text-[12px] font-bold text-emerald-300 min-w-0">
            <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Connected: {cloudUser.email}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmMode('CHANGE_EMAIL')}
              className="w-full min-h-[46px] px-2.5 rounded-xl border border-neutral-600 bg-neutral-900 hover:bg-neutral-800 text-white text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">Change Email</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmMode('SIGN_OUT')}
              className="w-full min-h-[46px] px-2.5 rounded-xl border-2 border-rose-500 bg-transparent hover:bg-rose-950/60 text-rose-400 hover:text-rose-200 text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="truncate">Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {confirmMode && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cloud-signout-modal-title"
        >
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h3
                  id="cloud-signout-modal-title"
                  className="text-[16px] font-extrabold text-white"
                >
                  {confirmMode === 'CHANGE_EMAIL' ? 'Change Email' : 'Sign Out'}
                </h3>
                <p className="text-[13px] text-neutral-300 leading-relaxed">
                  Sign out of <span className="font-bold text-white break-all">{activeEmail}</span>?
                  Your shop data will not be deleted.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label="Cancel"
                onClick={() => setConfirmMode(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmMode(null)}
                className="min-h-[46px] px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-[14px] font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSignOut()}
                className="min-h-[46px] px-3 rounded-xl border-2 border-rose-500 bg-rose-600 hover:bg-rose-500 text-white text-[14px] font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Signing out...' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
