import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  RotateCcw,
  Store,
  Upload,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { LoginMode, SHOP_TYPES, ShopType } from '../../types/retail';
import { navigateToPublicPage } from '../../utils/publicRoutes';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { CloudAccountPanel } from '../cloud/CloudAccountPanel';

type AuthSubview = 'LOGIN' | 'CLOUD' | 'NEW_SHOP' | 'JOIN_SHOP' | 'RESTORE' | 'FORGOT_PIN';
export type AuthEntryTab = 'NEW_SHOP' | 'JOIN_SHOP' | 'PIN_LOGIN' | 'RESTORE' | 'CLOUD';

interface LoginOnboardingScreenProps {
  initialTab?: AuthEntryTab;
  initialMode?: LoginMode;
  onBackToLanding?: () => void;
}

const CashRegisterIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="3" width="10" height="5" rx="1" />
    <path d="M9 8v3" />
    <path d="M3 14l2-3h14l2 3v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z" />
    <path d="M3 16h18" />
    <path d="M10 19h4" />
  </svg>
);

export const LoginOnboardingScreen: React.FC<LoginOnboardingScreenProps> = ({
  initialTab,
  initialMode = 'pos',
  onBackToLanding,
}) => {
  const {
    isShopInitialized,
    isAccountDeactivated,
    authNotice,
    clearAuthNotice,
    shopProfile,
    staffUsers,
    createNewShop,
    joinExistingShop,
    loginWithPhoneAndPin,
    verifyShopForPinReset,
    verifySecurityAnswerForPinReset,
    resetPinWithRecovery,
    restoreFromBackupJson,
    pullCloudWorkspace,
    cloudUser,
    isOnline,
    isSyncing,
  } = useRetail();

  const mapInitialSubview = (tab?: AuthEntryTab): AuthSubview => {
    if (tab === 'CLOUD') return 'CLOUD';
    if (tab === 'NEW_SHOP') return 'NEW_SHOP';
    if (tab === 'JOIN_SHOP') return 'JOIN_SHOP';
    if (tab === 'RESTORE') return 'RESTORE';
    return 'LOGIN';
  };

  const [subview, setSubview] = useState<AuthSubview>(() => mapInitialSubview(initialTab));
  const [selectedMode, setSelectedMode] = useState<LoginMode>(initialMode || 'pos');
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (initialTab) {
      setSubview(mapInitialSubview(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    setSelectedMode(initialMode || 'pos');
  }, [initialMode]);

  const activeNotice =
    banner ||
    authNotice ||
    (isShopInitialized && isAccountDeactivated
      ? { ok: false, text: 'Account Deactivated. Login to reactivate.' }
      : null);

  // Login fields
  const [loginShopCode, setLoginShopCode] = useState(shopProfile.shopCode || '');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);

  useEffect(() => {
    if (shopProfile.shopCode && !loginShopCode) {
      setLoginShopCode(shopProfile.shopCode);
    }
  }, [shopProfile.shopCode, loginShopCode]);

  // New Shop fields
  const [shopName, setShopName] = useState('');
  const [shopType, setShopType] = useState<ShopType>('Shop');
  const [adminName, setAdminName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');

  // Join Existing Shop fields
  const [joinCode, setJoinCode] = useState('');
  const [joinAdminPin, setJoinAdminPin] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  // Restore from Cloud Shop Code filter
  const [restoreShopCode, setRestoreShopCode] = useState(shopProfile.shopCode || '');
  const [availableRestoreShops, setAvailableRestoreShops] = useState<
    Array<{ shopId: string; shopCode: string; shopName: string }>
  >([]);

  // Forgot PIN 3-step recovery state
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1);
  const [recPhone, setRecPhone] = useState('');
  const [recShopName, setRecShopName] = useState('');
  const [recAdminName, setRecAdminName] = useState('');
  const [recQuestion, setRecQuestion] = useState('What is your favourite food?');
  const [recAnswer, setRecAnswer] = useState('');
  const [recNewPin, setRecNewPin] = useState('');
  const [recConfirmPin, setRecConfirmPin] = useState('');

  const openSubview = (next: AuthSubview) => {
    setSubview(next);
    setBanner(null);
    clearAuthNotice();
    if (next === 'FORGOT_PIN') {
      setForgotStep(1);
      setRecPhone('');
      setRecShopName('');
      setRecAdminName('');
      setRecQuestion('What is your favourite food?');
      setRecAnswer('');
      setRecNewPin('');
      setRecConfirmPin('');
    }
  };

  const handleCreateShop = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!shopName.trim() || !adminName.trim() || !newPhone.trim()) {
      setBanner({ ok: false, text: 'Enter Shop Name, Admin Name, and Phone.' });
      return;
    }
    if (!/^\d{4}$/.test(newPin.trim())) {
      setBanner({ ok: false, text: 'PIN must be 4 digits only.' });
      return;
    }
    if (!securityAnswer.trim()) {
      setBanner({ ok: false, text: 'Please answer the Security Question.' });
      return;
    }
    createNewShop({
      shopName: shopName.trim(),
      shopType,
      adminName: adminName.trim(),
      phone: newPhone.trim(),
      pin: newPin.trim(),
      securityAnswer: securityAnswer.trim(),
    });
  };

  const handlePinLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!loginShopCode.trim()) {
      setBanner({ ok: false, text: 'Enter your Shop Code.' });
      return;
    }
    if (!loginPhone.trim() || !loginPin.trim()) {
      setBanner({ ok: false, text: 'Enter your Phone / Username and PIN.' });
      return;
    }
    const res = loginWithPhoneAndPin(loginPhone, loginPin, {
      shopCode: loginShopCode,
      mode: selectedMode,
    });
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Invalid credentials.' });
    }
  };

  const handleVerifyShopStep = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = verifyShopForPinReset({
      phone: recPhone,
      shopName: recShopName,
      adminName: recAdminName,
    });
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Shop not found. Check details.' });
      return;
    }
    setRecQuestion(res.question || 'What is your favourite food?');
    setRecAnswer('');
    setForgotStep(2);
  };

  const handleVerifySecurityStep = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = verifySecurityAnswerForPinReset({
      phone: recPhone,
      shopName: recShopName,
      adminName: recAdminName,
      answer: recAnswer,
    });
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Wrong answer. Try again.' });
      return;
    }
    setRecNewPin('');
    setRecConfirmPin('');
    setForgotStep(3);
  };

  const handleResetPinStep = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const res = resetPinWithRecovery({
      phone: recPhone,
      shopName: recShopName,
      adminName: recAdminName,
      answer: recAnswer,
      newPin: recNewPin,
      confirmPin: recConfirmPin,
    });
    if (res.ok) {
      setBanner({ ok: true, text: 'PIN Reset Successful. Please Login with new PIN.' });
      setLoginPhone(recPhone);
      setLoginPin('');
      setSubview('LOGIN');
      setForgotStep(1);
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
        if (res.ok) {
          setSubview('LOGIN');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleJoinShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!joinCode.trim() || !joinAdminPin.trim()) {
      setBanner({ ok: false, text: 'Enter the Shop Code and Admin PIN.' });
      return;
    }
    setIsJoining(true);
    const res = await joinExistingShop(joinCode, joinAdminPin);
    setIsJoining(false);
    if (!res.ok) {
      setBanner({ ok: false, text: res.error || 'Could not join shop.' });
      return;
    }
    setLoginShopCode(joinCode.trim().toUpperCase());
    setBanner({
      ok: true,
      text: 'Shop synced to this phone! Log in below using your Shop Code, Phone & PIN.',
    });
    setSubview('LOGIN');
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col justify-between px-3 py-4 sm:py-6">
      <div className="w-full max-w-md mx-auto space-y-4">
        {(onBackToLanding || subview !== 'LOGIN') && (
          <div className="flex items-center justify-between gap-2">
            {subview !== 'LOGIN' ? (
              <button
                type="button"
                onClick={() => openSubview('LOGIN')}
                className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-400 hover:text-emerald-300 hover:bg-neutral-900 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBackToLanding}
                className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer"
              >
                ← Back to Website
              </button>
            )}
          </div>
        )}

        {/* Muso Pos Branding Header */}
        <div className="flex flex-col items-center text-center space-y-1 pt-0.5">
          <MusoPosMark size={48} customLogoUrl={shopProfile.logoDataUrl || undefined} />
          <div>
            <h1 className="text-[19px] font-extrabold text-white tracking-tight">
              Muso Pos
            </h1>
            <p className="text-[11px] text-emerald-400 font-semibold tracking-wide">
              Sell Faster, Even Without Network
            </p>
          </div>
        </div>

        {/* Compact Top Tab Strip (visible without scrolling on small phones) */}
        <div
          className="grid grid-cols-5 gap-1 bg-neutral-900 border border-neutral-800 rounded-xl p-1"
          role="tablist"
          aria-label="Account screens"
        >
          {(
            [
              { id: 'LOGIN', label: 'Login' },
              { id: 'CLOUD', label: 'Cloud' },
              { id: 'NEW_SHOP', label: 'New Shop' },
              { id: 'JOIN_SHOP', label: 'Join' },
              { id: 'RESTORE', label: 'Restore' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subview === tab.id}
              onClick={() => openSubview(tab.id)}
              className={`min-h-[36px] px-1 rounded-lg text-[11px] font-bold whitespace-nowrap truncate transition-colors cursor-pointer ${
                subview === tab.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeNotice && (
          <div
            className={`px-3 py-2.5 rounded-xl border text-[12px] flex items-start gap-2 ${
              activeNotice.ok
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                : 'bg-rose-950/60 border-rose-800 text-rose-200'
            }`}
          >
            {activeNotice.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="leading-snug font-semibold">{activeNotice.text}</span>
          </div>
        )}

        {/* CLOUD TAB */}
        {subview === 'CLOUD' && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
                <h2 className="text-[15px] font-bold text-white">Google Cloud Account</h2>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                  cloudUser
                    ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                    : 'bg-neutral-950 border-neutral-700 text-neutral-400'
                }`}
              >
                {cloudUser ? 'Connected' : 'Not connected'}
              </span>
            </div>

            <CloudAccountPanel
              connectLabel="Connect Google Account"
              onSignedIn={() =>
                setBanner({
                  ok: true,
                  text: 'Google Cloud connected! You can now Join a Shop, Restore, or Sync.',
                })
              }
              onError={(text) => setBanner({ ok: false, text })}
              onSignedOut={() => setSubview('CLOUD')}
            />

            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Changing email or signing out will never delete local products, sales, or shop data stored on this phone.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => openSubview('JOIN_SHOP')}
                className="min-h-[40px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[12px] font-bold cursor-pointer"
              >
                Join Shop
              </button>
              <button
                type="button"
                onClick={() => openSubview('RESTORE')}
                className="min-h-[40px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[12px] font-bold cursor-pointer"
              >
                Restore Backup
              </button>
            </div>
          </div>
        )}

        {/* MAIN LOGIN VIEW */}
        {subview === 'LOGIN' && (
          <form
            onSubmit={handlePinLogin}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 shadow-xl"
          >
            {cloudUser && (
              <CloudAccountPanel
                compact
                onSignedIn={() =>
                  setBanner({ ok: true, text: 'Google Cloud account updated.' })
                }
                onError={(text) => setBanner({ ok: false, text })}
                onSignedOut={() => setSubview('CLOUD')}
              />
            )}
            {/* 2 Large Selectable Mode Cards: POS Till (Default) | Back Office */}
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Login Mode">
              <button
                type="button"
                role="radio"
                aria-checked={selectedMode === 'pos'}
                onClick={() => {
                  setSelectedMode('pos');
                  setBanner(null);
                  clearAuthNotice();
                }}
                className={`text-left rounded-xl p-3 border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[108px] ${
                  selectedMode === 'pos'
                    ? 'bg-emerald-950/60 border-emerald-500 text-white shadow-lg shadow-emerald-950/40'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                      selectedMode === 'pos'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-900 text-emerald-400'
                    }`}
                  >
                    <CashRegisterIcon className="w-5 h-5" />
                  </div>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      selectedMode === 'pos' ? 'border-emerald-400' : 'border-neutral-600'
                    }`}
                  >
                    {selectedMode === 'pos' && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    )}
                  </span>
                </div>
                <div>
                  <div className="text-[14px] font-extrabold leading-tight">POS Till</div>
                  <div className="text-[11px] font-semibold text-emerald-400 mt-0.5">
                    Sell Only
                  </div>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={selectedMode === 'backoffice'}
                onClick={() => {
                  setSelectedMode('backoffice');
                  setBanner(null);
                  clearAuthNotice();
                }}
                className={`text-left rounded-xl p-3 border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[108px] ${
                  selectedMode === 'backoffice'
                    ? 'bg-emerald-950/60 border-emerald-500 text-white shadow-lg shadow-emerald-950/40'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                      selectedMode === 'backoffice'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-900 text-emerald-400'
                    }`}
                  >
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      selectedMode === 'backoffice' ? 'border-emerald-400' : 'border-neutral-600'
                    }`}
                  >
                    {selectedMode === 'backoffice' && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    )}
                  </span>
                </div>
                <div>
                  <div className="text-[14px] font-extrabold leading-tight">Back Office</div>
                  <div className="text-[11px] font-semibold text-neutral-400 mt-0.5 leading-snug">
                    Stock, Reports and Settings
                  </div>
                </div>
              </button>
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
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        loginPhone.trim().toLowerCase() === u.phoneOrUsername.trim().toLowerCase()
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
              <label
                htmlFor="login-shop-code"
                className="text-[12px] text-neutral-300 font-semibold block mb-1"
              >
                Shop Code
              </label>
              <input
                id="login-shop-code"
                type="text"
                required
                value={loginShopCode}
                onChange={(e) => {
                  setLoginShopCode(e.target.value.toUpperCase());
                  setBanner(null);
                }}
                placeholder="e.g. MUSO-RJR3TN"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono uppercase tracking-wider focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label
                htmlFor="login-phone-username"
                className="text-[12px] text-neutral-300 font-semibold block mb-1"
              >
                Phone / Username
              </label>
              <input
                id="login-phone-username"
                type="text"
                required
                value={loginPhone}
                onChange={(e) => {
                  setLoginPhone(e.target.value);
                  setBanner(null);
                }}
                placeholder="Enter phone or username"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label
                htmlFor="login-pin-input"
                className="text-[12px] text-neutral-300 font-semibold block mb-1"
              >
                PIN
              </label>
              <div className="relative">
                <input
                  id="login-pin-input"
                  type={showLoginPin ? 'text' : 'password'}
                  inputMode="numeric"
                  required
                  value={loginPin}
                  onChange={(e) => {
                    setLoginPin(e.target.value);
                    setBanner(null);
                  }}
                  placeholder="••••"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-3 pr-11 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPin((v) => !v)}
                  aria-label={showLoginPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                  {showLoginPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[15px] font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-emerald-950/50"
            >
              <LogIn className="w-4 h-4" />
              <span>{selectedMode === 'pos' ? 'Login to POS' : 'Login to Back Office'}</span>
            </button>
          </form>
        )}

        {/* NEW SHOP */}
        {subview === 'NEW_SHOP' && (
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
                placeholder="e.g. Muso Pos"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label
                htmlFor="new-shop-type"
                className="text-[12px] text-neutral-300 font-semibold block mb-1"
              >
                Shop Type
              </label>
              <select
                id="new-shop-type"
                value={shopType}
                onChange={(e) => setShopType(e.target.value as ShopType)}
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              >
                {SHOP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-neutral-400 mt-1">
                Starter products load automatically for your {shopType}
                {shopType === 'Butchery' ? ' (with kg decimals like 0.5kg)' : ''}.
              </p>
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
                  Create PIN (4 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Security Question - What is your favourite food?
              </label>
              <input
                type="text"
                required
                value={securityAnswer}
                onChange={(e) => setSecurityAnswer(e.target.value)}
                placeholder="Your answer (used to reset forgotten PIN)"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-neutral-400">
                Google Cloud Backup (Optional)
              </div>
              <CloudAccountPanel
                compact
                connectLabel="Connect Google Account"
                onSignedIn={() =>
                  setBanner({ ok: true, text: 'Google Cloud connected for this new shop.' })
                }
                onError={(text) => setBanner({ ok: false, text })}
                onSignedOut={() => setSubview('CLOUD')}
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold cursor-pointer transition-colors"
            >
              Create New Shop (30-Day Free Trial)
            </button>

            <p className="text-[11px] text-center text-neutral-400 leading-relaxed pt-0.5">
              By creating account you agree to our{' '}
              <button
                type="button"
                onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Privacy Policy
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigateToPublicPage('TERMS')}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Terms of Use
              </button>
              .
            </p>
          </form>
        )}

        {/* JOIN EXISTING SHOP */}
        {subview === 'JOIN_SHOP' && (
          <form
            onSubmit={handleJoinShop}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-[14px] font-bold text-white">Join Existing Shop</h2>
            </div>

            <p className="text-[12px] text-neutral-400 leading-relaxed">
              Enter your Shop Code (from Settings &gt; Shop Profile) and Admin PIN to sync live with your main shop.
            </p>

            <CloudAccountPanel
              compact
              connectLabel="Step 1: Connect Google Account"
              onSignedIn={() =>
                setBanner({ ok: true, text: 'Google Cloud connected! Enter Shop Code & Admin PIN.' })
              }
              onError={(text) => setBanner({ ok: false, text })}
              onSignedOut={() => setSubview('CLOUD')}
            />

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Shop Code
              </label>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. MUSO-RJR3TN"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono uppercase tracking-wider focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                Admin PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={joinAdminPin}
                onChange={(e) => setJoinAdminPin(e.target.value)}
                placeholder="Enter shop Admin PIN"
                className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <button
              type="submit"
              disabled={isJoining || !isOnline}
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-[14px] font-bold cursor-pointer transition-colors"
            >
              {isJoining ? 'Syncing Shop...' : 'Join Existing Shop'}
            </button>

            <p className="text-[11px] text-center text-neutral-400 leading-relaxed pt-0.5">
              By creating account you agree to our{' '}
              <button
                type="button"
                onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Privacy Policy
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigateToPublicPage('TERMS')}
                className="text-emerald-400 hover:underline font-semibold cursor-pointer"
              >
                Terms of Use
              </button>
              .
            </p>
          </form>
        )}

        {/* RESTORE BACKUP */}
        {subview === 'RESTORE' && (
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

              <CloudAccountPanel
                compact
                connectLabel="Connect Google Account"
                onSignedIn={() =>
                  setBanner({ ok: true, text: 'Signed in! Enter Shop Code & tap Pull Cloud Backup below.' })
                }
                onError={(text) => setBanner({ ok: false, text })}
                onSignedOut={() => setSubview('CLOUD')}
              />

              {cloudUser && (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] text-neutral-400 font-semibold block mb-1">
                      Shop Code {isShopInitialized && shopProfile.shopCode ? '(Locked to current shop)' : '(Optional if only 1 shop)'}
                    </label>
                    <input
                      type="text"
                      value={restoreShopCode}
                      readOnly={Boolean(isShopInitialized && shopProfile.shopCode)}
                      onChange={(e) => setRestoreShopCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MUSO-RJR3TN"
                      className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-1.5 text-[13px] text-white font-mono uppercase tracking-wider focus:border-emerald-500 focus:outline-hidden"
                    />
                  </div>

                  {availableRestoreShops.length > 1 && (
                    <div className="space-y-1">
                      <div className="text-[11px] text-amber-300 font-semibold">
                        Select your Shop Code:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {availableRestoreShops.map((sh) => (
                          <button
                            key={sh.shopId}
                            type="button"
                            onClick={() => setRestoreShopCode(sh.shopCode)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                              restoreShopCode.trim().toUpperCase() === sh.shopCode
                                ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                                : 'bg-neutral-950 border-neutral-700 text-neutral-200 hover:border-neutral-500'
                            }`}
                          >
                            {sh.shopName} ({sh.shopCode})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!isOnline || isSyncing}
                    onClick={async () => {
                      const res = await pullCloudWorkspace(restoreShopCode);
                      setBanner({ ok: res.ok, text: res.message });
                      if (res.availableShops) {
                        setAvailableRestoreShops(res.availableShops);
                      }
                      if (res.ok) {
                        setAvailableRestoreShops([]);
                        setSubview('LOGIN');
                      }
                    }}
                    className="w-full min-h-[42px] bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                  >
                    {isSyncing ? 'Restoring...' : `Pull Cloud Backup (${cloudUser.email})`}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FORGOT PIN 3-STEP RECOVERY */}
        {subview === 'FORGOT_PIN' && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="text-[14px] font-bold text-white">
                  Forgot PIN · Step {forgotStep} of 3
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <div className={`h-1.5 rounded-full ${forgotStep >= 1 ? 'bg-emerald-500' : 'bg-neutral-800'}`} />
              <div className={`h-1.5 rounded-full ${forgotStep >= 2 ? 'bg-emerald-500' : 'bg-neutral-800'}`} />
              <div className={`h-1.5 rounded-full ${forgotStep >= 3 ? 'bg-emerald-500' : 'bg-neutral-800'}`} />
            </div>

            {forgotStep === 1 && (
              <form onSubmit={handleVerifyShopStep} className="space-y-3">
                <p className="text-[12px] text-neutral-400">
                  Step 1: Verify Shop — enter the exact details used to create your shop.
                </p>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={recPhone}
                    onChange={(e) => {
                      setRecPhone(e.target.value);
                      setBanner(null);
                    }}
                    placeholder="Phone used to create shop"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Shop Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recShopName}
                    onChange={(e) => {
                      setRecShopName(e.target.value);
                      setBanner(null);
                    }}
                    placeholder="Your shop name"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Admin Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recAdminName}
                    onChange={(e) => {
                      setRecAdminName(e.target.value);
                      setBanner(null);
                    }}
                    placeholder="Admin name"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                >
                  Verify My Shop
                </button>
              </form>
            )}

            {forgotStep === 2 && (
              <form onSubmit={handleVerifySecurityStep} className="space-y-3">
                <p className="text-[12px] text-neutral-400">
                  Step 2: Security Question
                </p>

                <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-[13px] font-bold text-emerald-300">
                  {recQuestion}
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Answer
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={recAnswer}
                    onChange={(e) => {
                      setRecAnswer(e.target.value);
                      setBanner(null);
                    }}
                    placeholder="Enter your saved answer"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(1);
                      setBanner(null);
                    }}
                    className="px-3 min-h-[42px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-[13px] font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                  >
                    Verify Answer
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 3 && (
              <form onSubmit={handleResetPinStep} className="space-y-3">
                <p className="text-[12px] text-neutral-400">
                  Step 3: Create New PIN (4 digits only)
                </p>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    New PIN (4 digits)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    autoFocus
                    maxLength={4}
                    value={recNewPin}
                    onChange={(e) => {
                      setRecNewPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setBanner(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Confirm New PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={4}
                    value={recConfirmPin}
                    onChange={(e) => {
                      setRecConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setBanner(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-[14px] text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[14px] font-bold cursor-pointer"
                >
                  Reset PIN
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Bottom Text Links: New Shop | Join Shop | Restore | Forgot PIN + Legal Footer */}
      <footer className="text-center pt-5 space-y-2.5 max-w-md mx-auto w-full">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[12px] font-semibold text-neutral-400">
          <button
            type="button"
            onClick={() => openSubview('CLOUD')}
            className={`hover:text-emerald-400 hover:underline cursor-pointer ${
              subview === 'CLOUD' ? 'text-emerald-400 underline' : ''
            }`}
          >
            Cloud
          </button>
          <span className="text-neutral-700" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => openSubview('NEW_SHOP')}
            className={`hover:text-emerald-400 hover:underline cursor-pointer ${
              subview === 'NEW_SHOP' ? 'text-emerald-400 underline' : ''
            }`}
          >
            New Shop
          </button>
          <span className="text-neutral-700" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => openSubview('JOIN_SHOP')}
            className={`hover:text-emerald-400 hover:underline cursor-pointer ${
              subview === 'JOIN_SHOP' ? 'text-emerald-400 underline' : ''
            }`}
          >
            Join Shop
          </button>
          <span className="text-neutral-700" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => openSubview('RESTORE')}
            className={`hover:text-emerald-400 hover:underline cursor-pointer ${
              subview === 'RESTORE' ? 'text-emerald-400 underline' : ''
            }`}
          >
            Restore
          </button>
          <span className="text-neutral-700" aria-hidden="true">|</span>
          <button
            type="button"
            onClick={() => openSubview('FORGOT_PIN')}
            className={`hover:text-emerald-400 hover:underline cursor-pointer ${
              subview === 'FORGOT_PIN' ? 'text-emerald-400 underline' : ''
            }`}
          >
            Forgot PIN
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-neutral-500">
          <button
            type="button"
            onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
            className="hover:text-emerald-400 hover:underline cursor-pointer"
          >
            Privacy Policy
          </button>
          <span className="text-neutral-700" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => navigateToPublicPage('USER_MANUAL')}
            className="hover:text-emerald-400 hover:underline cursor-pointer"
          >
            User Manual
          </button>
          <span className="text-neutral-700" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => navigateToPublicPage('TERMS')}
            className="hover:text-emerald-400 hover:underline cursor-pointer"
          >
            Terms of Use
          </button>
        </div>

        <div>
          <span className="text-[11px] font-semibold text-neutral-600">
            Muso Pos
          </span>
        </div>
      </footer>
    </div>
  );
};
