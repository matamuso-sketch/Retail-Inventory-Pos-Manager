import { createClient } from '@supabase/supabase-js';
import { PlanTier } from '../types/retail';

export const SUPABASE_URL = 'https://drpciqzqsggnymhiaihx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_HuC3cqCsmEYaMr1ElEqYbw_0jtZdV7k';
export const SPECIAL_CODE_EXPIRY_STORAGE_KEY = 'muso_pos_special_code_expiry';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export interface SpecialCodeRow {
  code: string;
  days: number | null;
  plan: string | null;
  customer_phone: string | null;
  is_used: boolean | null;
  used_by: string | null;
  used_at: string | null;
  expires_at: string | null;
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
  return rawCode.replace(/[-\s]/g, '').toUpperCase();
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
  const cleanCode = cleanSpecialCodeInput(params.rawCode);
  if (!cleanCode) {
    return { valid: false, message: 'Invalid code' };
  }

  try {
    // 1. Search special_codes where code = entered code
    const { data, error } = await supabase
      .from('special_codes')
      .select('code, days, plan, customer_phone, is_used, used_by, used_at, expires_at')
      .eq('code', cleanCode)
      .maybeSingle<SpecialCodeRow>();

    if (error) {
      if (error.code === '42501' || /permission denied/i.test(error.message || '')) {
        return {
          valid: false,
          message:
            'Unable to verify code: permission denied on special_codes table in Supabase.',
        };
      }
      return {
        valid: false,
        message: error.message || 'Could not verify code. Please check your connection.',
      };
    }

    // 2. If not found, show "Invalid code"
    if (!data) {
      return { valid: false, message: 'Invalid code' };
    }

    // 3. If is_used = true, show "Code already used"
    if (data.is_used === true) {
      return { valid: false, message: 'Code already used' };
    }

    // 4. If expires_at is past, show "Code expired"
    if (data.expires_at) {
      const codeExpMs = new Date(data.expires_at).getTime();
      if (!Number.isNaN(codeExpMs) && codeExpMs <= Date.now()) {
        return { valid: false, message: 'Code expired' };
      }
    }

    // 5. Valid: prepare activated plan & days and local expiry timestamp
    const activeDays = Math.max(1, Math.round(Number(data.days) || 30));
    const activatedPlan = normalizePlanTier(data.plan);
    const nowIso = new Date().toISOString();
    const activationExpiresAt = new Date(
      Date.now() + activeDays * 24 * 60 * 60 * 1000
    ).toISOString();

    // 6. Update that row: is_used = true, used_at = now, used_by = shop phone/name if available
    const usedByValue = (params.usedByLabel || '').trim() || 'Muso POS';
    const { data: updatedRows, error: updateError } = await supabase
      .from('special_codes')
      .update({
        is_used: true,
        used_at: nowIso,
        used_by: usedByValue,
      })
      .eq('code', data.code)
      .or('is_used.is.null,is_used.eq.false')
      .select('code');

    if (updateError) {
      if (updateError.code === '42501' || /permission denied/i.test(updateError.message || '')) {
        return {
          valid: false,
          message:
            'Unable to activate code: update permission denied on special_codes table in Supabase.',
        };
      }
      return {
        valid: false,
        message: updateError.message || 'Could not activate special code. Please try again.',
      };
    }

    if (!updatedRows || updatedRows.length === 0) {
      return { valid: false, message: 'Code already used' };
    }

    saveSpecialCodeExpiryToLocalStorage(activationExpiresAt);

    // 7. Show success message "Activated for X days"
    return {
      valid: true,
      message: `Activated for ${activeDays} ${activeDays === 1 ? 'day' : 'days'}`,
      plan: activatedPlan,
      days: activeDays,
      expiresAt: activationExpiresAt,
      code: data.code,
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
