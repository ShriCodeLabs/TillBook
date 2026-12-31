import type { Bill, ShopProfile } from '../types';
import { formatDateTime, formatMoney, normalizePhoneForSend, paymentMethodLabel, paymentStatusLabel } from './format';

export function buildFullBillText(bill: Bill, shop: ShopProfile): string {
  const line = '--------------------------------';
  const currency = shop.currency;
  const itemLines = bill.items.map((item, idx) => {
    const qtyLabel = `${item.qty} ${item.unit} x ${formatMoney(item.price, currency)}`;
    return `${idx + 1}. ${item.name}\n   ${qtyLabel} = ${formatMoney(item.lineTotal, currency)}`;
  });

  const sections: string[] = [
    `*${shop.name}*`,
    ...(shop.tagline ? [shop.tagline] : []),
    ...(shop.address ? [shop.address] : []),
    ...(shop.phone ? [`Tel: ${shop.phone}`] : []),
    ...(shop.taxId ? [`Tax ID: ${shop.taxId}`] : []),
    line,
    `Invoice: ${bill.invoiceNumber}`,
    `Date: ${formatDateTime(bill.createdAt)}`,
    `Customer: ${bill.customerName}`,
    ...(bill.customerPhone ? [`Phone: ${bill.customerPhone}`] : []),
    line,
    'ITEMS:',
    ...itemLines,
    line,
    `Subtotal: ${formatMoney(bill.subtotal, currency)}`,
  ];

  if (bill.discountAmount > 0) {
    const label =
      bill.discountType === 'percent' ? `Discount (${bill.discountValue}%)` : 'Discount';
    sections.push(`${label}: -${formatMoney(bill.discountAmount, currency)}`);
  }

  if (bill.taxAmount > 0 || bill.taxRate > 0) {
    sections.push(`Tax (${bill.taxRate}%): ${formatMoney(bill.taxAmount, currency)}`);
  }

  sections.push(
    `*GRAND TOTAL: ${formatMoney(bill.total, currency)}*`,
    `Paid (${paymentMethodLabel(bill.paymentMethod)}): ${formatMoney(bill.paidAmount, currency)}`,
    ...(bill.dueAmount > 0 ? [`*BALANCE DUE: ${formatMoney(bill.dueAmount, currency)}*`] : []),
    `Status: ${paymentStatusLabel(bill.paymentStatus).toUpperCase()}`,
  );

  if (bill.dueAmount > 0 && shop.upiId) {
    sections.push(line, `Pay balance via UPI: ${shop.upiId}`);
  }

  if (bill.notes) {
    sections.push(line, `Note: ${bill.notes}`);
  }

  if (shop.receiptFooter) {
    sections.push(line, shop.receiptFooter);
  }

  return sections.join('\n');
}

export function buildWhatsAppBillUrl(bill: Bill, shop: ShopProfile, overridePhone?: string): string {
  const digits = normalizePhoneForSend(overridePhone ?? bill.customerPhone, shop.defaultCountryCode);
  const text = encodeURIComponent(buildFullBillText(bill, shop));
  if (!digits) return `https://wa.me/?text=${text}`;
  return `https://wa.me/${digits}?text=${text}`;
}

export function buildSmsBillUrl(bill: Bill, shop: ShopProfile, overridePhone?: string): string {
  const digits = normalizePhoneForSend(overridePhone ?? bill.customerPhone, shop.defaultCountryCode);
  const plainText = buildFullBillText(bill, shop).replace(/\*/g, '');
  const body = encodeURIComponent(plainText);
  return digits ? `sms:+${digits}?body=${body}` : `sms:?body=${body}`;
}

export function buildPaymentReminderUrl(
  customerName: string,
  phone: string,
  dueAmount: number,
  shop: ShopProfile,
): string {
  const digits = normalizePhoneForSend(phone, shop.defaultCountryCode);
  const lines = [
    `Hello ${customerName},`,
    `This is a gentle reminder from ${shop.name} regarding your pending balance of ${formatMoney(dueAmount, shop.currency)}.`,
  ];
  if (shop.upiId) {
    lines.push(`You can pay conveniently via UPI: ${shop.upiId}`);
  }
  if (shop.phone) {
    lines.push(`Questions? Call us at ${shop.phone}.`);
  }
  lines.push('Thank you for shopping with us!');
  const text = encodeURIComponent(lines.join('\n\n'));
  return digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function downloadBillAsText(bill: Bill, shop: ShopProfile): void {
  const content = buildFullBillText(bill, shop).replace(/\*/g, '');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${bill.invoiceNumber}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
