import { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { buildWhatsAppBillUrl } from '../lib/billing';
import {
  deliveryChannelLabel,
  formatDateTime,
  formatMoney,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../lib/format';
import type { Bill, PaymentRecord, ShopProfile } from '../types';

interface BillsViewProps {
  shop: ShopProfile;
  bills: Bill[];
  payments: PaymentRecord[];
  initialSearch?: string;
  onOpenBill: (bill: Bill) => void;
}

export function BillsView({ shop, bills, payments, initialSearch = '', onOpenBill }: BillsViewProps) {
  const [subTab, setSubTab] = useState<'bills' | 'payments'>('bills');
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'partial' | 'pending'>('all');

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter !== 'all' && b.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [bills, search, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (!q) return true;
      return (
        p.invoiceNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.note.toLowerCase().includes(q)
      );
    });
  }, [payments, search]);

  const totalCollected = useMemo(
    () => payments.reduce((sum, p) => sum + p.amount, 0),
    [payments],
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('bills')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'bills'
                  ? 'bg-white text-[#111820] shadow-xs'
                  : 'text-[#52606D] hover:text-[#111820]'
              }`}
            >
              Invoices ({bills.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('payments')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'payments'
                  ? 'bg-white text-[#111820] shadow-xs'
                  : 'text-[#52606D] hover:text-[#111820]'
              }`}
            >
              Payments ({payments.length})
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7785] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice, customer, phone..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E6EA] rounded-lg w-64 text-[#111820] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
        </div>

        {subTab === 'bills' ? (
          <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg self-start lg:self-auto">
            {(
              [
                ['all', 'All'],
                ['paid', 'Paid'],
                ['partial', 'Partial'],
                ['pending', 'Pending'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-[#111820] shadow-xs'
                    : 'text-[#52606D] hover:text-[#111820]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#52606D] whitespace-nowrap">
            Total collected:{' '}
            <span className="font-mono font-semibold text-[#15803D]">
              {formatMoney(totalCollected, shop.currency)}
            </span>
          </p>
        )}
      </div>

      {/* Invoices Table */}
      {subTab === 'bills' ? (
        <div className="card-surface rounded-2xl overflow-hidden">
          {filteredBills.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-[#111820]">No bills match your filters</p>
              <p className="text-xs text-[#52606D] mt-1">
                Generated invoices will appear here for payment tracking and direct resend.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E6EA] bg-[#FAFBFC] text-xs font-medium text-[#52606D]">
                    <th className="py-3 px-5">Invoice</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Due</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Delivery</th>
                    <th className="py-3 px-5 text-right">Send</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] text-sm">
                  {filteredBills.map((bill) => {
                    const statusColor =
                      bill.paymentStatus === 'paid'
                        ? 'text-[#15803D]'
                        : bill.paymentStatus === 'partial'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]';
                    return (
                      <tr
                        key={bill.id}
                        onClick={() => onOpenBill(bill)}
                        className="hover:bg-[#F6F7F8] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-5 whitespace-nowrap">
                          <p className="font-mono font-medium text-[#111820]">{bill.invoiceNumber}</p>
                          <p className="text-xs text-[#6B7785]">{formatDateTime(bill.createdAt)}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#111820]">{bill.customerName}</p>
                          <p className="text-xs font-mono text-[#6B7785]">
                            {bill.customerPhone || 'No number'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#111820] whitespace-nowrap">
                          {formatMoney(bill.total, shop.currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#15803D] whitespace-nowrap">
                          {formatMoney(bill.paidAmount, shop.currency)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                            bill.dueAmount > 0 ? 'font-semibold text-[#B91C1C]' : 'text-[#6B7785]'
                          }`}
                        >
                          {formatMoney(bill.dueAmount, shop.currency)}
                        </td>
                        <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                          {paymentStatusLabel(bill.paymentStatus)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52606D] whitespace-nowrap">
                          {bill.deliveryStatus === 'sent'
                            ? `${deliveryChannelLabel(bill.deliveryChannel)} (${bill.sentCount}×)`
                            : 'Not sent'}
                        </td>
                        <td
                          className="py-3 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <a
                            href={buildWhatsAppBillUrl(bill, shop)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => onOpenBill(bill)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0E5A46] hover:bg-[#0E5A46]/10 rounded-md transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Send
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Payments Audit Ledger */
        <div className="card-surface rounded-2xl overflow-hidden">
          {filteredPayments.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-[#111820]">No payments logged yet</p>
              <p className="text-xs text-[#52606D] mt-1">
                Payments recorded at checkout or collected against due balances appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E6EA] bg-[#FAFBFC] text-xs font-medium text-[#52606D]">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Note</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] text-sm">
                  {filteredPayments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 px-5 text-xs text-[#52606D] whitespace-nowrap">
                        {formatDateTime(payment.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#111820] whitespace-nowrap">
                        {payment.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#111820]">
                        {payment.customerName}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52606D] whitespace-nowrap">
                        {paymentMethodLabel(payment.method)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6B7785]">{payment.note}</td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-[#15803D] whitespace-nowrap">
                        +{formatMoney(payment.amount, shop.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
