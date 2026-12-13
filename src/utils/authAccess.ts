import { LoginMode, StaffUser, UserRole } from '../types/retail';
import { AppPathRoute } from './publicRoutes';

export const SESSION_AUTH_STORAGE_KEY = 'muso_pos_session_v1';
export const DEVICE_TILL_STORAGE_KEY = 'muso_pos_device_till_v1';

export interface StoredAuthSession {
  userId: string;
  loginMode: LoginMode;
}

export interface DeviceTillConfig {
  tillId: string;
  tillName: string;
}

export function validateModeForRole(
  role: UserRole,
  requestedMode: LoginMode
): { ok: boolean; error?: string } {
  if (role === 'CASHIER' && requestedMode === 'backoffice') {
    return {
      ok: false,
      error: 'No permission for Back Office. Please ask the manager.',
    };
  }
  if (role === 'STOCK_CLERK' && requestedMode === 'pos') {
    return {
      ok: false,
      error: 'Stock Clerk has no permission for POS Till. Please select Back Office.',
    };
  }
  return { ok: true };
}

export function sanitizeModeForRole(role: UserRole, mode: LoginMode | null | undefined): LoginMode {
  if (role === 'CASHIER') return 'pos';
  if (role === 'STOCK_CLERK') return 'backoffice';
  return mode === 'pos' ? 'pos' : 'backoffice';
}

export function canManageTargetUser(
  actorRole: UserRole | undefined,
  targetRole: UserRole,
  nextRole?: UserRole
): boolean {
  if (!actorRole) return false;
  if (actorRole === 'ADMIN') return true;
  if (actorRole === 'MANAGER') {
    if (targetRole === 'ADMIN') return false;
    if (nextRole === 'ADMIN') return false;
    return true;
  }
  return false;
}

export function isOwnerAdminRole(role: UserRole | undefined): boolean {
  return role === 'ADMIN';
}

export function resolveRouteGuard(params: {
  activeUser: Pick<StaffUser, 'id' | 'role'> | null;
  loginMode: LoginMode | null;
  appRoute: AppPathRoute;
}): {
  targetWorkspace: 'POS' | 'BACKOFFICE' | 'UNAUTH';
  redirectTo: AppPathRoute | null;
  deniedMessage: string | null;
} {
  const { activeUser, loginMode, appRoute } = params;
  if (!activeUser) {
    return {
      targetWorkspace: 'UNAUTH',
      redirectTo: null,
      deniedMessage: null,
    };
  }

  // Cashier trying to open Back Office via URL, refresh, or browser Back button -> BLOCKED
  if (activeUser.role === 'CASHIER') {
    if (appRoute === 'BACKOFFICE') {
      return {
        targetWorkspace: 'POS',
        redirectTo: 'POS',
        deniedMessage: 'No permission for Back Office. Please ask the manager.',
      };
    }
    return {
      targetWorkspace: 'POS',
      redirectTo: appRoute !== 'POS' ? 'POS' : null,
      deniedMessage: null,
    };
  }

  // Stock Clerk trying to open POS -> redirect to Back Office
  if (activeUser.role === 'STOCK_CLERK') {
    if (appRoute === 'POS') {
      return {
        targetWorkspace: 'BACKOFFICE',
        redirectTo: 'BACKOFFICE',
        deniedMessage: 'Stock Clerk has no permission for POS Till.',
      };
    }
    return {
      targetWorkspace: 'BACKOFFICE',
      redirectTo: appRoute !== 'BACKOFFICE' ? 'BACKOFFICE' : null,
      deniedMessage: null,
    };
  }

  // ADMIN / MANAGER: respect explicit URL switches (/pos vs /backoffice) or current loginMode
  const effectiveMode: LoginMode =
    appRoute === 'POS'
      ? 'pos'
      : appRoute === 'BACKOFFICE'
      ? 'backoffice'
      : sanitizeModeForRole(activeUser.role, loginMode);

  if (effectiveMode === 'pos') {
    return {
      targetWorkspace: 'POS',
      redirectTo: appRoute !== 'POS' ? 'POS' : null,
      deniedMessage: null,
    };
  }

  return {
    targetWorkspace: 'BACKOFFICE',
    redirectTo: appRoute !== 'BACKOFFICE' ? 'BACKOFFICE' : null,
    deniedMessage: null,
  };
}

export function loadStoredSession(): StoredAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.userId || (parsed.loginMode !== 'pos' && parsed.loginMode !== 'backoffice')) {
      return null;
    }
    return { userId: parsed.userId, loginMode: parsed.loginMode };
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredAuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_AUTH_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadDeviceTillForShop(shopId: string): DeviceTillConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEVICE_TILL_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, DeviceTillConfig>;
    const key = shopId || '__default__';
    const entry = map[key];
    if (entry && typeof entry.tillName === 'string' && entry.tillName.trim()) {
      return {
        tillId: entry.tillId || 'till-1',
        tillName: entry.tillName.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDeviceTillForShop(shopId: string, config: DeviceTillConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(DEVICE_TILL_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, DeviceTillConfig>) : {};
    const key = shopId || '__default__';
    map[key] = {
      tillId: config.tillId || 'till-1',
      tillName: config.tillName.trim(),
    };
    window.localStorage.setItem(DEVICE_TILL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}
