import React, { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, X, RefreshCw } from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  initialValue?: string;
  allowManual?: boolean;
  onDetected: (code: string) => void;
  onClose: () => void;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 220);
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

function triggerScanFeedback() {
  playScanBeep();
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(120);
    }
  } catch {
    // Ignore vibration errors
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  title = 'Scan Barcode',
  initialValue = '',
  allowManual = true,
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handledRef = useRef(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualValue, setManualValue] = useState(initialValue);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    handledRef.current = false;
    setManualMode(false);
    setManualValue(initialValue);
    setErrorMsg(null);
  }, [isOpen, initialValue]);

  useEffect(() => {
    if (!isOpen || manualMode) {
      setCameraActive(false);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId: number | null = null;
    let zxingControls: { stop: () => void } | null = null;

    const handleCode = (raw: string) => {
      const code = raw.trim();
      if (!code || handledRef.current || cancelled) return;
      handledRef.current = true;
      triggerScanFeedback();
      onDetected(code);
      onClose();
    };

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setErrorMsg('Camera unavailable on this device. Use manual entry below.');
          setManualMode(true);
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        await videoEl.play();
        setCameraActive(true);
        setErrorMsg(null);

        // Fast native BarcodeDetector if supported in Android WebView / Chrome
        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;

        if (BarcodeDetectorCtor) {
          const detector = new BarcodeDetectorCtor({
            formats: [
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'code_128',
              'code_39',
              'code_93',
              'codabar',
              'itf',
              'qr_code',
            ],
          });

          const tick = async () => {
            if (cancelled || handledRef.current || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const hits = await detector.detect(videoRef.current);
                const first = hits.find((h) => h.rawValue && h.rawValue.trim());
                if (first?.rawValue) {
                  handleCode(first.rawValue);
                  return;
                }
              }
            } catch {
              // Ignore single-frame detection errors
            }
            rafId = requestAnimationFrame(() => {
              void tick();
            });
          };
          rafId = requestAnimationFrame(() => {
            void tick();
          });
          return;
        }

        // Offline JS fallback via @zxing/browser
        const reader = new BrowserMultiFormatReader();
        zxingControls = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (result && !cancelled && !handledRef.current) {
            const txt = result.getText();
            if (txt) {
              handleCode(txt);
            }
          }
        });
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error ? err.message : 'Unable to access rear camera.';
          setErrorMsg(
            msg.toLowerCase().includes('permission') ||
              msg.toLowerCase().includes('denied')
              ? 'Camera permission denied. Allow camera access or tap Type Manually.'
              : 'Could not start camera. Check permissions or tap Type Manually.'
          );
          setCameraActive(false);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (zxingControls) {
        try {
          zxingControls.stop();
        } catch {
          // ignore
        }
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isOpen, manualMode, retrySeed, onDetected, onClose]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualValue.trim();
    if (!cleaned) return;
    triggerScanFeedback();
    onDetected(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {!manualMode ? (
            <>
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                {cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-4/5 h-28 border-2 border-emerald-400/90 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] relative">
                      <div className="absolute inset-x-3 top-1/2 h-0.5 bg-red-500/80 animate-pulse" />
                    </div>
                  </div>
                )}
                {!cameraActive && !errorMsg && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-neutral-400 gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
                    <span>Starting camera...</span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setRetrySeed((s) => s + 1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              <p className="text-xs text-neutral-400 text-center">
                Point rear camera at barcode — auto-fills & closes on scan.
              </p>

              {allowManual && (
                <button
                  type="button"
                  onClick={() => setManualMode(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-xs flex items-center justify-center gap-2 border border-neutral-700"
                >
                  <Keyboard className="w-4 h-4" />
                  Type Manually
                </button>
              )}
            </>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                  Enter Barcode Number
                </label>
                <input
                  type="text"
                  autoFocus
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                  placeholder="Scan or type barcode..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-neutral-700 text-white text-sm font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(false);
                    setErrorMsg(null);
                    setRetrySeed((s) => s + 1);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  Use Camera
                </button>
                <button
                  type="submit"
                  disabled={!manualValue.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white text-xs font-black"
                >
                  Use Barcode
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
