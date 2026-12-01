import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bluetooth,
  CheckCircle2,
  ChevronDown,
  FileDown,
  ListChecks,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  BLUETOOTH_DISCONNECTED_MESSAGE,
  BLUETOOTH_UNSUPPORTED_MESSAGE,
  BluetoothConnectionStatus,
  getBluetoothConnectionStatus,
  isBluetoothPrintingSupported,
  loadPrinterSettings,
  printEscPosPayload,
  PrinterSettings,
  PrintChoiceMode,
  scanAndConnectBluetoothPrinter,
  setLastPrintChoice,
  subscribePrinterChanges,
} from '../../utils/bluetoothPrinter';
import { safePrintWithFallback } from '../../utils/exportDelivery';

export function usePrinterState() {
  const [settings, setSettings] = useState<PrinterSettings>(() => loadPrinterSettings());
  const [btStatus, setBtStatus] = useState<BluetoothConnectionStatus>(() =>
    getBluetoothConnectionStatus()
  );

  useEffect(() => {
    const sync = () => {
      setSettings(loadPrinterSettings());
      setBtStatus(getBluetoothConnectionStatus());
    };
    return subscribePrinterChanges(sync);
  }, []);

  return { settings, btStatus };
}

export interface PrintActionButtonProps {
  /** Builds ESC/POS bytes for thermal Bluetooth printing */
  getEscPosPayload: () => Uint8Array;
  /** Optional custom System Print handler; defaults to safePrintWithFallback */
  onSystemPrint?: () => { printed: boolean; webViewNotice?: boolean } | void;
  /** Optional Save as PDF callback used when user selects "Save as PDF" */
  onSavePdf?: () => void | Promise<void>;
  /** Optional status callback for parent banner/toast feedback */
  onStatus?: (info: { ok: boolean; message: string }) => void;
  compact?: boolean;
  disabled?: boolean;
  buttonClassName?: string;
}

type PopupView = 'OPTIONS' | 'SELECT_PRINTER' | 'DISCONNECTED_FALLBACK';

