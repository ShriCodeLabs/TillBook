import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BellRing,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  ReceiptText,
  ScanBarcode,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { BillDispatchDrawer, InvoicePaper } from './components/BillDispatchDrawer';
import { BillsView } from './components/BillsView';
import { BusinessTypeModal } from './components/BusinessTypeModal';
import { CustomersView } from './components/CustomersView';
import { InventoryView } from './components/InventoryView';
import { ModalCloseButton } from './components/ModalCloseButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PosView } from './components/PosView';
import { SettingsView } from './components/SettingsView';
import { SignInScreen } from './components/SignInScreen';
import { UdharReminderModal } from './components/UdharReminderModal';
import { auth, googleProvider, isOfflineFirestoreError } from './lib/firebase';
import {
  exportOfflineBackupJson,
  getSavedAppMode,
  loadOfflineData,
  OFFLINE_UID,
  offlineAdjustStock,
  offlineCreateCustomer,
  offlineCreateProduct,
  offlineDeleteCustomer,
  offlineDeleteProduct,
  offlineDeleteProof,
  offlineGenerateBill,
  offlineMarkBillSent,
  offlineRecordPayment,
  offlineSaveBusinessType,
  offlineSaveStandaloneProof,
  offlineUpdateCustomer,
  offlineUpdateProduct,
  offlineUpdateShopSettings,
  resetOfflineDemoData,
  setSavedAppMode,
  type OfflineHydratedData,
} from './lib/offlineStore';
import {
  adjustProductStock,
  createCustomer,
  createProduct,
  generateBillAtomic,
  loadAllShopData,
  markBillSent,
  recordBillPaymentAtomic,
  removeCustomer,
  removePaymentProof,
  removeProduct,
  saveShopBusinessType,
  saveStandalonePaymentProof,
  seedStarterShopData,
  updateCustomer,
  updateProduct,
  updateShopSettings,
  type CustomerInput,
  type GenerateBillInput,
  type ProductInput,
  type UpdateShopInput,
} from './lib/shopService';
import type {
  Bill,
  Customer,
  DeliveryChannel,
  NavTab,
  PaymentProof,
  PaymentRecord,
  Product,
  SettledPaymentMethod,
  ShopProfile,
  UpiProofDraft,
} from './types';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pos', label: 'New Bill', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'bills', label: 'Sales & Bills', icon: ReceiptText },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const PAGE_TITLES: Record<NavTab, string> = {
  overview: 'Overview',
  pos: 'Checkout & Billing',
  inventory: 'Inventory',
  bills: 'Sales & Bills',
  customers: 'Customers',
  settings: 'Shop Settings',
};

