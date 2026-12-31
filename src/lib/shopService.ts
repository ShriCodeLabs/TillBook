import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getBusinessTypeOption } from './categories';
import { db, handleFirestoreError, OperationType } from './firebase';
import { formatInvoiceNumber, isValidPhoneInput, roundMoney } from './format';
import type {
  Bill,
  BillItem,
  CurrencyCode,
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

export interface ShopBootstrapData {
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  payments: PaymentRecord[];
  paymentProofs: PaymentProof[];
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function safeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function safeNum(val: number, min = 0, max = 1000000000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export async function loadOrCreateShopProfile(
  uid: string,
  userEmail: string,
  displayName: string,
): Promise<ShopProfile> {
  const path = `shops/${uid}`;
  try {
    const ref = doc(db, 'shops', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as ShopProfile;
      return {
        ...data,
        businessType: data.businessType ?? 'all_in_one',
        businessOnboardingCompleted: Boolean(data.businessOnboardingCompleted),
      };
    }

    const defaultShop: Omit<ShopProfile, 'createdAt' | 'updatedAt'> = {
      ownerId: uid,
      name: safeStr(displayName ? `${displayName}'s Shop` : 'My Retail Shop', 100),
      tagline: 'Quality goods & everyday essentials',
      businessType: 'all_in_one',
      businessOnboardingCompleted: false,
      address: '',
      phone: '',
      email: safeStr(userEmail || '', 120),
      taxId: '',
      currency: 'INR',
      defaultTaxRate: 0,
      invoicePrefix: 'INV',
      nextInvoiceNumber: 1,
      defaultCountryCode: '+91',
      upiId: '',
      receiptFooter: 'Thank you for your business. Visit us again!',
    };

    await setDoc(ref, {
      ...defaultShop,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const created = await getDoc(ref);
    return created.data() as ShopProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadAllShopData(
  uid: string,
  userEmail: string,
  displayName: string,
): Promise<ShopBootstrapData> {
  const shop = await loadOrCreateShopProfile(uid, userEmail, displayName);

  const fetchCollection = async <T,>(colName: string, maxRows = 150): Promise<(T & { id: string })[]> => {
    try {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [products, customers, bills, payments, paymentProofs] = await Promise.all([
    fetchCollection<Omit<Product, 'id'>>('products'),
    fetchCollection<Omit<Customer, 'id'>>('customers'),
    fetchCollection<Omit<Bill, 'id'>>('bills'),
    fetchCollection<Omit<PaymentRecord, 'id'>>('payments'),
    fetchCollection<Omit<PaymentProof, 'id'>>('paymentProofs', 80),
  ]);

  const toMillis = (ts: { toMillis?: () => number } | null | undefined) =>
    ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;

  products.sort((a, b) => a.name.localeCompare(b.name));
  customers.sort((a, b) => b.totalDue - a.totalDue || a.name.localeCompare(b.name));
  bills.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  payments.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  paymentProofs.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  return { shop, products, customers, bills, payments, paymentProofs };
}

export async function saveShopBusinessType(
  uid: string,
  businessType: string,
  shopNameOverride?: string,
): Promise<void> {
  const path = `shops/${uid}`;
  const opt = getBusinessTypeOption(businessType);
  try {
    if (shopNameOverride && shopNameOverride.trim()) {
      await updateDoc(doc(db, 'shops', uid), {
        businessType: safeStr(opt.id, 40),
        businessOnboardingCompleted: true,
        name: safeStr(shopNameOverride, 100),
        tagline: safeStr(opt.suggestedTagline, 140),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'shops', uid), {
        businessType: safeStr(opt.id, 40),
        businessOnboardingCompleted: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface UpdateShopInput {
  name: string;
  tagline: string;
  businessType: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  currency: CurrencyCode;
  defaultTaxRate: number;
  invoicePrefix: string;
  defaultCountryCode: string;
  upiId: string;
  receiptFooter: string;
}

export async function updateShopSettings(uid: string, input: UpdateShopInput): Promise<void> {
  const path = `shops/${uid}`;
  try {
    const cleanPrefix =
      input.invoicePrefix
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 12) || 'INV';
    const cleanCc = input.defaultCountryCode.trim().slice(0, 6) || '+91';

    await updateDoc(doc(db, 'shops', uid), {
      name: safeStr(input.name || 'My Shop', 100),
      tagline: safeStr(input.tagline, 140),
      businessType: safeStr(input.businessType || 'all_in_one', 40),
      businessOnboardingCompleted: true,
      address: safeStr(input.address, 240),
      phone: safeStr(input.phone, 24),
      email: safeStr(input.email, 120),
      taxId: safeStr(input.taxId, 40),
      currency: input.currency,
      defaultTaxRate: roundMoney(safeNum(input.defaultTaxRate, 0, 100)),
      invoicePrefix: cleanPrefix,
      defaultCountryCode: cleanCc.length >= 2 ? cleanCc : '+91',
      upiId: safeStr(input.upiId, 80),
      receiptFooter: safeStr(input.receiptFooter, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ProductInput {
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  price: number;
  stock: number;
  lowStockThreshold: number;
  barcode: string;
}

function internalSkuFromBarcode(barcode: string): string {
  const clean = barcode.trim().slice(0, 40);
  return clean || 'ITEM';
}

export async function createProduct(uid: string, input: ProductInput): Promise<string> {
  const productId = makeDocId('prod');
  const path = `products/${productId}`;
  try {
    await setDoc(doc(db, 'products', productId), {
      ownerId: uid,
      sku: internalSkuFromBarcode(input.barcode),
      name: safeStr(input.name, 120),
      category: safeStr(input.category || 'General & Grocery', 60),
      unit: safeStr(input.unit || 'pcs', 20),
      costPrice: roundMoney(safeNum(input.costPrice, 0, 100000000)),
      price: roundMoney(safeNum(input.price, 0, 100000000)),
      stock: Math.round(safeNum(input.stock, 0, 10000000) * 100) / 100,
      lowStockThreshold: Math.round(safeNum(input.lowStockThreshold, 0, 1000000)),
      barcode: safeStr(input.barcode || '', 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(productId: string, input: ProductInput): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      sku: internalSkuFromBarcode(input.barcode),
      name: safeStr(input.name, 120),
      category: safeStr(input.category || 'General & Grocery', 60),
      unit: safeStr(input.unit || 'pcs', 20),
      costPrice: roundMoney(safeNum(input.costPrice, 0, 100000000)),
      price: roundMoney(safeNum(input.price, 0, 100000000)),
      stock: Math.round(safeNum(input.stock, 0, 10000000) * 100) / 100,
      lowStockThreshold: Math.round(safeNum(input.lowStockThreshold, 0, 1000000)),
      barcode: safeStr(input.barcode || '', 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustProductStock(productId: string, newStock: number): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      stock: Math.round(safeNum(newStock, 0, 10000000) * 100) / 100,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CustomerInput {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export async function createCustomer(uid: string, input: CustomerInput): Promise<string> {
  const customerId = makeDocId('cust');
  const path = `customers/${customerId}`;
  try {
    await setDoc(doc(db, 'customers', customerId), {
      ownerId: uid,
      name: safeStr(input.name, 100),
      phone: safeStr(input.phone, 24),
      email: safeStr(input.email, 120),
      address: safeStr(input.address, 240),
      totalSpent: 0,
      totalDue: 0,
      billCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return customerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomer(customerId: string, input: CustomerInput): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      name: safeStr(input.name, 100),
      phone: safeStr(input.phone, 24),
      email: safeStr(input.email, 120),
      address: safeStr(input.address, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeCustomer(customerId: string): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStandalonePaymentProof(params: {
  uid: string;
  bill: Bill;
  amount: number;
  upiProof: UpiProofDraft;
}): Promise<string> {
  const proofId = makeDocId('prf');
  const path = `paymentProofs/${proofId}`;
  try {
    await setDoc(doc(db, 'paymentProofs', proofId), {
      ownerId: params.uid,
      billId: params.bill.id,
      invoiceNumber: params.bill.invoiceNumber,
      customerId: params.bill.customerId,
      customerName: safeStr(params.bill.customerName, 100),
      customerPhone: safeStr(params.bill.customerPhone, 24),
      amount: roundMoney(safeNum(params.amount, 0.01, 1000000000)),
      upiApp: safeStr(params.upiProof.upiApp || 'PhonePe', 40),
      utrRef: safeStr(params.upiProof.utrRef || '', 64),
      imageDataUrl: params.upiProof.imageDataUrl,
      note: safeStr(params.upiProof.note || '', 180),
      createdAt: serverTimestamp(),
    });
    return proofId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removePaymentProof(proofId: string): Promise<void> {
  const path = `paymentProofs/${proofId}`;
  try {
    await deleteDoc(doc(db, 'paymentProofs', proofId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface GenerateBillInput {
  uid: string;
  shop: ShopProfile;
  products: Product[];
  existingCustomers: Customer[];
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
}

export async function generateBillAtomic(input: GenerateBillInput): Promise<{ billId: string }> {
  const { uid, shop, products, existingCustomers, items } = input;
  if (items.length === 0 || items.length > 50) {
    throw new Error('A bill must contain between 1 and 50 line items.');
  }
  if (input.paymentMethod === 'upi' && !input.upiProof?.imageDataUrl) {
    throw new Error('UPI payment proof photo is required to generate a UPI / QR bill.');
  }
  if (!input.customerName || !input.customerName.trim()) {
    throw new Error('Customer name is required to generate a bill.');
  }
  if (!isValidPhoneInput(input.customerPhone)) {
    throw new Error('A valid customer mobile number is required to generate a bill.');
  }

  const batch = writeBatch(db);
  const billId = makeDocId('bill');
  const invoiceNumber = formatInvoiceNumber(shop.invoicePrefix, shop.nextInvoiceNumber);

  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const rawDiscVal = safeNum(input.discountValue, 0, input.discountType === 'percent' ? 100 : subtotal);
  const discountAmount = roundMoney(
    input.discountType === 'percent' ? (subtotal * rawDiscVal) / 100 : Math.min(subtotal, rawDiscVal),
  );
  const taxableBase = Math.max(0, roundMoney(subtotal - discountAmount));
  const taxRate = roundMoney(safeNum(input.taxRate, 0, 100));
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const total = roundMoney(taxableBase + taxAmount);

  const clampedPaid = roundMoney(safeNum(input.paidAmount, 0, total));
  const dueAmount = roundMoney(Math.max(0, total - clampedPaid));
  const paymentStatus: PaymentStatus =
    dueAmount <= 0.009 ? 'paid' : clampedPaid > 0 ? 'partial' : 'pending';

  const cleanName = safeStr(input.customerName, 100);
  const cleanPhone = safeStr(input.customerPhone, 24);
  const itemCount = items.reduce((sum, item) => sum + item.qty, 0);

  let resolvedCustomerId = '';
  const matchedCustomer =
    (input.customerIdOverride && existingCustomers.find((c) => c.id === input.customerIdOverride)) ||
    (cleanPhone
      ? existingCustomers.find(
          (c) => c.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, ''),
        )
      : undefined);

  if (matchedCustomer) {
    resolvedCustomerId = matchedCustomer.id;
    batch.update(doc(db, 'customers', matchedCustomer.id), {
      totalSpent: roundMoney(matchedCustomer.totalSpent + total),
      totalDue: roundMoney(matchedCustomer.totalDue + dueAmount),
      billCount: matchedCustomer.billCount + 1,
      updatedAt: serverTimestamp(),
    });
  } else if (isValidPhoneInput(cleanPhone)) {
    resolvedCustomerId = makeDocId('cust');
    batch.set(doc(db, 'customers', resolvedCustomerId), {
      ownerId: uid,
      name: cleanName,
      phone: cleanPhone,
      email: '',
      address: '',
      totalSpent: total,
      totalDue: dueAmount,
      billCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const cleanItems: BillItem[] = items.map((item) => ({
    productId: safeStr(item.productId, 128),
    name: safeStr(item.name, 120),
    sku: safeStr(item.sku || 'ITEM', 40),
    unit: safeStr(item.unit, 20),
    qty: roundMoney(safeNum(item.qty, 0.01, 100000)),
    price: roundMoney(safeNum(item.price, 0, 100000000)),
    lineTotal: roundMoney(safeNum(item.lineTotal, 0, 1000000000)),
  }));

  batch.set(doc(db, 'bills', billId), {
    ownerId: uid,
    invoiceNumber,
    customerId: resolvedCustomerId,
    customerName: cleanName,
    customerPhone: cleanPhone,
    items: cleanItems,
    itemCount: Math.round(itemCount * 100) / 100,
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
    notes: safeStr(input.notes || '', 240),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const qtyByProduct = new Map<string, number>();
  for (const item of cleanItems) {
    qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.qty);
  }
  for (const [productId, soldQty] of qtyByProduct.entries()) {
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      const nextStock = Math.max(0, Math.round((prod.stock - soldQty) * 100) / 100);
      batch.update(doc(db, 'products', productId), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (clampedPaid > 0) {
    const paymentId = makeDocId('pay');
    const settledMethod: SettledPaymentMethod =
      input.paymentMethod === 'credit' ? 'cash' : input.paymentMethod;
    batch.set(doc(db, 'payments', paymentId), {
      ownerId: uid,
      billId,
      invoiceNumber,
      customerId: resolvedCustomerId,
      customerName: cleanName,
      amount: clampedPaid,
      method: settledMethod,
      note:
        input.upiProof?.upiApp && settledMethod === 'upi'
          ? `${input.upiProof.upiApp}${input.upiProof.utrRef ? ` · Ref ${input.upiProof.utrRef}` : ''}`
          : dueAmount > 0
            ? 'Initial payment at billing'
            : 'Full payment at billing',
      createdAt: serverTimestamp(),
    });

    if (input.upiProof?.imageDataUrl && settledMethod === 'upi') {
      const proofId = makeDocId('prf');
      batch.set(doc(db, 'paymentProofs', proofId), {
        ownerId: uid,
        billId,
        invoiceNumber,
        customerId: resolvedCustomerId,
        customerName: cleanName,
        customerPhone: cleanPhone,
        amount: clampedPaid,
        upiApp: safeStr(input.upiProof.upiApp || 'PhonePe', 40),
        utrRef: safeStr(input.upiProof.utrRef || '', 64),
        imageDataUrl: input.upiProof.imageDataUrl,
        note: safeStr(input.upiProof.note || '', 180),
        createdAt: serverTimestamp(),
      });
    }
  }

  batch.update(doc(db, 'shops', uid), {
    nextInvoiceNumber: shop.nextInvoiceNumber + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { billId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bills/${billId}`);
  }
}

export async function recordBillPaymentAtomic(params: {
  uid: string;
  bill: Bill;
  customer: Customer | undefined;
  amount: number;
  method: SettledPaymentMethod;
  note: string;
  upiProof?: UpiProofDraft | null;
}): Promise<void> {
  const { uid, bill, customer, method, note, upiProof } = params;
  const payAmount = roundMoney(Math.min(bill.dueAmount, safeNum(params.amount, 0.01, bill.dueAmount)));
  if (payAmount <= 0 || bill.paymentStatus === 'paid') return;
  if (method === 'upi' && !upiProof?.imageDataUrl) {
    throw new Error('UPI payment proof photo is required to confirm a UPI / QR payment.');
  }

  const newPaid = roundMoney(Math.min(bill.total, bill.paidAmount + payAmount));
  const newDue = roundMoney(Math.max(0, bill.total - newPaid));
  const newStatus: PaymentStatus = newDue <= 0.009 ? 'paid' : 'partial';

  const batch = writeBatch(db);
  const paymentId = makeDocId('pay');

  batch.update(doc(db, 'bills', bill.id), {
    paidAmount: newPaid,
    dueAmount: newDue <= 0.009 ? 0 : newDue,
    paymentStatus: newStatus,
    paymentMethod: method,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'payments', paymentId), {
    ownerId: uid,
    billId: bill.id,
    invoiceNumber: bill.invoiceNumber,
    customerId: bill.customerId,
    customerName: bill.customerName,
    amount: payAmount,
    method,
    note: safeStr(
      note ||
        (upiProof?.upiApp && method === 'upi'
          ? `${upiProof.upiApp}${upiProof.utrRef ? ` · Ref ${upiProof.utrRef}` : ''}`
          : 'Balance payment received'),
      180,
    ),
    createdAt: serverTimestamp(),
  });

  if (upiProof?.imageDataUrl && method === 'upi') {
    const proofId = makeDocId('prf');
    batch.set(doc(db, 'paymentProofs', proofId), {
      ownerId: uid,
      billId: bill.id,
      invoiceNumber: bill.invoiceNumber,
      customerId: bill.customerId,
      customerName: safeStr(bill.customerName, 100),
      customerPhone: safeStr(bill.customerPhone, 24),
      amount: payAmount,
      upiApp: safeStr(upiProof.upiApp || 'PhonePe', 40),
      utrRef: safeStr(upiProof.utrRef || '', 64),
      imageDataUrl: upiProof.imageDataUrl,
      note: safeStr(upiProof.note || note || '', 180),
      createdAt: serverTimestamp(),
    });
  }

  if (customer) {
    batch.update(doc(db, 'customers', customer.id), {
      totalDue: roundMoney(Math.max(0, customer.totalDue - payAmount)),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bills/${bill.id}`);
  }
}

export async function markBillSent(params: {
  bill: Bill;
  channel: Exclude<DeliveryChannel, 'none'>;
  customerPhone: string;
}): Promise<void> {
  const path = `bills/${params.bill.id}`;
  try {
    await updateDoc(doc(db, 'bills', params.bill.id), {
      deliveryStatus: 'sent',
      deliveryChannel: params.channel,
      sentCount: params.bill.sentCount + 1,
      customerPhone: safeStr(params.customerPhone, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Explicit user action only: seeds 10 sample records (7 products across categories + 3 customers)
export async function seedStarterShopData(uid: string): Promise<void> {
  const batch = writeBatch(db);

  const starterProducts: ProductInput[] = [
    {
      name: 'Basmati Rice (5 kg)',
      category: 'General & Grocery',
      unit: 'bag',
      costPrice: 410,
      price: 540,
      stock: 28,
      lowStockThreshold: 6,
      barcode: '890101001',
    },
    {
      name: 'Classic Spiral Notebook (A4)',
      category: 'Stationery & Office',
      unit: 'pcs',
      costPrice: 55,
      price: 90,
      stock: 45,
      lowStockThreshold: 10,
      barcode: '890101002',
    },
    {
      name: 'Vitamin C Face Serum (30 ml)',
      category: 'Beauty & Cosmetics',
      unit: 'bottle',
      costPrice: 240,
      price: 399,
      stock: 4,
      lowStockThreshold: 6,
      barcode: '890201001',
    },
    {
      name: 'Gel Pen Pack (10 pcs)',
      category: 'Stationery & Office',
      unit: 'pack',
      costPrice: 65,
      price: 110,
      stock: 30,
      lowStockThreshold: 8,
      barcode: '890201002',
    },
    {
      name: 'Assam Leaf Tea (500 g)',
      category: 'Beverages & Snacks',
      unit: 'pack',
      costPrice: 175,
      price: 245,
      stock: 5,
      lowStockThreshold: 8,
      barcode: '890301001',
    },
    {
      name: 'Ceramic Serving Mug',
      category: 'Home & Kitchen',
      unit: 'pcs',
      costPrice: 160,
      price: 295,
      stock: 14,
      lowStockThreshold: 4,
      barcode: '890301002',
    },
    {
      name: 'Botanical Hand Wash (500 ml)',
      category: 'Personal Care & Hygiene',
      unit: 'bottle',
      costPrice: 145,
      price: 225,
      stock: 22,
      lowStockThreshold: 6,
      barcode: '890401001',
    },
  ];

  const starterCustomers: CustomerInput[] = [
    {
      name: 'Ananya Sharma',
      phone: '+919820144210',
      email: 'ananya.sharma@example.com',
      address: '14 Park View Road, Indiranagar',
    },
    {
      name: 'Rohan Mehta',
      phone: '+919811277390',
      email: 'rohan.mehta@example.com',
      address: '82 Market Lane, Sector 18',
    },
    {
      name: 'Priya Nair',
      phone: '+919945033188',
      email: 'priya.nair@example.com',
      address: '9 Lakefront Enclave',
    },
  ];

  for (const prod of starterProducts) {
    const id = makeDocId('prod');
    batch.set(doc(db, 'products', id), {
      ownerId: uid,
      sku: internalSkuFromBarcode(prod.barcode),
      ...prod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const cust of starterCustomers) {
    const id = makeDocId('cust');
    batch.set(doc(db, 'customers', id), {
      ownerId: uid,
      ...cust,
      totalSpent: 0,
      totalDue: 0,
      billCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/starter_seed');
  }
}
