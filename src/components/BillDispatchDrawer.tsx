import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  MessageCircle,
  MessageSquare,
  Printer,
  Share2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { renderBillToPngBlob, triggerBlobDownload } from '../lib/billImage';
import {
  buildFullBillText,
  buildSmsBillUrl,
  buildWhatsAppBillUrl,
  downloadBillAsText,
} from '../lib/billing';
import {
  deliveryChannelLabel,
  formatDateTime,
  formatMoney,
  isValidPhoneInput,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../lib/format';
import { ModalCloseButton } from './ModalCloseButton';
import { UpiProofCapture } from './UpiProofCapture';
import type {
  Bill,
  DeliveryChannel,
  PaymentProof,
  SettledPaymentMethod,
  ShopProfile,
  UpiProofDraft,
} from '../types';

interface BillDispatchDrawerProps {
  bill: Bill | null;
  shop: ShopProfile;
  paymentProofs: PaymentProof[];
  defaultShowPayment?: boolean;
  onClose: () => void;
  onMarkSent: (bill: Bill, channel: Exclude<DeliveryChannel, 'none'>, phone: string) => Promise<void>;
  onCollectPayment: (
    bill: Bill,
    amount: number,
    method: SettledPaymentMethod,
    note: string,
    upiProof?: UpiProofDraft | null,
  ) => Promise<void>;
  onSaveStandaloneProof: (bill: Bill, amount: number, proof: UpiProofDraft) => Promise<void>;
  onDeleteProof: (proofId: string) => Promise<void>;
}

export function BillDispatchDrawer({
  bill,
  shop,
  paymentProofs,
  defaultShowPayment = false,
  onClose,
  onMarkSent,
  onCollectPayment,
  onSaveStandaloneProof,
  onDeleteProof,
}: BillDispatchDrawerProps) {
  const [phoneInput, setPhoneInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [sentFeedback, setSentFeedback] = useState<string | null>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<SettledPaymentMethod>('upi');
  const [payNote, setPayNote] = useState('');
  const [payProof, setPayProof] = useState<UpiProofDraft | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const [showAddProofForm, setShowAddProofForm] = useState(false);
  const [extraProof, setExtraProof] = useState<UpiProofDraft | null>(null);
  const [savingProof, setSavingProof] = useState(false);
  const [lightboxProof, setLightboxProof] = useState<PaymentProof | null>(null);

  const [needsReshareBill, setNeedsReshareBill] = useState(false);

  useEffect(() => {
    if (bill) {
      setShowPaymentForm(Boolean(defaultShowPayment && bill.dueAmount > 0));
      setShowAddProofForm(false);
      setExtraProof(null);
      setPayProof(null);
      setPayNote('');
      setPayError(null);
      setSentFeedback(null);
      setCopied(false);
      setCopiedImage(false);
      setNeedsReshareBill(false);
    }
  }, [bill?.id, defaultShowPayment]);

  useEffect(() => {
    if (bill) {
      setPhoneInput(bill.customerPhone || '');
      setPayAmount(bill.dueAmount > 0 ? String(bill.dueAmount) : '');
    }
  }, [bill?.id, bill?.dueAmount, bill?.customerPhone]);

  useEffect(() => {
    if (!bill) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxProof) setLightboxProof(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bill, lightboxProof, onClose]);

  if (!bill) return null;

  const billProofs = paymentProofs.filter((p) => p.billId === bill.id);
  const hasValidPhone = isValidPhoneInput(phoneInput);
  const waHref = buildWhatsAppBillUrl(bill, shop, phoneInput);
  const smsHref = buildSmsBillUrl(bill, shop, phoneInput);

  const handleDispatch = async (channel: Exclude<DeliveryChannel, 'none'>, message: string) => {
    try {
      await onMarkSent(bill, channel, phoneInput.trim());
      setNeedsReshareBill(false);
      setSentFeedback(message);
    } catch {
      setNeedsReshareBill(false);
      setSentFeedback(message);
    }
  };

  const handleShareBillImageOnWhatsApp = async () => {
    setGeneratingImg(true);
    setSentFeedback(null);
    try {
      const blob = await renderBillToPngBlob(bill, shop);
      const file = new File([blob], `${bill.invoiceNumber}.png`, { type: 'image/png' });

      // On mobile / browsers supporting Web Share API with files, share image directly to WhatsApp
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: `Invoice ${bill.invoiceNumber}`,
          text: `Bill from ${shop.name} for ${bill.customerName} — ${formatMoney(bill.total, shop.currency)}`,
          files: [file],
        });
        await handleDispatch(
          'whatsapp',
          `Shared bill image${phoneInput.trim() ? ` for ${phoneInput.trim()}` : ''}.`,
        );
        return;
      }

      // Desktop fallback: download crisp PNG + copy to clipboard if supported
      triggerBlobDownload(blob, `${bill.invoiceNumber}.png`);
      let copiedOk = false;
      try {
        if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          copiedOk = true;
        }
      } catch {
        // clipboard image write optional
      }
      await handleDispatch(
        'whatsapp',
        copiedOk
          ? 'Bill PNG copied & downloaded — paste it directly in WhatsApp!'
          : 'Bill PNG downloaded — attach it in your WhatsApp chat!',
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setSentFeedback('Could not generate bill image.');
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleDownloadPng = async () => {
    setGeneratingImg(true);
    try {
      const blob = await renderBillToPngBlob(bill, shop);
      triggerBlobDownload(blob, `${bill.invoiceNumber}.png`);
      setSentFeedback(`Downloaded ${bill.invoiceNumber}.png.`);
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleCopyImage = async () => {
    setGeneratingImg(true);
    try {
      const blob = await renderBillToPngBlob(bill, shop);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 2400);
        setSentFeedback('Bill image copied — paste directly in WhatsApp!');
      } else {
        triggerBlobDownload(blob, `${bill.invoiceNumber}.png`);
        setSentFeedback('Browser does not support copying images — downloaded PNG instead.');
      }
    } catch {
      setSentFeedback('Could not copy image. Try Download PNG.');
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleCopyText = async () => {
    const plain = buildFullBillText(bill, shop).replace(/\*/g, '');
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      await handleDispatch('copied', 'Full bill text copied.');
    } catch {
      setSentFeedback('Select and copy the bill details manually.');
    }
  };

  const handlePrint = async () => {
    await onMarkSent(bill, 'printed', phoneInput.trim()).catch(() => {});
    window.print();
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(payAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPayError('Enter a valid amount greater than 0.');
      return;
    }
    if (payMethod === 'upi' && !payProof?.imageDataUrl) {
      setPayError('Please take or upload the UPI payment proof photo before confirming.');
      return;
    }
    if (numeric > bill.dueAmount + 0.01) {
      setPayError(`Amount cannot exceed balance due (${formatMoney(bill.dueAmount, shop.currency)}).`);
      return;
    }
    setPayError(null);
    setSubmittingPay(true);
    try {
      await onCollectPayment(
        bill,
        numeric,
        payMethod,
        payNote.trim(),
        payMethod === 'upi' ? payProof : null,
      );
      const isSettledNow = numeric >= bill.dueAmount - 0.01;
      setShowPaymentForm(false);
      setPayNote('');
      setPayProof(null);
      if (isSettledNow) {
        setNeedsReshareBill(true);
        setSentFeedback(
          `Marked PAID (${formatMoney(numeric, shop.currency)}). Please share the updated paid bill with the customer again.`,
        );
      } else {
        setSentFeedback(`Payment of ${formatMoney(numeric, shop.currency)} recorded.`);
      }
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleSaveExtraProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraProof?.imageDataUrl) return;
    setSavingProof(true);
    try {
      await onSaveStandaloneProof(bill, bill.paidAmount > 0 ? bill.paidAmount : bill.total, extraProof);
      setExtraProof(null);
      setShowAddProofForm(false);
      setSentFeedback('UPI payment photo saved to this bill & customer record.');
    } finally {
      setSavingProof(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Full Bill ${bill.invoiceNumber}`}
    >
      <div
        className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full sm:max-w-xl bg-white border-l border-[#DCE2E0] h-[100dvh] flex flex-col shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-4 px-5 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#0F1D19] truncate">
              Full Bill · <span className="font-mono">{bill.invoiceNumber}</span>
            </h2>
            <p className="text-xs text-[#52625D] mt-0.5 truncate">
              {formatDateTime(bill.createdAt)} ·{' '}
              {bill.deliveryStatus === 'sent'
                ? `Sent via ${deliveryChannelLabel(bill.deliveryChannel)} (${bill.sentCount}×)`
                : 'Not sent yet'}
            </p>
          </div>
          <ModalCloseButton onClick={onClose} label="Close bill drawer" />
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Mandatory Reshare Prompt after marking Udhar / Due bill as Paid */}
          {needsReshareBill && (
            <section className="rounded-2xl bg-[#ECFDF5] border-2 border-[#10B981] p-4 sm:p-5 space-y-3">
              <div>
                <p className="text-sm font-bold text-[#065F46]">
                  Payment Marked Paid — Share Updated Bill Again
                </p>
                <p className="text-xs text-[#047857] mt-1">
                  Please resend the updated PAID receipt to{' '}
                  <span className="font-semibold">{bill.customerName}</span> (
                  <span className="font-mono">{phoneInput || bill.customerPhone}</span>) to confirm
                  their Udhar / Pay Later balance is cleared.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={generatingImg}
                  onClick={() => void handleShareBillImageOnWhatsApp()}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold btn-primary disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  Resend Paid Bill Image
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    void handleDispatch(
                      'whatsapp',
                      `Resent updated PAID bill on WhatsApp to ${phoneInput.trim() || bill.customerName}.`,
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold text-[#065F46] bg-white hover:bg-[#D1FAE5] border border-[#10B981] rounded-xl"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  Resend Paid Bill (Text)
                </a>
              </div>
            </section>
          )}

          {/* Direct Send to Customer Phone Section */}
          <section className="bg-[#F3F6F5] border border-[#DCE2E0] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0F1D19]">
                Send bill directly to customer&rsquo;s number
              </h3>
              <span className="text-xs text-[#52625D]">
                Default code {shop.defaultCountryCode}
              </span>
            </div>

            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 98201 44210"
              aria-label="Customer phone number"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#CFD8D5] rounded-xl text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />

            {!hasValidPhone && phoneInput.trim().length > 0 && (
              <p className="text-xs text-[#B45309]">
                Enter a valid phone number (6–24 digits, optional + country code).
              </p>
            )}

            {/* Primary WhatsApp Image Share Button */}
            <button
              type="button"
              disabled={generatingImg}
              onClick={() => void handleShareBillImageOnWhatsApp()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold btn-primary disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              {generatingImg ? 'Preparing bill image...' : 'Send Bill Image on WhatsApp'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  void handleDispatch(
                    'whatsapp',
                    `Opened WhatsApp text bill${phoneInput.trim() ? ` for ${phoneInput.trim()}` : ''}.`,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-[#0E5A46] bg-white hover:bg-[#ECFDF5] border border-[#BFD8CE] rounded-xl transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                WhatsApp (Text)
              </a>
              <a
                href={smsHref}
                onClick={() =>
                  void handleDispatch(
                    'sms',
                    `Opened SMS app${phoneInput.trim() ? ` for ${phoneInput.trim()}` : ''}.`,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-[#0F1D19] bg-white hover:bg-[#E9EEEC] border border-[#CFD8D5] rounded-xl transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                Send SMS
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={generatingImg}
                onClick={() => void handleDownloadPng()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3C38] hover:text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-lg cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Save PNG
              </button>
              <button
                type="button"
                disabled={generatingImg}
                onClick={() => void handleCopyImage()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3C38] hover:text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-lg cursor-pointer"
              >
                {copiedImage ? (
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedImage ? 'Image copied' : 'Copy image'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3C38] hover:text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-lg cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Text copied' : 'Copy text'}
              </button>
              <button
                type="button"
                onClick={() => void handlePrint()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3C38] hover:text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() => downloadBillAsText(bill, shop)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3C38] hover:text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                .txt
              </button>
            </div>

            {sentFeedback && (
              <p className="text-xs font-medium text-[#15803D] pt-1">{sentFeedback}</p>
            )}
          </section>

          {/* UPI Payment Photo Proofs saved for this bill */}
          <section className="border border-[#DCE2E0] bg-[#FAFBFB] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0F1D19]">
                UPI payment proofs ({billProofs.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddProofForm((v) => !v)}
                className="text-xs font-semibold text-[#0E5A46] hover:underline cursor-pointer"
              >
                {showAddProofForm ? 'Cancel' : '+ Upload photo'}
              </button>
            </div>

            {showAddProofForm && (
              <form onSubmit={(e) => void handleSaveExtraProof(e)} className="space-y-2.5">
                <UpiProofCapture value={extraProof} onChange={setExtraProof} compact />
                <button
                  type="submit"
                  disabled={!extraProof?.imageDataUrl || savingProof}
                  className="w-full py-2 text-xs font-semibold btn-primary disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  {savingProof ? 'Saving proof...' : 'Save Payment Photo to Record'}
                </button>
              </form>
            )}

            {billProofs.length === 0 ? (
              <p className="text-xs text-[#6B7A75]">
                No PhonePe / GPay / UPI receipt photo uploaded for this bill yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {billProofs.map((proof) => (
                  <div
                    key={proof.id}
                    className="bg-white border border-[#DCE2E0] rounded-xl overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxProof(proof)}
                      className="h-28 bg-[#F3F5F4] overflow-hidden cursor-pointer"
                    >
                      <img
                        src={proof.imageDataUrl}
                        alt={`UPI payment proof for ${proof.invoiceNumber}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="p-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F1D19] truncate">{proof.upiApp}</p>
                        <p className="text-[11px] font-mono text-[#52625D] truncate">
                          {formatMoney(proof.amount, shop.currency)}
                        </p>
                        {proof.utrRef && (
                          <p className="text-[10px] font-mono text-[#6B7A75] truncate">
                            Ref {proof.utrRef}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteProof(proof.id)}
                        aria-label="Delete proof photo"
                        className="p-1 text-[#8E9B96] hover:text-[#B91C1C] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Collect Follow-Up Payment if Due */}
          {bill.dueAmount > 0 && (
            <section className="border border-[#F5D0A9] bg-[#FFFBEB] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#92400E]">Balance due on this bill</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#78350F]">
                    {formatMoney(bill.dueAmount, shop.currency)}
                  </p>
                </div>
                {!showPaymentForm && (
                  <button
                    type="button"
                    onClick={() => setShowPaymentForm(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Collect Payment
                  </button>
                )}
              </div>

              {showPaymentForm && (
                <form
                  onSubmit={(e) => void handleSubmitPayment(e)}
                  className="space-y-3 pt-3 border-t border-[#F5D0A9]"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#78350F] mb-1">
                        Amount received
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={bill.dueAmount}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E5C28E] rounded-xl text-[#0F1D19]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#78350F] mb-1">Method</label>
                      <select
                        value={payMethod}
                        onChange={(e) => {
                          const next = e.target.value as SettledPaymentMethod;
                          setPayMethod(next);
                          if (next !== 'upi') setPayProof(null);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5C28E] rounded-xl text-[#0F1D19]"
                      >
                        <option value="upi">UPI / QR</option>
                        <option value="cash">Cash</option>
                        <option value="card">Card (Debit / Credit)</option>
                        <option value="bank_transfer">Bank Transfer</option>
                      </select>
                    </div>
                  </div>
                  {payMethod === 'upi' && (
                    <UpiProofCapture
                      value={payProof}
                      onChange={(next) => {
                        setPayProof(next);
                        if (next?.imageDataUrl) setPayError(null);
                      }}
                      compact
                      required
                    />
                  )}
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    maxLength={180}
                    placeholder="Optional reference or note"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5C28E] rounded-xl text-[#0F1D19]"
                  />
                  {payError && <p className="text-xs text-[#B91C1C]">{payError}</p>}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPaymentForm(false)}
                      className="px-3 py-1.5 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7] rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingPay || (payMethod === 'upi' && !payProof?.imageDataUrl)}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                    >
                      {submittingPay
                        ? 'Saving...'
                        : payMethod === 'upi' && !payProof?.imageDataUrl
                          ? 'Upload Proof First'
                          : 'Confirm payment'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Formatted Full Bill Paper Preview */}
          <div className="border border-[#E1E6E4] rounded-2xl p-5 sm:p-6 bg-white">
            <InvoicePaper bill={bill} shop={shop} />
          </div>
        </div>

        <div className="sm:hidden px-5 py-3 bg-[#F6F8F7] border-t border-[#E6ECEA] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 text-sm font-semibold text-[#0F1D19] bg-white border border-[#CFD8D5] rounded-xl cursor-pointer"
          >
            Close bill
          </button>
        </div>
      </aside>

      {/* Lightbox for Viewing Full UPI Receipt Photo */}
      {lightboxProof && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="UPI payment proof preview"
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/80 backdrop-blur-sm"
            onClick={() => setLightboxProof(null)}
          />
          <div className="relative z-10 max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#DCE2E0] max-h-[92dvh] flex flex-col">
            <div className="sticky top-0 flex items-center justify-between gap-3 px-5 py-3.5 bg-white border-b border-[#E6ECEA]">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F1D19] truncate">
                  {lightboxProof.upiApp} · {formatMoney(lightboxProof.amount, shop.currency)}
                </p>
                <p className="text-xs font-mono text-[#52625D] truncate">
                  {lightboxProof.invoiceNumber}
                  {lightboxProof.utrRef ? ` · Ref ${lightboxProof.utrRef}` : ''}
                </p>
              </div>
              <ModalCloseButton onClick={() => setLightboxProof(null)} label="Close photo" />
            </div>
            <div className="p-4 overflow-y-auto flex items-center justify-center bg-[#F3F5F4]">
              <img
                src={lightboxProof.imageDataUrl}
                alt="Full UPI payment confirmation"
                className="max-h-[70dvh] w-auto rounded-xl border border-[#DCE2E0]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function InvoicePaper({ bill, shop }: { bill: Bill; shop: ShopProfile }) {
  const statusColor =
    bill.paymentStatus === 'paid'
      ? 'text-[#15803D]'
      : bill.paymentStatus === 'partial'
        ? 'text-[#B45309]'
        : 'text-[#B91C1C]';

  return (
    <div className="text-[#0F1D19] space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-[#E6ECEA] pb-4">
        <div className="min-w-0">
          <h3 className="text-xl font-bold tracking-tight text-[#0F1D19]">{shop.name}</h3>
          {shop.tagline && <p className="text-xs text-[#52625D] mt-0.5">{shop.tagline}</p>}
          {shop.address && <p className="text-xs text-[#52625D] mt-1">{shop.address}</p>}
          <p className="text-xs text-[#52625D] mt-0.5">
            {[shop.phone && `Tel: ${shop.phone}`, shop.email, shop.taxId && `Tax ID: ${shop.taxId}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs font-medium text-[#52625D]">Tax Invoice</p>
          <p className="text-base font-bold font-mono tabular-nums text-[#0F1D19] mt-0.5">
            {bill.invoiceNumber}
          </p>
          <p className={`text-xs font-semibold mt-1 ${statusColor}`}>
            {paymentStatusLabel(bill.paymentStatus)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 text-xs">
        <div>
          <p className="text-[#52625D] mb-0.5">Billed to</p>
          <p className="text-sm font-semibold text-[#0F1D19]">{bill.customerName}</p>
          {bill.customerPhone && (
            <p className="font-mono text-[#52625D] mt-0.5">{bill.customerPhone}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-[#52625D] mb-0.5">Issued</p>
          <p className="font-medium text-[#0F1D19]">{formatDateTime(bill.createdAt)}</p>
          <p className="text-[#52625D] mt-0.5">Method: {paymentMethodLabel(bill.paymentMethod)}</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-y border-[#E6ECEA] text-xs font-medium text-[#52625D]">
              <th className="py-2 pr-3">Item</th>
              <th className="py-2 px-2 text-right">Qty</th>
              <th className="py-2 px-2 text-right">Rate</th>
              <th className="py-2 pl-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFF3F1] text-sm">
            {bill.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`}>
                <td className="py-2.5 pr-3">
                  <p className="font-medium text-[#0F1D19]">{item.name}</p>
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-[#33443F] whitespace-nowrap">
                  {item.qty} {item.unit}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-[#33443F] whitespace-nowrap">
                  {formatMoney(item.price, shop.currency)}
                </td>
                <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-medium text-[#0F1D19] whitespace-nowrap">
                  {formatMoney(item.lineTotal, shop.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border-t border-[#E6ECEA] pt-4 space-y-1.5 text-sm">
        <div className="flex justify-between text-[#52625D]">
          <span>Subtotal ({bill.itemCount} items)</span>
          <span className="font-mono tabular-nums">{formatMoney(bill.subtotal, shop.currency)}</span>
        </div>
        {bill.discountAmount > 0 && (
          <div className="flex justify-between text-[#52625D]">
            <span>
              Discount{bill.discountType === 'percent' ? ` (${bill.discountValue}%)` : ''}
            </span>
            <span className="font-mono tabular-nums text-[#15803D]">
              -{formatMoney(bill.discountAmount, shop.currency)}
            </span>
          </div>
        )}
        {(bill.taxAmount > 0 || bill.taxRate > 0) && (
          <div className="flex justify-between text-[#52625D]">
            <span>Tax ({bill.taxRate}%)</span>
            <span className="font-mono tabular-nums">{formatMoney(bill.taxAmount, shop.currency)}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-bold text-[#0F1D19] border-t border-[#E6ECEA] pt-2.5 mt-2">
          <span>Grand Total</span>
          <span className="font-mono tabular-nums">{formatMoney(bill.total, shop.currency)}</span>
        </div>
        <div className="flex justify-between text-xs text-[#52625D] pt-1">
          <span>Amount Paid</span>
          <span className="font-mono tabular-nums text-[#15803D]">
            {formatMoney(bill.paidAmount, shop.currency)}
          </span>
        </div>
        {bill.dueAmount > 0 && (
          <div className="flex justify-between text-sm font-semibold text-[#B91C1C]">
            <span>Balance Due</span>
            <span className="font-mono tabular-nums">{formatMoney(bill.dueAmount, shop.currency)}</span>
          </div>
        )}
      </div>

      {(bill.notes || shop.upiId || shop.receiptFooter) && (
        <div className="border-t border-[#E6ECEA] pt-4 space-y-2 text-xs text-[#52625D]">
          {bill.dueAmount > 0 && shop.upiId && (
            <p className="font-medium text-[#0F1D19]">
              Pay via UPI: <span className="font-mono">{shop.upiId}</span>
            </p>
          )}
          {bill.notes && <p>Note: {bill.notes}</p>}
          {shop.receiptFooter && <p className="text-center pt-2 text-[#6B7A75]">{shop.receiptFooter}</p>}
        </div>
      )}
    </div>
  );
}