export default function App() {
  const [offlineMode, setOfflineMode] = useState<boolean>(() => getSavedAppMode() === 'offline');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paymentProofs, setPaymentProofs] = useState<PaymentProof[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeBillId, setActiveBillId] = useState<string | null>(null);
  const [autoOpenPayment, setAutoOpenPayment] = useState(false);
  const [udharReminderOpen, setUdharReminderOpen] = useState(false);
  const [billsInitialSearch, setBillsInitialSearch] = useState('');
  const [seeding, setSeeding] = useState(false);

  const activeBill = bills.find((b) => b.id === activeBillId) ?? null;
  const activeUid = offlineMode ? OFFLINE_UID : user?.uid ?? '';
  const pendingUdharBills = bills
    .filter((b) => b.dueAmount > 0)
    .slice()
    .sort((a, b) => {
      const at =
        a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const bt =
        b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return at - bt;
    });

  const applyHydrated = useCallback((data: OfflineHydratedData) => {
    setShop(data.shop);
    setProducts(data.products);
    setCustomers(data.customers);
    setBills(data.bills);
    setPayments(data.payments);
    setPaymentProofs(data.paymentProofs);
  }, []);

  const maybeShowUdharPrompt = useCallback((uidKey: string, data: OfflineHydratedData) => {
    try {
      const key = `tillbook_udhar_prompted_${uidKey}`;
      const hasPending = data.bills.some((b) => b.dueAmount > 0);
      if (hasPending && data.shop.businessOnboardingCompleted && !sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        setUdharReminderOpen(true);
      }
    } catch {
      // sessionStorage optional
    }
  }, []);

  useEffect(() => {
    if (offlineMode) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [offlineMode]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const refreshData = useCallback(
    async (currentUser: User) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const data = await loadAllShopData(
          currentUser.uid,
          currentUser.email ?? '',
          currentUser.displayName ?? '',
        );
        applyHydrated(data);
        maybeShowUdharPrompt(currentUser.uid, data);
        return data;
      } catch (err) {
        let msg = err instanceof Error ? err.message : 'Unable to load shop data.';
        try {
          const parsed = JSON.parse(msg) as { error?: string };
          if (parsed?.error) msg = parsed.error;
        } catch {
          // leave as-is
        }
        if (isOfflineFirestoreError(err) || isOfflineFirestoreError(msg)) {
          setDataError(
            'Could not reach cloud storage right now. Check your internet connection, retry, or continue in Offline Mode stored directly on this device.',
          );
        } else {
          setDataError(msg);
        }
        return null;
      } finally {
        setLoadingData(false);
      }
    },
    [applyHydrated, maybeShowUdharPrompt],
  );

  useEffect(() => {
    if (offlineMode) {
      setDataError(null);
      const data = loadOfflineData();
      applyHydrated(data);
      maybeShowUdharPrompt(OFFLINE_UID, data);
      return;
    }
    if (!authReady) return;
    if (user) {
      void refreshData(user);
    } else {
      setShop(null);
      setProducts([]);
      setCustomers([]);
      setBills([]);
      setPayments([]);
      setPaymentProofs([]);
      setActiveBillId(null);
    }
  }, [offlineMode, authReady, user, refreshData, applyHydrated, maybeShowUdharPrompt]);

  const handleStartOffline = () => {
    setSavedAppMode('offline');
    setAuthError(null);
    setActiveTab('overview');
    setOfflineMode(true);
  };

  const handleSwitchToCloud = () => {
    setSavedAppMode('cloud');
    setActiveBillId(null);
    setAutoOpenPayment(false);
    setUdharReminderOpen(false);
    setOfflineMode(false);
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      setSavedAppMode('cloud');
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (offlineMode) {
      handleSwitchToCloud();
      return;
    }
    await signOut(auth);
  };

  const handleResetDemoData = () => {
    const fresh = resetOfflineDemoData();
    applyHydrated(fresh);
    setActiveBillId(null);
    setAutoOpenPayment(false);
    setUdharReminderOpen(false);
  };

  const handleSeedStarter = async () => {
    if (offlineMode) {
      handleResetDemoData();
      return;
    }
    if (!user) return;
    setSeeding(true);
    try {
      await seedStarterShopData(user.uid);
      await refreshData(user);
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (input: UpdateShopInput) => {
    if (offlineMode) {
      applyHydrated(offlineUpdateShopSettings(input));
      return;
    }
    if (!user) return;
    await updateShopSettings(user.uid, input);
    await refreshData(user);
  };

  const handleCreateProduct = async (input: ProductInput) => {
    if (offlineMode) {
      applyHydrated(offlineCreateProduct(input).data);
      return;
    }
    if (!user) return;
    await createProduct(user.uid, input);
    await refreshData(user);
  };

  const handleQuickCreateProduct = async (input: ProductInput): Promise<Product> => {
    if (offlineMode) {
      const { data, productId } = offlineCreateProduct(input);
      applyHydrated(data);
      const found = data.products.find((p) => p.id === productId);
      if (found) return found;
      throw new Error('Could not load saved product.');
    }
    if (!user) throw new Error('Not signed in');
    const newId = await createProduct(user.uid, input);
    const refreshed = await refreshData(user);
    const found = refreshed?.products.find((p) => p.id === newId);
    if (found) return found;
    return {
      id: newId,
      ownerId: user.uid,
      sku: input.barcode.trim() || 'ITEM',
      ...input,
      createdAt: null,
      updatedAt: null,
    };
  };

  const handleUpdateProduct = async (productId: string, input: ProductInput) => {
    if (offlineMode) {
      applyHydrated(offlineUpdateProduct(productId, input));
      return;
    }
    if (!user) return;
    await updateProduct(productId, input);
    await refreshData(user);
  };

  const handleAdjustStock = async (product: Product, nextStock: number) => {
    if (offlineMode) {
      applyHydrated(offlineAdjustStock(product.id, nextStock));
      return;
    }
    if (!user) return;
    setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, stock: nextStock } : p)));
    try {
      await adjustProductStock(product.id, nextStock);
    } catch {
      await refreshData(user);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (offlineMode) {
      applyHydrated(offlineDeleteProduct(product.id));
      return;
    }
    if (!user) return;
    await removeProduct(product.id);
    setProducts((prev) => prev.filter((p) => p.id !== product.id));
  };

  const handleCreateCustomer = async (input: CustomerInput) => {
    if (offlineMode) {
      applyHydrated(offlineCreateCustomer(input));
      return;
    }
    if (!user) return;
    await createCustomer(user.uid, input);
    await refreshData(user);
  };

  const handleUpdateCustomer = async (customerId: string, input: CustomerInput) => {
    if (offlineMode) {
      applyHydrated(offlineUpdateCustomer(customerId, input));
      return;
    }
    if (!user) return;
    await updateCustomer(customerId, input);
    await refreshData(user);
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    if (offlineMode) {
      applyHydrated(offlineDeleteCustomer(customer.id));
      return;
    }
    if (!user) return;
    await removeCustomer(customer.id);
    setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
  };

  const handleGenerateBill = async (input: GenerateBillInput) => {
    if (offlineMode) {
      const { data, billId } = offlineGenerateBill({
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerIdOverride: input.customerIdOverride,
        items: input.items,
        discountType: input.discountType,
        discountValue: input.discountValue,
        taxRate: input.taxRate,
        paidAmount: input.paidAmount,
        paymentMethod: input.paymentMethod,
        notes: input.notes,
        upiProof: input.upiProof,
      });
      applyHydrated(data);
      setActiveBillId(billId);
      return;
    }
    if (!user) return;
    const { billId } = await generateBillAtomic(input);
    const refreshed = await refreshData(user);
    if (refreshed) {
      setActiveBillId(billId);
    }
  };

  const handleMarkSent = async (
    bill: Bill,
    channel: Exclude<DeliveryChannel, 'none'>,
    phone: string,
  ) => {
    if (offlineMode) {
      applyHydrated(offlineMarkBillSent(bill.id, channel, phone));
      return;
    }
    if (!user) return;
    await markBillSent({ bill, channel, customerPhone: phone });
    setBills((prev) =>
      prev.map((b) =>
        b.id === bill.id
          ? {
              ...b,
              deliveryStatus: 'sent',
              deliveryChannel: channel,
              sentCount: b.sentCount + 1,
              customerPhone: phone || b.customerPhone,
            }
          : b,
      ),
    );
  };

  const handleCollectPayment = async (
    bill: Bill,
    amount: number,
    method: SettledPaymentMethod,
    note: string,
    upiProof?: UpiProofDraft | null,
  ) => {
    if (offlineMode) {
      applyHydrated(
        offlineRecordPayment({ billId: bill.id, amount, method, note, upiProof }),
      );
      return;
    }
    if (!user) return;
    const customer = customers.find((c) => c.id === bill.customerId);
    await recordBillPaymentAtomic({
      uid: user.uid,
      bill,
      customer,
      amount,
      method,
      note,
      upiProof,
    });
    await refreshData(user);
  };

  const handleSaveStandaloneProof = async (
    bill: Bill,
    amount: number,
    upiProof: UpiProofDraft,
  ) => {
    if (offlineMode) {
      applyHydrated(offlineSaveStandaloneProof(bill, amount, upiProof));
      return;
    }
    if (!user) return;
    await saveStandalonePaymentProof({ uid: user.uid, bill, amount, upiProof });
    await refreshData(user);
  };

  const handleDeleteProof = async (proofId: string) => {
    if (offlineMode) {
      applyHydrated(offlineDeleteProof(proofId));
      return;
    }
    if (!user) return;
    await removePaymentProof(proofId);
    setPaymentProofs((prev) => prev.filter((p) => p.id !== proofId));
  };

  const handleConfirmBusinessType = async (businessType: string, shopName: string) => {
    if (offlineMode) {
      const updated = offlineSaveBusinessType(businessType, shopName);
      applyHydrated(updated);
      maybeShowUdharPrompt(OFFLINE_UID, updated);
      return;
    }
    if (!user) return;
    await saveShopBusinessType(user.uid, businessType, shopName);
    await refreshData(user);
  };

  const handleSkipBusinessType = async () => {
    if (offlineMode) {
      const updated = offlineSaveBusinessType('all_in_one');
      applyHydrated(updated);
      maybeShowUdharPrompt(OFFLINE_UID, updated);
      return;
    }
    if (!user) return;
    await saveShopBusinessType(user.uid, 'all_in_one');
    await refreshData(user);
  };

  if (!offlineMode && !authReady) {
    return (
      <div className="min-h-screen bg-[#F3F5F4] flex items-center justify-center">
        <div className="text-sm font-semibold text-[#0F1D19]">Loading Tillbook...</div>
      </div>
    );
  }

  if (!offlineMode && !user) {
    return (
      <SignInScreen
        onSignIn={() => void handleSignIn()}
        onStartOffline={handleStartOffline}
        loading={signingIn}
        error={authError}
      />
    );
  }

  const navigateTo = (tab: NavTab) => {
    if (tab !== 'bills') setBillsInitialSearch('');
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const ownerLabel = offlineMode ? 'Local Offline Device' : user?.displayName || 'Shop Owner';
  const ownerSub = offlineMode ? 'Stored on this phone' : user?.email || '';

  return (
    <>
      <div className="min-h-screen bg-[#F3F5F4] flex no-print">
        {/* Elevated Dark Forest-Slate Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0F1D19] text-white sticky top-0 h-screen">
          <div className="px-5 h-16 flex items-center gap-3 border-b border-white/10 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#6EE7B7]/15 text-[#6EE7B7] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0 truncate">
              {shop?.name || 'Tillbook'}
            </span>
          </div>

          <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1D352E] text-white shadow-inner'
                      : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#6EE7B7]' : 'text-white/55'}`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{ownerLabel}</p>
              <p className="text-[11px] text-white/55 truncate">{ownerSub}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title={offlineMode ? 'Exit offline mode' : 'Sign out'}
              aria-label={offlineMode ? 'Exit offline mode' : 'Sign out'}
              className="p-2 text-white/65 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Mobile Drawer with Sticky Prominent Close Button */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div
              className="absolute inset-0 bg-[#0F1D19]/60 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-[100dvh] flex flex-col shadow-2xl border-r border-[#DCE2E0]">
              <div className="px-5 h-16 flex items-center justify-between border-b border-[#E6ECEA] shrink-0">
                <span className="text-base font-bold text-[#0F1D19] truncate">
                  {shop?.name || 'Tillbook'}
                </span>
                <ModalCloseButton
                  onClick={() => setMobileMenuOpen(false)}
                  label="Close navigation menu"
                />
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigateTo(id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#0E5A46]/10 text-[#0E5A46]'
                          : 'text-[#52625D] hover:bg-[#F3F5F4] hover:text-[#0F1D19]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#E6ECEA] flex items-center justify-between gap-2 bg-[#F8FAF9]">
                <span className="text-xs text-[#52625D] truncate">{ownerSub || ownerLabel}</span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="text-xs font-semibold text-[#B91C1C] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {offlineMode ? 'Switch mode' : 'Sign out'}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E1E6E4] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-1 rounded-xl text-[#0F1D19] hover:bg-[#EFF3F1] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-bold tracking-tight text-[#0F1D19] whitespace-nowrap shrink-0 truncate">
                {PAGE_TITLES[activeTab]}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {pendingUdharBills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUdharReminderOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#E5C28E] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-[#B45309]" />
                  <span className="hidden sm:inline">Udhar Due</span>
                  <span className="font-mono font-bold">({pendingUdharBills.length})</span>
                </button>
              )}
              {activeTab !== 'pos' && (
                <button
                  type="button"
                  onClick={() => navigateTo('pos')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Bill
                </button>
              )}
            </div>
          </header>

          {/* Content Area */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {dataError && (
              <div className="mb-6 px-4 py-4 bg-[#FFFBEB] border border-[#E5C28E] rounded-2xl text-sm text-[#78350F] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="font-medium">{dataError}</p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {user && !offlineMode && (
                    <button
                      type="button"
                      onClick={() => void refreshData(user)}
                      className="px-3.5 py-2 text-xs font-semibold text-[#78350F] bg-white hover:bg-[#FEF3C7] border border-[#E5C28E] rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStartOffline}
                    className="px-3.5 py-2 text-xs font-semibold btn-primary rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Use Offline Mode
                  </button>
                </div>
              </div>
            )}

            {loadingData && !shop ? (
              <div className="space-y-5">
                <div className="h-32 bg-white border border-[#E1E6E4] rounded-2xl animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-28 bg-white border border-[#E1E6E4] rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
                <div className="h-72 bg-white border border-[#E1E6E4] rounded-2xl animate-pulse" />
              </div>
            ) : shop ? (
              <>
                {activeTab === 'overview' && (
                  <OverviewView
                    shop={shop}
                    products={products}
                    customers={customers}
                    bills={bills}
                    seeding={seeding}
                    onSeedStarter={handleSeedStarter}
                    onNavigate={navigateTo}
                    onOpenBill={(bill) => {
                      setAutoOpenPayment(false);
                      setActiveBillId(bill.id);
                    }}
                    onMarkBillPaid={(bill) => {
                      setAutoOpenPayment(true);
                      setActiveBillId(bill.id);
                    }}
                    onOpenUdharReminders={() => setUdharReminderOpen(true)}
                  />
                )}
                {activeTab === 'pos' && (
                  <PosView
                    uid={activeUid}
                    shop={shop}
                    products={products}
                    customers={customers}
                    onGenerateBill={handleGenerateBill}
                    onQuickCreateProduct={handleQuickCreateProduct}
                  />
                )}
                {activeTab === 'inventory' && (
                  <InventoryView
                    shop={shop}
                    products={products}
                    onCreateProduct={handleCreateProduct}
                    onUpdateProduct={handleUpdateProduct}
                    onAdjustStock={handleAdjustStock}
                    onDeleteProduct={handleDeleteProduct}
                  />
                )}
                {activeTab === 'bills' && (
                  <BillsView
                    key={billsInitialSearch || 'default'}
                    shop={shop}
                    bills={bills}
                    payments={payments}
                    initialSearch={billsInitialSearch}
                    onOpenBill={(bill) => setActiveBillId(bill.id)}
                  />
                )}
                {activeTab === 'customers' && (
                  <CustomersView
                    shop={shop}
                    customers={customers}
                    paymentProofs={paymentProofs}
                    onCreateCustomer={handleCreateCustomer}
                    onUpdateCustomer={handleUpdateCustomer}
                    onDeleteCustomer={handleDeleteCustomer}
                    onDeleteProof={handleDeleteProof}
                    onViewCustomerBills={(query) => {
                      setBillsInitialSearch(query);
                      setActiveTab('bills');
                    }}
                  />
                )}
                {activeTab === 'settings' && (
                  <SettingsView
                    shop={shop}
                    offlineMode={offlineMode}
                    onSave={handleSaveSettings}
                    onResetDemoData={handleResetDemoData}
                    onExportOfflineBackup={exportOfflineBackupJson}
                    onSwitchToCloud={handleSwitchToCloud}
                  />
                )}
              </>
            ) : null}
          </main>
        </div>

        {/* Full Bill Preview & Direct Send Drawer */}
        {shop && (
          <BillDispatchDrawer
            bill={activeBill}
            shop={shop}
            paymentProofs={paymentProofs}
            defaultShowPayment={autoOpenPayment}
            onClose={() => {
              setActiveBillId(null);
              setAutoOpenPayment(false);
            }}
            onMarkSent={handleMarkSent}
            onCollectPayment={handleCollectPayment}
            onSaveStandaloneProof={handleSaveStandaloneProof}
            onDeleteProof={handleDeleteProof}
          />
        )}

        {/* Udhar / Pay Later Check-In Reminder Modal */}
        {shop && (
          <UdharReminderModal
            open={udharReminderOpen && shop.businessOnboardingCompleted !== false}
            bills={pendingUdharBills}
            shop={shop}
            onMarkPaid={(bill) => {
              setUdharReminderOpen(false);
              setAutoOpenPayment(true);
              setActiveBillId(bill.id);
            }}
            onClose={() => setUdharReminderOpen(false)}
          />
        )}

        {/* First-login Business Type Onboarding Modal */}
        {shop && !shop.businessOnboardingCompleted && (
          <BusinessTypeModal
            initialShopName={shop.name}
            initialBusinessType={shop.businessType || 'all_in_one'}
            onConfirm={handleConfirmBusinessType}
            onSkip={handleSkipBusinessType}
          />
        )}
      </div>

      {/* Dedicated clean print-only invoice sheet */}
      {shop && activeBill && (
        <div className="hidden print-only-bill p-8 max-w-2xl mx-auto">
          <InvoicePaper bill={activeBill} shop={shop} />
        </div>
      )}

      {!offlineMode && <OfflineIndicator />}
    </>
  );
}
