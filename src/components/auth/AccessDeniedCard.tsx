import React from 'react';
import { ShieldAlert, KeyRound, Lock } from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { ROLE_DEFINITIONS } from '../../types';

interface AccessDeniedCardProps {
  screenName: string;
  requiredPermissionLabel: string;
  onOpenPinSwitch: () => void;
}

export const AccessDeniedCard: React.FC<AccessDeniedCardProps> = ({
  screenName,
  requiredPermissionLabel,
  onOpenPinSwitch,
}) => {
  const { activeStoreUser } = useRetail();
  const roleMeta = ROLE_DEFINITIONS[activeStoreUser.role];

  return (
    <div className="max-w-xl mx-auto my-8 bg-neutral-900 border border-rose-800/70 rounded-3xl p-8 sm:p-10 text-center shadow-2xl space-y-6 animate-in fade-in duration-150">
      <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
        <ShieldAlert className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-950/90 border border-rose-800 text-rose-300 text-xs font-mono font-bold uppercase tracking-wider">
          <Lock className="w-3.5 h-3.5" />
          <span>Access Denied</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-white">
          Access Denied: {screenName}
        </h2>

        <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
          Your current profile (<strong className="text-white">{activeStoreUser.displayName}</strong> &bull;{' '}
          <span className="text-amber-300 font-semibold">{roleMeta?.name || activeStoreUser.role}</span>) does not have the{' '}
          <strong className="text-rose-300">&ldquo;{requiredPermissionLabel}&rdquo;</strong> permission enabled.
        </p>
      </div>

      <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 text-xs text-neutral-400 space-y-1">
        <p>
          An Administrator must grant <strong className="text-neutral-200">{requiredPermissionLabel}</strong> in the{' '}
          <strong className="text-neutral-200">Users &amp; Permissions</strong> dashboard, or you can switch to an authorized staff account using a PIN.
        </p>
      </div>

      <div className="pt-2 flex justify-center">
        <button
          onClick={onOpenPinSwitch}
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center space-x-2 cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          <span>Switch User / Enter Staff PIN</span>
        </button>
      </div>
    </div>
  );
};
