import React, { useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Share2,
} from 'lucide-react';
import {
  buildDocumentEscPos,
  loadPrinterSettings,
  ThermalDocumentData,
  ThermalDocumentLine,
} from '../../utils/bluetoothPrinter';
import {
  ExportFormat,
  ExportResult,
  isAndroidWebView,
  safePrintWithFallback,
  shareExportResult,
} from '../../utils/exportDelivery';
import { PrintActionButton } from '../common/PrintActionControl';

export interface ReportExportBarProps {
  onExportPdf: () => ExportResult | Promise<ExportResult>;
  onExportExcel: () => ExportResult | Promise<ExportResult>;
  onExportCsv?: () => ExportResult | Promise<ExportResult>;
  onPrint?: () => void;
  getThermalPrintData?: () => ThermalDocumentData;
  compact?: boolean;
}

export const ReportExportBar: React.FC<ReportExportBarProps> = ({
  onExportPdf,
  onExportExcel,
  onExportCsv,
  onPrint,
  getThermalPrintData,
  compact = false,
}) => {
  const [generatingFormat, setGeneratingFormat] = useState<ExportFormat | null>(null);
  const [lastResult, setLastResult] = useState<ExportResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const runExport = async (
    format: ExportFormat,
    fn: () => ExportResult | Promise<ExportResult>
  ) => {
    const webView = isAndroidWebView();
    setGeneratingFormat(format);
    setIsError(false);
    setStatusMessage(null);

    // On desktop browsers, yield one frame so "Generating..." paints cleanly.
    // Inside Android WebView, do NOT await setTimeout before navigator.share so user activation is preserved!
    if (!webView) {
      await new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => setTimeout(resolve, 40));
        } else {
          setTimeout(resolve, 40);
        }
      });
    }

    try {
      const result = await fn();
      setLastResult(result);

      if (webView || result.downloadBlocked) {
        const outcome = await shareExportResult(result);
        if (outcome.status === 'shared') {
          setStatusMessage(`Report saved & shared (${result.filename})`);
        } else if (outcome.status === 'cancelled') {
          setStatusMessage(`Report saved (${result.filename}) — Tap Share to send or save.`);
        } else {
          setIsError(outcome.status === 'unavailable');
          setStatusMessage(outcome.message || `Report saved (${result.filename})`);
        }
      } else {
        setStatusMessage(`Report saved (${result.filename})`);
      }
    } catch {
      if (format === 'PDF') {
        // Fallback to window.print() if jsPDF fails
        const printOutcome = safePrintWithFallback();
        setIsError(!printOutcome.printed);
        setStatusMessage(
          printOutcome.printed
            ? 'Opened Print / Save as PDF dialog.'
            : 'Could not generate PDF. Try Excel, CSV, or Share.'
        );
      } else {
        setIsError(true);
        setStatusMessage('Export failed. Please try again.');
      }
    } finally {
      setGeneratingFormat(null);
    }
  };

  const handleShareClick = async () => {
    if (lastResult) {
      const outcome = await shareExportResult(lastResult);
      if (outcome.status !== 'cancelled') {
        setIsError(outcome.status === 'unavailable');
        setStatusMessage(outcome.message);
      }
      return;
    }

    // No file exported yet — generate PDF cleanly and share immediately
    setGeneratingFormat('PDF');
    setIsError(false);
    try {
      const result = await onExportPdf();
      setLastResult(result);
      const outcome = await shareExportResult(result);
      if (outcome.status !== 'cancelled') {
        setIsError(outcome.status === 'unavailable');
        setStatusMessage(outcome.message);
      } else {
        setStatusMessage(`Report saved (${result.filename})`);
      }
    } catch {
      setIsError(true);
      setStatusMessage('Could not prepare report for sharing.');
    } finally {
      setGeneratingFormat(null);
    }
  };

  const getEscPosPayload = () => {
    const paperWidth = loadPrinterSettings().paperWidth;
    if (getThermalPrintData) {
      return buildDocumentEscPos(getThermalPrintData(), paperWidth);
    }
    const heading =
      typeof document !== 'undefined'
        ? document.querySelector('h1, h2')?.textContent?.trim() || 'Report'
        : 'Report';
    const lines: ThermalDocumentLine[] = lastResult?.summaryText
      ? lastResult.summaryText
          .split('\n')
          .filter((l) => l.trim().length > 0)
          .slice(0, 45)
          .map((l) => ({ left: l }))
      : [
          { left: 'Report', right: heading },
          { left: 'Date', right: new Date().toLocaleDateString() },
          { left: 'Time', right: new Date().toLocaleTimeString() },
        ];
    return buildDocumentEscPos(
      {
        title: heading,
        lines,
      },
      paperWidth
    );
  };

  const btnHeight = compact ? 'min-h-[34px] px-2.5 text-[11px]' : 'min-h-[36px] px-3 text-[12px]';
  const isBusy = generatingFormat !== null;

  return (
    <div className="print:hidden space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => runExport('PDF', onExportPdf)}
          className={`${btnHeight} bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors`}
        >
          {generatingFormat === 'PDF' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <FileDown className="w-3.5 h-3.5" />
          )}
          <span>{generatingFormat === 'PDF' ? 'Generating...' : 'PDF'}</span>
        </button>

        <button
          type="button"
          onClick={() => runExport('XLSX', onExportExcel)}
          className={`${btnHeight} bg-neutral-800 hover:bg-neutral-700 border border-emerald-700/60 text-emerald-300 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors`}
        >
          {generatingFormat === 'XLSX' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <FileSpreadsheet className="w-3.5 h-3.5" />
          )}
          <span>{generatingFormat === 'XLSX' ? 'Generating...' : 'Excel (.xlsx)'}</span>
        </button>

        {onExportCsv && (
          <button
            type="button"
            onClick={() => runExport('CSV', onExportCsv)}
            className={`${btnHeight} bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-sky-300 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors`}
          >
            {generatingFormat === 'CSV' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            <span>{generatingFormat === 'CSV' ? 'Generating...' : 'CSV'}</span>
          </button>
        )}

        <PrintActionButton
          compact={compact}
          getEscPosPayload={getEscPosPayload}
          onSystemPrint={
            onPrint
              ? () => {
                  onPrint();
                }
              : undefined
          }
          onSavePdf={() => runExport('PDF', onExportPdf)}
          onStatus={(info) => {
            setIsError(!info.ok);
            setStatusMessage(info.message);
          }}
        />

        <button
          type="button"
          onClick={handleShareClick}
          className={`${btnHeight} ${
            lastResult?.downloadBlocked
              ? 'bg-amber-600 hover:bg-amber-500 text-white border border-amber-400'
              : 'bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-100'
          } rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors`}
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </button>
      </div>

      {isBusy && (
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-[12px] text-neutral-300 flex items-center gap-2">
          <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
          <span>Generating {generatingFormat === 'XLSX' ? 'Excel (.xlsx)' : generatingFormat} report...</span>
        </div>
      )}

      {!isBusy && statusMessage && (
        <div
          className={`rounded-xl px-3 py-2 text-[12px] flex flex-wrap items-center justify-between gap-2 border ${
            isError
              ? 'bg-rose-950/60 border-rose-700 text-rose-200'
              : 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${isError ? 'text-rose-400' : 'text-emerald-400'}`}
            />
            <span className="break-words">{statusMessage}</span>
          </div>
          {lastResult && (
            <button
              type="button"
              onClick={handleShareClick}
              className="min-h-[30px] px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share File</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
