import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { UPI_APPS } from '../lib/categories';
import { compressPaymentProofImage } from '../lib/imageCompress';
import type { UpiProofDraft } from '../types';

interface UpiProofCaptureProps {
  value: UpiProofDraft | null;
  onChange: (next: UpiProofDraft | null) => void;
  compact?: boolean;
  required?: boolean;
}

export function UpiProofCapture({
  value,
  onChange,
  compact = false,
  required = false,
}: UpiProofCaptureProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missingRequired = required && !value?.imageDataUrl;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    try {
      const compressedDataUrl = await compressPaymentProofImage(file);
      onChange({
        imageDataUrl: compressedDataUrl,
        upiApp: value?.upiApp || 'PhonePe',
        utrRef: value?.utrRef || '',
        note: value?.note || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach payment photo.');
    } finally {
      setProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  return (
    <div
      className={`rounded-xl border transition-colors ${
        missingRequired
          ? 'border-[#E5B87B] bg-[#FFFBEB]'
          : 'border-[#DCE2E0] bg-white'
      } ${compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#0F1D19] flex items-center gap-1.5">
            <span>UPI payment photo proof</span>
            {required && (
              <span className={missingRequired ? 'text-[#B45309] font-bold' : 'text-[#15803D]'}>
                {missingRequired ? '(Required)' : '(Attached)'}
              </span>
            )}
          </p>
          <p className={`text-[11px] ${missingRequired ? 'text-[#92400E]' : 'text-[#52625D]'}`}>
            {missingRequired
              ? 'Take or upload a photo of the PhonePe, GPay, or Paytm receipt to generate the bill.'
              : 'Take a photo of the PhonePe, GPay, or Paytm receipt to save in customer history.'}
          </p>
        </div>
        {value?.imageDataUrl && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Remove payment photo"
            className="p-1.5 text-[#52625D] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Hidden inputs for direct camera capture & file gallery upload */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {value?.imageDataUrl ? (
        <div className="flex items-start gap-3">
          <img
            src={value.imageDataUrl}
            alt="Captured UPI payment confirmation"
            className="w-16 h-16 rounded-lg object-cover border border-[#DCE2E0] shrink-0"
          />
          <div className="flex-1 min-w-0 space-y-2">
            <select
              value={value.upiApp}
              onChange={(e) => onChange({ ...value, upiApp: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-[#F6F8F7] border border-[#CFD8D5] rounded-lg text-[#0F1D19]"
            >
              {UPI_APPS.map((app) => (
                <option key={app} value={app}>
                  {app}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={value.utrRef}
              onChange={(e) => onChange({ ...value, utrRef: e.target.value })}
              maxLength={64}
              placeholder="UTR / Transaction ID (optional)"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#F6F8F7] border border-[#CFD8D5] rounded-lg text-[#0F1D19]"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0E5A46] bg-[#0E5A46]/10 hover:bg-[#0E5A46]/15 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            {processing ? 'Processing...' : 'Take Photo'}
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F1D19] bg-[#F3F6F5] hover:bg-[#E7ECEA] disabled:opacity-60 border border-[#DCE2E0] rounded-lg cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            Upload Photo
          </button>
        </div>
      )}

      {error && <p className="text-[11px] text-[#B91C1C]">{error}</p>}
    </div>
  );
}
