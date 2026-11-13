import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ROLE_DEFINITIONS } from '../../types';
import {
  KeyRound,
  X,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Lock,
} from 'lucide-react';

interface PinSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PinSwitchModal: React.FC<PinSwitchModalProps> = ({ isOpen, onClose }) => {
  const { storeUsers, activeStoreUser, switchStoreUser, switchStoreUserByPin } = useRetail();

  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeUsers = storeUsers.filter((u) => u.status === 'ACTIVE');

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!pinInput.trim()) {
      setErrorMsg('Please enter your 4-digit staff PIN.');
      return;
    }

    const matched = switchStoreUserByPin(pinInput.trim());
    if (!matched) {
      setErrorMsg('Invalid PIN or suspended account. Please verify your PIN.');
      return;
    }

    setPinInput('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-lg w-full text-neutral-100 overflow-hidden">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <KeyRound className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Staff PIN Login &amp; Access Switcher</h3>
              <p className="text-[11px] text-neutral-400">
                Active Operator: <strong className="text-emerald-400">{activeStoreUser.displayName}</strong> ({ROLE_DEFINITIONS[activeStoreUser.role].name})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* PIN Entry Form */}
          <form onSubmit={handlePinSubmit} className="space-y-3">
            <label className="text-neutral-300 font-bold block">
              Sign In with 4-Digit Staff PIN
            </label>
            <div className="flex space-x-2">
              <div className="relative flex-1">
                <Lock className="w-4 h-4 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="password"
                  maxLength={10}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN (e.g. 1234)"
                  autoFocus
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-4 py-2 text-sm text-white font-mono tracking-widest focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
              >
                <span>Unlock</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {/* Quick Staff Directory */}
          <div className="space-y-2.5 pt-2 border-t border-neutral-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
                Quick Staff Switch ({activeUsers.length} Active Users)
              </span>
              <span className="text-[10px] text-neutral-500">Click any user to switch profile</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {activeUsers.map((u) => {
                const roleMeta = ROLE_DEFINITIONS[u.role];
                const isCurrent = u.id === activeStoreUser.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      switchStoreUser(u.id);
                      onClose();
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2 ${
                      isCurrent
                        ? 'bg-emerald-950/40 border-emerald-600 ring-1 ring-emerald-500/40'
                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-white truncate">{u.displayName}</span>
                        {isCurrent && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </div>
                      <span
                        className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${roleMeta.badgeColor}`}
                      >
                        {roleMeta.badgeLabel}
                      </span>
                      <div className="text-[10px] text-neutral-500 font-mono mt-1">
                        PIN: {u.pin}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
