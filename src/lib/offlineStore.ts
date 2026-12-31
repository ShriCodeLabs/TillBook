import type { Timestamp } from 'firebase/firestore';
import { getBusinessTypeOption } from './categories';
import { formatInvoiceNumber, isValidPhoneInput, roundMoney } from './format';
import type {
  Bill,
  BillItem,
  Customer,
  DeliveryChannel,
  DiscountType,
  PaymentMethod,
  PaymentProof,
  PaymentRecord,
  PaymentStatus,
  Product,
  SettledPaymentMethod,
  ShopProfile,
  UpiProofDraft,
} from '../types';
import type { CustomerInput, ProductInput, UpdateShopInput } from './shopService';

const STORAGE_KEY = 'tillbook_offline_db_v1';
const MODE_KEY = 'tillbook_app_mode_v1';
export const OFFLINE_UID = 'offline_local_owner';

/** Serialized ISO representation of Firestore-like timestamps for localStorage. */
interface StoredShop extends Omit<ShopProfile, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}
interface StoredProduct extends Omit<Product, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}
interface StoredCustomer extends Omit<Customer, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}
interface StoredBill extends Omit<Bill, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}
interface StoredPayment extends Omit<PaymentRecord, 'createdAt'> {
  createdAtMs: number;
}
interface StoredProof extends Omit<PaymentProof, 'createdAt'> {
  createdAtMs: number;
}

interface OfflineDbState {
  shop: StoredShop;
  products: StoredProduct[];
  customers: StoredCustomer[];
  bills: StoredBill[];
  payments: StoredPayment[];
  paymentProofs: StoredProof[];
}

