import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  ScanBarcode,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { getDefaultCategoryForBusiness, STORE_CATEGORIES } from '../lib/categories';
import { formatInvoiceNumber, formatMoney, isValidPhoneInput, roundMoney } from '../lib/format';
import type { GenerateBillInput, ProductInput } from '../lib/shopService';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ModalCloseButton } from './ModalCloseButton';
import { UpiProofCapture } from './UpiProofCapture';
import type {
  BillItem,
  Customer,
  DiscountType,
  PaymentMethod,
  Product,
  ShopProfile,
  UpiProofDraft,
} from '../types';

interface PosViewProps {
  uid: string;
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  onGenerateBill: (input: GenerateBillInput) => Promise<void>;
  onQuickCreateProduct: (input: ProductInput) => Promise<Product>;
}

const CUSTOM_CATEGORY_KEY = '__custom__';

export function PosView({
  uid,
  shop,
  products,
  customers,
  onGenerateBill,
  onQuickCreateProduct,
}: PosViewProps) {
  const defaultCategory = getDefaultCategoryForBusiness(shop.businessType);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [autoAddOnScan, setAutoAddOnScan] = useState(true);
  const [scannedMatch, setScannedMatch] = useState<Product | null>(null);
  const [scannedQty, setScannedQty] = useState(1);
  const [unmatchedBarcode, setUnmatchedBarcode] = useState<string | null>(null);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [useCustomCat, setUseCustomCat] = useState(false);
  const [quickForm, setQuickForm] = useState<ProductInput>({
    name: '',
    category: defaultCategory,
    unit: 'pcs',
    costPrice: 0,
    price: 0,
    stock: 1,
    lowStockThreshold: 5,
    barcode: '',
  });
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const [showCatalog, setShowCatalog] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [cart, setCart] = useState<BillItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('flat');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxRate, setTaxRate] = useState(String(shop.defaultTaxRate ?? 0));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [upiProof, setUpiProof] = useState<UpiProofDraft | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showCustomItem, setShowCustomItem] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!quickAddOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickAddOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickAddOpen]);

  const showToast = (msg: string) => {
    setScanToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setScanToast(null), 2800);
  };

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter]);

  const subtotal = useMemo(
    () => roundMoney(cart.reduce((sum, item) => sum + item.lineTotal, 0)),
    [cart],
  );
  const discNum = Math.max(0, Number(discountValue) || 0);
  const discountAmount = roundMoney(
    discountType === 'percent' ? (subtotal * Math.min(100, discNum)) / 100 : Math.min(subtotal, discNum),
  );
  const taxable = Math.max(0, roundMoney(subtotal - discountAmount));
  const taxRateNum = Math.min(100, Math.max(0, Number(taxRate) || 0));
  const taxAmount = roundMoney((taxable * taxRateNum) / 100);
  const grandTotal = roundMoney(taxable + taxAmount);

  const effectivePaid =
    paidAmountInput.trim() === ''
      ? paymentMethod === 'credit'
        ? 0
        : grandTotal
      : Math.min(grandTotal, Math.max(0, Number(paidAmountInput) || 0));
  const balanceDue = roundMoney(Math.max(0, grandTotal - effectivePaid));

  const addProductToCart = (product: Product, qtyToAdd = 1) => {
    setError(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        const nextQty = existing.qty + qtyToAdd;
        return prev.map((item) =>
          item.productId === product.id
            ? { ...item, qty: nextQty, lineTotal: roundMoney(nextQty * item.price) }
            : item,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          sku: product.barcode || 'ITEM',
          unit: product.unit,
          qty: qtyToAdd,
          price: product.price,
          lineTotal: roundMoney(qtyToAdd * product.price),
        },
      ];
    });
  };

  const resolveBarcode = (rawCode: string, fromCamera = false) => {
    const code = rawCode.trim();
    if (!code) return;
    setBarcodeInput(code);
    const lower = code.toLowerCase();

    const matched = products.find(
      (p) => p.barcode && p.barcode.trim().toLowerCase() === lower,
    );

    if (matched) {
      setScannedMatch(matched);
      setScannedQty(1);
      setUnmatchedBarcode(null);
      if (fromCamera && autoAddOnScan) {
        addProductToCart(matched, 1);
        showToast(`Added ${matched.name} (${formatMoney(matched.price, shop.currency)}) to bill.`);
      } else {
        showToast(`Loaded product details for ${matched.name}.`);
      }
    } else {
      setScannedMatch(null);
      setUnmatchedBarcode(code);
      setUseCustomCat(false);
      setQuickForm({
        name: '',
        category: defaultCategory,
        unit: 'pcs',
        costPrice: 0,
        price: 0,
        stock: 10,
        lowStockThreshold: 3,
        barcode: code,
      });
    }
  };

  const handleBarcodeLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resolveBarcode(barcodeInput, true);
  };

  const handleQuickAddSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickForm.name.trim()) {
      setQuickError('Enter a product name.');
      return;
    }
    if (!quickForm.category.trim()) {
      setQuickError('Select or enter a category.');
      return;
    }
    setQuickSaving(true);
    setQuickError(null);
    try {
      const created = await onQuickCreateProduct(quickForm);
      addProductToCart(created, 1);
      setScannedMatch(created);
      setUnmatchedBarcode(null);
      setQuickAddOpen(false);
      showToast(`Saved ${created.name} & added to bill.`);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(customPrice);
    const qty = Number(customQty);
    if (!customName.trim() || !Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty <= 0) {
      return;
    }
    const id = `custom_${Date.now().toString(36)}`;
    setCart((prev) => [
      ...prev,
      {
        productId: id,
        name: customName.trim().slice(0, 120),
        sku: 'ITEM',
        unit: 'pcs',
        qty,
        price: roundMoney(price),
        lineTotal: roundMoney(qty * price),
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    setShowCustomItem(false);
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, qty: nextQty, lineTotal: roundMoney(nextQty * item.price) }
          : item,
      ),
    );
  };

  const handleCustomerPick = (id: string) => {
    setSelectedCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
    } else {
      setCustomerName('');
      setCustomerPhone('');
    }
  };

  const missingCustomerName = !customerName.trim();
  const invalidCustomerPhone = !isValidPhoneInput(customerPhone);
  const missingUpiProof = paymentMethod === 'upi' && !upiProof?.imageDataUrl;
  const missingUpiAmount = paymentMethod === 'upi' && cart.length > 0 && grandTotal > 0 && effectivePaid <= 0;

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setError('Scan or add at least one item to generate a bill.');
      return;
    }
    if (missingCustomerName) {
      setError('Customer name is required to generate a bill.');
      return;
    }
    if (invalidCustomerPhone) {
      setError('Enter a valid customer mobile number (6–24 digits) to generate a bill.');
      return;
    }
    if (paymentMethod === 'upi' && !upiProof?.imageDataUrl) {
      setError('Please take or upload the UPI payment proof photo before generating the bill.');
      return;
    }
    if (paymentMethod === 'upi' && grandTotal > 0 && effectivePaid <= 0) {
      setError('Enter a UPI paid amount greater than 0, or switch to Udhar / Pay Later.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onGenerateBill({
        uid,
        shop,
        products,
        existingCustomers: customers,
        customerIdOverride: selectedCustomerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        items: cart,
        discountType,
        discountValue: discNum,
        taxRate: taxRateNum,
        paidAmount: effectivePaid,
        paymentMethod,
        notes: notes.trim(),
        upiProof: paymentMethod === 'upi' ? upiProof : null,
      });
      setCart([]);
      setScannedMatch(null);
      setUnmatchedBarcode(null);
      setBarcodeInput('');
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setDiscountValue('0');
      setPaidAmountInput('');
      setUpiProof(null);
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate bill.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Barcode-First Product Lookup & Details */}
      <div className="xl:col-span-7 space-y-5">
        <section className="rounded-2xl bg-[#0F1D19] text-white p-5 sm:p-6 shadow-lg border border-[#1E332C] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                Scan barcode to bill
              </h2>
              <p className="text-xs text-white/70 mt-0.5">
                Scan any product barcode to pull its category, price, and stock straight into the bill.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-[#0F1D19] bg-[#6EE7B7] hover:bg-[#34D399] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4" />
              Open Scanner
            </button>
          </div>

          <form onSubmit={handleBarcodeLookupSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <ScanBarcode className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setBarcodeInput(val);
                  if (!val.trim()) setUnmatchedBarcode(null);
                }}
                placeholder="Type or scan barcode number and press Enter..."
                className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono bg-white/10 border border-white/15 rounded-xl text-white placeholder:text-white/45 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-[#6EE7B7]/40 focus:border-[#6EE7B7]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/15 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Find item
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoAddOnScan}
                onChange={(e) => setAutoAddOnScan(e.target.checked)}
                className="rounded accent-[#34D399] w-4 h-4 cursor-pointer"
              />
              Auto-add item to bill immediately on scan
            </label>
            <button
              type="button"
              onClick={() => setShowCustomItem((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6EE7B7] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add custom item
            </button>
          </div>
        </section>

        {scanToast && (
          <div className="px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-sm font-medium text-[#065F46] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{scanToast}</span>
          </div>
        )}

        {showCustomItem && (
          <form
            onSubmit={handleAddCustomItem}
            className="card-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Custom item name"
              className="sm:col-span-5 px-3 py-2 text-sm border border-[#CFD8D5] rounded-xl"
            />
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              placeholder="Price"
              className="sm:col-span-3 px-3 py-2 text-sm font-mono border border-[#CFD8D5] rounded-xl"
            />
            <input
              type="number"
              required
              min="0.01"
              step="any"
              value={customQty}
              onChange={(e) => setCustomQty(e.target.value)}
              placeholder="Qty"
              className="sm:col-span-2 px-3 py-2 text-sm font-mono border border-[#CFD8D5] rounded-xl"
            />
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 text-xs font-semibold btn-primary rounded-xl cursor-pointer"
            >
              Add
            </button>
          </form>
        )}

        {/* Scanned Product Details Card */}
        {scannedMatch ? (
          <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0E5A46] inline-flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4" />
                  Scanned product details
                </p>
                <h3 className="text-xl font-bold text-[#0F1D19] mt-1">{scannedMatch.name}</h3>
                <p className="text-xs text-[#52625D] mt-0.5">
                  {scannedMatch.category}
                  {scannedMatch.barcode ? ` · Barcode ${scannedMatch.barcode}` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0F1D19]">
                  {formatMoney(scannedMatch.price, shop.currency)}
                </p>
                <p
                  className={`text-xs font-semibold mt-0.5 ${
                    scannedMatch.stock <= 0
                      ? 'text-[#B91C1C]'
                      : scannedMatch.stock <= scannedMatch.lowStockThreshold
                        ? 'text-[#B45309]'
                        : 'text-[#15803D]'
                  }`}
                >
                  {scannedMatch.stock} {scannedMatch.unit} in stock
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6ECEA]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#52625D]">Qty:</span>
                <button
                  type="button"
                  onClick={() => setScannedQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 flex items-center justify-center rounded-xl border border-[#CFD8D5] text-[#0F1D19] hover:bg-[#EFF3F1] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={scannedQty}
                  onChange={(e) => setScannedQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 text-center py-2 text-sm font-mono font-semibold border border-[#CFD8D5] rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setScannedQty((q) => q + 1)}
                  className="w-9 h-9 flex items-center justify-center rounded-xl border border-[#CFD8D5] text-[#0F1D19] hover:bg-[#EFF3F1] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  addProductToCart(scannedMatch, scannedQty);
                  showToast(`Added ${scannedQty} × ${scannedMatch.name} to bill.`);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold btn-primary rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add to Bill ({formatMoney(scannedMatch.price * scannedQty, shop.currency)})
              </button>
            </div>
          </div>
        ) : unmatchedBarcode ? (
          <div className="bg-[#FFFBEB] border border-[#F5D0A9] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#78350F]">
                No product found for barcode{' '}
                <span className="font-mono">{unmatchedBarcode}</span>
              </p>
              <p className="text-xs text-[#92400E] mt-1">
                Save it directly into your inventory and it will be added to this bill right away.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setQuickError(null);
                setQuickAddOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product &amp; Bill
            </button>
          </div>
        ) : (
          <div className="card-surface rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#0E5A46]/10 text-[#0E5A46] flex items-center justify-center mx-auto mb-3">
              <ScanBarcode className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[#0F1D19]">Waiting for barcode scan</p>
            <p className="text-xs text-[#52625D] mt-1 max-w-sm mx-auto leading-relaxed">
              Scan a product above (or enter its barcode) to display its details and add it to the
              bill.
            </p>
          </div>
        )}

        {/* Collapsible Full Inventory Lookup */}
        <div className="card-surface rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCatalog((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-[#0F1D19]">
              Browse saved catalog ({products.length} {products.length === 1 ? 'item' : 'items'})
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52625D]">
              {showCatalog ? 'Hide' : 'Show'}
              {showCatalog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {showCatalog && (
            <div className="p-4 pt-3 border-t border-[#E6ECEA] space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6B7A75] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter catalog by name, category, barcode..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#F6F8F7] border border-[#DCE2E0] rounded-xl text-[#0F1D19] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === cat
                          ? 'bg-[#0F1D19] text-white'
                          : 'text-[#52625D] hover:bg-[#EFF3F1]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <p className="text-xs text-[#6B7A75] py-6 text-center">No matching products.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {filteredProducts.map((product) => {
                    const inCart = cart.find((c) => c.productId === product.id);
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          addProductToCart(product, 1);
                          setScannedMatch(product);
                          showToast(`Added ${product.name} to bill.`);
                        }}
                        className={`text-left border rounded-xl p-3 transition-colors cursor-pointer ${
                          inCart
                            ? 'border-[#0E5A46] bg-[#0E5A46]/[0.03]'
                            : 'border-[#E6ECEA] hover:border-[#B6C4BF] bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#6B7A75] truncate">
                            {product.category}
                          </span>
                          {inCart && (
                            <span className="text-xs font-mono font-bold text-[#0E5A46]">
                              ×{inCart.qty}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#0F1D19] mt-1 truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="text-xs font-mono font-bold text-[#0F1D19]">
                            {formatMoney(product.price, shop.currency)}
                          </span>
                          <span className="text-[11px] font-mono text-[#6B7A75]">
                            {product.stock} {product.unit}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Full Bill Builder */}
      <form
        onSubmit={(e) => void handleSubmitBill(e)}
        className="xl:col-span-5 card-surface rounded-2xl flex flex-col overflow-hidden xl:sticky xl:top-20"
      >
        <div className="px-5 py-4 border-b border-[#E6ECEA] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0F1D19]">Current Bill</h2>
            <p className="text-xs font-mono text-[#6B7A75]">
              Next #{formatInvoiceNumber(shop.invoicePrefix, shop.nextInvoiceNumber)}
            </p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Customer Details & Direct-Send Phone */}
        <div className="px-5 py-4 border-b border-[#E6ECEA] space-y-3 bg-[#F8FAF9]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F1D19] inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-[#0E5A46]" />
              Customer &amp; Mobile <span className="text-[#B91C1C]">*</span>
            </span>
            {customers.length > 0 && (
              <select
                value={selectedCustomerId}
                onChange={(e) => {
                  handleCustomerPick(e.target.value);
                  setError(null);
                }}
                className="text-xs bg-white border border-[#CFD8D5] rounded-lg px-2 py-1 text-[#2E3C38] max-w-[180px]"
              >
                <option value="">Saved customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setSelectedCustomerId('');
                  if (e.target.value.trim()) setError(null);
                }}
                placeholder="Customer name *"
                aria-label="Customer name (required)"
                maxLength={100}
                className={`w-full px-3 py-2 text-sm bg-white border rounded-xl text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 ${
                  cart.length > 0 && missingCustomerName
                    ? 'border-[#E5B87B] bg-[#FFFBEB]/60'
                    : 'border-[#CFD8D5]'
                }`}
              />
            </div>
            <div>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  setSelectedCustomerId('');
                  if (isValidPhoneInput(e.target.value)) setError(null);
                }}
                placeholder="Mobile no. * (e.g. +91 98201...)"
                aria-label="Customer mobile number (required)"
                maxLength={24}
                className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-xl text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 ${
                  cart.length > 0 && invalidCustomerPhone
                    ? 'border-[#E5B87B] bg-[#FFFBEB]/60'
                    : 'border-[#CFD8D5]'
                }`}
              />
            </div>
          </div>
          {cart.length > 0 && (missingCustomerName || invalidCustomerPhone) && (
            <p className="text-[11px] font-medium text-[#92400E]">
              Customer name and valid mobile number are required to generate the bill.
            </p>
          )}
        </div>

        {/* Cart Line Items */}
        <div className="px-5 py-3 max-h-[240px] overflow-y-auto divide-y divide-[#EFF3F1]">
          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B7A75]">
              Scan a product barcode to add items to this bill.
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.productId} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0F1D19] truncate">{item.name}</p>
                  <p className="text-xs font-mono text-[#6B7A75]">
                    {formatMoney(item.price, shop.currency)} / {item.unit}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, item.qty - 1)}
                    aria-label="Decrease quantity"
                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#DCE2E0] text-[#33443F] hover:bg-[#EFF3F1] cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={item.qty}
                    onChange={(e) => updateCartQty(item.productId, Number(e.target.value) || 0)}
                    className="w-12 text-center text-xs font-mono tabular-nums py-1 border border-[#DCE2E0] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, item.qty + 1)}
                    aria-label="Increase quantity"
                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#DCE2E0] text-[#33443F] hover:bg-[#EFF3F1] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <div className="text-right min-w-[76px] shrink-0">
                  <p className="text-sm font-mono tabular-nums font-semibold text-[#0F1D19]">
                    {formatMoney(item.lineTotal, shop.currency)}
                  </p>
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, 0)}
                    aria-label="Remove item"
                    className="text-[#8E9B96] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3 inline" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Discount, Tax, Payment & UPI Photo Proof */}
        <div className="px-5 py-4 border-t border-[#E6ECEA] space-y-3 bg-[#F8FAF9]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#52625D] mb-1">Discount</label>
              <div className="flex">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#CFD8D5] rounded-l-xl"
                />
                <button
                  type="button"
                  onClick={() => setDiscountType((t) => (t === 'flat' ? 'percent' : 'flat'))}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-[#E7ECEA] border border-l-0 border-[#CFD8D5] rounded-r-xl text-[#0F1D19] cursor-pointer"
                >
                  {discountType === 'percent' ? '%' : shop.currency}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#52625D] mb-1">Tax rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#CFD8D5] rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-[#52625D]">Payment method</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'upi', label: 'UPI / QR', sub: 'Proof required' },
                  { id: 'cash', label: 'Cash', sub: 'Paid now' },
                  { id: 'card', label: 'Card', sub: 'Debit / Credit' },
                  { id: 'bank_transfer', label: 'Bank', sub: 'Transfer' },
                  { id: 'credit', label: 'Udhar / Pay Later', sub: 'Save as due' },
                ] as const
              ).map((opt) => {
                const active = paymentMethod === opt.id;
                const isUdhar = opt.id === 'credit';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(opt.id);
                      if (opt.id === 'credit') setPaidAmountInput('0');
                      else setPaidAmountInput('');
                      if (opt.id !== 'upi') {
                        setUpiProof(null);
                        setError(null);
                      }
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      isUdhar ? 'col-span-2 sm:col-span-2' : ''
                    } ${
                      active
                        ? isUdhar
                          ? 'bg-[#B45309] border-[#B45309] text-white'
                          : 'bg-[#0F1D19] border-[#0F1D19] text-white'
                        : isUdhar
                          ? 'bg-[#FFFBEB] border-[#E5C28E] text-[#78350F] hover:border-[#B45309]'
                          : 'bg-white border-[#CFD8D5] text-[#0F1D19] hover:border-[#8FA39C]'
                    }`}
                  >
                    <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                    <p
                      className={`text-[10px] leading-tight mt-0.5 ${
                        active
                          ? 'text-white/75'
                          : isUdhar
                            ? 'text-[#92400E]'
                            : 'text-[#6B7A75]'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'credit' && (
              <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#F5D0A9] rounded-xl px-3 py-2">
                Recorded under <span className="font-semibold">Udhar / Pay Later</span>. Enter the
                customer&rsquo;s name and phone above to track their pending balance and send
                reminders.
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <label className="text-xs text-[#52625D] whitespace-nowrap">
                {paymentMethod === 'credit' ? 'Advance paid now (optional)' : 'Amount paid now'}
              </label>
              <input
                type="number"
                min="0"
                max={grandTotal}
                step="0.01"
                value={paidAmountInput}
                onChange={(e) => setPaidAmountInput(e.target.value)}
                placeholder={paymentMethod === 'credit' ? '0.00' : String(grandTotal)}
                className="w-36 px-2.5 py-1.5 text-xs font-mono text-right bg-white border border-[#CFD8D5] rounded-xl"
              />
            </div>
          </div>

          {/* UPI Payment Photo Proof Upload (PhonePe, GPay, Paytm, etc.) */}
          {paymentMethod === 'upi' && (
            <div className="space-y-2">
              {shop.upiId && (
                <p className="text-[11px] font-medium text-[#0E5A46]">
                  Owner UPI ID: <span className="font-mono font-semibold">{shop.upiId}</span>
                </p>
              )}
              <UpiProofCapture
                value={upiProof}
                onChange={(next) => {
                  setUpiProof(next);
                  if (next?.imageDataUrl) setError(null);
                }}
                compact
                required
              />
            </div>
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={240}
            placeholder="Optional note printed on bill..."
            className="w-full px-3 py-1.5 text-xs bg-white border border-[#CFD8D5] rounded-xl"
          />

          <div className="border-t border-[#DCE2E0] pt-3 space-y-1 text-xs">
            <div className="flex justify-between text-[#52625D]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(subtotal, shop.currency)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#15803D]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(discountAmount, shop.currency)}
                </span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-[#52625D]">
                <span>Tax ({taxRateNum}%)</span>
                <span className="font-mono tabular-nums">{formatMoney(taxAmount, shop.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-[#0F1D19] pt-1.5">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatMoney(grandTotal, shop.currency)}</span>
            </div>
            {balanceDue > 0 && (
              <div className="flex justify-between text-xs font-semibold text-[#B45309]">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">{formatMoney(balanceDue, shop.currency)}</span>
              </div>
            )}
          </div>

          {error && <p className="text-xs font-medium text-[#B91C1C]">{error}</p>}

          <button
            type="submit"
            disabled={
              submitting ||
              cart.length === 0 ||
              missingCustomerName ||
              invalidCustomerPhone ||
              missingUpiProof ||
              missingUpiAmount
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold btn-primary disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ReceiptText className="w-4 h-4" />
            {submitting
              ? 'Generating bill...'
              : cart.length > 0 && (missingCustomerName || invalidCustomerPhone)
                ? 'Enter Name & Mobile to Bill'
                : missingUpiProof && cart.length > 0
                  ? 'Upload UPI Proof to Generate Bill'
                  : 'Generate Full Bill & Send'}
          </button>
        </div>
      </form>

      <BarcodeScannerModal
        open={scannerOpen}
        title="Scan Item for Bill"
        subtitle={
          autoAddOnScan
            ? 'Scanned items load details & add straight to bill'
            : 'Scanned items load details so you can choose quantity'
        }
        keepOpenOnScan={autoAddOnScan}
        onScan={(code) => resolveBarcode(code, true)}
        onClose={() => setScannerOpen(false)}
      />

      {/* Quick Add New Scanned Product Modal (no SKU, full store category picker) */}
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add scanned product"
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
            onClick={() => setQuickAddOpen(false)}
          />
          <form
            onSubmit={(e) => void handleQuickAddSave(e)}
            className="relative z-10 w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl border border-[#DCE2E0] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
              <div>
                <h3 className="text-base font-bold text-[#0F1D19]">Add New Scanned Product</h3>
                <p className="text-xs font-mono text-[#52625D]">Barcode {quickForm.barcode}</p>
              </div>
              <ModalCloseButton onClick={() => setQuickAddOpen(false)} label="Close quick add" />
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">Item name</label>
                <input
                  type="text"
                  required
                  value={quickForm.name}
                  onChange={(e) => setQuickForm({ ...quickForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">Category</label>
                <select
                  value={useCustomCat ? CUSTOM_CATEGORY_KEY : quickForm.category}
                  onChange={(e) => {
                    if (e.target.value === CUSTOM_CATEGORY_KEY) {
                      setUseCustomCat(true);
                      setQuickForm({ ...quickForm, category: '' });
                    } else {
                      setUseCustomCat(false);
                      setQuickForm({ ...quickForm, category: e.target.value });
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFD8D5] rounded-xl"
                >
                  {STORE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value={CUSTOM_CATEGORY_KEY}>Other / Custom category...</option>
                </select>
                {useCustomCat && (
                  <input
                    type="text"
                    required
                    value={quickForm.category}
                    onChange={(e) => setQuickForm({ ...quickForm, category: e.target.value })}
                    placeholder="Enter custom category"
                    className="mt-2 w-full px-3.5 py-2 text-sm border border-[#CFD8D5] rounded-xl"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Selling price
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={quickForm.price}
                    onChange={(e) => setQuickForm({ ...quickForm, price: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Stock qty
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={quickForm.stock}
                    onChange={(e) => setQuickForm({ ...quickForm, stock: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={quickForm.unit}
                  onChange={(e) => setQuickForm({ ...quickForm, unit: e.target.value })}
                  placeholder="pcs, kg, pack..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl"
                />
              </div>
              {quickError && <p className="text-xs text-[#B91C1C]">{quickError}</p>}
            </div>
            <div className="sticky bottom-0 flex items-center justify-end gap-2 px-5 py-4 bg-[#F6F8F7] border-t border-[#E6ECEA] shrink-0">
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#52625D] hover:bg-[#E7ECEA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quickSaving}
                className="px-4 py-2 text-sm font-semibold btn-primary disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {quickSaving ? 'Saving...' : 'Save & Add to Bill'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
