import {
  CommissionDispatch,
  CommissionDispatchBalanceRecord,
  Sale,
  ShopProfile,
} from '../types/retail';
import { formatDiscountNumber, formatDiscountTag } from './discountUtils';
import { safePrintWithFallback } from './exportDelivery';
import { getSalePaymentMeta } from './cashTender';
import { formatUsd, normalizeUomDisplay } from './packUtils';

// Local Web Bluetooth API declarations so TypeScript compiles cleanly without extra @types packages
interface WebBluetoothCharacteristic {
  uuid: string;
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface WebBluetoothService {
  uuid: string;
  getCharacteristic: (uuid: string) => Promise<WebBluetoothCharacteristic>;
  getCharacteristics?: () => Promise<WebBluetoothCharacteristic[]>;
}

interface WebBluetoothGattServer {
  connected: boolean;
  connect: () => Promise<WebBluetoothGattServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<WebBluetoothService>;
  getPrimaryServices?: () => Promise<WebBluetoothService[]>;
}

interface WebBluetoothDevice {
  id: string;
  name?: string;
  gatt?: WebBluetoothGattServer;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface WebBluetoothApi {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    filters?: Array<{ namePrefix?: string; services?: string[] }>;
    optionalServices?: string[];
  }) => Promise<WebBluetoothDevice>;
  getDevices?: () => Promise<WebBluetoothDevice[]>;
}

export type ThermalPaperWidth = '58mm' | '80mm';
export type DefaultPrinterMode = 'SYSTEM' | 'BLUETOOTH';
export type PrintChoiceMode = 'SYSTEM' | 'PDF' | 'BLUETOOTH';

export interface SavedBluetoothPrinter {
  id: string;
  name: string;
  serviceUuid?: string;
  characteristicUuid?: string;
  savedAt: string;
}

export interface LastPrintChoice {
  mode: PrintChoiceMode;
  label: string;
  printerId?: string;
}

export interface PrinterSettings {
  paperWidth: ThermalPaperWidth;
  defaultPrinter: DefaultPrinterMode;
  savedBluetoothPrinter: SavedBluetoothPrinter | null;
  lastPrintChoice: LastPrintChoice | null;
}

export interface ThermalDocumentLine {
  left: string;
  right?: string;
  bold?: boolean;
  center?: boolean;
  separator?: boolean;
}

export interface ThermalDocumentData {
  title: string;
  subtitle?: string;
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  lines: ThermalDocumentLine[];
  footer?: string;
  cut?: boolean;
}

export interface BluetoothConnectionStatus {
  supported: boolean;
  connected: boolean;
  deviceId: string | null;
  deviceName: string | null;
}

export const BLUETOOTH_UNSUPPORTED_MESSAGE =
  'Bluetooth printing not supported on this device - use System Printer';

export const BLUETOOTH_DISCONNECTED_MESSAGE =
  'Bluetooth printer disconnected. Print via System Printer instead?';

const PRINTER_SETTINGS_KEY = 'muso_printer_settings_v1';
const PRINTER_EVENT_NAME = 'muso-printer-settings-changed';

export const THERMAL_PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
];

export const THERMAL_WRITE_CHAR_UUIDS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
];

const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  paperWidth: '58mm',
  defaultPrinter: 'SYSTEM',
  savedBluetoothPrinter: null,
  lastPrintChoice: null,
};

let activeDevice: WebBluetoothDevice | null = null;
let activeCharacteristic: WebBluetoothCharacteristic | null = null;
let activeDeviceName: string | null = null;

function notifyPrinterChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PRINTER_EVENT_NAME));
  }
}

export function subscribePrinterChanges(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === PRINTER_SETTINGS_KEY) listener();
  };
  window.addEventListener(PRINTER_EVENT_NAME, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PRINTER_EVENT_NAME, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadPrinterSettings(): PrinterSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PRINTER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(PRINTER_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PRINTER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PrinterSettings>;
    return {
      paperWidth: parsed.paperWidth === '80mm' ? '80mm' : '58mm',
      defaultPrinter: parsed.defaultPrinter === 'BLUETOOTH' ? 'BLUETOOTH' : 'SYSTEM',
      savedBluetoothPrinter: parsed.savedBluetoothPrinter?.id
        ? parsed.savedBluetoothPrinter
        : null,
      lastPrintChoice: parsed.lastPrintChoice?.mode ? parsed.lastPrintChoice : null,
    };
  } catch {
    return { ...DEFAULT_PRINTER_SETTINGS };
  }
}

