import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  KeyRound,
  LogIn,
  RotateCcw,
  Store,
  Upload,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { MusoPosMark } from '../branding/MusoPosLogo';

type AuthTab = 'NEW_SHOP' | 'PIN_LOGIN' | 'RESTORE';

export const LoginOnboardingScreen: React.FC = () => {
  const {
    isShopInitialized,
    shopProfile,
    staffUsers,
    createNewShop,
    loginWithPhoneAndPin,
    resetPinWithRecovery,
    restoreFromBackupJson,
    signInWithGoogleCloud,
    pullCloudWorkspace,
    cloudUser,
    isOnline,
    isSyncing,
  } = useRetail();

  const [tab, setTab] = useState<AuthTab>(
    isShopInitialized && staffUsers.length > 0 ? 'PIN_LOGIN' : 'NEW_SHOP'
  );
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // New Shop fields
  const [shopName, setShopName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');

  // PIN Login fields
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Forgot PIN recovery panel
  const [showForgotPin, setShowForgotPin] = useState(false);
  const [recShopName, setRecShopName] = useState('');
  const [recPhone, setRecPhone] = useState('');
  const [recNewPin, setRecNewPin] = useState('');

  const handleCreateShop = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!shopName.trim() || !adminName.trim() || !newPhone.trim()) {
      setBanner({ ok: false, text: 'Enter Shop Name, Admin Name, and Phone.' });
      return;
    }
    if (newPin.trim().length < 4) {
      setBanner({ ok: false, text: 'PIN must be at least 4 characters.' });
      return;
    }
    createNewShop({
      shopName: shopName.trim(),
      adminName: adminName.trim(),
      phone: newPhone.trim(),
      pin: newPin.trim(),
    });
  };

  const handlePinLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!loginPhone.trim() || !loginPin.trim()) {
      setBanner({ ok: false, text: 'Enter your Phone / Username and PIN.' });
      return;
    }
    const res = loginWithPhoneAndPin(loginPhone, loginPin);
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Invalid credentials.' });
    }
  };

  const handleResetPin = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = resetPinWithRecovery({
      shopName: recShopName,
      phoneOrUsername: recPhone,
      newPin: recNewPin,
    });
    if (res.ok) {
      setBanner({ ok: true, text: 'PIN updated! You can now log in with your new PIN.' });
      setLoginPhone(recPhone);
      setLoginPin('');
      setShowForgotPin(false);
    } else {
      setBanner({ ok: false, text: res.error || 'Could not reset PIN.' });
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = restoreFromBackupJson(reader.result);
        setBanner({ ok: res.ok, text: res.message });
        if (res.ok) setTab('PIN_LOGIN');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col justify-between px-3 py-4 sm:py-6">
      <div className="w-full max-w-sm mx-auto space-y-4">
        {/* Centered Muso Pos Logo Header */}
        <div className="flex flex-col items-center text-center space-y-2 pt-1">
          <MusoPosMark size={56} customLogoUrl={shopProfile.logoDataUrl || undefined} />
          <div>
            <h1 className="text-[18px] font-extrabold text-white tracking-tight">
              Muso Pos
            </h1>
            <p className="text-[12px] text-emerald-400 font-medium">
              Muso Pos &amp; Stock Manager
            </p>
            {isShopInitialized && shopProfile.shopName && (
              <p className="text-[12px] text-neutral-400 mt-0.5 truncate max-w-[280px]">
                {shopProfile.shopName}
              </p>
            )}
          </div>
        </div>

        {/* 3 Equal-Width Tabs fitting cleanly on 360px */}
        <div className="grid grid-cols-3 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
          <button
            type="button"
            onClick={() => {
              setTab('NEW_SHOP');
              setBanner(null);
            }}
            className={`min-h-[38px] px-1.5 py-1.5 rounded-lg text-[12px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'NEW_SHOP'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            New Shop
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('PIN_LOGIN');
              setBanner(null);
            }}
            className={`min-h-[38px] px-1.5 py-1.5 rounded-lg text-[12px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'PIN_LOGIN'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            PIN Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('RESTORE');
              setBanner(null);
            }}
            className={`min-h-[38px] px-1.5 py-1.5 rounded-lg text-[12px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'RESTORE'
                ? 'bg-emerald-600 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Restore
          </button>
        </div>

        {banner && (
          <div
            className={`px-3 py-2.5 rounded-xl border text-[12px] flex items-start gap-2 ${
              banner.ok
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                : 'bg-rose-950/60 border-rose-800 text-rose-200'
            }`}
          >
            {banner.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="leading-snug">{banner.text}</span>
          </div>
        )}

        {/* TAB 1: NEW SHOP */}
        {tab === 'NEW_SHOP' && (
          <form
            onSubmit={handleCreateShop}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-[14px] font-bold text-white">Create Your Shop</h2>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Shop Name
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Mbare Fresh Mart"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Admin Name
              </label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="e.g. Tendai Moyo"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Phone
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0772 123 456"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Create PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="4+ digits"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold cursor-pointer transition-colors"
            >
              Create Shop (30-Day Free Trial)
            </button>
          </form>
        )}

        {/* TAB 2: PIN LOGIN */}
        {tab === 'PIN_LOGIN' && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
            {!showForgotPin ? (
              <form onSubmit={handlePinLogin} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LogIn className="w-4 h-4 text-emerald-400 shrink-0" />
                    <h2 className="text-[14px] font-bold text-white">Staff PIN Login</h2>
                  </div>
                </div>

                {staffUsers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {staffUsers
                      .filter((u) => u.status === 'ACTIVE')
                      .slice(0, 4)
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setLoginPhone(u.phoneOrUsername)}
                          className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold border cursor-pointer transition-colors ${
                            loginPhone.trim().toLowerCase() ===
                            u.phoneOrUsername.trim().toLowerCase()
                              ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                          }`}
                        >
                          {u.displayName} ({u.initials})
                        </button>
                      ))}
                  </div>
                )}

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Phone / Username
                  </label>
                  <input
                    type="text"
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="Enter phone or username"
                    className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={loginPin}
                    onChange={(e) => setLoginPin(e.target.value)}
                    placeholder="••••"
                    className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login</span>
                </button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPin(true);
                      setBanner(null);
                    }}
                    className="text-[12px] font-semibold text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                  >
                    Forgot PIN?
                  </button>
                  <span className="text-[12px] text-neutral-500">
                    Offline Ready
                  </span>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPin} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <h2 className="text-[14px] font-bold text-white">Reset Staff PIN</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowForgotPin(false)}
                    className="text-[12px] text-neutral-400 hover:text-white cursor-pointer"
                  >
                    Back
                  </button>
                </div>

                <p className="text-[12px] text-neutral-400">
                  Verify your Shop Name and Phone / Username to set a new PIN.
                </p>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Shop Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recShopName}
                    onChange={(e) => setRecShopName(e.target.value)}
                    placeholder="Exact local shop name"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Phone / Username
                  </label>
                  <input
                    type="text"
                    required
                    value={recPhone}
                    onChange={(e) => setRecPhone(e.target.value)}
                    placeholder="Staff phone or username"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    New PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    minLength={4}
                    value={recNewPin}
                    onChange={(e) => setRecNewPin(e.target.value)}
                    placeholder="4+ digits"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[42px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                >
                  Save New PIN
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: RESTORE */}
        {tab === 'RESTORE' && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-emerald-400" />
              <h2 className="text-[14px] font-bold text-white">Restore Shop Backup</h2>
            </div>

            <p className="text-[12px] text-neutral-400 leading-relaxed">
              Restore your Products, Sales, Customers, Suppliers, Users, and Shop Logo from a backup file or Google Cloud.
            </p>

            <label className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>Choose Backup File (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </label>

            <div className="border-t border-neutral-800 pt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-neutral-300">
                <Cloud className="w-4 h-4 text-sky-400" />
                <span>Or Restore From Google Cloud</span>
              </div>

              {!cloudUser ? (
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={async () => {
                    try {
                      await signInWithGoogleCloud();
                      setBanner({ ok: true, text: 'Signed in! Tap Pull Cloud Backup below.' });
                    } catch (err) {
                      setBanner({
                        ok: false,
                        text: err instanceof Error ? err.message : 'Google sign-in failed.',
                      });
                    }
                  }}
                  className="w-full min-h-[42px] bg-white hover:bg-neutral-200 disabled:opacity-50 text-neutral-950 rounded-xl text-[14px] font-bold cursor-pointer"
                >
                  Sign in with Google
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!isOnline || isSyncing}
                  onClick={async () => {
                    const res = await pullCloudWorkspace();
                    setBanner({ ok: res.ok, text: res.message });
                    if (res.ok) setTab('PIN_LOGIN');
                  }}
                  className="w-full min-h-[42px] bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                >
                  {isSyncing ? 'Restoring...' : `Pull Cloud Backup (${cloudUser.email})`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <footer className="text-center pt-4">
        <span className="text-[12px] font-semibold text-neutral-500">Muso Pos</span>
      </footer>
    </div>
  );
};
