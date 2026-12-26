import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  BookOpen,
  CheckCircle2,
  Cloud,
  Copy,
  Crown,
  DatabaseBackup,
  Download,
  Edit2,
  FileText,
  FolderTree,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  MessageCircle,
  Monitor,
  Plus,
  PowerOff,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import { CloudAccountPanel } from '../cloud/CloudAccountPanel';
import { canManageTargetUser } from '../../utils/authAccess';
import {
  AppTab,
  PLAN_CATALOG,
  ROLE_DEFINITIONS,
  ShopProfile,
  StaffUser,
  UserRole,
} from '../../types/retail';
import {
  BLUETOOTH_DISCONNECTED_MESSAGE,
  BLUETOOTH_UNSUPPORTED_MESSAGE,
  buildTestPrintEscPos,
  DefaultPrinterMode,
  forgetSavedBluetoothPrinter,
  isBluetoothPrintingSupported,
  printEscPosPayload,
  savePrinterSettings,
  scanAndConnectBluetoothPrinter,
  ThermalPaperWidth,
} from '../../utils/bluetoothPrinter';
import { safePrintWithFallback } from '../../utils/exportDelivery';
import { getTrialDaysLeft } from '../../utils/packUtils';
import { navigateToPublicPage } from '../../utils/publicRoutes';
import { REPORT_CATALOG, resolveEnabledReportIds } from '../../utils/reportCatalog';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { PickFromContactsButton } from '../common/PickFromContactsControl';
import { usePrinterState } from '../common/PrintActionControl';
import { DepartmentsManager } from './DepartmentsManager';
import { LogoCropModal } from './LogoCropModal';

const APP_NAME = 'Muso POS';
const LOCAL_APP_VERSION = 'v1.5';

export type SettingsSection =
  | 'PROFILE'
  | 'PRINTER'
  | 'DEPARTMENTS'
  | 'REPORTS'
  | 'ACCOUNT'
  | 'USERS'
  | 'BACKUP'
  | 'PLANS'
  | 'HELP'
  | 'ABOUT';
type DangerModalMode = null | 'CLEAR_DATA' | 'DEACTIVATE' | 'DELETE_STEP_1' | 'DELETE_STEP_2';

