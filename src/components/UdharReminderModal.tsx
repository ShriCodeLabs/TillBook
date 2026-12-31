import { useEffect } from 'react';
import { BellRing, CheckCircle2, MessageCircle } from 'lucide-react';
import { buildPaymentReminderUrl } from '../lib/billing';
import { formatMoney } from '../lib/format';
import { ModalCloseButton } from './ModalCloseButton';
import type { Bill, ShopProfile } from '../types';

interface UdharReminderModalProps {
  open: boolean;
  bills: Bill[];
  shop: ShopProfile;
  onMarkPaid: (bill: Bill) => void;
  onClose: () => void;
}

function daysAgoLabel(bill: Bill): string {
  const dt =
    bill.createdAt && typeof bill.createdAt.toDate === 'function' ? bill.createdAt.toDate() : null;
  if (!dt) return 'Pending';
  const diffDays = Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

export function UdharReminderModal({
  open,
  bills,
  shop,
  onMarkPaid,
  onClose,
}: UdharReminderModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || bills.length === 0) return null;

  const totalPending = bills.reduce((sum, b) => sum + b.dueAmount, 0);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Udhar and Pay Later payment check"
    >
      <div
        className="absolute inset-0 bg-[#0F1D19]/60 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full sm:max-w-xl bg-white sm:rounded-2xl rounded-t-2xl border border-[#E5C28E] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 px-5 sm:px-6 py-4 bg-[#FFFBEB] border-b border-[#F5D0A9] shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#B45309]/15 text-[#B45309] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#78350F]">
                Udhar / Pay Later Check-In
              </h2>
              <p className="text-xs text-[#92400E] mt-0.5">
                Have these {bills.length}{' '}
                {bills.length === 1 ? 'customer' : 'customers'} paid yet? Total due:{' '}
                <span className="font-mono font-bold tabular-nums">
                  {formatMoney(totalPending, shop.currency)}
                </span>
              </p>
            </div>
          </div>
          <ModalCloseButton onClick={onClose} label="Close Udhar reminder" />
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FAFBFA]">
          {bills.map((bill) => (
            <div
              key={bill.id}
              className="bg-white border border-[#E6ECEA] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F1D19] truncate">{bill.customerName}</p>
                  <p className="text-xs font-mono text-[#52625D] mt-0.5">
                    {bill.customerPhone || 'No number'} · {bill.invoiceNumber}
                  </p>
                  <p className="text-[11px] font-medium text-[#92400E] mt-0.5">
                    {daysAgoLabel(bill)} · {bill.paymentStatus === 'partial' ? 'Partially paid' : 'Unpaid'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-base font-bold font-mono tabular-nums text-[#B45309]">
                    {formatMoney(bill.dueAmount, shop.currency)}
                  </p>
                  <p className="text-[11px] text-[#6B7A75]">
                    of {formatMoney(bill.total, shop.currency)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EFF3F1]">
                <button
                  type="button"
                  onClick={() => onMarkPaid(bill)}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-primary rounded-xl cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Paid — Mark &amp; Reshare
                </button>
                {bill.customerPhone && (
                  <a
                    href={buildPaymentReminderUrl(
                      bill.customerName,
                      bill.customerPhone,
                      bill.dueAmount,
                      shop,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0E5A46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#BFD8CE] rounded-xl whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    Remind on WhatsApp
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="sticky bottom-0 px-5 sm:px-6 py-3.5 bg-white border-t border-[#E6ECEA] flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[#52625D] hidden sm:block">
            When marked paid, you&rsquo;ll be prompted to send the updated bill to the customer.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-[#0F1D19] bg-[#EFF3F1] hover:bg-[#E2E8E6] rounded-xl cursor-pointer"
          >
            Remind me later
          </button>
        </div>
      </div>
    </div>
  );
}