export function savePrinterSettings(patch: Partial<PrinterSettings>): PrinterSettings {
  const current = loadPrinterSettings();
  const next: PrinterSettings = {
    ...current,
    ...patch,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PRINTER_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  notifyPrinterChange();
  return next;
}

export function setLastPrintChoice(choice: LastPrintChoice | null): PrinterSettings {
  return savePrinterSettings({ lastPrintChoice: choice });
}

export function getBluetoothApi(): WebBluetoothApi | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { bluetooth?: WebBluetoothApi };
  if (!nav.bluetooth || typeof nav.bluetooth.requestDevice !== 'function') {
    return null;
  }
  return nav.bluetooth;
}

export function isBluetoothPrintingSupported(): boolean {
  return getBluetoothApi() !== null;
}

export function getBluetoothConnectionStatus(): BluetoothConnectionStatus {
  const connected = Boolean(
    activeDevice?.gatt?.connected && activeCharacteristic
  );
  return {
    supported: isBluetoothPrintingSupported(),
    connected,
    deviceId: connected && activeDevice ? activeDevice.id : null,
    deviceName: connected ? activeDeviceName || activeDevice?.name || 'Bluetooth Printer' : null,
  };
}

export function forgetSavedBluetoothPrinter(): PrinterSettings {
  try {
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // ignore disconnect errors
  }
  activeDevice = null;
  activeCharacteristic = null;
  activeDeviceName = null;

  const current = loadPrinterSettings();
  const nextLastChoice =
    current.lastPrintChoice?.mode === 'BLUETOOTH'
      ? { mode: 'SYSTEM' as const, label: 'System Printer' }
      : current.lastPrintChoice;

  return savePrinterSettings({
    savedBluetoothPrinter: null,
    defaultPrinter: current.defaultPrinter === 'BLUETOOTH' ? 'SYSTEM' : current.defaultPrinter,
    lastPrintChoice: nextLastChoice,
  });
}

async function resolveWritableCharacteristic(
  server: WebBluetoothGattServer,
  preferredServiceUuid?: string,
  preferredCharUuid?: string
): Promise<{
  characteristic: WebBluetoothCharacteristic;
  serviceUuid: string;
  characteristicUuid: string;
} | null> {
  const serviceCandidates = Array.from(
    new Set(
      [preferredServiceUuid, ...THERMAL_PRINTER_SERVICE_UUIDS].filter(
        (u): u is string => Boolean(u)
      )
    )
  );

  const charCandidates = Array.from(
    new Set(
      [preferredCharUuid, ...THERMAL_WRITE_CHAR_UUIDS].filter(
        (u): u is string => Boolean(u)
      )
    )
  );

  for (const sUuid of serviceCandidates) {
    try {
      const service = await server.getPrimaryService(sUuid);
      if (typeof service.getCharacteristics === 'function') {
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties?.writeWithoutResponse || c.properties?.write
        );
        if (writable) {
          return {
            characteristic: writable,
            serviceUuid: service.uuid || sUuid,
            characteristicUuid: writable.uuid,
          };
        }
      }
      for (const cUuid of charCandidates) {
        try {
          const ch = await service.getCharacteristic(cUuid);
          if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
            return {
              characteristic: ch,
              serviceUuid: service.uuid || sUuid,
              characteristicUuid: ch.uuid || cUuid,
            };
          }
        } catch {
          // try next char
        }
      }
    } catch {
      // try next service
    }
  }

  if (typeof server.getPrimaryServices === 'function') {
    try {
      const allServices = await server.getPrimaryServices();
      for (const service of allServices) {
        if (typeof service.getCharacteristics === 'function') {
          const chars = await service.getCharacteristics();
          const writable = chars.find(
            (c) => c.properties?.writeWithoutResponse || c.properties?.write
          );
          if (writable) {
            return {
              characteristic: writable,
              serviceUuid: service.uuid,
              characteristicUuid: writable.uuid,
            };
          }
        }
      }
    } catch {
      // ignore fallback discovery failure
    }
  }

  return null;
}