export interface OfflineHydratedData {
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  payments: PaymentRecord[];
  paymentProofs: PaymentProof[];
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

function fakeTimestamp(ms: number): Timestamp {
  return {
    seconds: Math.floor(ms / 1000),
    nanoseconds: (ms % 1000) * 1000000,
    toDate: () => new Date(ms),
    toMillis: () => ms,
    isEqual: (other: Timestamp) => other.toMillis() === ms,
    toJSON: () => ({ seconds: Math.floor(ms / 1000), nanoseconds: (ms % 1000) * 1000000 }),
    valueOf: () => String(ms),
  } as Timestamp;
}

function createInitialDemoState(): OfflineDbState {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const shop: StoredShop = {
    ownerId: OFFLINE_UID,
    name: 'Shree Laxmi Mart',
    tagline: 'General, stationery, beauty & everyday essentials',
    businessType: 'all_in_one',
    businessOnboardingCompleted: false,
    address: '14 Market Road, Near Bus Stand',
    phone: '+91 98200 11223',
    email: 'demo@tillbook.local',
    taxId: '',
    currency: 'INR',
    defaultTaxRate: 0,
    invoicePrefix: 'INV',
    nextInvoiceNumber: 3,
    defaultCountryCode: '+91',
    upiId: 'shreelaxmimart@ybl',
    receiptFooter: 'Thank you for shopping with us! Visit again.',
    createdAtMs: now - 5 * day,
    updatedAtMs: now,
  };

  const products: StoredProduct[] = [
    {
      id: 'prod_demo_1',
      ownerId: OFFLINE_UID,
      sku: '8901058851234',
      name: 'Classmate Spiral Notebook (200pg)',
      category: 'Stationery & Office',
      unit: 'pcs',
      costPrice: 52,
      price: 75,
      stock: 42,
      lowStockThreshold: 10,
      barcode: '8901058851234',
      createdAtMs: now - 4 * day,
      updatedAtMs: now - 4 * day,
    },
    {
      id: 'prod_demo_2',
      ownerId: OFFLINE_UID,
      sku: '8901725181122',
      name: 'Apsara Platinum Pencils (Pack of 10)',
      category: 'Stationery & Office',
      unit: 'box',
      costPrice: 40,
      price: 60,
      stock: 6,
      lowStockThreshold: 8,
      barcode: '8901725181122',
      createdAtMs: now - 4 * day,
      updatedAtMs: now - 4 * day,
    },
    {
      id: 'prod_demo_3',
      ownerId: OFFLINE_UID,
      sku: '8901030895412',
      name: 'Basmati Rice Premium (1 kg)',
      category: 'General & Grocery',
      unit: 'kg',
      costPrice: 95,
      price: 125,
      stock: 30,
      lowStockThreshold: 6,
      barcode: '8901030895412',
      createdAtMs: now - 4 * day,
      updatedAtMs: now - 4 * day,
    },
    {
      id: 'prod_demo_4',
      ownerId: OFFLINE_UID,
      sku: '8901526210987',
      name: 'Lakme Peach Milk Moisturizer (120ml)',
      category: 'Beauty & Cosmetics',
      unit: 'btl',
      costPrice: 175,
      price: 235,
      stock: 14,
      lowStockThreshold: 4,
      barcode: '8901526210987',
      createdAtMs: now - 3 * day,
      updatedAtMs: now - 3 * day,
    },
    {
      id: 'prod_demo_5',
      ownerId: OFFLINE_UID,
      sku: '8901030701122',
      name: 'Dove Beauty Bar Soap (100g)',
      category: 'Personal Care & Hygiene',
      unit: 'pcs',
      costPrice: 48,
      price: 65,
      stock: 28,
      lowStockThreshold: 8,
      barcode: '8901030701122',
      createdAtMs: now - 3 * day,
      updatedAtMs: now - 3 * day,
    },
    {
      id: 'prod_demo_6',
      ownerId: OFFLINE_UID,
      sku: '8901491101837',
      name: 'Masala Tea Pack (250g)',
      category: 'Beverages & Snacks',
      unit: 'pkt',
      costPrice: 112,
      price: 145,
      stock: 4,
      lowStockThreshold: 6,
      barcode: '8901491101837',
      createdAtMs: now - 2 * day,
      updatedAtMs: now - 2 * day,
    },
    {
      id: 'prod_demo_7',
      ownerId: OFFLINE_UID,
      sku: '8901234500991',
      name: 'Fast Charge USB-C Cable (1.2m)',
      category: 'Electronics & Accessories',
      unit: 'pcs',
      costPrice: 130,
      price: 220,
      stock: 12,
      lowStockThreshold: 3,
      barcode: '8901234500991',
      createdAtMs: now - 2 * day,
      updatedAtMs: now - 2 * day,
    },
  ];

  const customers: StoredCustomer[] = [
    {
      id: 'cust_demo_1',
      ownerId: OFFLINE_UID,
      name: 'Priya Sharma',
      phone: '+91 98201 44210',
      email: '',
      address: 'B-12 Shivaji Nagar',
      totalSpent: 385,
      totalDue: 385,
      billCount: 1,
      createdAtMs: now - 2 * day,
      updatedAtMs: now - 2 * day,
    },
    {
      id: 'cust_demo_2',
      ownerId: OFFLINE_UID,
      name: 'Rohan Patil',
      phone: '+91 98902 55320',
      email: '',
      address: 'Station Road',
      totalSpent: 310,
      totalDue: 0,
      billCount: 1,
      createdAtMs: now - 1 * day,
      updatedAtMs: now - 1 * day,
    },
    {
      id: 'cust_demo_3',
      ownerId: OFFLINE_UID,
      name: 'Anjali Verma',
      phone: '+91 97654 88109',
      email: '',
      address: 'Green Park Colony',
      totalSpent: 0,
      totalDue: 0,
      billCount: 0,
      createdAtMs: now - 1 * day,
      updatedAtMs: now - 1 * day,
    },
  ];

  const bills: StoredBill[] = [
    {
      id: 'bill_demo_1',
      ownerId: OFFLINE_UID,
      invoiceNumber: 'INV-0001',
      customerId: 'cust_demo_1',
      customerName: 'Priya Sharma',
      customerPhone: '+91 98201 44210',
      items: [
        {
          productId: 'prod_demo_1',
          name: 'Classmate Spiral Notebook (200pg)',
          sku: '8901058851234',
          unit: 'pcs',
          qty: 2,
          price: 75,
          lineTotal: 150,
        },
        {
          productId: 'prod_demo_4',
          name: 'Lakme Peach Milk Moisturizer (120ml)',
          sku: '8901526210987',
          unit: 'btl',
          qty: 1,
          price: 235,
          lineTotal: 235,
        },
      ],
      itemCount: 3,
      subtotal: 385,
      discountType: 'flat',
      discountValue: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      total: 385,
      paidAmount: 0,
      dueAmount: 385,
      paymentMethod: 'credit',
      paymentStatus: 'pending',
      deliveryStatus: 'sent',
      deliveryChannel: 'whatsapp',
      sentCount: 1,
      notes: 'Udhar — promised to pay by Friday',
      createdAtMs: now - 2 * day,
      updatedAtMs: now - 2 * day,
    },
    {
      id: 'bill_demo_2',
      ownerId: OFFLINE_UID,
      invoiceNumber: 'INV-0002',
      customerId: 'cust_demo_2',
      customerName: 'Rohan Patil',
      customerPhone: '+91 98902 55320',
      items: [
        {
          productId: 'prod_demo_3',
          name: 'Basmati Rice Premium (1 kg)',
          sku: '8901030895412',
          unit: 'kg',
          qty: 2,
          price: 125,
          lineTotal: 250,
        },
        {
          productId: 'prod_demo_2',
          name: 'Apsara Platinum Pencils (Pack of 10)',
          sku: '8901725181122',
          unit: 'box',
          qty: 1,
          price: 60,
          lineTotal: 60,
        },
      ],
      itemCount: 3,
      subtotal: 310,
      discountType: 'flat',
      discountValue: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      total: 310,
      paidAmount: 310,
      dueAmount: 0,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      deliveryStatus: 'sent',
      deliveryChannel: 'whatsapp',
      sentCount: 1,
      notes: '',
      createdAtMs: now - 1 * day,
      updatedAtMs: now - 1 * day,
    },
  ];

  const payments: StoredPayment[] = [
    {
      id: 'pay_demo_1',
      ownerId: OFFLINE_UID,
      billId: 'bill_demo_2',
      invoiceNumber: 'INV-0002',
      customerId: 'cust_demo_2',
      customerName: 'Rohan Patil',
      amount: 310,
      method: 'cash',
      note: 'Full payment at billing',
      createdAtMs: now - 1 * day,
    },
  ];

  return {
    shop,
    products,
    customers,
    bills,
    payments,
    paymentProofs: [],
  };
}

function readRaw(): OfflineDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OfflineDbState;
      if (parsed && parsed.shop && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // corrupt or unavailable storage — seed fresh demo state
  }
  const initial = createInitialDemoState();
  writeRaw(initial);
  return initial;
}

