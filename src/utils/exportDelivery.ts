import * as XLSX from 'xlsx';

export type ExportFormat = 'PDF' | 'XLSX' | 'CSV';

export interface ExportResult {
  filename: string;
  mimeType: string;
  blob: Blob;
  file: File | null;
  summaryText: string;
  downloadBlocked: boolean;
  format: ExportFormat;
}

export interface SheetInput {
  name: string;
  rows: (string | number)[][];
}

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    Android?: unknown;
  };
  if (win.Capacitor?.isNativePlatform?.()) {
    return true;
  }
  if (win.Capacitor?.getPlatform?.() === 'android') {
    return true;
  }
  const ua = navigator.userAgent || '';
  if (/\bwv\b/i.test(ua)) return true;
  if (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua)) return true;
  if (typeof document !== 'undefined' && !('download' in document.createElement('a'))) {
    return true;
  }
  return false;
}

export function sanitizeFilename(name: string, fallback = 'Report'): string {
  const cleaned = String(name || fallback)
    .replace(/[^a-zA-Z0-9._\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildCsvBlob(rows: (string | number)[][]): Blob {
  const lines = rows.map((row) => row.map(csvCell).join(','));
  const content = lines.join('\r\n');
  return new Blob(['\ufeff', content], {
    type: 'text/csv;charset=utf-8;',
  });
}

export function buildXlsxBlob(
  sheetsOrRows: SheetInput[] | (string | number)[][],
  defaultSheetName = 'Report'
): Blob {
  const wb = XLSX.utils.book_new();
  const sheets: SheetInput[] = Array.isArray(sheetsOrRows[0]) && !isSheetInputArray(sheetsOrRows)
    ? [{ name: defaultSheetName, rows: sheetsOrRows as (string | number)[][] }]
    : (sheetsOrRows as SheetInput[]);

  const usedNames = new Set<string>();

  sheets.forEach((sheet, idx) => {
    const rawName = (sheet.name || `Sheet${idx + 1}`).replace(/[\\/?*[\]:]/g, ' ').trim();
    let safeName = rawName.slice(0, 28) || `Sheet${idx + 1}`;
    let counter = 2;
    while (usedNames.has(safeName)) {
      safeName = `${rawName.slice(0, 24)}_${counter++}`;
    }
    usedNames.add(safeName);

    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);

    // Compute clean column widths from cell lengths
    const colWidths: { wch: number }[] = [];
    sheet.rows.forEach((row) => {
      row.forEach((cell, cIdx) => {
        const len = String(cell ?? '').length;
        const target = Math.min(46, Math.max(10, len + 3));
        if (!colWidths[cIdx] || target > colWidths[cIdx].wch) {
          colWidths[cIdx] = { wch: target };
        }
      });
    });
    if (colWidths.length > 0) {
      ws['!cols'] = colWidths;
    }

    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function isSheetInputArray(val: unknown): val is SheetInput[] {
  if (!Array.isArray(val) || val.length === 0) return false;
  const first = val[0] as Record<string, unknown> | null;
  return Boolean(first && typeof first === 'object' && !Array.isArray(first) && 'rows' in first);
}

function createShareFile(blob: Blob, filename: string, mimeType: string): File | null {
  if (typeof File === 'undefined') return null;
  try {
    return new File([blob], filename, { type: mimeType });
  } catch {
    return null;
  }
}

export function triggerBrowserBlobDownload(blob: Blob, filename: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }, 15000);
    return true;
  } catch {
    return false;
  }
}

export function deliverExportFile({
  blob,
  filename,
  mimeType,
  summaryText,
  format,
}: {
  blob: Blob;
  filename: string;
  mimeType: string;
  summaryText: string;
  format: ExportFormat;
}): ExportResult {
  const file = createShareFile(blob, filename, mimeType);
  const webView = isAndroidWebView();
  const triggered = webView ? false : triggerBrowserBlobDownload(blob, filename);

  return {
    filename,
    mimeType,
    blob,
    file,
    summaryText,
    downloadBlocked: webView || !triggered,
    format,
  };
}

export interface ShareOutcome {
  status: 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'unavailable';
  message: string;
}

export async function shareExportResult(result: ExportResult): Promise<ShareOutcome> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    // 1. Try sharing the actual File (PDF / XLSX / CSV) via Android Share Sheet (WhatsApp, Gmail, Drive, Files)
    if (result.file) {
      try {
        const canShareFile =
          typeof navigator.canShare !== 'function' ||
          navigator.canShare({ files: [result.file] });
        if (canShareFile) {
          await navigator.share({
            files: [result.file],
            title: result.filename,
            text: result.summaryText,
          });
          return {
            status: 'shared',
            message: `Shared ${result.filename}`,
          };
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { status: 'cancelled', message: 'Share cancelled' };
        }
        // Fall through to text share or clipboard
      }
    }

    // 2. Fallback: Share report summary text via WhatsApp / Gmail
    try {
      await navigator.share({
        title: result.filename,
        text: result.summaryText,
      });
      return {
        status: 'shared',
        message: 'Shared report summary',
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'cancelled', message: 'Share cancelled' };
      }
    }
  }

  // 3. Fallback: Try direct file download again on desktop + copy summary to clipboard
  const dl = triggerBrowserBlobDownload(result.blob, result.filename);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(result.summaryText);
      return {
        status: 'copied',
        message: dl
          ? `Saved ${result.filename} & copied summary to clipboard`
          : 'Report summary copied to clipboard for sharing',
      };
    } catch {
      // Ignore clipboard permission errors
    }
  }

  if (dl) {
    return { status: 'downloaded', message: `Report saved: ${result.filename}` };
  }

  return {
    status: 'unavailable',
    message: 'Sharing unavailable on this device. Use Print or copy summary.',
  };
}

export function safePrintWithFallback(): { printed: boolean; webViewNotice: boolean } {
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    return { printed: false, webViewNotice: true };
  }
  const webView = isAndroidWebView();
  try {
    window.print();
    return { printed: true, webViewNotice: webView };
  } catch {
    return { printed: false, webViewNotice: true };
  }
}
