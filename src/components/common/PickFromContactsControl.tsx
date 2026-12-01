import React, { useCallback, useState } from 'react';
import { Phone, X } from 'lucide-react';
import { pickPhoneContact } from '../../utils/contactPicker';

export interface PickedPhoneContact {
  phone: string;
  name: string;
}

export interface MultiNumberPrompt {
  name: string;
  phones: string[];
}

export function useContactPicker(options: {
  onPick: (contact: PickedPhoneContact) => void;
  onNameOnly?: (name: string) => void;
}) {
  const { onPick, onNameOnly } = options;
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [multiContact, setMultiContact] = useState<MultiNumberPrompt | null>(null);

  const triggerPick = useCallback(async () => {
    setPicking(true);
    setNotice(null);
    try {
      const result = await pickPhoneContact();
      if (result.status === 'SELECTED') {
        onPick({ phone: result.phone, name: result.name });
      } else if (result.status === 'MULTIPLE_NUMBERS') {
        setMultiContact({ name: result.name, phones: result.phones });
      } else if (result.status === 'NO_NUMBER') {
        if (result.name && onNameOnly) {
          onNameOnly(result.name);
        }
        setNotice(result.message);
      } else if (result.status === 'UNAVAILABLE') {
        setNotice(result.message);
      }
    } finally {
      setPicking(false);
    }
  }, [onPick, onNameOnly]);

  const selectMultiNumber = useCallback(
    (phone: string) => {
      if (!multiContact) return;
      const pickedName = multiContact.name;
      setMultiContact(null);
      setNotice(null);
      onPick({ phone, name: pickedName });
    },
    [multiContact, onPick]
  );

  const closeMultiModal = useCallback(() => {
    setMultiContact(null);
  }, []);

  const clearNotice = useCallback(() => {
    setNotice(null);
  }, []);

  return {
    picking,
    notice,
    multiContact,
    triggerPick,
    selectMultiNumber,
    closeMultiModal,
    clearNotice,
  };
}

interface ContactNumberChooserModalProps {
  multiContact: MultiNumberPrompt | null;
  onSelect: (phone: string) => void;
  onClose: () => void;
}

export const ContactNumberChooserModal: React.FC<ContactNumberChooserModalProps> = ({
  multiContact,
  onSelect,
  onClose,
}) => {
  if (!multiContact) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[13px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
            <h3 className="text-[14px] font-bold text-white truncate">
              {multiContact.name ? `${multiContact.name} — Choose Number` : 'Choose Phone Number'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12px] text-neutral-400">
          {multiContact.name || 'This contact'} has multiple phone numbers ({multiContact.phones.join(', ')}). Tap one to use:
        </p>

        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {multiContact.phones.map((phone) => (
            <button
              key={phone}
              type="button"
              onClick={() => onSelect(phone)}
              className="w-full min-h-[44px] px-3 bg-neutral-950 hover:bg-emerald-950/50 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <span className="font-mono font-bold text-white text-[14px]">{phone}</span>
              <span className="text-[11px] font-semibold text-emerald-400 shrink-0">Use</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

interface PickFromContactsButtonProps {
  onPick: (contact: PickedPhoneContact) => void;
  onNameOnly?: (name: string) => void;
  onUnavailable?: (message: string) => void;
  compact?: boolean;
  label?: string;
  className?: string;
  disabled?: boolean;
  showInlineNotice?: boolean;
}

export const PickFromContactsButton: React.FC<PickFromContactsButtonProps> = ({
  onPick,
  onNameOnly,
  onUnavailable,
  compact = false,
  label = 'Pick from Contacts',
  className = '',
  disabled = false,
  showInlineNotice = true,
}) => {
  const {
    picking,
    notice,
    multiContact,
    triggerPick,
    selectMultiNumber,
    closeMultiModal,
  } = useContactPicker({
    onPick,
    onNameOnly,
  });

  const handleClick = async () => {
    await triggerPick();
  };

  React.useEffect(() => {
    if (notice && onUnavailable) {
      onUnavailable(notice);
    }
  }, [notice, onUnavailable]);

  return (
    <>
      <button
        type="button"
        disabled={disabled || picking}
        onClick={handleClick}
        title="Pick phone number from phone contacts"
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700/70 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-200 font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors ${
          compact ? 'min-h-[36px] px-2.5 text-[11px]' : 'min-h-[38px] px-3 text-[12px]'
        } ${className}`}
      >
        <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>{picking ? 'Opening...' : label}</span>
      </button>

      {showInlineNotice && notice && (
        <p className="w-full text-[11px] text-amber-300 font-medium mt-1 basis-full">
          {notice}
        </p>
      )}

      <ContactNumberChooserModal
        multiContact={multiContact}
        onSelect={selectMultiNumber}
        onClose={closeMultiModal}
      />
    </>
  );
};