async function attachAndSaveDevice(device: WebBluetoothDevice): Promise<{
  ok: boolean;
  printerName?: string;
  message?: string;
}> {
  if (!device.gatt) {
    return {
      ok: false,
      message: 'Selected device does not support Bluetooth GATT printing.',
    };
  }

  const saved = loadPrinterSettings().savedBluetoothPrinter;
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const resolved = await resolveWritableCharacteristic(
    server,
    saved?.id === device.id ? saved.serviceUuid : undefined,
    saved?.id === device.id ? saved.characteristicUuid : undefined
  );

  if (!resolved) {
    try {
      server.disconnect();
    } catch {
      // ignore
    }
    return {
      ok: false,
      message: 'Could not find ESC/POS print channel on this Bluetooth device.',
    };
  }

  activeDevice = device;
  activeCharacteristic = resolved.characteristic;
  activeDeviceName = device.name?.trim() || 'Bluetooth Printer';

  if (typeof device.addEventListener === 'function') {
    device.addEventListener('gattserverdisconnected', () => {
      if (activeDevice?.id === device.id) {
        activeCharacteristic = null;
        notifyPrinterChange();
      }
    });
  }

  const savedRecord: SavedBluetoothPrinter = {
    id: device.id,
    name: activeDeviceName,
    serviceUuid: resolved.serviceUuid,
    characteristicUuid: resolved.characteristicUuid,
    savedAt: new Date().toISOString(),
  };

  savePrinterSettings({
    savedBluetoothPrinter: savedRecord,
    lastPrintChoice: {
      mode: 'BLUETOOTH',
      label: `Bluetooth - ${activeDeviceName}`,
      printerId: device.id,
    },
  });

  return {
    ok: true,
    printerName: activeDeviceName,
  };
}

export async function listPairedBluetoothPrinters(): Promise<
  Array<{ id: string; name: string }>
> {
  const bt = getBluetoothApi();
  if (!bt || typeof bt.getDevices !== 'function') return [];
  try {
    const devices = await bt.getDevices();
    return devices.map((d) => ({
      id: d.id,
      name: d.name?.trim() || 'Bluetooth Printer',
    }));
  } catch {
    return [];
  }
}

export async function connectSavedBluetoothPrinter(): Promise<{
  ok: boolean;
  needsScan?: boolean;
  unsupported?: boolean;
  printerName?: string;
  message?: string;
}> {
  const bt = getBluetoothApi();
  if (!bt) {
    return {
      ok: false,
      unsupported: true,
      message: BLUETOOTH_UNSUPPORTED_MESSAGE,
    };
  }

  if (activeDevice?.gatt?.connected && activeCharacteristic) {
    return {
      ok: true,
      printerName: activeDeviceName || activeDevice.name || 'Bluetooth Printer',
    };
  }

  const saved = loadPrinterSettings().savedBluetoothPrinter;
  if (!saved) {
    return {
      ok: false,
      needsScan: true,
      message: 'No Bluetooth printer saved yet.',
    };
  }

  if (activeDevice && activeDevice.id === saved.id) {
    try {
      const res = await attachAndSaveDevice(activeDevice);
      if (res.ok) return res;
    } catch {
      // Fall through to getDevices / scan
    }
  }

  if (typeof bt.getDevices === 'function') {
    try {
      const paired = await bt.getDevices();
      const match = paired.find((d) => d.id === saved.id);
      if (match) {
        const res = await attachAndSaveDevice(match);
        if (res.ok) return res;
      }
    } catch {
      // Fall through to needsScan
    }
  }

  return {
    ok: false,
    needsScan: true,
    message: `Tap Connect to reconnect ${saved.name}.`,
  };
}

