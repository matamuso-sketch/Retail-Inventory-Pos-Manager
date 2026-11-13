import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import {
  AccessLevel,
  PERMISSION_LABELS,
  ROLE_DEFINITIONS,
  StoreUser,
  UserPermissions,
} from '../../types';
import { AccessDeniedCard } from '../auth/AccessDeniedCard';
import {
  ShieldCheck,
  UserPlus,
  Users,
  KeyRound,
  Check,
  X,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  Ban,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface UsersPermissionsViewProps {
  onOpenPinSwitch: () => void;
}

export const UsersPermissionsView: React.FC<UsersPermissionsViewProps> = ({
  onOpenPinSwitch,
}) => {
  const {
    storeUsers,
    activeStoreUser,
    addStoreUser,
    updateStoreUser,
    deleteStoreUser,
    switchStoreUser,
    hasPermission,
  } = useRetail();

  const [revealedPins, setRevealedPins] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit User Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StoreUser | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [roleInput, setRoleInput] = useState<AccessLevel>('CASHIER_POS');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [employeeCodeInput, setEmployeeCodeInput] = useState('');
  const [permsInput, setPermsInput] = useState<UserPermissions>({
    ...ROLE_DEFINITIONS.CASHIER_POS.permissions,
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Enforce permission on screen
  if (!hasPermission('canManageUsers')) {
    return (
      <AccessDeniedCard
        screenName="Users & Permission Dashboard"
        requiredPermissionLabel="Can Manage Users"
        onOpenPinSwitch={onOpenPinSwitch}
      />
    );
  }

  const toggleRevealPin = (userId: string) => {
    setRevealedPins((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const openAddModal = () => {
    setEditingUser(null);
    setNameInput('');
    setPinInput('');
    setRoleInput('CASHIER_POS');
    setEmailInput('');
    setPhoneInput('');
    setEmployeeCodeInput('');
    setPermsInput({ ...ROLE_DEFINITIONS.CASHIER_POS.permissions });
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (u: StoreUser) => {
    setEditingUser(u);
    setNameInput(u.displayName);
    setPinInput(u.pin);
    setRoleInput(u.role);
    setEmailInput(u.email || '');
    setPhoneInput(u.phone || '');
    setEmployeeCodeInput(u.employeeCode || '');
    setPermsInput({ ...u.permissions });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleRoleChangeInModal = (newRole: AccessLevel) => {
    setRoleInput(newRole);
    setPermsInput({ ...ROLE_DEFINITIONS[newRole].permissions });
  };

  const handleToggleModalPerm = (key: keyof UserPermissions) => {
    setPermsInput((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!nameInput.trim()) {
      setFormError('User Name is required.');
      return;
    }
    if (!pinInput.trim() || pinInput.trim().length < 4) {
      setFormError('PIN must be at least 4 digits.');
      return;
    }

    // Check duplicate PIN against other users
    const duplicatePin = storeUsers.find(
      (u) => u.pin === pinInput.trim() && u.id !== editingUser?.id
    );
    if (duplicatePin) {
      setFormError(`PIN "${pinInput.trim()}" is already assigned to ${duplicatePin.displayName}. Choose a unique PIN.`);
      return;
    }

    if (editingUser) {
      updateStoreUser(editingUser.id, {
        displayName: nameInput.trim(),
        pin: pinInput.trim(),
        role: roleInput,
        permissions: permsInput,
        email: emailInput.trim() || editingUser.email,
        phone: phoneInput.trim(),
        employeeCode: employeeCodeInput.trim(),
      });
      playSuccessChime();
    } else {
      addStoreUser({
        displayName: nameInput.trim(),
        pin: pinInput.trim(),
        role: roleInput,
        permissions: permsInput,
        email: emailInput.trim(),
        phone: phoneInput.trim(),
        employeeCode: employeeCodeInput.trim(),
      });
    }

    setIsModalOpen(false);
  };

  // Inline permission checkbox toggle in matrix table
  const handleInlineTogglePermission = (user: StoreUser, key: keyof UserPermissions) => {
    // Prevent admin from locking themselves out of Can Manage Users
    if (user.id === activeStoreUser.id && key === 'canManageUsers' && user.permissions.canManageUsers) {
      return;
    }

    const updatedPerms: UserPermissions = {
      ...user.permissions,
      [key]: !user.permissions[key],
    };

    updateStoreUser(user.id, { permissions: updatedPerms });
  };

  // Inline Role dropdown change in Users table
  const handleInlineRoleChange = (user: StoreUser, newRole: AccessLevel) => {
    const newPerms = { ...ROLE_DEFINITIONS[newRole].permissions };
    // Keep active admin's own user-management access active if editing self
    if (user.id === activeStoreUser.id) {
      newPerms.canManageUsers = true;
    }
    updateStoreUser(user.id, {
      role: newRole,
      permissions: newPerms,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>Users &amp; Granular Permission Dashboard</span>
          </h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Create staff accounts with unique PINs and roles (Admin, Manager, Cashier POS-Only, View-Only Reports) and tick granular screen/action permissions per user.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={onOpenPinSwitch}
            className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-750 text-neutral-200 border border-neutral-700 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>Switch User / PIN</span>
          </button>

          <button
            onClick={openAddModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add New User</span>
          </button>
        </div>
      </div>

      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(['ADMIN', 'MANAGER', 'CASHIER_POS', 'VIEW_ONLY_REPORTS'] as AccessLevel[]).map((roleKey) => {
          const def = ROLE_DEFINITIONS[roleKey];
          const count = storeUsers.filter((u) => u.role === roleKey).length;
          return (
            <div
              key={roleKey}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${def.badgeColor}`}>
                  {def.badgeLabel}
                </span>
                <span className="text-sm font-black font-mono text-white">{count} users</span>
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">{def.description}</p>
            </div>
          );
        })}
      </div>

      {/* USERS TABLE (Name, PIN, Role, Status, Actions) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Store Users Directory ({storeUsers.length})
            </h3>
          </div>
          <span className="text-[11px] text-neutral-400">
            Active Operator: <strong className="text-emerald-400">{activeStoreUser.displayName}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950/80 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-5 py-3">Name &amp; Staff ID</th>
                <th className="px-4 py-3">PIN</th>
                <th className="px-4 py-3">Access Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Enabled Permissions</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {storeUsers.map((u) => {
                const isSelf = u.id === activeStoreUser.id;
                const isPinVisible = revealedPins.has(u.id);
                const enabledCount = Object.values(u.permissions || {}).filter(Boolean).length;

                return (
                  <tr key={u.id} className="hover:bg-neutral-850/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center font-bold text-emerald-400">
                          {u.displayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-white flex items-center space-x-1.5">
                            <span>{u.displayName}</span>
                            {isSelf && (
                              <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-700 px-1.5 py-0.2 rounded font-mono">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-neutral-500 font-mono">
                            {u.employeeCode || u.id} &bull; {u.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono">
                      <div className="flex items-center space-x-1.5">
                        <span className="px-2 py-0.5 bg-neutral-950 border border-neutral-800 rounded text-neutral-200 font-bold tracking-widest">
                          {isPinVisible ? u.pin : '••••'}
                        </span>
                        <button
                          onClick={() => toggleRevealPin(u.id)}
                          className="p-1 text-neutral-500 hover:text-neutral-200 cursor-pointer"
                          title={isPinVisible ? 'Hide PIN' : 'Show PIN'}
                        >
                          {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        value={u.role}
                        onChange={(e) => handleInlineRoleChange(u, e.target.value as AccessLevel)}
                        className="bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-white cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                      >
                        <option value="ADMIN">Admin</option>
                        <option value="MANAGER">Manager</option>
                        <option value="CASHIER_POS">Cashier POS-Only</option>
                        <option value="VIEW_ONLY_REPORTS">View-Only Reports</option>
                      </select>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        onClick={() => {
                          if (isSelf) return;
                          updateStoreUser(u.id, {
                            status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                          });
                        }}
                        disabled={isSelf}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                            : 'bg-rose-950 text-rose-300 border-rose-800'
                        } ${isSelf ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer hover:opacity-80'}`}
                      >
                        {u.status}
                      </button>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-[11px] text-neutral-300">
                      <span className="font-bold text-emerald-400">{enabledCount}</span> / {PERMISSION_LABELS.length} permissions
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        {!isSelf && u.status === 'ACTIVE' && (
                          <button
                            onClick={() => switchStoreUser(u.id)}
                            className="px-2.5 py-1 bg-neutral-800 hover:bg-emerald-900/60 hover:text-emerald-300 text-neutral-300 border border-neutral-700 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer flex items-center space-x-1"
                            title="Switch active terminal session to this user"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>Use</span>
                          </button>
                        )}

                        <button
                          onClick={() => openEditModal(u)}
                          className="p-1.5 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                          title="Edit User & Permissions"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {!isSelf && (
                          confirmDeleteId === u.id ? (
                            <div className="flex items-center space-x-1 bg-rose-950/90 border border-rose-800 rounded-lg px-1.5 py-0.5 text-[10px]">
                              <button
                                onClick={() => {
                                  deleteStoreUser(u.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-rose-300 font-bold hover:text-white cursor-pointer"
                              >
                                Delete
                              </button>
                              <span className="text-neutral-600">|</span>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-neutral-400 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="p-1.5 text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                              title="Remove User"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* GRANULAR PERMISSION DASHBOARD MATRIX */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-purple-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Admin Granular Permission Matrix (Tick Per User)
            </h3>
          </div>
          <span className="text-[11px] text-neutral-400">
            Changes take effect immediately across all screens &amp; terminals.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-neutral-300">
            <thead className="bg-neutral-950/80 text-neutral-400 uppercase text-[10px] border-b border-neutral-800">
              <tr>
                <th className="px-5 py-3 min-w-[180px]">Staff Member</th>
                {PERMISSION_LABELS.map((perm) => (
                  <th key={perm.key} className="px-3 py-3 text-center min-w-[110px]" title={perm.description}>
                    {perm.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {storeUsers.map((u) => {
                const roleMeta = ROLE_DEFINITIONS[u.role];
                const isSelf = u.id === activeStoreUser.id;
                return (
                  <tr key={u.id} className="hover:bg-neutral-850/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-white">{u.displayName}</div>
                      <span
                        className={`inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${roleMeta.badgeColor}`}
                      >
                        {roleMeta.badgeLabel}
                      </span>
                    </td>

                    {PERMISSION_LABELS.map((perm) => {
                      const checked = !!u.permissions?.[perm.key];
                      const lockedSelfAdmin = isSelf && perm.key === 'canManageUsers' && checked;
                      return (
                        <td key={perm.key} className="px-3 py-3.5 text-center">
                          <label className="inline-flex items-center justify-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={lockedSelfAdmin}
                              onChange={() => handleInlineTogglePermission(u, perm.key)}
                              className="sr-only"
                            />
                            <span
                              className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                                checked
                                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                                  : 'bg-neutral-950 border-neutral-700 text-neutral-600 hover:border-neutral-500'
                              } ${lockedSelfAdmin ? 'opacity-70 cursor-not-allowed' : ''}`}
                              title={
                                lockedSelfAdmin
                                  ? 'Cannot remove Manage Users from your active session'
                                  : `Toggle ${perm.label} for ${u.displayName}`
                              }
                            >
                              {checked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <X className="w-3 h-3" />}
                            </span>
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD / EDIT USER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-xl w-full text-neutral-100 overflow-hidden my-6">
            <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-bold text-white">
                  {editingUser ? `Edit Staff User: ${editingUser.displayName}` : 'Add New Store User & Access Level'}
                </h4>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Tariro Moyo"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Staff PIN (4-6 digits) *</label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="e.g. 4321"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono tracking-widest focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Access Role Preset</label>
                  <select
                    value={roleInput}
                    onChange={(e) => handleRoleChangeInModal(e.target.value as AccessLevel)}
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white cursor-pointer"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="MANAGER">Manager</option>
                    <option value="CASHIER_POS">Cashier POS-Only</option>
                    <option value="VIEW_ONLY_REPORTS">View-Only Reports</option>
                  </select>
                </div>

                <div>
                  <label className="text-neutral-300 font-semibold block mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="staff@retailos.store"
                    className="w-full bg-neutral-850 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              {/* Granular Checkboxes inside Modal */}
              <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2.5">
                <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block">
                  Granular Permissions for this User
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_LABELS.map((perm) => (
                    <label
                      key={perm.key}
                      className={`flex items-start space-x-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                        permsInput[perm.key]
                          ? 'bg-emerald-950/30 border-emerald-700/70 text-white'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={!!permsInput[perm.key]}
                        onChange={() => handleToggleModalPerm(perm.key)}
                        className="mt-0.5 accent-emerald-500 rounded cursor-pointer"
                      />
                      <div>
                        <span className="font-bold block text-[11px]">{perm.label}</span>
                        <span className="text-[10px] text-neutral-500 leading-tight block">
                          {perm.description}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {editingUser ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
