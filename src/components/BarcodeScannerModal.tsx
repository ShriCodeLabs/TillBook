import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, RefreshCw, ScanBarcode } from 'lucide-react';
import { ModalCloseButton } from './ModalCloseButton';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onScan: (code: string) => void;
  onClose: () => void;
  keepOpenOnScan?: boolean;
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    setTimeout(() => void ctx.close(), 200);
  } catch {
    // audio optional
  }
}

export function BarcodeScannerModal({
  open,
  title = 'Scan Barcode',
  subtitle = 'Point your camera at a product barcode or QR code',
  onScan,
  onClose,
  keepOpenOnScan = false,
}: BarcodeScannerModalProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const readerId = `tillbook_qr_${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const mountedRef = useRef(true);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [lastDetected, setLastDetected] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // ignore cleanup errors on unmount
    }
  }, []);

  const handleDetected = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const now = Date.now();
      if (lastScannedRef.current.code === code && now - lastScannedRef.current.at < 1500) {
        return;
      }
      lastScannedRef.current = { code, at: now };
      playScanBeep();
      setLastDetected(code);
      onScan(code);
      if (!keepOpenOnScan) {
        void stopScanner().then(() => {
          onClose();
        });
      }
    },
    [keepOpenOnScan, onClose, onScan, stopScanner],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopScanner();
    };
  }, [stopScanner]);

  useEffect(() => {
    if (!open) {
      setManualCode('');
      setLastDetected(null);
      void stopScanner();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void stopScanner();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let cancelled = false;
    setCameraState('starting');
    setCameraError(null);

    const start = async () => {
      // Wait a tick so the container div is mounted with dimensions
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (cancelled || !mountedRef.current) return;
      const host = document.getElementById(readerId);
      if (!host) return;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError(
          'Live camera scanning is not supported in this browser. Use manual entry below.',
        );
        return;
      }

      const instance = new Html5Qrcode(readerId, { verbose: false });
      scannerRef.current = instance;

      try {
        await instance.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.333334,
          },
          (decodedText) => {
            if (!cancelled && mountedRef.current) {
              handleDetected(decodedText);
            }
          },
          () => {
            // ignore per-frame decode misses
          },
        );
        if (!cancelled && mountedRef.current) {
          setCameraState('active');
        }
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        const msg = err instanceof Error ? err.message : '';
        if (/permission|denied|notallowed/i.test(msg)) {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser settings, or enter the barcode manually below.',
          );
        } else {
          setCameraError(
            'No camera detected or camera is busy. You can type or scan with a handheld reader below.',
          );
        }
        setCameraState('error');
        await stopScanner();
      }
    };

    void start();

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      void stopScanner();
    };
  }, [open, attempt, readerId, handleDetected, onClose, stopScanner]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDetected(manualCode.trim());
    setManualCode('');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-[#0F1D19]/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl border border-[#DCE2E0] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Sticky Header with Prominent Close Button */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0E5A46]/10 text-[#0E5A46] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F1D19] truncate">{title}</h2>
              <p className="text-xs text-[#52625D] truncate">{subtitle}</p>
            </div>
          </div>
          <ModalCloseButton onClick={onClose} label="Close barcode scanner" />
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Camera Viewfinder */}
          <div className="relative aspect-[4/3] w-full rounded-xl bg-[#0F1D19] overflow-hidden border border-[#1E332C]">
            <div id={readerId} className="qr-reader-host absolute inset-0 w-full h-full" />

            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-[78%] h-[52%] rounded-xl overflow-hidden">
                  {/* Corner targeting brackets */}
                  <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#34D399] rounded-tl-lg" />
                  <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#34D399] rounded-tr-lg" />
                  <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#34D399] rounded-bl-lg" />
                  <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#34D399] rounded-br-lg" />
                  <div className="absolute inset-x-3 top-0 bottom-0 overflow-hidden">
                    <div className="h-0.5 w-full bg-[#34D399] animate-scan-line" />
                  </div>
                </div>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/85 gap-2 p-6 text-center bg-[#0F1D19]">
                <Camera className="w-7 h-7 text-[#6EE7B7]" />
                <p className="text-sm font-medium">Starting camera...</p>
                <p className="text-xs text-white/60">Allow camera permission when prompted.</p>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-[#0F1D19] text-white">
                <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center mb-3">
                  <CameraOff className="w-5 h-5 text-[#FCD34D]" />
                </div>
                <p className="text-sm font-medium text-white mb-1">Camera unavailable</p>
                <p className="text-xs text-white/70 max-w-xs leading-relaxed mb-4">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => setAttempt((a) => a + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D19] bg-white hover:bg-[#E8ECEB] rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry camera
                </button>
              </div>
            )}
          </div>

          {lastDetected && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-2 text-xs text-[#065F46]">
              <span>Last scanned:</span>
              <span className="font-mono font-semibold">{lastDetected}</span>
            </div>
          )}

          {/* Manual / USB Handheld Scanner Input */}
          <form onSubmit={handleManualSubmit} className="space-y-2 pt-1">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0F1D19]">
              <Keyboard className="w-3.5 h-3.5 text-[#0E5A46]" />
              Or type / scan with USB barcode reader
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. 890101001"
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono bg-[#F6F8F7] border border-[#D3DCD9] rounded-xl text-[#0F1D19] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="px-4 py-2.5 text-sm font-semibold btn-primary disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use code
              </button>
            </div>
          </form>
        </div>

        {/* Sticky Bottom Close Action for One-Handed Mobile Use */}
        <div className="px-5 py-3 bg-[#F6F8F7] border-t border-[#E6ECEA] sm:hidden shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 text-sm font-semibold text-[#0F1D19] bg-white border border-[#D3DCD9] rounded-xl cursor-pointer"
          >
            Close scanner
          </button>
        </div>
      </div>
    </div>
  );
}
