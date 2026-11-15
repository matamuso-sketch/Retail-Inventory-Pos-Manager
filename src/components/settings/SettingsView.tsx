import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  DatabaseBackup,
  Download,
  Edit2,
  Info,
  MessageCircle,
  Monitor,
  Plus,
  Receipt,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';
import {
  PLAN_CATALOG,
  ROLE_DEFINITIONS,
  ShopProfile,
  StaffUser,
  UserRole,
} from '../../types/retail';
import { getTrialDaysLeft } from '../../utils/packUtils';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { LogoCropModal } from './LogoCropModal';

type SettingsSection = 'PROFILE' | 'USERS' | 'BACKUP' | 'PLANS';

export const SettingsView: React.FC = () => {
  const {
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
  } = useRetail();

  const [section, setSection] = useState<SettingsSection>('PROFILE');
  const [draft, setDraft] = useState<ShopProfile>(shopProfile);
  const [zigRateInput, setZigRateInput] = useState<string>(String(shopProfile.currencyRates.ZiG ?? 27.5));
  const [zarRateInput, setZarRateInput] = useState<string>(String(shopProfile.currencyRates.ZAR ?? 18.5));
  const [banner, setBanner] = useState<{ text: string; isUpgrade?: boolean } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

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

  // Restore input
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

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

  if (!activePermissions.canManageSettings) {
    return (
      <div className="space-y-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
          <ShieldCheck className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-[15px] font-bold text-white">Settings Restricted</h2>
          <p className="text-[12px] text-neutral-400">
            Ask an Admin or Manager to edit Shop Profile, Users, or Backups.
          </p>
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
    if (!uName.trim() || !uPhone.trim() || uPin.trim().length < 4) {
      notify('Enter Name, Phone/Username, and 4+ digit PIN.');
      return;
    }
    if (editingUser) {
      updateStaffUser(editingUser.id, {
        displayName: uName.trim(),
        phoneOrUsername: uPhone.trim(),
        pin: uPin.trim(),
        role: uRole,
      });
      notify(`Updated ${uName.trim()}.`);
    } else {
      const res = addStaffUser({
        displayName: uName.trim(),
        phoneOrUsername: uPhone.trim(),
        pin: uPin.trim(),
        role: uRole,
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

      {/* 4 Compact Tabs fitting cleanly on 360px */}
      <div className="grid grid-cols-4 gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
        {(
          [
            ['PROFILE', 'Shop', Store],
            ['USERS', 'Users', Users],
            ['BACKUP', 'Backup', DatabaseBackup],
            ['PLANS', 'Plans', Crown],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`min-h-[38px] px-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              section === key ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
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
                <input
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                  className="w-full min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white font-mono"
                />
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
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="Full Name (e.g. Tendai Moyo)"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white"
                />
                <input
                  type="text"
                  required
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  placeholder="Phone / Username"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
                <input
                  type="text"
                  required
                  minLength={4}
                  value={uPin}
                  onChange={(e) => setUPin(e.target.value)}
                  placeholder="PIN (4+ digits)"
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2.5 text-white font-mono"
                />
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="min-h-[38px] bg-neutral-950 border border-neutral-700 rounded-xl px-2 text-white"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="MANAGER">Manager</option>
                  <option value="CASHIER">Cashier</option>
                  <option value="STOCK_CLERK">Stock Clerk</option>
                </select>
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
                  <div className="text-neutral-400 font-mono">
                    {u.phoneOrUsername} · {ROLE_DEFINITIONS[u.role]?.shortLabel || u.role} ·{' '}
                    <span className={u.status === 'ACTIVE' ? 'text-emerald-400' : 'text-rose-400'}>
                      {u.status}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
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
                </div>
              </div>
            );
          })}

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

          {/* About Muso Pos */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-emerald-400" />
              <div>
                <div className="font-bold text-white">About</div>
                <div className="text-neutral-400">App Name: Muso Pos · Version: 1.0.0</div>
              </div>
            </div>
            <MusoPosMark size={32} />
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