function writeRaw(state: OfflineDbState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error(
      'Phone storage is full. Delete old UPI proof photos from Customers or reset demo data in Settings.',
    );
  }
}

function hydrate(state: OfflineDbState): OfflineHydratedData {
  const shop: ShopProfile = {
    ...state.shop,
    createdAt: fakeTimestamp(state.shop.createdAtMs),
    updatedAt: fakeTimestamp(state.shop.updatedAtMs),
  };
  const products: Product[] = state.products
    .map((p) => ({
      ...p,
      createdAt: fakeTimestamp(p.createdAtMs),
      updatedAt: fakeTimestamp(p.updatedAtMs),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const customers: Customer[] = state.customers
    .map((c) => ({
      ...c,
      createdAt: fakeTimestamp(c.createdAtMs),
      updatedAt: fakeTimestamp(c.updatedAtMs),
    }))
    .sort((a, b) => b.totalDue - a.totalDue || a.name.localeCompare(b.name));
  const bills: Bill[] = state.bills
    .map((b) => ({
      ...b,
      createdAt: fakeTimestamp(b.createdAtMs),
      updatedAt: fakeTimestamp(b.updatedAtMs),
    }))
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  const payments: PaymentRecord[] = state.payments
    .map((p) => ({ ...p, createdAt: fakeTimestamp(p.createdAtMs) }))
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  const paymentProofs: PaymentProof[] = state.paymentProofs
    .map((p) => ({ ...p, createdAt: fakeTimestamp(p.createdAtMs) }))
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));

  return { shop, products, customers, bills, payments, paymentProofs };
}

export function getSavedAppMode(): 'offline' | 'cloud' | null {
  try {
    const val = localStorage.getItem(MODE_KEY);
    return val === 'offline' ? 'offline' : val === 'cloud' ? 'cloud' : null;
  } catch {
    return null;
  }
}

export function setSavedAppMode(mode: 'offline' | 'cloud' | null): void {
  try {
    if (mode === null) localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
  } catch {
    // ignore storage restriction
  }
}

export function loadOfflineData(): OfflineHydratedData {
  return hydrate(readRaw());
}

export function resetOfflineDemoData(): OfflineHydratedData {
  const fresh = createInitialDemoState();
  writeRaw(fresh);
  return hydrate(fresh);
}

export function exportOfflineBackupJson(): void {
  const state = readRaw();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tillbook-offline-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function offlineSaveBusinessType(businessType: string, shopName?: string): OfflineHydratedData {
  const state = readRaw();
  const opt = getBusinessTypeOption(businessType);
  state.shop = {
    ...state.shop,
    businessType: opt.id,
    businessOnboardingCompleted: true,
    name: shopName && shopName.trim() ? shopName.trim().slice(0, 100) : state.shop.name,
    tagline: opt.suggestedTagline,
    updatedAtMs: Date.now(),
  };
  writeRaw(state);
  return hydrate(state);
}

export function offlineUpdateShopSettings(input: UpdateShopInput): OfflineHydratedData {
  const state = readRaw();
  state.shop = {
    ...state.shop,
    ...input,
    name: input.name.trim().slice(0, 100),
    updatedAtMs: Date.now(),
  };
  writeRaw(state);
  return hydrate(state);
}

export function offlineCreateProduct(input: ProductInput): { data: OfflineHydratedData; productId: string } {
  const state = readRaw();
  const now = Date.now();
  const productId = makeId('prod');
  state.products.push({
    id: productId,
    ownerId: OFFLINE_UID,
    sku: input.barcode.trim().slice(0, 40) || 'ITEM',
    name: input.name.trim().slice(0, 120),
    category: input.category.trim().slice(0, 60) || 'General & Grocery',
    unit: input.unit.trim().slice(0, 20) || 'pcs',
    costPrice: roundMoney(Math.max(0, Number(input.costPrice) || 0)),
    price: roundMoney(Math.max(0, Number(input.price) || 0)),
    stock: Math.max(0, Number(input.stock) || 0),
    lowStockThreshold: Math.max(0, Number(input.lowStockThreshold) || 0),
    barcode: input.barcode.trim().slice(0, 64),
    createdAtMs: now,
    updatedAtMs: now,
  });
  writeRaw(state);
  return { data: hydrate(state), productId };
}

export function offlineUpdateProduct(productId: string, input: ProductInput): OfflineHydratedData {
  const state = readRaw();
  const now = Date.now();
  state.products = state.products.map((p) =>
    p.id === productId
      ? {
          ...p,
          sku: input.barcode.trim().slice(0, 40) || 'ITEM',
          name: input.name.trim().slice(0, 120),
          category: input.category.trim().slice(0, 60) || 'General & Grocery',
          unit: input.unit.trim().slice(0, 20) || 'pcs',
          costPrice: roundMoney(Math.max(0, Number(input.costPrice) || 0)),
          price: roundMoney(Math.max(0, Number(input.price) || 0)),
          stock: Math.max(0, Number(input.stock) || 0),
          lowStockThreshold: Math.max(0, Number(input.lowStockThreshold) || 0),
          barcode: input.barcode.trim().slice(0, 64),
          updatedAtMs: now,
        }
      : p,
  );
  writeRaw(state);
  return hydrate(state);
}

export function offlineAdjustStock(productId: string, nextStock: number): OfflineHydratedData {
  const state = readRaw();
  state.products = state.products.map((p) =>
    p.id === productId ? { ...p, stock: Math.max(0, nextStock), updatedAtMs: Date.now() } : p,
  );
  writeRaw(state);
  return hydrate(state);
}

export function offlineDeleteProduct(productId: string): OfflineHydratedData {
  const state = readRaw();
  state.products = state.products.filter((p) => p.id !== productId);
  writeRaw(state);
  return hydrate(state);
}

export function offlineCreateCustomer(input: CustomerInput): OfflineHydratedData {
  const state = readRaw();
  const now = Date.now();
  state.customers.push({
    id: makeId('cust'),
    ownerId: OFFLINE_UID,
    name: input.name.trim().slice(0, 100),
    phone: input.phone.trim().slice(0, 24),
    email: input.email.trim().slice(0, 120),
    address: input.address.trim().slice(0, 240),
    totalSpent: 0,
    totalDue: 0,
    billCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  });
  writeRaw(state);
  return hydrate(state);
}

export function offlineUpdateCustomer(customerId: string, input: CustomerInput): OfflineHydratedData {
  const state = readRaw();
  state.customers = state.customers.map((c) =>
    c.id === customerId
      ? {
          ...c,
          name: input.name.trim().slice(0, 100),
          phone: input.phone.trim().slice(0, 24),
          email: input.email.trim().slice(0, 120),
          address: input.address.trim().slice(0, 240),
          updatedAtMs: Date.now(),
        }
      : c,
  );
  writeRaw(state);
  return hydrate(state);
}

export function offlineDeleteCustomer(customerId: string): OfflineHydratedData {
  const state = readRaw();
  state.customers = state.customers.filter((c) => c.id !== customerId);
  writeRaw(state);
  return hydrate(state);
}

export function offlineGenerateBill(input: {
  customerName: string;
  customerPhone: string;
  customerIdOverride?: string;
  items: BillItem[];
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  upiProof?: UpiProofDraft | null;
}): { data: OfflineHydratedData; billId: string } {
  if (input.items.length === 0) {
    throw new Error('Add at least one item to generate a bill.');
  }
  if (!input.customerName.trim()) {
    throw new Error('Customer name is required to generate a bill.');
  }
  if (!isValidPhoneInput(input.customerPhone)) {
    throw new Error('A valid customer mobile number is required to generate a bill.');
  }
  if (input.paymentMethod === 'upi' && !input.upiProof?.imageDataUrl) {
    throw new Error('UPI payment proof photo is required to generate a UPI / QR bill.');
  }

  const state = readRaw();
  const now = Date.now();
  const billId = makeId('bill');
  const invoiceNumber = formatInvoiceNumber(state.shop.invoicePrefix, state.shop.nextInvoiceNumber);

  const subtotal = roundMoney(input.items.reduce((sum, i) => sum + i.lineTotal, 0));
  const rawDiscVal = Math.max(
    0,
    Math.min(input.discountType === 'percent' ? 100 : subtotal, Number(input.discountValue) || 0),
  );
  const discountAmount = roundMoney(
    input.discountType === 'percent' ? (subtotal * rawDiscVal) / 100 : Math.min(subtotal, rawDiscVal),
  );
  const taxableBase = Math.max(0, roundMoney(subtotal - discountAmount));
  const taxRate = roundMoney(Math.max(0, Math.min(100, Number(input.taxRate) || 0)));
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const total = roundMoney(taxableBase + taxAmount);

  const clampedPaid = roundMoney(Math.max(0, Math.min(total, Number(input.paidAmount) || 0)));
  const dueAmount = roundMoney(Math.max(0, total - clampedPaid));
  const paymentStatus: PaymentStatus =
    dueAmount <= 0.009 ? 'paid' : clampedPaid > 0 ? 'partial' : 'pending';

  const cleanName = input.customerName.trim().slice(0, 100);
  const cleanPhone = input.customerPhone.trim().slice(0, 24);
  const phoneDigits = cleanPhone.replace(/\D/g, '');

  let matched =
    (input.customerIdOverride && state.customers.find((c) => c.id === input.customerIdOverride)) ||
    state.customers.find((c) => c.phone.replace(/\D/g, '') === phoneDigits);

  let customerId = '';
  if (matched) {
    customerId = matched.id;
    matched.totalSpent = roundMoney(matched.totalSpent + total);
    matched.totalDue = roundMoney(matched.totalDue + dueAmount);
    matched.billCount += 1;
    matched.updatedAtMs = now;
  } else {
    customerId = makeId('cust');
    state.customers.push({
      id: customerId,
      ownerId: OFFLINE_UID,
      name: cleanName,
      phone: cleanPhone,
      email: '',
      address: '',
      totalSpent: total,
      totalDue: dueAmount,
      billCount: 1,
      createdAtMs: now,
      updatedAtMs: now,
    });
  }

  state.bills.push({
    id: billId,
    ownerId: OFFLINE_UID,
    invoiceNumber,
    customerId,
    customerName: cleanName,
    customerPhone: cleanPhone,
    items: input.items.map((item) => ({ ...item, sku: item.sku || 'ITEM' })),
    itemCount: Math.round(input.items.reduce((sum, i) => sum + i.qty, 0) * 100) / 100,
    subtotal,
    discountType: input.discountType,
    discountValue: roundMoney(rawDiscVal),
    discountAmount,
    taxRate,
    taxAmount,
    total,
    paidAmount: clampedPaid,
    dueAmount: dueAmount <= 0.009 ? 0 : dueAmount,
    paymentMethod: input.paymentMethod,
    paymentStatus,
    deliveryStatus: 'not_sent',
    deliveryChannel: 'none',
    sentCount: 0,
    notes: input.notes.trim().slice(0, 240),
    createdAtMs: now,
    updatedAtMs: now,
  });

  // Deduct stock locally
  for (const item of input.items) {
    const prod = state.products.find((p) => p.id === item.productId);
    if (prod) {
      prod.stock = Math.max(0, Math.round((prod.stock - item.qty) * 100) / 100);
      prod.updatedAtMs = now;
    }
  }

  if (clampedPaid > 0) {
    const settledMethod: SettledPaymentMethod =
      input.paymentMethod === 'credit' ? 'cash' : input.paymentMethod;
    state.payments.push({
      id: makeId('pay'),
      ownerId: OFFLINE_UID,
      billId,
      invoiceNumber,
      customerId,
      customerName: cleanName,
      amount: clampedPaid,
      method: settledMethod,
      note:
        input.upiProof?.upiApp && settledMethod === 'upi'
          ? `${input.upiProof.upiApp}${input.upiProof.utrRef ? ` · Ref ${input.upiProof.utrRef}` : ''}`
          : dueAmount > 0
            ? 'Initial payment at billing'
            : 'Full payment at billing',
      createdAtMs: now,
    });

    if (input.upiProof?.imageDataUrl && settledMethod === 'upi') {
      state.paymentProofs.push({
        id: makeId('prf'),
        ownerId: OFFLINE_UID,
        billId,
        invoiceNumber,
        customerId,
        customerName: cleanName,
        customerPhone: cleanPhone,
        amount: clampedPaid,
        upiApp: input.upiProof.upiApp || 'PhonePe',
        utrRef: input.upiProof.utrRef || '',
        imageDataUrl: input.upiProof.imageDataUrl,
        note: input.upiProof.note || '',
        createdAtMs: now,
      });
    }
  }

  state.shop.nextInvoiceNumber += 1;
  state.shop.updatedAtMs = now;
  writeRaw(state);
  return { data: hydrate(state), billId };
}

export function offlineRecordPayment(params: {
  billId: string;
  amount: number;
  method: SettledPaymentMethod;
  note: string;
  upiProof?: UpiProofDraft | null;
}): OfflineHydratedData {
  const state = readRaw();
  const bill = state.bills.find((b) => b.id === params.billId);
  if (!bill || bill.paymentStatus === 'paid') return hydrate(state);

  if (params.method === 'upi' && !params.upiProof?.imageDataUrl) {
    throw new Error('UPI payment proof photo is required to confirm a UPI / QR payment.');
  }

  const now = Date.now();
  const payAmount = roundMoney(Math.max(0.01, Math.min(bill.dueAmount, params.amount)));
  const newPaid = roundMoney(Math.min(bill.total, bill.paidAmount + payAmount));
  const newDue = roundMoney(Math.max(0, bill.total - newPaid));
  bill.paidAmount = newPaid;
  bill.dueAmount = newDue <= 0.009 ? 0 : newDue;
  bill.paymentStatus = newDue <= 0.009 ? 'paid' : 'partial';
  bill.paymentMethod = params.method;
  bill.updatedAtMs = now;

  state.payments.push({
    id: makeId('pay'),
    ownerId: OFFLINE_UID,
    billId: bill.id,
    invoiceNumber: bill.invoiceNumber,
    customerId: bill.customerId,
    customerName: bill.customerName,
    amount: payAmount,
    method: params.method,
    note:
      params.note.trim() ||
      (params.upiProof?.upiApp && params.method === 'upi'
        ? `${params.upiProof.upiApp}${params.upiProof.utrRef ? ` · Ref ${params.upiProof.utrRef}` : ''}`
        : 'Balance payment received'),
    createdAtMs: now,
  });

  if (params.upiProof?.imageDataUrl && params.method === 'upi') {
    state.paymentProofs.push({
      id: makeId('prf'),
      ownerId: OFFLINE_UID,
      billId: bill.id,
      invoiceNumber: bill.invoiceNumber,
      customerId: bill.customerId,
      customerName: bill.customerName,
      customerPhone: bill.customerPhone,
      amount: payAmount,
      upiApp: params.upiProof.upiApp || 'PhonePe',
      utrRef: params.upiProof.utrRef || '',
      imageDataUrl: params.upiProof.imageDataUrl,
      note: params.upiProof.note || params.note || '',
      createdAtMs: now,
    });
  }

  const customer = state.customers.find((c) => c.id === bill.customerId);
  if (customer) {
    customer.totalDue = roundMoney(Math.max(0, customer.totalDue - payAmount));
    customer.updatedAtMs = now;
  }

  writeRaw(state);
  return hydrate(state);
}

export function offlineMarkBillSent(
  billId: string,
  channel: Exclude<DeliveryChannel, 'none'>,
  customerPhone: string,
): OfflineHydratedData {
  const state = readRaw();
  const bill = state.bills.find((b) => b.id === billId);
  if (bill) {
    bill.deliveryStatus = 'sent';
    bill.deliveryChannel = channel;
    bill.sentCount += 1;
    if (customerPhone.trim()) bill.customerPhone = customerPhone.trim().slice(0, 24);
    bill.updatedAtMs = Date.now();
    writeRaw(state);
  }
  return hydrate(state);
}

export function offlineSaveStandaloneProof(
  bill: Bill,
  amount: number,
  upiProof: UpiProofDraft,
): OfflineHydratedData {
  const state = readRaw();
  state.paymentProofs.push({
    id: makeId('prf'),
    ownerId: OFFLINE_UID,
    billId: bill.id,
    invoiceNumber: bill.invoiceNumber,
    customerId: bill.customerId,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
    amount: roundMoney(Math.max(0.01, amount)),
    upiApp: upiProof.upiApp || 'PhonePe',
    utrRef: upiProof.utrRef || '',
    imageDataUrl: upiProof.imageDataUrl,
    note: upiProof.note || '',
    createdAtMs: Date.now(),
  });
  writeRaw(state);
  return hydrate(state);
}

export function offlineDeleteProof(proofId: string): OfflineHydratedData {
  const state = readRaw();
  state.paymentProofs = state.paymentProofs.filter((p) => p.id !== proofId);
  writeRaw(state);
  return hydrate(state);
}