interface SettingsViewProps {
  initialSection?: SettingsSection;
  onNavigate?: (tab: AppTab) => void;
  onOpenExpenseCodes?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSection = 'PROFILE',
  onNavigate,
  onOpenExpenseCodes,
}) => {
  const {
    products,
    sales,
    shopProfile,
    subscription,
    tills,
    staffUsers,
    activeUser,
    activePermissions,
    hasDailyAutoBackup,
    updateShopProfile,
    upgradePlanDemo,
    openPaywall,
    addTill,
    removeTill,
    addStaffUser,
    updateStaffUser,
    deleteStaffUser,
    createBackupNow,
    exportBackupJson,
    restoreFromBackupJson,
    wipeShopData,
    openRateModal,
    openFeedbackModal,
    cloudUser,
    isOnline,
    isSyncing,
    syncNow,
    clearAllShopData,
    deactivateAccount,
    deleteAccountPermanently,
    changeAccountPin,
  } = useRetail();

  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [reportSearch, setReportSearch] = useState('');
  const [draft, setDraft] = useState<ShopProfile>(shopProfile);
  const [zigRateInput, setZigRateInput] = useState<string>(String(shopProfile.currencyRates.ZiG ?? 27.5));
  const [zarRateInput, setZarRateInput] = useState<string>(String(shopProfile.currencyRates.ZAR ?? 18.5));
  const [banner, setBanner] = useState<{ text: string; isUpgrade?: boolean } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Logo crop
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [rawCropSrc, setRawCropSrc] = useState('');
  const [isCropOpen, setIsCropOpen] = useState(false);

  // Tills form
  const [newTillName, setNewTillName] = useState('');

  // Users form
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [uName, setUName] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPin, setUPin] = useState('');
  const [uRole, setURole] = useState<UserRole>('CASHIER');
  const [uCanApprovePromos, setUCanApprovePromos] = useState(false);
  const [uCanAddExpenses, setUCanAddExpenses] = useState(true);
  const [uCanApproveExpenses, setUCanApproveExpenses] = useState(false);

  // Restore input
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  // Danger Zone modal state
  const [dangerModal, setDangerModal] = useState<DangerModalMode>(null);
  const [dangerPin, setDangerPin] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [dangerError, setDangerError] = useState('');
  const [dangerSubmitting, setDangerSubmitting] = useState(false);

  // Account > Change PIN & Security Answer state
  const [oldPin, setOldPin] = useState('');
  const [newAccountPin, setNewAccountPin] = useState('');
  const [confirmAccountPin, setConfirmAccountPin] = useState('');
  const [pinChangeError, setPinChangeError] = useState('');
  const [pinChangeSuccess, setPinChangeSuccess] = useState('');
  const [secCurrentPin, setSecCurrentPin] = useState('');
  const [secAnswerDraft, setSecAnswerDraft] = useState('');
  const [secStatus, setSecStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Printer settings state
  const { settings: printerSettings, btStatus } = usePrinterState();
  const [btBusy, setBtBusy] = useState(false);
  const [printerNotice, setPrinterNotice] = useState<{
    ok: boolean;
    text: string;
    disconnectedFallback?: boolean;
  } | null>(null);

  const openDangerModal = (mode: Exclude<DangerModalMode, null>) => {
    setDangerModal(mode);
    setDangerPin('');
    setDeleteConfirmText('');
    setDangerError('');
    setDangerSubmitting(false);
  };

  const closeDangerModal = () => {
    if (dangerSubmitting) return;
    setDangerModal(null);
    setDangerPin('');
    setDeleteConfirmText('');
    setDangerError('');
  };

  const handleConfirmClearData = async (e: React.FormEvent) => {
    e.preventDefault();
    setDangerError('');
    setDangerSubmitting(true);
    const res = await clearAllShopData(dangerPin);
    setDangerSubmitting(false);
    if (!res.ok) {
      setDangerError(res.error || 'Incorrect PIN.');
      return;
    }
    setDangerModal(null);
    setDangerPin('');
    if (onNavigate) {
      onNavigate('DASHBOARD');
    } else {
      notify('Data Cleared');
    }
  };

  const handleConfirmDeactivate = (e: React.FormEvent) => {
    e.preventDefault();
    setDangerError('');
    const res = deactivateAccount(dangerPin);
    if (!res.ok) {
      setDangerError(res.error || 'Incorrect PIN.');
      return;
    }
    setDangerModal(null);
    setDangerPin('');
  };

  const handleConfirmDeleteForever = async (e: React.FormEvent) => {
    e.preventDefault();
    setDangerError('');
    setDangerSubmitting(true);
    const res = await deleteAccountPermanently(dangerPin, deleteConfirmText);
    setDangerSubmitting(false);
    if (!res.ok) {
      setDangerError(res.error || 'Confirmation failed.');
      return;
    }
    setDangerModal(null);
    setDangerPin('');
    setDeleteConfirmText('');
  };

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setDraft(shopProfile);
    setZigRateInput(String(shopProfile.currencyRates.ZiG ?? 27.5));
    setZarRateInput(String(shopProfile.currencyRates.ZAR ?? 18.5));
  }, [shopProfile]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const notify = (text: string, isUpgrade = false) => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    setBanner({ text, isUpgrade });
    if (!isUpgrade) {
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner(null);
        bannerTimerRef.current = null;
      }, 4000);
    }
  };

  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeError('');
    setPinChangeSuccess('');
    const res = changeAccountPin({
      oldPin,
      newPin: newAccountPin,
      confirmPin: confirmAccountPin,
    });
    if (!res.ok) {
      setPinChangeError(res.error || 'Could not change PIN.');
      return;
    }
    setOldPin('');
    setNewAccountPin('');
    setConfirmAccountPin('');
    setPinChangeSuccess('PIN changed successfully.');
    notify('PIN changed successfully.');
  };

  const handleSaveSecurityAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    setSecStatus(null);
    if (!activeUser || secCurrentPin.trim() !== activeUser.pin) {
      setSecStatus({ ok: false, text: 'Enter your current PIN to update Security Answer.' });
      return;
    }
    if (!secAnswerDraft.trim()) {
      setSecStatus({ ok: false, text: 'Enter an answer to save.' });
      return;
    }
    updateShopProfile({
      securityQuestion: shopProfile.securityQuestion || 'What is your favourite food?',
      securityAnswer: secAnswerDraft.trim(),
    });
    setSecCurrentPin('');
    setSecAnswerDraft('');
    setSecStatus({ ok: true, text: 'Security answer saved.' });
  };

  const renderChangePinCard = () => (
    <form
      onSubmit={handleChangePinSubmit}
      className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
    >
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
        <div>
          <h2 className="text-[14px] font-bold text-white">Change PIN</h2>
          <p className="text-[11px] text-neutral-400">
            Update login PIN for {activeUser?.displayName} (4 digits only)
          </p>
        </div>
      </div>

      <div>
        <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
          Old PIN
        </label>
        <input
          type="password"
          inputMode="numeric"
          required
          value={oldPin}
          onChange={(e) => {
            setOldPin(e.target.value);
            setPinChangeError('');
            setPinChangeSuccess('');
          }}
          placeholder="••••"
          className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
            New PIN (4 digits)
          </label>
          <input
            type="password"
            inputMode="numeric"
            required
            maxLength={4}
            value={newAccountPin}
            onChange={(e) => {
              setNewAccountPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinChangeError('');
              setPinChangeSuccess('');
            }}
            placeholder="••••"
            className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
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
            value={confirmAccountPin}
            onChange={(e) => {
              setConfirmAccountPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinChangeError('');
              setPinChangeSuccess('');
            }}
            placeholder="••••"
            className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
          />
        </div>
      </div>

      {pinChangeError && (
        <p className="text-[12px] font-semibold text-rose-400">{pinChangeError}</p>
      )}
      {pinChangeSuccess && (
        <p className="text-[12px] font-semibold text-emerald-400">{pinChangeSuccess}</p>
      )}

      <button
        type="submit"
        className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
      >
        Change PIN
      </button>
    </form>
  );

  if (!activePermissions.canManageSettings) {
    return (
      <div className="space-y-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
          <ShieldCheck className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-[15px] font-bold text-white">Account Settings</h2>
          <p className="text-[12px] text-neutral-400">
            Ask an Admin or Manager to edit Shop Profile, Users, or Backups.
          </p>
        </div>
        {renderChangePinCard()}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 text-[12px]">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="font-bold text-white">About {APP_NAME}</div>
              <div className="text-neutral-400 font-mono">App Version: {LOCAL_APP_VERSION}</div>
            </div>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openRateModal}
            className="flex-1 min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Star className="w-4 h-4 fill-white" />
            <span>Rate Muso Pos</span>
          </button>
          <button
            type="button"
            onClick={openFeedbackModal}
            className="flex-1 min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Feedback</span>
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedZig = Number(zigRateInput);
    const parsedZar = Number(zarRateInput);
    const nextRates = {
      ...draft.currencyRates,
      ZiG: Number.isFinite(parsedZig) && parsedZig > 0 ? parsedZig : 27.5,
      ZAR: Number.isFinite(parsedZar) && parsedZar > 0 ? parsedZar : 18.5,
    };
    setZigRateInput(String(nextRates.ZiG));
    setZarRateInput(String(nextRates.ZAR));
    updateShopProfile({
      shopName: draft.shopName.trim() || 'Muso Pos',
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      email: draft.email.trim(),
      logoDataUrl: draft.logoDataUrl,
      receiptFooterNote:
        draft.receiptFooterNote.trim() || 'Thank you for shopping with us!',
      currencyRates: nextRates,
      autoBackupDaily: draft.autoBackupDaily,
      expenseApprovalMode: draft.expenseApprovalMode || 'ALL',
      expenseApprovalLimitUsd: Math.max(0, Number(draft.expenseApprovalLimitUsd ?? 20) || 0),
      allowNegativeStock: Boolean(draft.allowNegativeStock),
    });
    notify('Shop Profile & Receipt settings saved.');
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawCropSrc(reader.result);
        setIsCropOpen(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTargetUser(activeUser?.role, editingUser ? editingUser.role : uRole, uRole)) {
      notify('Only the Shop Owner (Admin) can create or edit an Admin account.');
      return;
    }
    if (!uName.trim() || !uPhone.trim() || !/^\d{4}$/.test(uPin.trim())) {
      notify('Enter Name, Phone/Username, and a 4-digit PIN.');
      return;
    }
    const effectivePromoApprove = uRole === 'ADMIN' ? true : uCanApprovePromos;
    const effectiveAddExpenses = uRole === 'ADMIN' ? true : uCanAddExpenses;
    const effectiveApproveExpenses = uRole === 'ADMIN' ? true : uCanApproveExpenses;
    if (editingUser) {
      updateStaffUser(editingUser.id, {
        displayName: uName.trim(),
        phoneOrUsername: uPhone.trim(),
        pin: uPin.trim(),
        role: uRole,
        canApprovePromotions: effectivePromoApprove,
        canAddExpenses: effectiveAddExpenses,
        canApproveExpenses: effectiveApproveExpenses,
      });
      notify(`Updated ${uName.trim()}.`);
    } else {
      const res = addStaffUser({
        displayName: uName.trim(),
        phoneOrUsername: uPhone.trim(),
        pin: uPin.trim(),
        role: uRole,
        canApprovePromotions: effectivePromoApprove,
        canAddExpenses: effectiveAddExpenses,
        canApproveExpenses: effectiveApproveExpenses,
      });
      if (!res.ok) {
        notify(res.upgradeMessage || res.error || 'User limit reached.', true);
        return;
      }
      notify(`Added ${uName.trim()} (${ROLE_DEFINITIONS[uRole].shortLabel}).`);
    }
    setShowUserForm(false);
    setEditingUser(null);
    setUName('');
    setUPhone('');
    setUPin('');
    setUCanApprovePromos(false);
    setUCanAddExpenses(true);
    setUCanApproveExpenses(false);
  };

  const handleAddTill = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addTill(newTillName);
    if (!res.ok) {
      notify(res.upgradeMessage || res.error || 'Till limit reached.', true);
      return;
    }
    setNewTillName('');
    notify('Added new POS Till.');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = restoreFromBackupJson(reader.result);
        notify(res.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const trialDaysLeft = getTrialDaysLeft(subscription.trialEndsAt);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-[18px] font-bold text-white">Settings</h1>
        <p className="text-[12px] text-neutral-400">
          Shop Profile, Users &amp; Roles, Live Receipt Settings, Backups &amp; Plans
        </p>
      </div>

      {/* 10 Compact Tabs fitting cleanly across 2 rows on mobile/desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        {(
          [
            ['PROFILE', 'Shop', Store],
            ['PRINTER', 'Printer', Printer],
            ['DEPARTMENTS', 'Depts', FolderTree],
            ['REPORTS', 'Reports', SlidersHorizontal],
            ['ACCOUNT', 'Account', KeyRound],
            ['USERS', 'Users', Users],
            ['BACKUP', 'Backup', DatabaseBackup],
            ['PLANS', 'Plans', Crown],
            ['HELP', 'Help & Legal', HelpCircle],
            ['ABOUT', 'About', Info],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`min-h-[40px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              section === key ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {banner && (
        <div
          className={`rounded-xl px-3 py-2 text-[12px] flex items-center justify-between gap-2 border ${
            banner.isUpgrade
              ? 'bg-amber-950/60 border-amber-700 text-amber-200'
              : 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                banner.isUpgrade ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
            <span>{banner.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {banner.isUpgrade && (
              <button
                type="button"
                onClick={openPaywall}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
              >
                Upgrade Plan
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* A & C) SHOP PROFILE + LIVE RECEIPT PREVIEW */}
      {section === 'PROFILE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-3 text-[13px]"
          >
            {/* Multi-Device Shop Code & Live Sync Box */}
            <div className="bg-neutral-950 border border-emerald-800/60 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-neutral-400 font-semibold uppercase tracking-wide">
                    Multi-Device Shop Code
                  </div>
                  <div className="text-[17px] font-mono font-extrabold text-emerald-400 tracking-wider truncate">
                    {shopProfile.shopCode || 'GENERATING...'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!shopProfile.shopCode) return;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(shopProfile.shopCode).catch(() => {});
                    }
                    setCopiedCode(true);
                    notify(`Copied Shop Code ${shopProfile.shopCode}`);
                    window.setTimeout(() => setCopiedCode(false), 2500);
                  }}
                  className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCode ? 'Copied!' : 'Copy Shop Code'}</span>
                </button>
              </div>
              <div className="space-y-2 pt-1.5 border-t border-neutral-800 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-neutral-400">
                    Use this code + your Admin PIN to link another phone
                  </span>
                  {cloudUser && (
                    <button
                      type="button"
                      disabled={!isOnline || isSyncing}
                      onClick={() => syncNow()}
                      className="px-2.5 py-1 bg-emerald-950/70 border border-emerald-700 text-emerald-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
                    </button>
                  )}
                </div>
                <CloudAccountPanel
                  compact
                  connectLabel="Connect Google Account"
                  onSignedIn={() => notify('Google Cloud connected.')}
                  onError={(text) => notify(text)}
                />
              </div>
            </div>
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex items-center gap-3">
              <MusoPosMark size={56} customLogoUrl={draft.logoDataUrl || undefined} />
              <div className="flex-1 space-y-1.5">
                <div className="text-[13px] font-bold text-white">Shop Logo</div>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold cursor-pointer"
                  >
                    {draft.logoDataUrl ? 'Change Logo' : 'Upload & Crop'}
                  </button>
                  {draft.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((d) => ({ ...d, logoDataUrl: '' }));
                        updateShopProfile({ logoDataUrl: '' });
                      }}
                      className="px-2.5 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg text-[12px] cursor-pointer"
                    >
                      Use Default
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Shop Name
                </label>
                <input
                  type="text"
                  required
                  value={draft.shopName}
                  onChange={(e) => setDraft((d) => ({ ...d, shopName: e.target.value }))}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Phone Number
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                    className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                  />
                  <PickFromContactsButton
                    onPick={({ phone, name }) =>
                      setDraft((d) => ({
                        ...d,
                        phone,
                        shopName: !d.shopName.trim() && name ? name : d.shopName,
                      }))
                    }
                  />
                </div>
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  Receipt Thank You Message
                </label>
                <input
                  type="text"
                  value={draft.receiptFooterNote}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, receiptFooterNote: e.target.value }))
                  }
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  1 USD = ZiG
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={zigRateInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setZigRateInput(val);
                    const n = Number(val);
                    if (val !== '' && Number.isFinite(n) && n > 0) {
                      setDraft((d) => ({
                        ...d,
                        currencyRates: { ...d.currencyRates, ZiG: n },
                      }));
                    }
                  }}
                  onBlur={() => {
                    const n = Number(zigRateInput);
                    if (!zigRateInput.trim() || !Number.isFinite(n) || n <= 0) {
                      const fallback = draft.currencyRates.ZiG || 27.5;
                      setZigRateInput(String(fallback));
                    }
                  }}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                  1 USD = ZAR
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={zarRateInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setZarRateInput(val);
                    const n = Number(val);
                    if (val !== '' && Number.isFinite(n) && n > 0) {
                      setDraft((d) => ({
                        ...d,
                        currencyRates: { ...d.currencyRates, ZAR: n },
                      }));
                    }
                  }}
                  onBlur={() => {
                    const n = Number(zarRateInput);
                    if (!zarRateInput.trim() || !Number.isFinite(n) || n <= 0) {
                      const fallback = draft.currencyRates.ZAR || 18.5;
                      setZarRateInput(String(fallback));
                    }
                  }}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-neutral-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-emerald-400">
                    Accounting &amp; Expense Approval Settings
                  </span>
                  {(onOpenExpenseCodes || onNavigate) && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenExpenseCodes ? onOpenExpenseCodes() : onNavigate?.('REPORTS')
                      }
                      className="text-[11px] font-bold text-emerald-300 hover:text-white cursor-pointer"
                    >
                      Manage Expense Codes &rarr;
                    </button>
                  )}
                </div>
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-neutral-200 mb-1.5">
                      Expense Approval Rule
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({ ...d, expenseApprovalMode: 'ALL' }))
                        }
                        className={`px-2.5 py-2 rounded-lg border text-left font-semibold cursor-pointer ${
                          (draft.expenseApprovalMode || 'ALL') === 'ALL'
                            ? 'bg-emerald-950/70 border-emerald-600 text-emerald-200'
                            : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                        }`}
                      >
                        <div className="font-bold">All expenses require approval</div>
                        <div className="text-[10px] text-neutral-400">
                          Every submitted expense waits for an Approver
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({ ...d, expenseApprovalMode: 'ABOVE_LIMIT' }))
                        }
                        className={`px-2.5 py-2 rounded-lg border text-left font-semibold cursor-pointer ${
                          draft.expenseApprovalMode === 'ABOVE_LIMIT'
                            ? 'bg-emerald-950/70 border-emerald-600 text-emerald-200'
                            : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                        }`}
                      >
                        <div className="font-bold">
                          Only above ${draft.expenseApprovalLimitUsd ?? 20}
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          Small expenses up to limit auto-approve
                        </div>
                      </button>
                    </div>
                  </div>

                  {draft.expenseApprovalMode === 'ABOVE_LIMIT' && (
                    <div>
                      <label className="text-[11px] text-neutral-300 font-semibold block mb-1">
                        Approval Limit ($ USD)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.expenseApprovalLimitUsd ?? 20}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            expenseApprovalLimitUsd: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full sm:w-48 min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                      />
                    </div>
                  )}

                  {activeUser?.role === 'ADMIN' && (
                    <div className="pt-1.5 border-t border-neutral-800 space-y-1.5">
                      <div className="text-[11px] font-bold text-neutral-200">
                        Expense Approvers (Admins can always approve)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {staffUsers
                          .filter((u) => u.status === 'ACTIVE')
                          .map((u) => {
                            const isAdminUser = u.role === 'ADMIN';
                            const isApproverUser =
                              isAdminUser ||
                              (u.canApproveExpenses ??
                                ROLE_DEFINITIONS[u.role]?.canApproveExpenses ??
                                false);
                            return (
                              <label
                                key={u.id}
                                className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                                  isApproverUser
                                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                                    : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                } ${isAdminUser ? 'opacity-85' : 'cursor-pointer'}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isApproverUser}
                                  disabled={isAdminUser}
                                  onChange={(e) => {
                                    updateStaffUser(u.id, {
                                      canApproveExpenses: e.target.checked,
                                    });
                                    notify(
                                      `${u.displayName} ${
                                        e.target.checked ? 'assigned as' : 'removed from'
                                      } Expense Approver.`
                                    );
                                  }}
                                  className="accent-emerald-500 w-3.5 h-3.5"
                                />
                                <span className="font-semibold">{u.displayName}</span>
                                <span className="text-[10px] text-neutral-400">
                                  ({ROLE_DEFINITIONS[u.role]?.shortLabel})
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-neutral-200">
                      <Lock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Opening Balances, Capital &amp; Drawings (Read-Only)</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        shopProfile.openingBalancesLocked
                          ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                          : 'bg-amber-950/60 border-amber-700 text-amber-300'
                      }`}
                    >
                      {shopProfile.openingBalancesLocked ? 'LOCKED' : 'SETUP REQUIRED'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-neutral-400">Opening Capital</div>
                      <div className="font-mono font-bold text-white">
                        ${(Number(shopProfile.openingCapitalUsd ?? 0)).toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-neutral-400">Opening Drawings</div>
                      <div className="font-mono font-bold text-white">
                        ${(Number(shopProfile.drawingsUsd ?? 0)).toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-neutral-400">Opening Cash</div>
                      <div className="font-mono font-bold text-white">
                        ${(Number(shopProfile.openingCashUsd ?? 0)).toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-neutral-400">Opening Bank</div>
                      <div className="font-mono font-bold text-white">
                        ${(Number(shopProfile.openingBankUsd ?? 0)).toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5">
                      <div className="text-neutral-400">Opening Mobile Money</div>
                      <div className="font-mono font-bold text-white">
                        ${(Number(shopProfile.openingMobileMoneyUsd ?? 0)).toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    To lock, unlock with Owner PIN, or record capital/drawings/cash adjustments with full audit history, go to{' '}
                    <span className="text-emerald-400 font-semibold">Reports &gt; Balance Sheet</span>.
                  </p>
                </div>

                {activeUser?.role === 'ADMIN' && (
                  <label className="mt-2 flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.allowNegativeStock)}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, allowNegativeStock: e.target.checked }))
                      }
                      className="mt-0.5 w-4 h-4 accent-emerald-500 rounded"
                    />
                    <span className="text-[12px] leading-snug">
                      <span className="font-bold text-white block">
                        Allow Negative Stock at POS (Admin Override)
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        When unchecked (default), POS blocks sales when stock is insufficient.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
            >
              Save Profile &amp; Receipt Settings
            </button>
          </form>

          {/* C) Live Receipt Preview */}
          <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-white uppercase">
              <Receipt className="w-4 h-4 text-emerald-400" />
              <span>Live Receipt Preview</span>
            </div>
            <div className="bg-white text-neutral-900 rounded-xl p-4 space-y-2 text-[12px]">
              <div className="text-center space-y-1 border-b border-dashed border-neutral-300 pb-2">
                <div className="flex justify-center">
                  <MusoPosMark size={40} customLogoUrl={draft.logoDataUrl || undefined} />
                </div>
                <div className="text-[15px] font-extrabold uppercase text-neutral-950">
                  {draft.shopName || 'Muso Pos'}
                </div>
                {draft.address && (
                  <div className="text-[11px] text-neutral-600">{draft.address}</div>
                )}
                {(draft.phone || draft.email) && (
                  <div className="text-[11px] text-neutral-600">
                    {[draft.phone, draft.email].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div className="font-mono text-[11px] font-bold pt-1">
                  #{activeUser?.initials || 'MP'}-0001
                </div>
              </div>
              <div className="flex justify-between text-[11px] font-mono">
                <span>Sample Item x1</span>
                <span className="font-bold">$1.00</span>
              </div>
              <div className="border-t border-dashed border-neutral-300 pt-2 text-center text-[11px] text-neutral-600">
                <div>{draft.receiptFooterNote}</div>
                <div className="font-mono font-bold text-neutral-800 mt-0.5">
                  Served by: {activeUser?.displayName || 'Staff'}
                </div>
                <div className="text-[10px] text-neutral-400 mt-0.5">Muso Pos</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINTER SETTINGS */}
      {section === 'PRINTER' && (() => {
        const btSupported = isBluetoothPrintingSupported();
        const savedBt = printerSettings.savedBluetoothPrinter;

        const handleConnectBt = async () => {
          if (!btSupported) {
            setPrinterNotice({ ok: false, text: BLUETOOTH_UNSUPPORTED_MESSAGE });
            return;
          }
          setBtBusy(true);
          setPrinterNotice(null);
          try {
            const res = await scanAndConnectBluetoothPrinter();
            if (res.ok) {
              setPrinterNotice({
                ok: true,
                text: `Connected: ${res.printerName || 'Bluetooth Printer'}`,
              });
            } else if (!res.cancelled) {
              setPrinterNotice({
                ok: false,
                text: res.message || BLUETOOTH_UNSUPPORTED_MESSAGE,
              });
            }
          } finally {
            setBtBusy(false);
          }
        };

        const handleForgetBt = () => {
          forgetSavedBluetoothPrinter();
          setPrinterNotice({
            ok: true,
            text: 'Saved Bluetooth printer forgotten.',
          });
        };

        const handleTestPrint = async () => {
          setBtBusy(true);
          setPrinterNotice(null);
          try {
            const payload = buildTestPrintEscPos(
              shopProfile.shopName || 'Muso Pos',
              printerSettings.paperWidth
            );
            const res = await printEscPosPayload(payload, { forceScan: false });
            if (res.ok) {
              setPrinterNotice({
                ok: true,
                text: `Test printed on ${res.printerName || 'Bluetooth Printer'}.`,
              });
            } else if (res.cancelled) {
              // user dismissed selector
            } else if (res.unsupported) {
              setPrinterNotice({
                ok: false,
                text: res.message || BLUETOOTH_UNSUPPORTED_MESSAGE,
                disconnectedFallback: true,
              });
            } else {
              setPrinterNotice({
                ok: false,
                text: res.message || BLUETOOTH_DISCONNECTED_MESSAGE,
                disconnectedFallback: true,
              });
            }
          } finally {
            setBtBusy(false);
          }
        };

        const handlePaperWidthChange = (width: ThermalPaperWidth) => {
          savePrinterSettings({ paperWidth: width });
          notify(`Thermal paper size set to ${width}.`);
        };

        const handleDefaultPrinterChange = (mode: DefaultPrinterMode) => {
          if (mode === 'SYSTEM') {
            savePrinterSettings({
              defaultPrinter: 'SYSTEM',
              lastPrintChoice: { mode: 'SYSTEM', label: 'System Printer' },
            });
            notify('Default printer set to System Printer.');
          } else {
            savePrinterSettings({
              defaultPrinter: 'BLUETOOTH',
              lastPrintChoice: savedBt
                ? {
                    mode: 'BLUETOOTH',
                    label: `Bluetooth - ${savedBt.name}`,
                    printerId: savedBt.id,
                  }
                : {
                    mode: 'BLUETOOTH',
                    label: 'Bluetooth Thermal',
                  },
            });
            notify('Default printer set to Bluetooth - Last Used.');
          }
        };

        return (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-4 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
              <div>
                <h2 className="text-[15px] font-bold text-white flex items-center gap-2">
                  <Printer className="w-4 h-4 text-emerald-400" />
                  <span>Printer Settings</span>
                </h2>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Configure Bluetooth ESC/POS thermal receipt printing (58mm / 80mm) or System Print
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  btStatus.connected
                    ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                    : savedBt
                    ? 'bg-amber-950/60 border-amber-700 text-amber-200'
                    : 'bg-neutral-950 border-neutral-700 text-neutral-400'
                }`}
              >
                {btStatus.connected
                  ? `Connected: ${btStatus.deviceName}`
                  : savedBt
                  ? `Not Connected (Saved: ${savedBt.name})`
                  : 'Not Connected'}
              </span>
            </div>

            {!btSupported && (
              <div className="bg-amber-950/50 border border-amber-700/70 rounded-xl px-3 py-2 text-[12px] text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{BLUETOOTH_UNSUPPORTED_MESSAGE}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Printer Type: 58mm / 80mm */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
                <div className="text-[12px] font-bold text-neutral-200">Printer Type (Paper Width)</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['58mm', '80mm'] as ThermalPaperWidth[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => handlePaperWidthChange(w)}
                      className={`min-h-[40px] rounded-xl font-bold border cursor-pointer transition-colors ${
                        printerSettings.paperWidth === w
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-neutral-500">
                  58mm = 32 chars/line · 80mm = 48 chars/line
                </p>
              </div>

              {/* Default Printer: System / Bluetooth - Last Used */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
                <div className="text-[12px] font-bold text-neutral-200">Default Printer</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDefaultPrinterChange('SYSTEM')}
                    className={`min-h-[40px] px-2 rounded-xl text-[12px] font-bold border cursor-pointer transition-colors ${
                      printerSettings.defaultPrinter === 'SYSTEM'
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                    }`}
                  >
                    System
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDefaultPrinterChange('BLUETOOTH')}
                    className={`min-h-[40px] px-2 rounded-xl text-[12px] font-bold border cursor-pointer transition-colors ${
                      printerSettings.defaultPrinter === 'BLUETOOTH'
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                    }`}
                  >
                    Bluetooth - Last Used
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Saved choice appears on Print buttons (tap ▼ anytime to switch)
                </p>
              </div>
            </div>

            {/* Saved Bluetooth Printer & Controls */}
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-bold text-white flex items-center gap-1.5">
                    <Bluetooth className="w-4 h-4 text-sky-400" />
                    <span>Bluetooth Thermal Printer</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">
                    {savedBt
                      ? `Saved printer: ${savedBt.name}`
                      : 'No Bluetooth printer paired yet'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={btBusy}
                  onClick={() => void handleConnectBt()}
                  className="min-h-[40px] px-3.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>{btBusy ? 'Connecting...' : 'Connect Bluetooth Printer'}</span>
                </button>

                <button
                  type="button"
                  disabled={btBusy || !savedBt}
                  onClick={handleForgetBt}
                  className="min-h-[40px] px-3.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 border border-neutral-700 text-neutral-200 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-rose-400" />
                  <span>Forget Printer</span>
                </button>

                <button
                  type="button"
                  disabled={btBusy}
                  onClick={() => void handleTestPrint()}
                  className="min-h-[40px] px-3.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Test Print</span>
                </button>
              </div>
            </div>

            {printerNotice && (
              <div
                className={`rounded-xl px-3 py-2.5 text-[12px] border space-y-2 ${
                  printerNotice.ok
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                    : 'bg-rose-950/60 border-rose-700 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {printerNotice.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>{printerNotice.text}</span>
                </div>
                {printerNotice.disconnectedFallback && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPrinterNotice(null);
                        safePrintWithFallback();
                      }}
                      className="min-h-[34px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Yes — Print via System Printer
                    </button>
                    <button
                      type="button"
                      disabled={btBusy}
                      onClick={() => void handleTestPrint()}
                      className="min-h-[34px] px-3 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Retry Bluetooth
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* DEPARTMENTS & SUB-DEPARTMENTS */}
      {section === 'DEPARTMENTS' && <DepartmentsManager />}

      {/* CHOOSE REPORTS (REPORTS VISIBILITY) */}
      {section === 'REPORTS' && (() => {
        const enabledIds = resolveEnabledReportIds(shopProfile.visibleReports, shopProfile.shopId);
        const enabledSet = new Set(enabledIds);
        const allSelected = enabledIds.length === REPORT_CATALOG.length;
        const q = reportSearch.trim().toLowerCase();
        const filteredCatalog = q
          ? REPORT_CATALOG.filter(
              (r) =>
                r.name.toLowerCase().includes(q) ||
                r.description.toLowerCase().includes(q) ||
                r.category.toLowerCase().includes(q)
            )
          : REPORT_CATALOG;

        const handleToggleReport = (id: (typeof REPORT_CATALOG)[number]['id']) => {
          const next = enabledSet.has(id)
            ? enabledIds.filter((item) => item !== id)
            : [...enabledIds, id];
          updateShopProfile({ visibleReports: next });
        };

        const handleSelectToggleAll = () => {
          const next = allSelected ? [] : REPORT_CATALOG.map((r) => r.id);
          updateShopProfile({ visibleReports: next });
          notify(
            allSelected
              ? 'All reports hidden from Reports Hub.'
              : `All ${REPORT_CATALOG.length} reports enabled in Reports Hub.`
          );
        };

        return (
          <div className="space-y-3 text-[12px]">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-bold text-white flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                    <span>Choose Reports</span>
                  </h2>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    Turn ON only the reports you want to see in Reports Hub. All reports start OFF by default.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 font-mono font-bold text-emerald-400">
                    {enabledIds.length} of {REPORT_CATALOG.length} shown
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectToggleAll}
                    className={`min-h-[36px] px-3 rounded-xl font-bold cursor-pointer transition-colors ${
                      allSelected
                        ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {allSelected ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Search reports..."
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-8 text-[13px] text-white focus:border-emerald-500 focus:outline-hidden"
                />
                {reportSearch && (
                  <button
                    type="button"
                    onClick={() => setReportSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-5 text-center text-neutral-400">
                  No reports match &ldquo;{reportSearch}&rdquo;.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredCatalog.map((rep) => {
                    const isOn = enabledSet.has(rep.id);
                    return (
                      <div
                        key={rep.id}
                        className={`bg-neutral-950 border rounded-xl p-3 flex items-center justify-between gap-3 transition-colors ${
                          isOn ? 'border-emerald-700/70' : 'border-neutral-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13px] font-bold text-white">{rep.name}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
                              {rep.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5">{rep.description}</p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          aria-label={`Toggle ${rep.name}`}
                          onClick={() => handleToggleReport(rep.id)}
                          className={`relative inline-flex items-center h-7 w-14 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                            isOn
                              ? 'bg-emerald-600 border border-emerald-500'
                              : 'bg-neutral-800 border border-neutral-700'
                          }`}
                        >
                          <span
                            className={`text-[9px] font-extrabold uppercase tracking-tight ${
                              isOn ? 'ml-1.5 text-white' : 'ml-auto mr-1.5 text-neutral-400'
                            }`}
                          >
                            {isOn ? 'ON' : 'OFF'}
                          </span>
                          <span
                            className={`absolute top-0.5 w-5.5 h-5.5 rounded-full bg-white shadow-sm transition-transform ${
                              isOn ? 'translate-x-7.5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {onNavigate && enabledIds.length > 0 && (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('REPORTS')}
                    className="min-h-[38px] px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
                  >
                    Open Reports Hub &rarr;
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ACCOUNT & CHANGE PIN */}
      {section === 'ACCOUNT' && (
        <div className="space-y-3">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 flex items-center justify-between gap-3 text-[12px]">
            <div className="min-w-0">
              <div className="text-[11px] text-neutral-400 uppercase font-semibold">
                Signed In Account
              </div>
              <div className="text-[15px] font-bold text-white truncate">
                {activeUser?.displayName || 'Staff'} ({activeUser?.initials || 'MP'})
              </div>
              <div className="text-neutral-400 font-mono truncate">
                {activeUser?.phoneOrUsername} ·{' '}
                {activeUser ? ROLE_DEFINITIONS[activeUser.role]?.shortLabel : 'Staff'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-300 font-bold shrink-0">
              Active
            </span>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-white">
                <Cloud className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Google Cloud Account</span>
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
              compact
              connectLabel="Connect Google Account"
              onSignedIn={() => notify('Google Cloud connected.')}
              onError={(text) => notify(text)}
            />
          </div>

          {renderChangePinCard()}

          {activeUser?.role === 'ADMIN' && (
            <form
              onSubmit={handleSaveSecurityAnswer}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-bold text-white">Security Question</h3>
                  <p className="text-[11px] text-neutral-400">
                    {shopProfile.securityQuestion || 'What is your favourite food?'}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    shopProfile.securityAnswer
                      ? 'bg-emerald-950/70 border border-emerald-700 text-emerald-300'
                      : 'bg-amber-950/70 border border-amber-700 text-amber-300'
                  }`}
                >
                  {shopProfile.securityAnswer ? 'Saved' : 'Not Set'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Current PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={secCurrentPin}
                    onChange={(e) => {
                      setSecCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setSecStatus(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    New Security Answer
                  </label>
                  <input
                    type="text"
                    required
                    value={secAnswerDraft}
                    onChange={(e) => {
                      setSecAnswerDraft(e.target.value);
                      setSecStatus(null);
                    }}
                    placeholder="Update favourite food answer"
                    className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {secStatus && (
                <p
                  className={`text-[12px] font-semibold ${
                    secStatus.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {secStatus.text}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold cursor-pointer"
              >
                Update Security Answer
              </button>
            </form>
          )}
        </div>
      )}

      {/* B) USERS & RESPONSIBILITIES */}
      {section === 'USERS' && (
        <div className="space-y-2.5 text-[12px]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold text-white">
              Staff Users ({staffUsers.length}) · Logged in: {activeUser?.displayName}
            </span>
            <button
              type="button"
              onClick={() => {
                setEditingUser(null);
                setUName('');
                setUPhone('');
                setUPin('');
                setURole('CASHIER');
                setUCanApprovePromos(ROLE_DEFINITIONS.CASHIER.canApprovePromotions);
                setUCanAddExpenses(ROLE_DEFINITIONS.CASHIER.canAddExpenses);
                setUCanApproveExpenses(ROLE_DEFINITIONS.CASHIER.canApproveExpenses);
                setShowUserForm((v) => !v);
              }}
              className="h-8 px-3 bg-emerald-600 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add User</span>
            </button>
          </div>

          {showUserForm && (
            <form
              onSubmit={handleSaveUser}
              className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="Full Name (e.g. Tendai Moyo)"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    required
                    value={uPhone}
                    onChange={(e) => setUPhone(e.target.value)}
                    placeholder="Phone / Username"
                    className="flex-1 min-w-[130px] min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                  />
                  <PickFromContactsButton
                    onPick={({ phone, name }) => {
                      setUPhone(phone);
                      if (!uName.trim() && name) setUName(name);
                    }}
                    onNameOnly={(name) => {
                      if (!uName.trim()) setUName(name);
                    }}
                  />
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={4}
                  value={uPin}
                  onChange={(e) => setUPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="PIN (4 digits)"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono tracking-widest"
                />
                <select
                  value={uRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setURole(nextRole);
                    setUCanApprovePromos(ROLE_DEFINITIONS[nextRole].canApprovePromotions);
                    setUCanAddExpenses(ROLE_DEFINITIONS[nextRole].canAddExpenses);
                    setUCanApproveExpenses(ROLE_DEFINITIONS[nextRole].canApproveExpenses);
                  }}
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white"
                >
                  {activeUser?.role === 'ADMIN' && <option value="ADMIN">Admin</option>}
                  <option value="MANAGER">Manager</option>
                  <option value="CASHIER">Cashier</option>
                  <option value="STOCK_CLERK">Stock Clerk</option>
                </select>
              </div>
              <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Approve Promotions / Discounts</div>
                  <div className="text-[11px] text-neutral-400">
                    Allows this user to approve or reject Promotions &amp; POS Discount Holds via PIN
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={uRole === 'ADMIN' ? true : uCanApprovePromos}
                  disabled={uRole === 'ADMIN'}
                  onChange={(e) => setUCanApprovePromos(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 shrink-0"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 cursor-pointer">
                  <div>
                    <div className="font-bold text-white">Add Expenses</div>
                    <div className="text-[11px] text-neutral-400">
                      Allows recording new expenses &amp; managing codes
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={uRole === 'ADMIN' ? true : uCanAddExpenses}
                    disabled={uRole === 'ADMIN'}
                    onChange={(e) => setUCanAddExpenses(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 cursor-pointer">
                  <div>
                    <div className="font-bold text-white">Approve Expenses</div>
                    <div className="text-[11px] text-neutral-400">
                      {(shopProfile.expenseApprovalMode || 'ALL') === 'ALL'
                        ? 'Approve all submitted expenses'
                        : `Approve expenses above $${shopProfile.expenseApprovalLimitUsd ?? 20}`}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={uRole === 'ADMIN' ? true : uCanApproveExpenses}
                    disabled={uRole === 'ADMIN'}
                    onChange={(e) => setUCanApproveExpenses(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4 shrink-0"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full min-h-[38px] bg-emerald-600 text-white rounded-xl font-bold cursor-pointer"
              >
                {editingUser ? 'Update User' : 'Create User'}
              </button>
            </form>
          )}

          {staffUsers.map((u) => {
            const isSelf = u.id === activeUser?.id;
            const canEditTarget = canManageTargetUser(activeUser?.role, u.role);
            const canApprove =
              u.role === 'ADMIN' ||
              (u.canApprovePromotions ?? ROLE_DEFINITIONS[u.role]?.canApprovePromotions ?? false);
            const canAddExp =
              u.role === 'ADMIN' ||
              (u.canAddExpenses ?? ROLE_DEFINITIONS[u.role]?.canAddExpenses ?? false);
            const canApproveExp =
              u.role === 'ADMIN' ||
              (u.canApproveExpenses ?? ROLE_DEFINITIONS[u.role]?.canApproveExpenses ?? false);
            return (
              <div
                key={u.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {u.displayName} ({u.initials}){' '}
                    {isSelf && <span className="text-emerald-400">[You]</span>}
                  </div>
                  <div className="text-neutral-400 font-mono text-[11px]">
                    {u.phoneOrUsername} · {ROLE_DEFINITIONS[u.role]?.shortLabel || u.role} ·{' '}
                    <span className={u.status === 'ACTIVE' ? 'text-emerald-400' : 'text-rose-400'}>
                      {u.status}
                    </span>
                    {canApprove && (
                      <span className="text-amber-300 font-semibold"> · Approve Promos/Discounts</span>
                    )}
                    {canAddExp && (
                      <span className="text-sky-300 font-semibold"> · Add Expenses</span>
                    )}
                    {canApproveExp && (
                      <span className="text-emerald-300 font-semibold"> · Approve Expenses</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!canEditTarget ? (
                    <span className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px] font-semibold text-neutral-500">
                      Owner (Locked)
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          updateStaffUser(u.id, {
                            status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                          })
                        }
                        className="px-2 py-1 bg-neutral-800 rounded-lg text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        {u.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUser(u);
                          setUName(u.displayName);
                          setUPhone(u.phoneOrUsername);
                          setUPin(u.pin);
                          setURole(u.role);
                          setUCanApprovePromos(
                            u.canApprovePromotions ??
                              ROLE_DEFINITIONS[u.role]?.canApprovePromotions ??
                              false
                          );
                          setUCanAddExpenses(
                            u.canAddExpenses ??
                              ROLE_DEFINITIONS[u.role]?.canAddExpenses ??
                              false
                          );
                          setUCanApproveExpenses(
                            u.canApproveExpenses ??
                              ROLE_DEFINITIONS[u.role]?.canApproveExpenses ??
                              false
                          );
                          setShowUserForm(true);
                        }}
                        className="p-1.5 bg-neutral-800 rounded-lg text-neutral-300 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {!isSelf && activePermissions.canDeleteUsers && (
                        <button
                          type="button"
                          onClick={() => deleteStaffUser(u.id)}
                          className="p-1.5 bg-neutral-800 hover:bg-rose-950 text-rose-400 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* User Roles & Permissions Matrix */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2 mt-3">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-[13px] font-bold text-white">
                User Roles &amp; Permissions
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['ADMIN', 'MANAGER', 'CASHIER', 'STOCK_CLERK'] as UserRole[]).map((roleKey) => {
                const def = ROLE_DEFINITIONS[roleKey];
                return (
                  <div
                    key={roleKey}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{def.label}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          def.canApprovePromotions
                            ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                            : 'bg-neutral-900 border-neutral-700 text-neutral-400'
                        }`}
                      >
                        {def.canApprovePromotions
                          ? 'Approve Promotions / Discounts'
                          : 'Cannot Approve Discounts'}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400">{def.description}</p>
                    <div className="text-[10px] text-neutral-500 font-mono">
                      Add Expenses: {def.canAddExpenses ? 'Yes' : 'No'} · Approve Expenses:{' '}
                      {def.canApproveExpenses ? 'Yes' : 'No'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tills / Registers Management (Plan Limit Enforcement) */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 mt-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-emerald-400" />
                <span className="text-[13px] font-bold text-white">
                  POS Tills / Registers ({tills.length})
                </span>
              </div>
              <span className="text-[11px] text-neutral-400 font-semibold">
                Plan: {subscription.plan}
              </span>
            </div>

            <form onSubmit={handleAddTill} className="flex gap-2">
              <input
                type="text"
                value={newTillName}
                onChange={(e) => setNewTillName(e.target.value)}
                placeholder={`Till ${tills.length + 1}`}
                className="flex-1 min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Till</span>
              </button>
            </form>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {tills.map((t, idx) => (
                <div
                  key={t.id}
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-neutral-200 truncate">{t.name}</span>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => removeTill(t.id)}
                      className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                      title="Remove Till"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BACKUP & RESTORE */}
      {section === 'BACKUP' && (
        <div className="space-y-3 text-[12px]">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div>
              <h2 className="text-[14px] font-bold text-white">Backup &amp; Restore</h2>
              <p className="text-neutral-400 mt-0.5">
                Includes all Products, Sales, Stock, Customers, Suppliers, Users, and Shop Logo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  createBackupNow();
                  notify('Backup created & saved on device.');
                }}
                className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold cursor-pointer"
              >
                Backup Now
              </button>
              <button
                type="button"
                onClick={() => {
                  exportBackupJson(false);
                  notify('Backup .json downloaded.');
                }}
                className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-sky-400" />
                <span>Restore Backup</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>

            <label className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl p-3 cursor-pointer">
              <div>
                <div className="font-bold text-white">Auto Backup Daily</div>
                <div className="text-neutral-400 text-[11px]">
                  {hasDailyAutoBackup && shopProfile.lastAutoBackupAt
                    ? `Last saved: ${new Date(shopProfile.lastAutoBackupAt).toLocaleString()}`
                    : 'Automatically snapshots your shop daily'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={shopProfile.autoBackupDaily}
                onChange={(e) => updateShopProfile({ autoBackupDaily: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>
          </div>

          <div className="bg-neutral-900 border border-rose-900/50 rounded-2xl p-4 space-y-2">
            <div className="font-bold text-rose-300">Reset Device Data</div>
            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="px-3 py-1.5 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-lg font-bold cursor-pointer"
              >
                Wipe Shop Data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={wipeShopData}
                  className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-bold cursor-pointer"
                >
                  Confirm Wipe Everything
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PLANS & ABOUT */}
      {section === 'PLANS' && (
        <div className="space-y-3 text-[12px]">
          <div className="bg-neutral-900 border border-emerald-700/50 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-white text-[14px]">
                Current Plan:{' '}
                <span className="text-emerald-400">
                  {subscription.testingUnlocked
                    ? 'Unlocked for Testing'
                    : subscription.plan === 'TRIAL'
                    ? `1 Month Free Trial (${trialDaysLeft} days left)`
                    : `${subscription.plan} (${subscription.billingCycle || 'MONTHLY'})`}
                </span>
              </div>
              <div className="text-neutral-400">
                {tills.length} Till(s) active · {staffUsers.length} User(s)
                {subscription.specialCodeExpiresAt &&
                  !subscription.googlePlayProductId &&
                  subscription.plan !== 'TRIAL' && (
                    <span>
                      {' '}
                      · Expires{' '}
                      {new Date(subscription.specialCodeExpiresAt).toLocaleDateString()}
                    </span>
                  )}
              </div>
            </div>
            <button
              type="button"
              onClick={openPaywall}
              className="min-h-[38px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade / Billing</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PLAN_CATALOG.map((plan) => {
              const active = subscription.plan === plan.tier;
              return (
                <div
                  key={plan.tier}
                  className={`bg-neutral-900 border rounded-2xl p-3.5 space-y-2.5 flex flex-col justify-between ${
                    plan.badge ? 'border-emerald-500' : 'border-neutral-800'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[15px] font-extrabold text-white">
                        {plan.name}
                      </span>
                      {plan.badge && (
                        <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[18px] font-extrabold font-mono text-emerald-400">
                      ${plan.priceMonthlyUsd}/month
                    </div>
                    <div className="text-[11px] text-neutral-400 font-mono">
                      Yearly: ${plan.priceYearlyUsd}/year
                    </div>
                    <ul className="space-y-1 text-neutral-300">
                      {plan.features.map((f) => (
                        <li key={f}>• {f}</li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={active}
                    onClick={() => {
                      upgradePlanDemo(plan.tier, 'MONTHLY', plan.monthlyProductId);
                      notify(`Activated ${plan.name} plan.`);
                    }}
                    className={`w-full min-h-[38px] rounded-xl font-bold cursor-pointer ${
                      active
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {active ? 'Active Plan' : `Choose ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Quick About Link inside Plans */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-emerald-400" />
              <div>
                <div className="font-bold text-white">About {APP_NAME}</div>
                <div className="text-neutral-400 font-mono">Version: {LOCAL_APP_VERSION}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSection('ABOUT')}
              className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-emerald-300 rounded-lg text-[12px] font-bold cursor-pointer"
            >
              Open About
            </button>
          </div>
        </div>
      )}

      {/* HELP & LEGAL */}
      {section === 'HELP' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 text-[13px]">
          <div className="flex items-center gap-2 border-b border-neutral-800 pb-2.5">
            <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-[15px] font-bold text-white">Help &amp; Legal</h2>
              <p className="text-[11px] text-neutral-400">
                Read the searchable User Manual, Privacy Policy, and Terms of Use
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
              className="min-h-[54px] px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold text-white">Privacy Policy</div>
                <div className="text-[11px] text-neutral-400">Data &amp; permissions</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToPublicPage('USER_MANUAL')}
              className="min-h-[54px] px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <BookOpen className="w-5 h-5 text-sky-400 shrink-0" />
              <div>
                <div className="font-bold text-white">User Manual</div>
                <div className="text-[11px] text-neutral-400">Searchable step-by-step guide</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateToPublicPage('TERMS')}
              className="min-h-[54px] px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <FileText className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-white">Terms of Use</div>
                <div className="text-[11px] text-neutral-400">Shop &amp; plan terms</div>
              </div>
            </button>

            <button
              type="button"
              onClick={openFeedbackModal}
              className="min-h-[54px] px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold text-white">Contact Support</div>
                <div className="text-[11px] text-neutral-400">Message Muso POS support</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ABOUT */}
      {section === 'ABOUT' && (
        <div className="space-y-3 text-[12px]">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <MusoPosMark size={44} />
              <div>
                <h2 className="text-[16px] font-extrabold text-white">{APP_NAME}</h2>
                <p className="text-[12px] text-emerald-400 font-mono font-bold">
                  App Version: {LOCAL_APP_VERSION}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1">
                <div className="text-[11px] text-neutral-400 uppercase font-semibold">
                  Installed Version
                </div>
                <div className="font-mono font-bold text-white text-[14px]">
                  {LOCAL_APP_VERSION} · Offline App
                </div>
                <div className="text-[11px] text-neutral-400">
                  Runs directly from bundled local files with or without internet.
                </div>
              </div>

              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1">
                <div className="text-[11px] text-neutral-400 uppercase font-semibold">
                  Local Device Data
                </div>
                <div className="font-bold text-emerald-400">
                  Offline Storage Active
                </div>
                <div className="text-[11px] text-neutral-300 font-mono">
                  Shop: {shopProfile.shopCode || 'LOCAL'} · {sales.length} Sales · {products.length} Products
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
                className="px-3 py-2 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicPage('USER_MANUAL')}
                className="px-3 py-2 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
              >
                User Manual
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicPage('TERMS')}
                className="px-3 py-2 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
              >
                Terms of Use
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Always-accessible Rate & Feedback Row inside Settings */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex flex-wrap gap-2 text-[12px]">
        <button
          type="button"
          onClick={openRateModal}
          className="flex-1 min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Star className="w-4 h-4 fill-white" />
          <span>Rate Muso Pos</span>
        </button>
        <button
          type="button"
          onClick={openFeedbackModal}
          className="flex-1 min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 text-emerald-400" />
          <span>Feedback</span>
        </button>
      </div>

      {/* DANGER ZONE (Always at very bottom of Settings - Owner/Admin only) */}
      {activeUser?.role === 'ADMIN' && (
      <section className="bg-rose-950/15 border-2 border-rose-700/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          <h2 className="text-[14px] font-extrabold text-rose-400 uppercase tracking-wide">
            Danger Zone
          </h2>
        </div>

        <div className="space-y-2 text-[12px]">
          <button
            type="button"
            onClick={() => openDangerModal('CLEAR_DATA')}
            className="w-full text-left px-3.5 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-rose-800/60 flex items-center gap-2.5 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-neutral-100">
              Clear All Data - Delete all sales, stock, customers but keep my account
            </span>
          </button>

          <button
            type="button"
            onClick={() => openDangerModal('DEACTIVATE')}
            className="w-full text-left px-3.5 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-rose-800/60 flex items-center gap-2.5 cursor-pointer transition-colors"
          >
            <PowerOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-neutral-100">
              Deactivate Account - Temporarily close shop
            </span>
          </button>

          <button
            type="button"
            onClick={() => openDangerModal('DELETE_STEP_1')}
            className="w-full text-left px-3.5 py-2.5 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-700 flex items-center gap-2.5 cursor-pointer transition-colors"
          >
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-bold text-rose-400">
              Delete Account Permanently - Delete shop + all data forever
            </span>
          </button>
        </div>
      </section>
      )}

      {/* Danger Zone PIN & Confirmation Modals */}
      {activeUser?.role === 'ADMIN' && dangerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3"
          onClick={closeDangerModal}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border-2 border-rose-700 rounded-2xl p-4 space-y-3 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <h3 className="text-[15px] font-extrabold text-white">
                  {dangerModal === 'CLEAR_DATA' && 'Clear All Data'}
                  {dangerModal === 'DEACTIVATE' && 'Deactivate Account'}
                  {dangerModal === 'DELETE_STEP_1' && 'Delete Account Permanently'}
                  {dangerModal === 'DELETE_STEP_2' && 'Final Confirmation Required'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeDangerModal}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dangerModal === 'CLEAR_DATA' && (
              <form onSubmit={handleConfirmClearData} className="space-y-3">
                <p className="text-[12px] text-neutral-300 leading-relaxed">
                  This will delete ALL sales, stock and customers. This cannot be undone. Are you
                  sure?
                </p>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Enter your PIN to confirm
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    autoFocus
                    value={dangerPin}
                    onChange={(e) => {
                      setDangerPin(e.target.value);
                      setDangerError('');
                    }}
                    placeholder="Enter PIN"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-rose-500 focus:outline-hidden"
                  />
                </div>
                {dangerError && (
                  <p className="text-[12px] font-semibold text-rose-400">{dangerError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeDangerModal}
                    className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dangerSubmitting}
                    className="flex-1 min-h-[40px] bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer"
                  >
                    {dangerSubmitting ? 'Clearing...' : 'Clear Data'}
                  </button>
                </div>
              </form>
            )}

            {dangerModal === 'DEACTIVATE' && (
              <form onSubmit={handleConfirmDeactivate} className="space-y-3">
                <p className="text-[12px] text-neutral-300 leading-relaxed">
                  Your shop will be closed but your data will be saved. You can login again later to
                  reactivate.
                </p>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Enter your PIN to confirm
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    autoFocus
                    value={dangerPin}
                    onChange={(e) => {
                      setDangerPin(e.target.value);
                      setDangerError('');
                    }}
                    placeholder="Enter PIN"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-rose-500 focus:outline-hidden"
                  />
                </div>
                {dangerError && (
                  <p className="text-[12px] font-semibold text-rose-400">{dangerError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeDangerModal}
                    className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer"
                  >
                    Deactivate
                  </button>
                </div>
              </form>
            )}

            {dangerModal === 'DELETE_STEP_1' && (
              <div className="space-y-3">
                <p className="text-[12px] text-rose-200 leading-relaxed font-semibold">
                  This will delete your shop and ALL data forever. This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeDangerModal}
                    className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDangerPin('');
                      setDeleteConfirmText('');
                      setDangerError('');
                      setDangerModal('DELETE_STEP_2');
                    }}
                    className="flex-1 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold cursor-pointer"
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {dangerModal === 'DELETE_STEP_2' && (
              <form onSubmit={handleConfirmDeleteForever} className="space-y-3">
                <p className="text-[12px] text-rose-200 leading-relaxed">
                  Type <span className="font-mono font-extrabold text-white">DELETE</span> and enter
                  your PIN to permanently delete your shop and all data.
                </p>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Type DELETE to confirm
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={deleteConfirmText}
                    onChange={(e) => {
                      setDeleteConfirmText(e.target.value);
                      setDangerError('');
                    }}
                    placeholder="DELETE"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono focus:border-rose-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-neutral-300 font-semibold block mb-1">
                    Enter your PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={dangerPin}
                    onChange={(e) => {
                      setDangerPin(e.target.value);
                      setDangerError('');
                    }}
                    placeholder="Enter PIN"
                    className="w-full min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono tracking-widest focus:border-rose-500 focus:outline-hidden"
                  />
                </div>
                {dangerError && (
                  <p className="text-[12px] font-semibold text-rose-400">{dangerError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeDangerModal}
                    className="flex-1 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dangerSubmitting}
                    className="flex-1 min-h-[40px] bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer"
                  >
                    {dangerSubmitting ? 'Deleting...' : 'Yes, Delete Forever'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <LogoCropModal
        isOpen={isCropOpen}
        imageSrc={rawCropSrc}
        onCancel={() => setIsCropOpen(false)}
        onApply={(cropped) => {
          setDraft((d) => ({ ...d, logoDataUrl: cropped }));
          updateShopProfile({ logoDataUrl: cropped });
          setIsCropOpen(false);
          notify('Shop logo cropped & saved.');
        }}
      />
    </div>
  );
};
