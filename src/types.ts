import type { Timestamp } from 'firebase/firestore';

export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'SGD' | 'AED';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit';
export type SettledPaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer';
export type PaymentStatus = 'paid' | 'partial' | 'pending';
export type DeliveryStatus = 'not_sent' | 'sent';
export type DeliveryChannel = 'none' | 'whatsapp' | 'sms' | 'copied' | 'printed';
export type DiscountType = 'flat' | 'percent';

export type NavTab = 'overview' | 'pos' | 'inventory' | 'bills' | 'customers' | 'settings';

export interface ShopProfile {
  ownerId: string;
  name: string;
  tagline: string;
  businessType?: string;
  businessOnboardingCompleted?: boolean;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  currency: CurrencyCode;
  defaultTaxRate: number;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultCountryCode: string;
  upiId: string;
  receiptFooter: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Product {
  id: string;
  ownerId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  price: number;
  stock: number;
  lowStockThreshold: number;
  barcode: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  totalSpent: number;
  totalDue: number;
  billCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BillItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  qty: number;
  price: number;
  lineTotal: number;
}

export interface Bill {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: BillItem[];
  itemCount: number;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  deliveryChannel: DeliveryChannel;
  sentCount: number;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  billId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  amount: number;
  method: SettledPaymentMethod;
  note: string;
  createdAt: Timestamp | null;
}

export interface PaymentProof {
  id: string;
  ownerId: string;
  billId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  upiApp: string;
  utrRef: string;
  imageDataUrl: string;
  note: string;
  createdAt: Timestamp | null;
}

export interface UpiProofDraft {
  imageDataUrl: string;
  upiApp: string;
  utrRef: string;
  note: string;
}