export async function scanAndConnectBluetoothPrinter(): Promise<{
  ok: boolean;
  cancelled?: boolean;
  unsupported?: boolean;
  printerName?: string;
  message?: string;
}> {
  const bt = getBluetoothApi();
  if (!bt) {
    return {
      ok: false,
      unsupported: true,
      message: BLUETOOTH_UNSUPPORTED_MESSAGE,
    };
  }

  try {
    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_PRINTER_SERVICE_UUIDS,
    });
    return await attachAndSaveDevice(device);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      return {
        ok: false,
        cancelled: true,
      };
    }
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return {
        ok: false,
        unsupported: true,
        message: BLUETOOTH_UNSUPPORTED_MESSAGE,
      };
    }
    return {
      ok: false,
      message:
        err instanceof Error && err.message
          ? `Could not connect Bluetooth printer (${err.message}).`
          : BLUETOOTH_UNSUPPORTED_MESSAGE,
    };
  }
}

export function getColumnsForWidth(width: ThermalPaperWidth): number {
  return width === '80mm' ? 48 : 32;
}

function toAsciiClean(str: string): string {
  return str
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function wrapLine(text: string, width: number): string[] {
  const clean = toAsciiClean(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (clean.length <= width) return [clean];
  const words = clean.split(' ');
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      if (w.length > width) {
        for (let i = 0; i < w.length; i += width) {
          out.push(w.slice(i, i + width));
        }
      } else {
        line = w;
      }
    } else if (line.length + 1 + w.length <= width) {
      line += ` ${w}`;
    } else {
      out.push(line);
      if (w.length > width) {
        for (let i = 0; i < w.length; i += width) {
          const slice = w.slice(i, i + width);
          if (i + width < w.length) {
            out.push(slice);
          } else {
            line = slice;
          }
        }
      } else {
        line = w;
      }
    }
  }
  if (line) out.push(line);
  return out;
}

export function formatLeftRightColumns(left: string, right: string, width: number): string {
  const cleanLeft = toAsciiClean(left).trim();
  const cleanRight = toAsciiClean(right).trim();
  if (!cleanRight) return wrapLine(cleanLeft, width).join('\n');
  const maxLeft = Math.max(4, width - cleanRight.length - 1);
  const trimmedLeft =
    cleanLeft.length > maxLeft ? cleanLeft.slice(0, maxLeft - 1) + '.' : cleanLeft;
  const spaces = Math.max(1, width - trimmedLeft.length - cleanRight.length);
  return `${trimmedLeft}${' '.repeat(spaces)}${cleanRight}`;
}

class EscPosBuilder {
  private bytes: number[] = [];

  pushRaw(...vals: number[]) {
    for (const v of vals) this.bytes.push(v & 0xff);
    return this;
  }

  init() {
    return this.pushRaw(0x1b, 0x40);
  }

  align(mode: 'left' | 'center' | 'right') {
    const code = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    return this.pushRaw(0x1b, 0x61, code);
  }

  bold(on: boolean) {
    return this.pushRaw(0x1b, 0x45, on ? 1 : 0);
  }

  doubleSize(on: boolean) {
    return this.pushRaw(0x1d, 0x21, on ? 0x11 : 0x00);
  }

  textLine(str: string) {
    const ascii = toAsciiClean(str);
    for (let i = 0; i < ascii.length; i++) {
      this.bytes.push(ascii.charCodeAt(i) & 0x7f);
    }
    this.bytes.push(0x0a);
    return this;
  }

  wrappedLines(str: string, width: number) {
    for (const ln of wrapLine(str, width)) {
      this.textLine(ln);
    }
    return this;
  }

  divider(width: number, ch = '-') {
    return this.textLine(ch.repeat(width));
  }

  feed(lines = 3) {
    for (let i = 0; i < lines; i++) this.bytes.push(0x0a);
    return this;
  }

  cut() {
    // GS V 66 0 (feed and partial cut — standard ESC/POS cut supported on 58mm/80mm cutters)
    return this.pushRaw(0x1d, 0x56, 0x42, 0x00);
  }