export const PrintActionButton: React.FC<PrintActionButtonProps> = ({
  getEscPosPayload,
  onSystemPrint,
  onSavePdf,
  onStatus,
  compact = false,
  disabled = false,
  buttonClassName = '',
}) => {
  const { settings, btStatus } = usePrinterState();
  const [modalOpen, setModalOpen] = useState(false);
  const [view, setView] = useState<PopupView>('OPTIONS');
  const [busy, setBusy] = useState(false);
  const [popupError, setPopupError] = useState<string | null>(null);
  const [btUnsupported, setBtUnsupported] = useState(false);

  const runSystemPrint = (remember = true) => {
    if (remember) {
      setLastPrintChoice({ mode: 'SYSTEM', label: 'System Printer' });
    }
    setModalOpen(false);
    setPopupError(null);
    setBtUnsupported(false);

    if (onSystemPrint) {
      onSystemPrint();
      return;
    }
    const { printed, webViewNotice } = safePrintWithFallback();
    if (onStatus) {
      if (!printed || webViewNotice) {
        onStatus({
          ok: true,
          message:
            'If Print dialog did not open automatically, tap PDF or Save PDF to share or print.',
        });
      } else {
        onStatus({ ok: true, message: 'Opened System Print / PDF dialog.' });
      }
    }
  };

  const runSavePdf = async () => {
    setLastPrintChoice({ mode: 'PDF', label: 'Save as PDF' });
    setModalOpen(false);
    setPopupError(null);
    setBtUnsupported(false);
    if (onSavePdf) {
      await onSavePdf();
    } else {
      runSystemPrint(false);
    }
  };

  const runBluetoothPrint = async (forceScan = false) => {
    if (!isBluetoothPrintingSupported()) {
      setBtUnsupported(true);
      setPopupError(BLUETOOTH_UNSUPPORTED_MESSAGE);
      setView('OPTIONS');
      setModalOpen(true);
      return;
    }

    setBusy(true);
    setPopupError(null);
    setBtUnsupported(false);
    try {
      const payload = getEscPosPayload();
      const res = await printEscPosPayload(payload, { forceScan });
      if (res.ok) {
        const printerName =
          res.printerName ||
          settings.savedBluetoothPrinter?.name ||
          'Bluetooth Printer';
        setLastPrintChoice({
          mode: 'BLUETOOTH',
          label: `Bluetooth - ${printerName}`,
          printerId: settings.savedBluetoothPrinter?.id,
        });
        setModalOpen(false);
        onStatus?.({
          ok: true,
          message: res.message || `Printed via ${printerName}`,
        });
        return;
      }

      if (res.cancelled) {
        setModalOpen(true);
        return;
      }

      if (res.unsupported) {
        setBtUnsupported(true);
        setPopupError(res.message || BLUETOOTH_UNSUPPORTED_MESSAGE);
        setView('OPTIONS');
        setModalOpen(true);
        return;
      }

      if (res.disconnectedMidPrint) {
        setPopupError(res.message || BLUETOOTH_DISCONNECTED_MESSAGE);
        setView('DISCONNECTED_FALLBACK');
        setModalOpen(true);
        return;
      }

      setPopupError(res.message || BLUETOOTH_DISCONNECTED_MESSAGE);
      setView('DISCONNECTED_FALLBACK');
      setModalOpen(true);
    } catch {
      setPopupError(BLUETOOTH_DISCONNECTED_MESSAGE);
      setView('DISCONNECTED_FALLBACK');
      setModalOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const handleScanAndConnectOnly = async () => {
    if (!isBluetoothPrintingSupported()) {
      setBtUnsupported(true);
      setPopupError(BLUETOOTH_UNSUPPORTED_MESSAGE);
      return;
    }
    setBusy(true);
    setPopupError(null);
    setBtUnsupported(false);
    try {
      const res = await scanAndConnectBluetoothPrinter();
      if (res.ok) {
        await runBluetoothPrint(false);
      } else if (!res.cancelled) {
        if (res.unsupported) setBtUnsupported(true);
        setPopupError(res.message || BLUETOOTH_UNSUPPORTED_MESSAGE);
      }
    } finally {
      setBusy(false);
    }
  };

  const openOptionsPopup = () => {
    setPopupError(null);
    setBtUnsupported(false);
    setView('OPTIONS');
    setModalOpen(true);
  };

  const handlePrimaryPrintTap = () => {
    const last = settings.lastPrintChoice;
    if (!last) {
      openOptionsPopup();
      return;
    }
    const mode: PrintChoiceMode = last.mode;
    if (mode === 'BLUETOOTH') {
      void runBluetoothPrint(false);
    } else if (mode === 'PDF') {
      void runSavePdf();
    } else {
      runSystemPrint(true);
    }
  };

  const heightCls = compact
    ? 'min-h-[34px] text-[11px]'
    : 'min-h-[36px] text-[12px]';

  const lastChoice = settings.lastPrintChoice;

  return (
    <>
      {!lastChoice ? (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={openOptionsPopup}
          className={`${heightCls} px-3 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 border border-neutral-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${buttonClassName}`}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Printer className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Print</span>
        </button>
      ) : (
        <div
          className={`inline-flex items-stretch rounded-xl border border-neutral-700 bg-neutral-800 overflow-hidden ${buttonClassName}`}
        >
          <button
            type="button"
            disabled={disabled || busy}
            onClick={handlePrimaryPrintTap}
            title={`Print via ${lastChoice.label}`}
            className={`${heightCls} px-2.5 hover:bg-neutral-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 cursor-pointer transition-colors max-w-[210px]`}
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : lastChoice.mode === 'BLUETOOTH' ? (
              <Bluetooth className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            ) : (
              <Printer className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">Print via [{lastChoice.label}]</span>
          </button>
          <button
            type="button"
            disabled={disabled || busy}
            onClick={openOptionsPopup}
            aria-label="Change print method or printer"
            title="Change print method or printer"
            className={`${heightCls} px-2 border-l border-neutral-700 hover:bg-neutral-700 disabled:opacity-50 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors`}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 print:hidden"
          onClick={() => !busy && setModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 text-[13px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                {view === 'SELECT_PRINTER' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPopupError(null);
                      setView('OPTIONS');
                    }}
                    className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 cursor-pointer"
                    aria-label="Back to print options"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                )}
                <Printer className="w-4 h-4 text-emerald-400 shrink-0" />
                <h3 className="text-[15px] font-bold text-white truncate">
                  {view === 'SELECT_PRINTER'
                    ? 'Select Printer'
                    : view === 'DISCONNECTED_FALLBACK'
                    ? 'Bluetooth Disconnected'
                    : 'How do you want to print?'}
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {popupError && (
              <div
                className={`rounded-xl px-3 py-2.5 text-[12px] border flex items-start gap-2 ${
                  btUnsupported
                    ? 'bg-amber-950/60 border-amber-700 text-amber-200'
                    : 'bg-rose-950/60 border-rose-700 text-rose-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span className="leading-snug">{popupError}</span>
              </div>
            )}

            {view === 'OPTIONS' && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runSystemPrint(true)}
                  className="w-full min-h-[48px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-emerald-500 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <Printer className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-white">System Printer / PDF</div>
                    <div className="text-[11px] text-neutral-400">
                      Normal browser print or Save as PDF
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runBluetoothPrint(false)}
                  className="w-full min-h-[48px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-sky-500 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  {busy ? (
                    <Loader2 className="w-5 h-5 text-sky-400 animate-spin shrink-0" />
                  ) : (
                    <Bluetooth className="w-5 h-5 text-sky-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white flex items-center justify-between gap-2">
                      <span>Bluetooth Thermal Printer</span>
                      {settings.savedBluetoothPrinter && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950 border border-sky-700 text-sky-300 truncate max-w-[110px]">
                          {settings.savedBluetoothPrinter.name}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {settings.savedBluetoothPrinter
                        ? `Auto-connect to ${settings.savedBluetoothPrinter.name} (${settings.paperWidth})`
                        : `Scan & connect receipt printer (${settings.paperWidth} ESC/POS)`}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPopupError(null);
                    setView('SELECT_PRINTER');
                  }}
                  className="w-full min-h-[48px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-neutral-500 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <ListChecks className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-white">Select Printer</div>
                    <div className="text-[11px] text-neutral-400">
                      Saved Bluetooth, System Printer, or Save as PDF
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  className="w-full min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {view === 'SELECT_PRINTER' && (
              <div className="space-y-2">
                {settings.savedBluetoothPrinter ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runBluetoothPrint(false)}
                    className="w-full min-h-[48px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-sky-700/70 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Bluetooth className="w-4 h-4 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {settings.savedBluetoothPrinter.name}
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {btStatus.connected && btStatus.deviceId === settings.savedBluetoothPrinter.id
                            ? `Connected (${settings.paperWidth} ESC/POS)`
                            : `Saved Bluetooth Printer (${settings.paperWidth})`}
                        </div>
                      </div>
                    </div>
                    {settings.lastPrintChoice?.mode === 'BLUETOOTH' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                  </button>
                ) : (
                  <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-[11px] text-neutral-400">
                    No Bluetooth printer saved yet.
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleScanAndConnectOnly()}
                  className="w-full min-h-[40px] px-3 bg-sky-950/60 hover:bg-sky-900/60 border border-sky-700/70 text-sky-200 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Bluetooth className="w-3.5 h-3.5" />
                  )}
                  <span>Scan Nearby Bluetooth Printers</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runSystemPrint(true)}
                  className="w-full min-h-[46px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Printer className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="font-bold text-white">System Printer</div>
                      <div className="text-[11px] text-neutral-400">
                        Opens browser print dialog to pick printer
                      </div>
                    </div>
                  </div>
                  {settings.lastPrintChoice?.mode === 'SYSTEM' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runSavePdf()}
                  className="w-full min-h-[46px] px-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileDown className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="font-bold text-white">Save as PDF</div>
                      <div className="text-[11px] text-neutral-400">
                        Generate &amp; save PDF file
                      </div>
                    </div>
                  </div>
                  {settings.lastPrintChoice?.mode === 'PDF' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  className="w-full min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {view === 'DISCONNECTED_FALLBACK' && (
              <div className="space-y-2.5">
                <p className="text-[12px] text-neutral-300">
                  Bluetooth printer is unavailable or disconnected. You can switch to your device&apos;s System Printer so printing never blocks your sale.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runSystemPrint(false)}
                    className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runBluetoothPrint(false)}
                    className="flex-1 min-h-[42px] bg-sky-700 hover:bg-sky-600 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>Retry Bluetooth</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  className="w-full min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
