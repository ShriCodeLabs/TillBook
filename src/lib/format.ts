import type { Timestamp } from 'firebase/firestore';
import type { CurrencyCode, DeliveryChannel, PaymentMethod, PaymentStatus } from '../types';

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'INR', label: 'Indian Rupee (₹)', symbol: '₹' },
  { code: 'USD', label: 'US Dollar ($)', symbol: '$' },
  { code: 'EUR', label: 'Euro (€)', symbol: '€' },
  { code: 'GBP', label: 'British Pound (£)', symbol: '£' },
  { code: 'CAD', label: 'Canadian Dollar (CA$)', symbol: 'CA$' },
  { code: 'AUD', label: 'Australian Dollar (A$)', symbol: 'A$' },
  { code: 'SGD', label: 'Singapore Dollar (S$)', symbol: 'S$' },
  { code: 'AED', label: 'UAE Dirham (AED)', symbol: 'AED ' },
];

export const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US/CA +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+61', label: 'AU +61' },
  { code: '+65', label: 'SG +65' },
  { code: '+971', label: 'UAE +971' },
  { code: '+49', label: 'DE +49' },
];

export function formatMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    const found = CURRENCY_OPTIONS.find((c) => c.code === currency)?.symbol ?? '$';
    return `${found}${safe.toFixed(2)}`;
  }
}

export function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function formatDateTime(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return 'Just now';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return 'Today';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date) return 'Today';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'upi':
      return 'UPI / QR';
    case 'card':
      return 'Card';
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'credit':
      return 'Udhar / Pay Later';
  }
}

export function paymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'partial':
      return 'Partial';
    case 'pending':
      return 'Pending';
  }
}

export function deliveryChannelLabel(channel: DeliveryChannel): string {
  switch (channel) {
    case 'whatsapp':
      return 'WhatsApp';
    case 'sms':
      return 'SMS';
    case 'copied':
      return 'Copied';
    case 'printed':
      return 'Printed';
    case 'none':
      return 'Not sent';
  }
}

export function normalizePhoneForSend(rawPhone: string, defaultCountryCode = '+91'): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (hasPlus) return digits;
  const ccDigits = defaultCountryCode.replace(/\D/g, '');
  if (digits.length === 10 && ccDigits) {
    return `${ccDigits}${digits}`;
  }
  return digits;
}

export function isValidPhoneInput(rawPhone: string): boolean {
  const trimmed = rawPhone.trim();
  if (!trimmed) return false;
  if (trimmed.length < 6 || trimmed.length > 24) return false;
  return /^\+?[0-9\-\s]{6,24}$/.test(trimmed);
}

export function formatInvoiceNumber(prefix: string, num: number): string {
  const cleanPrefix = (prefix || 'INV').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'INV';
  return `${cleanPrefix}-${String(Math.max(1, Math.floor(num))).padStart(4, '0')}`;
}
