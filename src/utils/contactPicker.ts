export interface ContactPickerEntry {
  name?: string[];
  tel?: string[];
}

interface NavigatorContactsManager {
  select: (
    properties: Array<'name' | 'tel' | 'email' | 'address' | 'icon'>,
    options?: { multiple?: boolean }
  ) => Promise<ContactPickerEntry[]>;
}

export const CONTACT_UNAVAILABLE_MESSAGE =
  'Contacts not available on this device - please type number manually';

export const CONTACT_NO_NUMBER_MESSAGE =
  'Selected contact has no phone number - please type number manually';

export type PickContactResult =
  | {
      status: 'SELECTED';
      name: string;
      phone: string;
    }
  | {
      status: 'MULTIPLE_NUMBERS';
      name: string;
      phones: string[];
    }
  | {
      status: 'NO_NUMBER';
      name: string;
      message: string;
    }
  | {
      status: 'CANCELLED';
    }
  | {
      status: 'UNAVAILABLE';
      message: string;
    };

export function cleanPhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return trimmed;
  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
}

export function dedupePhoneNumbers(rawPhones: string[]): string[] {
  const seen = new Set<string>();
  const cleanedList: string[] = [];
  for (const raw of rawPhones) {
    if (typeof raw !== 'string') continue;
    const cleaned = cleanPhoneNumber(raw);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    cleanedList.push(cleaned);
  }
  return cleanedList;
}

function getContactsManager(): NavigatorContactsManager | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { contacts?: NavigatorContactsManager };
  if (!nav.contacts || typeof nav.contacts.select !== 'function') {
    return null;
  }
  return nav.contacts;
}

export function isContactPickerSupported(): boolean {
  return getContactsManager() !== null;
}

export async function pickPhoneContact(): Promise<PickContactResult> {
  const manager = getContactsManager();
  if (!manager) {
    return {
      status: 'UNAVAILABLE',
      message: CONTACT_UNAVAILABLE_MESSAGE,
    };
  }

  try {
    const contacts = await manager.select(['name', 'tel'], { multiple: false });
    if (!Array.isArray(contacts) || contacts.length === 0) {
      return { status: 'CANCELLED' };
    }

    const contact = contacts[0];
    const name =
      (Array.isArray(contact.name) ? contact.name : [])
        .find((n) => typeof n === 'string' && n.trim().length > 0)
        ?.trim() || '';

    const phones = dedupePhoneNumbers(Array.isArray(contact.tel) ? contact.tel : []);

    if (phones.length === 0) {
      return {
        status: 'NO_NUMBER',
        name,
        message: CONTACT_NO_NUMBER_MESSAGE,
      };
    }

    if (phones.length === 1) {
      return {
        status: 'SELECTED',
        name,
        phone: phones[0],
      };
    }

    return {
      status: 'MULTIPLE_NUMBERS',
      name,
      phones,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'CANCELLED' };
    }
    return {
      status: 'UNAVAILABLE',
      message: CONTACT_UNAVAILABLE_MESSAGE,
    };
  }
}