  build(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

export function buildSaleReceiptEscPos(
  sale: Sale,
  shopProfile: ShopProfile,
  paperWidth: ThermalPaperWidth = loadPrinterSettings().paperWidth
): Uint8Array {
  const cols = getColumnsForWidth(paperWidth);
  const b = new EscPosBuilder();
  const shopName = shopProfile.shopName?.trim() || 'MUSO POS';

  b.init();
  b.align('center');
  b.bold(true).doubleSize(true).wrappedLines(shopName.toUpperCase(), Math.max(12, Math.floor(cols / 2)));
  b.doubleSize(false).bold(false);

  if (shopProfile.address?.trim()) {
    b.wrappedLines(shopProfile.address.trim(), cols);
  }
  const contactLine = [shopProfile.phone, shopProfile.email].filter(Boolean).join(' | ');
  if (contactLine) {
    b.wrappedLines(contactLine, cols);
  }

  b.align('left');
  b.divider(cols);
  b.textLine(formatLeftRightColumns(`Receipt: #${sale.receiptNumber}`, '', cols));
  b.wrappedLines(`Date: ${new Date(sale.createdAt).toLocaleString()}`, cols);
  b.wrappedLines(`Cashier: ${sale.cashierName || 'Staff'}`, cols);
  b.wrappedLines(`Customer: ${sale.customerName || 'Walk-in Customer'}`, cols);
  b.divider(cols);

  for (const item of sale.items) {
    const qtyLabel = `${item.displayQty ?? item.qtyUnits} ${item.unitName || 'u'}`;
    const title = `${item.productName}${item.promoName ? ` (${item.promoName})` : ''}`;
    b.bold(true).wrappedLines(title, cols).bold(false);
    b.textLine(
      formatLeftRightColumns(
        `  ${qtyLabel} x ${formatUsd(item.unitPrice)}`,
        formatUsd(item.lineTotal),
        cols
      )
    );
    const discTag = formatDiscountTag(
      item.discountType,
      item.discountValue,
      item.lineDiscountUsd
    );
    if (discTag) {
      b.textLine(
        `  Disc: ${discTag}${
          item.discountType === 'PERCENT' && item.lineDiscountUsd
            ? ` (-${formatUsd(item.lineDiscountUsd)})`
            : ''
        }`
      );
    }
  }

  b.divider(cols);
  b.textLine(formatLeftRightColumns('Subtotal', formatUsd(sale.subtotalUsd), cols));
  if (sale.discountUsd > 0) {
    const discLabel =
      sale.cartDiscountType === 'PERCENT' && Number(sale.cartDiscountValue) > 0
        ? `Discount (${formatDiscountNumber(Number(sale.cartDiscountValue))}%)`
        : 'Discount';
    b.textLine(formatLeftRightColumns(discLabel, `-${formatUsd(sale.discountUsd)}`, cols));
  }
  b.textLine(formatLeftRightColumns('VAT', formatUsd(Number(sale.vatUsd || 0)), cols));
  b.bold(true);
  b.textLine(formatLeftRightColumns('TOTAL', formatUsd(sale.totalUsd), cols));
  b.bold(false);

  const paymentMeta = getSalePaymentMeta(sale);
  if (paymentMeta.isSingleCashSale) {
    b.textLine(formatLeftRightColumns('Payment', `Cash (${paymentMeta.currencyLabel})`, cols));
    b.textLine(formatLeftRightColumns('Tendered', paymentMeta.tenderedDisplay, cols));
  } else {
    b.textLine(formatLeftRightColumns('Payment Method', paymentMeta.methodsLabel, cols));
    b.textLine(formatLeftRightColumns('Currency', paymentMeta.currencyLabel, cols));

    if (sale.tenders.length > 0) {
      for (const t of sale.tenders) {
        const mLabel =
          t.currency !== 'USD'
            ? `Paid (${t.method} ${t.currency} ${t.amount.toFixed(2)})`
            : `Paid (${t.method})`;
        b.textLine(formatLeftRightColumns(mLabel, formatUsd(t.amountUsd), cols));
      }
      b.textLine(formatLeftRightColumns('Tendered', paymentMeta.tenderedDisplay, cols));
    } else if (sale.creditChargedUsd > 0) {
      b.textLine(formatLeftRightColumns('Payment (Credit)', formatUsd(sale.creditChargedUsd), cols));
    }
  }

  if (sale.changeUsd > 0 || paymentMeta.hasCashTender) {
    b.textLine(formatLeftRightColumns('Change Given', paymentMeta.changeDisplay, cols));
  }
  if (sale.creditChargedUsd > 0 && sale.tenders.length > 0) {
    b.textLine(formatLeftRightColumns('On Account (Credit)', formatUsd(sale.creditChargedUsd), cols));
  }

  if (sale.note?.trim()) {
    b.divider(cols);
    b.bold(true).textLine('NOTE:').bold(false);
    b.wrappedLines(sale.note.trim(), cols);
  }

  b.divider(cols);
  b.align('center');
  b.wrappedLines(shopProfile.receiptFooterNote || 'Thank you for shopping with us!', cols);
  b.textLine('Muso Pos');
  b.feed(4);
  b.cut();
  return b.build();
}

export function buildDocumentEscPos(
  doc: ThermalDocumentData,
  paperWidth: ThermalPaperWidth = loadPrinterSettings().paperWidth
): Uint8Array {
  const cols = getColumnsForWidth(paperWidth);
  const b = new EscPosBuilder();
  const shopName = doc.shopName?.trim() || 'MUSO POS';

  b.init();
  b.align('center');
  b.bold(true).doubleSize(true).wrappedLines(shopName.toUpperCase(), Math.max(12, Math.floor(cols / 2)));
  b.doubleSize(false).bold(false);
  if (doc.shopAddress?.trim()) b.wrappedLines(doc.shopAddress.trim(), cols);
  if (doc.shopPhone?.trim()) b.wrappedLines(doc.shopPhone.trim(), cols);

  b.divider(cols);
  b.bold(true).wrappedLines(doc.title, cols).bold(false);
  if (doc.subtitle) {
    b.wrappedLines(doc.subtitle, cols);
  }
  b.align('left');
  b.divider(cols);

  for (const line of doc.lines) {
    if (line.separator) {
      b.divider(cols);
      continue;
    }
    b.align(line.center ? 'center' : 'left');
    b.bold(Boolean(line.bold));
    if (line.right !== undefined) {
      b.textLine(formatLeftRightColumns(line.left, line.right, cols));
    } else {
      b.wrappedLines(line.left, cols);
    }
    b.bold(false);
  }

  b.divider(cols);
  b.align('center');
  b.wrappedLines(doc.footer || `Printed ${new Date().toLocaleString()}`, cols);
  b.feed(4);
  if (doc.cut !== false) {
    b.cut();
  }
  return b.build();
}

export function buildTestPrintEscPos(
  shopName = 'Muso Pos',
  paperWidth: ThermalPaperWidth = loadPrinterSettings().paperWidth
): Uint8Array {
  return buildDocumentEscPos(
    {
      title: 'TEST - Printer Working',
      subtitle: `${paperWidth.toUpperCase()} ESC/POS Thermal Check`,
      shopName,
      lines: [
        { left: 'Status', right: 'OK', bold: true },
        { left: 'Paper Width', right: paperWidth },
        { left: 'Time', right: new Date().toLocaleTimeString() },
      ],
      footer: 'Bluetooth connection verified!',
      cut: true,
    },
    paperWidth
  );
}

export function buildCommissionDispatchEscPos(
  dispatch: CommissionDispatch,
  shopProfile: ShopProfile,
  paperWidth: ThermalPaperWidth = loadPrinterSettings().paperWidth
): Uint8Array {
  const lines: ThermalDocumentLine[] = [
    { left: `No: ${dispatch.dispatchNumber}`, bold: true },
    { left: `Date: ${new Date(dispatch.createdAt).toLocaleString()}` },
    { left: `Seller: ${dispatch.sellerName}` },
    { left: `Phone: ${dispatch.sellerPhone}` },
    { left: 'Commission Rate', right: `${dispatch.commissionPct}%` },
    { left: '', separator: true },
  ];

  dispatch.items.forEach((it) => {
    const unit = normalizeUomDisplay(it.unitName);
    lines.push({ left: it.productName, bold: true });
    lines.push({
      left: `  ${it.qtyDispatched} ${unit} x ${formatUsd(it.sellingPriceAtDispatch)}`,
      right: formatUsd(it.lineTotalUsd),
    });
  });

  const expectedComm = (dispatch.totalValueUsd * dispatch.commissionPct) / 100;

  lines.push(
    { left: '', separator: true },
    { left: 'TOTAL ITEMS', right: `${dispatch.totalQty} items`, bold: true },
    {
      left: 'TOTAL VALUE TO ACCOUNT',
      right: formatUsd(dispatch.totalValueUsd),
      bold: true,
    },
    {
      left: 'Expected Commission (all sold)',
      right: formatUsd(expectedComm),
    },
    { left: '', separator: true },
    {
      left: 'Seller must return unsold stock + cash for sold stock. Shortage will be deducted from commission.',
    },
    { left: '', separator: true },
    { left: `Issued by: ${dispatch.issuedBy}` },
    { left: 'Seller Sign: ____________________' }
  );

  return buildDocumentEscPos(
    {
      title: 'DISPATCH NOTE - COMMISSION',
      shopName: shopProfile.shopName || 'MUSO POS',
      shopAddress: shopProfile.address,
      shopPhone: shopProfile.phone,
      lines,
      footer: 'Muso Pos - Commission Dispatch',
      cut: true,
    },
    paperWidth
  );
}

export function buildCommissionBalanceEscPos(
  record: CommissionDispatchBalanceRecord,
  shopProfile: ShopProfile,
  paperWidth: ThermalPaperWidth = loadPrinterSettings().paperWidth
): Uint8Array {
  const netLabel =
    record.netPayUsd > 0.005
      ? record.paidToSellerNowUsd > 0
        ? 'PAID TO SELLER'
        : 'PAY TO SELLER'
      : record.netPayUsd < -0.005
      ? 'SELLER OWES YOU'
      : 'NET SETTLED';

  const netAmount =
    record.netPayUsd > 0.005 && record.paidToSellerNowUsd > 0
      ? formatUsd(record.paidToSellerNowUsd)
      : formatUsd(Math.abs(record.netPayUsd));

  const carriedLabel =
    record.balanceAfterUsd < -0.005
      ? `Owes You ${formatUsd(Math.abs(record.balanceAfterUsd))}`
      : record.balanceAfterUsd > 0.005
      ? `You Owe ${formatUsd(record.balanceAfterUsd)}`
      : '$0.00';

  const lines: ThermalDocumentLine[] = [
    { left: `Dispatch No: ${record.dispatchNumber}`, bold: true },
    { left: `Date: ${new Date(record.balancedAt).toLocaleString()}` },
    { left: `Seller: ${record.sellerName}` },
    { left: `Phone: ${record.sellerPhone}` },
    { left: '', separator: true },
    { left: 'Dispatched Value', right: formatUsd(record.totalDispatchedValueUsd) },
    { left: 'Returned Value', right: formatUsd(record.totalReturnedValueUsd) },
    { left: 'Sold Value', right: formatUsd(record.totalSoldValueUsd), bold: true },
    { left: '', separator: true },
    { left: 'Cash Received', right: formatUsd(record.cashReceivedUsd) },
    { left: 'EcoCash Received', right: formatUsd(record.ecocashReceivedUsd) },
    { left: 'Total Received', right: formatUsd(record.totalReceivedUsd), bold: true },
  ];

  if (record.shortageUsd > 0) {
    lines.push({
      left: record.shortageForgiven ? 'Shortage (FORGIVEN)' : 'Shortage',
      right: formatUsd(record.shortageUsd),
      bold: true,
    });
  } else if (record.overpaymentUsd > 0) {
    lines.push({ left: 'Overpayment', right: formatUsd(record.overpaymentUsd), bold: true });
  } else {
    lines.push({ left: 'Shortage', right: '$0.00' });
  }

  lines.push(
    { left: '', separator: true },
    { left: `Commission (${record.commissionPct}%)`, right: formatUsd(record.commissionEarnedUsd) }
  );

  if (!record.shortageForgiven && record.shortageUsd > 0) {
    lines.push({ left: 'Less Shortage', right: `-${formatUsd(record.shortageUsd)}` });
  }
  if (Math.abs(record.previousBalanceUsd) > 0.005) {
    lines.push({
      left: 'Previous Balance',
      right:
        record.previousBalanceUsd < 0
          ? `-${formatUsd(Math.abs(record.previousBalanceUsd))}`
          : `+${formatUsd(record.previousBalanceUsd)}`,
    });
  }

  lines.push(
    { left: '', separator: true },
    { left: netLabel, right: netAmount, bold: true },
    { left: 'Balance carried forward', right: carriedLabel, bold: true },
    { left: '', separator: true },
    { left: `Balanced by: ${record.balancedBy}` }
  );

  return buildDocumentEscPos(
    {
      title: 'COMMISSION BALANCE',
      shopName: shopProfile.shopName || 'MUSO POS',
      shopAddress: shopProfile.address,
      shopPhone: shopProfile.phone,
      lines,
      footer: 'Muso Pos - Commission Balance',
      cut: true,
    },
    paperWidth
  );
}

async function writeChunkedEscPos(
  char: WebBluetoothCharacteristic,
  payload: Uint8Array
): Promise<void> {
  const CHUNK_SIZE = 20;
  for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
    const chunk = payload.slice(offset, offset + CHUNK_SIZE);
    if (char.properties.writeWithoutResponse && typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(chunk);
    } else if (typeof char.writeValueWithResponse === 'function') {
      await char.writeValueWithResponse(chunk);
    } else if (typeof char.writeValue === 'function') {
      await char.writeValue(chunk);
    } else {
      throw new Error('Characteristic does not support writing');
    }
    if (offset + CHUNK_SIZE < payload.length) {
      await new Promise<void>((r) => setTimeout(r, 15));
    }
  }
}

export async function printEscPosPayload(
  payload: Uint8Array,
  options?: { forceScan?: boolean }
): Promise<{
  ok: boolean;
  unsupported?: boolean;
  cancelled?: boolean;
  disconnectedMidPrint?: boolean;
  printerName?: string;
  message?: string;
}> {
  if (!isBluetoothPrintingSupported()) {
    return {
      ok: false,
      unsupported: true,
      message: BLUETOOTH_UNSUPPORTED_MESSAGE,
    };
  }

  let printerName = activeDeviceName || 'Bluetooth Printer';

  if (options?.forceScan) {
    const scanRes = await scanAndConnectBluetoothPrinter();
    if (!scanRes.ok) return scanRes;
    printerName = scanRes.printerName || printerName;
  } else {
    const connRes = await connectSavedBluetoothPrinter();
    if (connRes.ok) {
      printerName = connRes.printerName || printerName;
    } else if (connRes.needsScan) {
      const scanRes = await scanAndConnectBluetoothPrinter();
      if (!scanRes.ok) return scanRes;
      printerName = scanRes.printerName || printerName;
    } else {
      return connRes;
    }
  }

  if (!activeCharacteristic || !activeDevice?.gatt?.connected) {
    activeCharacteristic = null;
    notifyPrinterChange();
    return {
      ok: false,
      disconnectedMidPrint: true,
      message: BLUETOOTH_DISCONNECTED_MESSAGE,
    };
  }

  try {
    await writeChunkedEscPos(activeCharacteristic, payload);
    return {
      ok: true,
      printerName,
      message: `Printed via Bluetooth (${printerName})`,
    };
  } catch {
    activeCharacteristic = null;
    notifyPrinterChange();
    return {
      ok: false,
      disconnectedMidPrint: true,
      message: BLUETOOTH_DISCONNECTED_MESSAGE,
    };
  }
}

export function triggerSystemPrintWithFallback(): {
  printed: boolean;
  webViewNotice: boolean;
} {
  return safePrintWithFallback();
}
