import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ScannerMode, Product } from '../../types';
import { BarcodeSvg } from '../../utils/barcodeGenerator';
import {
  ScanBarcode,
  Camera,
  VideoOff,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  RefreshCw,
  X,
  Volume2,
  Keyboard,
  Info,
} from 'lucide-react';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: ScannerMode;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  defaultMode = 'STOCK_IN',
}) => {
  const { products, handleBarcodeScan, activeStocktake } = useRetail();

  const [mode, setMode] = useState<ScannerMode>(defaultMode);
  const [stepQuantity, setStepQuantity] = useState<number>(1);
  const [manualCode, setManualCode] = useState<string>('');

  // Camera state
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  // Scan feedback
  const [scanResult, setScanResult] = useState<{
    success: boolean;
    product?: Product;
    message: string;
    timestamp: string;
  } | null>(null);

  // Hardware wedge scanner buffer
  const barcodeBufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);

  // Initialize mode when default changes
  useEffect(() => {
    if (defaultMode) setMode(defaultMode);
  }, [defaultMode, isOpen]);

  // Execute scan action
  const executeScan = useCallback(
    (code: string) => {
      if (!code.trim()) return;

      const result = handleBarcodeScan(code.trim(), mode, stepQuantity);
      setScanResult({
        ...result,
        timestamp: new Date().toLocaleTimeString(),
      });
      setManualCode('');
    },
    [handleBarcodeScan, mode, stepQuantity]
  );

  // Hardware Wedge Scanner keystroke detection (for USB/Bluetooth handheld laser scanners)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing inside standard text input
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }

      const currentTime = Date.now();
      const char = e.key;

      // Laser scanners type rapidly (< 60ms between chars)
      if (currentTime - lastKeyTimeRef.current > 150) {
        barcodeBufferRef.current = '';
      }
      lastKeyTimeRef.current = currentTime;

      if (char === 'Enter') {
        if (barcodeBufferRef.current.length >= 3) {
          executeScan(barcodeBufferRef.current);
          barcodeBufferRef.current = '';
        }
      } else if (char.length === 1) {
        barcodeBufferRef.current += char;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, executeScan]);

  // Camera lifecycle
  const startCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);

      // Start barcode detection loop
      startDetectionLoop();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to access camera.';
      setCameraError(msg);
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const startDetectionLoop = () => {
    // Check if browser has native BarcodeDetector
    const BarcodeDetectorClass = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;

    if (BarcodeDetectorClass) {
      try {
        const detector = new BarcodeDetectorClass({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });

        scanIntervalRef.current = window.setInterval(async () => {
          if (videoRef.current && videoRef.current.readyState === 4) {
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes.length > 0) {
                const detectedVal = barcodes[0].rawValue;
                executeScan(detectedVal);
              }
            } catch {
              // detection frame error
            }
          }
        }, 500);
      } catch {
        // Fallback
      }
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-neutral-200 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="bg-neutral-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-emerald-600 rounded-lg text-white">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Barcode Scanner Station</h3>
              <p className="text-xs text-neutral-400">
                Live camera scanning, USB/Bluetooth wedge scanner support & instant stock updates
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-neutral-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Action Mode Selector */}
          <div>
            <label className="block text-xs font-bold uppercase text-neutral-700 mb-1.5">
              Select Scanner Operation Mode
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setMode('STOCK_IN')}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${
                  mode === 'STOCK_IN'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                    : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                }`}
              >
                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                <span className="text-xs">Quick Stock In</span>
                <span className="text-[10px] text-neutral-500 font-normal">+{stepQuantity} units</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('STOCK_OUT')}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${
                  mode === 'STOCK_OUT'
                    ? 'border-amber-600 bg-amber-50 text-amber-900 font-bold ring-2 ring-amber-500/20'
                    : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                }`}
              >
                <ArrowDownRight className="w-4 h-4 text-amber-600" />
                <span className="text-xs">Quick Stock Out</span>
                <span className="text-[10px] text-neutral-500 font-normal">-{stepQuantity} units</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('POS_ADD')}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${
                  mode === 'POS_ADD'
                    ? 'border-sky-600 bg-sky-50 text-sky-900 font-bold ring-2 ring-sky-500/20'
                    : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                }`}
              >
                <ScanBarcode className="w-4 h-4 text-sky-600" />
                <span className="text-xs">Add to POS Cart</span>
                <span className="text-[10px] text-neutral-500 font-normal">Register sale</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('STOCK_AUDIT')}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${
                  mode === 'STOCK_AUDIT'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 font-bold ring-2 ring-indigo-500/20'
                    : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                }`}
              >
                <RefreshCw className="w-4 h-4 text-indigo-600" />
                <span className="text-xs">Stocktake Count</span>
                <span className="text-[10px] text-neutral-500 font-normal">Count verification</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('LOOKUP')}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${
                  mode === 'LOOKUP'
                    ? 'border-neutral-800 bg-neutral-100 text-neutral-900 font-bold ring-2 ring-neutral-500/20'
                    : 'border-neutral-200 hover:border-neutral-300 text-neutral-700'
                }`}
              >
                <Search className="w-4 h-4 text-neutral-700" />
                <span className="text-xs">Price &amp; Stock</span>
                <span className="text-[10px] text-neutral-500 font-normal">Lookup details</span>
              </button>
            </div>
          </div>

          {/* Notice when Stocktake Mode is inactive */}
          {mode === 'STOCK_AUDIT' && !activeStocktake && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                <strong>Stocktake Mode is Inactive.</strong> Activation is requested first in Stocktake Mode to record and reconcile physical audit counts.
              </span>
            </div>
          )}

          {/* Step Quantity for In/Out */}
          {(mode === 'STOCK_IN' || mode === 'STOCK_OUT') && (
            <div className="flex items-center justify-between bg-neutral-50 p-3 rounded-xl border border-neutral-200 text-xs">
              <span className="font-semibold text-neutral-700">Quantity per barcode scan:</span>
              <div className="flex items-center space-x-1.5">
                {[1, 5, 10, 20].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setStepQuantity(qty)}
                    className={`px-2.5 py-1 rounded-lg font-mono font-bold cursor-pointer ${
                      stepQuantity === qty
                        ? 'bg-neutral-900 text-white shadow-2xs'
                        : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {qty}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Camera Scanner View */}
          <div className="border border-neutral-200 rounded-xl overflow-hidden bg-neutral-900 text-white relative min-h-[220px] flex flex-col items-center justify-center">
            {isCameraActive ? (
              <div className="relative w-full h-64 bg-black flex items-center justify-center overflow-hidden">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Laser scan line animation overlay */}
                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                  <div className="w-3/4 h-32 border-2 border-emerald-400/80 rounded-lg relative shadow-[0_0_15px_rgba(52,211,153,0.5)]">
                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]"></div>
                    <span className="absolute -bottom-6 left-0 right-0 text-center text-[10px] text-emerald-300 font-mono tracking-wider uppercase">
                      Align Barcode Inside Frame
                    </span>
                  </div>
                </div>

                <button
                  onClick={stopCamera}
                  className="absolute top-3 right-3 bg-neutral-900/80 hover:bg-neutral-900 text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1 cursor-pointer z-10"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>Stop Camera</span>
                </button>
              </div>
            ) : (
              <div className="p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-neutral-800 text-emerald-400 flex items-center justify-center mx-auto">
                  <Camera className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-white">Live Camera Barcode Scanner</h4>
                  <p className="text-xs text-neutral-400 mt-1 max-w-sm mx-auto">
                    Point your camera at any UPC, EAN, or Code-128 barcode for instant scanning.
                  </p>
                </div>
                {cameraError && (
                  <div className="text-xs text-rose-400 bg-rose-950/60 p-2 rounded-lg border border-rose-800 max-w-sm mx-auto">
                    {cameraError}
                  </div>
                )}
                <button
                  onClick={startCamera}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 shadow-md transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Start Camera Scanner</span>
                </button>
              </div>
            )}
          </div>

          {/* Manual Barcode Input & USB Laser Scanner Wedge */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase text-neutral-700 flex items-center space-x-1">
                <Keyboard className="w-3.5 h-3.5 text-neutral-500" />
                <span>Manual Entry or USB Barcode Gun</span>
              </label>
              <span className="text-[10px] text-neutral-400">
                Press Enter to scan &bull; Audio Beep Enabled
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeScan(manualCode);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder="Scan or type barcode (e.g. 793573194012 or BEV-COF-001)..."
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                className="flex-1 px-3 py-2 border border-neutral-300 rounded-lg text-sm font-mono text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer shadow-xs"
              >
                Scan Code
              </button>
            </form>
          </div>

          {/* Scan Feedback Banner */}
          {scanResult && (
            <div
              className={`p-4 rounded-xl border transition-all ${
                scanResult.success
                  ? 'bg-emerald-50/80 border-emerald-300 text-neutral-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <div className="flex items-start space-x-3">
                {scanResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">
                      {scanResult.success ? 'Scan Successful' : 'Scan Error'}
                    </span>
                    <span className="text-[10px] text-neutral-500">{scanResult.timestamp}</span>
                  </div>
                  <p className="text-xs mt-1 font-medium">{scanResult.message}</p>

                  {scanResult.product && (
                    <div className="mt-2.5 p-2 bg-white rounded-lg border border-emerald-200/80 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-neutral-900">
                          {scanResult.product.name}
                        </span>
                        <div className="text-[11px] text-neutral-500 font-mono">
                          SKU: {scanResult.product.sku} &bull; Price: ${scanResult.product.sellingPrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-neutral-400 block uppercase">
                          New Stock Level
                        </span>
                        <span className="text-sm font-bold font-mono text-emerald-700">
                          {scanResult.product.stock} {scanResult.product.unit}s
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Quick Barcode Test Simulation Presets */}
          <div className="space-y-2 pt-2 border-t border-neutral-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-neutral-600 flex items-center space-x-1">
                <Info className="w-3.5 h-3.5 text-neutral-400" />
                <span>Test Catalog Barcodes (Instant 1-Click Simulation)</span>
              </span>
              <span className="text-[11px] text-neutral-400">Click any barcode to test</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              {products.slice(0, 6).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => executeScan(prod.barcode)}
                  className="p-2 text-left bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer group"
                >
                  <div className="truncate pr-2">
                    <div className="font-semibold text-neutral-900 group-hover:text-emerald-700 truncate">
                      {prod.name}
                    </div>
                    <div className="text-[10px] font-mono text-neutral-500">
                      {prod.barcode} &bull; Stock: {prod.stock} (Min: {prod.minThreshold})
                    </div>
                  </div>
                  <span className="text-[10px] bg-white border border-neutral-300 px-2 py-0.5 rounded font-mono font-semibold text-neutral-700 shrink-0">
                    Scan
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-50 border-t border-neutral-200 flex justify-end">
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Done Scanning
          </button>
        </div>
      </div>
    </div>
  );
};
