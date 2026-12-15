import { createClient } from '@supabase/supabase-js';
import { PlanTier } from '../types/retail';

export const SUPABASE_URL = 'https://drpciqzqsggnymhiaihx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_HuC3cqCsmEYaMr1ElEqYbw_0jtZdV7k';
export const SPECIAL_CODE_EXPIRY_STORAGE_KEY = 'muso_pos_special_code_expiry';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export interface ActivateSpecialCodeRpcResponse {
  status?: string;
  plan?: string | null;
  days?: number | null;
  message?: string | null;
}

export interface SpecialCodeActivationResult {
  valid: boolean;
  message: string;
  plan?: Exclude<PlanTier, 'TRIAL'>;
  days?: number;
  expiresAt?: string;
  code?: string;
}

export function normalizePlanTier(rawPlan: string | null | undefined): Exclude<PlanTier, 'TRIAL'> {
  const upper = (rawPlan || '').trim().toUpperCase();
  if (upper === 'STARTER') return 'STARTER';
  if (upper === 'PRO') return 'PRO';
  return 'GROWTH';
}

export function cleanSpecialCodeInput(rawCode: string): string {
  return rawCode.trim().replace(/[-\s]/g, '').toUpperCase();
}

export function saveSpecialCodeExpiryToLocalStorage(expiresAtIso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SPECIAL_CODE_EXPIRY_STORAGE_KEY, expiresAtIso);
  } catch {
    // ignore storage errors
  }
}

export function loadSpecialCodeExpiryFromLocalStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SPECIAL_CODE_EXPIRY_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function activateSpecialCodeWithSupabase(params: {
  rawCode: string;
  usedByLabel?: string;
}): Promise<SpecialCodeActivationResult> {
  const cleanedCode = cleanSpecialCodeInput(params.rawCode);
  if (!cleanedCode) {
    return { valid: false, message: 'Invalid code' };
  }

  const shopNameOrPhone = (params.usedByLabel || '').trim() || 'Muso POS';

  try {
    const { data, error } = await supabase.rpc('activate_special_code', {
      p_code: cleanedCode,
      p_used_by: shopNameOrPhone,
    });

    if (error) {
      const detailParts = [error.message, error.details, error.hint].filter(
        (part): part is string => typeof part === 'string' && part.trim().length > 0
      );
      return {
        valid: false,
        message: detailParts.join(' — ') || 'Could not activate special code.',
      };
    }

    const rpcData = (Array.isArray(data) ? data[0] : data) as
      | ActivateSpecialCodeRpcResponse
      | null
      | undefined;
    const status = String(rpcData?.status || '')
      .trim()
      .toLowerCase();

    if (status === 'not_found') {
      return { valid: false, message: rpcData?.message || 'Invalid code' };
    }

    if (status === 'already_used') {
      return { valid: false, message: rpcData?.message || 'Code already used' };
    }

    if (status === 'expired') {
      return { valid: false, message: rpcData?.message || 'Code expired' };
    }

    if (status !== 'success') {
      return {
        valid: false,
        message:
          rpcData?.message ||
          (status
            ? `Activation failed (${status})`
            : 'Unexpected activation response from server.'),
      };
    }

    const activeDays = Math.max(1, Math.round(Number(rpcData?.days) || 30));
    const activatedPlan = normalizePlanTier(rpcData?.plan);
    const activationExpiresAt = new Date(
      Date.now() + activeDays * 24 * 60 * 60 * 1000
    ).toISOString();

    saveSpecialCodeExpiryToLocalStorage(activationExpiresAt);

    return {
      valid: true,
      message:
        rpcData?.message ||
        `Activated ${activatedPlan} for ${activeDays} ${activeDays === 1 ? 'day' : 'days'}`,
      plan: activatedPlan,
      days: activeDays,
      expiresAt: activationExpiresAt,
      code: cleanedCode,
    };
  } catch (err) {
    return {
      valid: false,
      message:
        err instanceof Error
          ? err.message
          : 'Network error while verifying code. Please try again.',
    };
  }
}
