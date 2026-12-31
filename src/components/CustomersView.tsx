import { useEffect, useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { buildPaymentReminderUrl } from '../lib/billing';
import { formatDateTime, formatMoney, isValidPhoneInput } from '../lib/format';
import type { CustomerInput } from '../lib/shopService';
import { ModalCloseButton } from './ModalCloseButton';
import type { Customer, PaymentProof, ShopProfile } from '../types';

interface CustomersViewProps {
  shop: ShopProfile;
  customers: Customer[];
  paymentProofs: PaymentProof[];
  onCreateCustomer: (input: CustomerInput) => Promise<void>;
  onUpdateCustomer: (customerId: string, input: CustomerInput) => Promise<void>;
  onDeleteCustomer: (customer: Customer) => Promise<void>;
  onDeleteProof: (proofId: string) => Promise<void>;
  onViewCustomerBills: (phoneOrName: string) => void;
}

const EMPTY_CUSTOMER: CustomerInput = {
  name: '',
  phone: '',
  email: '',
  address: '',
};

function normalizeDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function proofMatchesCustomer(proof: PaymentProof, customer: Customer): boolean {
  if (proof.customerId && proof.customerId === customer.id) return true;
  const cDigits = normalizeDigits(customer.phone);
  const pDigits = normalizeDigits(proof.customerPhone);
  return Boolean(cDigits && pDigits && cDigits === pDigits);
}

export function CustomersView({
  shop,
  customers,
  paymentProofs,
  onCreateCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onDeleteProof,
  onViewCustomerBills,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerInput>(EMPTY_CUSTOMER);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [proofsCustomer, setProofsCustomer] = useState<Customer | null>(null);
  const [lightboxProof, setLightboxProof] = useState<PaymentProof | null>(null);
  const [deletingProofId, setDeletingProofId] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen && !proofsCustomer && !lightboxProof) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxProof) {
        setLightboxProof(null);
      } else if (proofsCustomer) {
        setProofsCustomer(null);
      } else if (modalOpen) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, proofsCustomer, lightboxProof]);

  const proofCountsByCustomer = useMemo(() => {
    const map = new Map<string, number>();
    for (const customer of customers) {
      const count = paymentProofs.filter((proof) => proofMatchesCustomer(proof, customer)).length;
      map.set(customer.id, count);
    }
    return map;
  }, [customers, paymentProofs]);

  const activeCustomerProofs = useMemo(() => {
    if (!proofsCustomer) return [];
    return paymentProofs.filter((proof) => proofMatchesCustomer(proof, proofsCustomer));
  }, [proofsCustomer, paymentProofs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'due' && c.totalDue <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [customers, search, filter]);

  const totalDueSum = useMemo(
    () => customers.reduce((sum, c) => sum + c.totalDue, 0),
    [customers],
  );

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_CUSTOMER);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Customer name is required.');
      return;
    }
    if (!isValidPhoneInput(form.phone)) {
      setFormError('Enter a valid phone number (6–24 digits, optional + country code).');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await onUpdateCustomer(editing.id, form);
      } else {
        await onCreateCustomer(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProofClick = async (proof: PaymentProof) => {
    setDeletingProofId(proof.id);
    try {
      await onDeleteProof(proof.id);
      if (lightboxProof?.id === proof.id) {
        setLightboxProof(null);
      }
    } finally {
      setDeletingProofId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#6B7A75] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email..."
              className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#DCE2E0] rounded-xl w-full sm:w-64 text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#E7ECEA] rounded-xl">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'all'
                  ? 'bg-white text-[#0F1D19] shadow-xs'
                  : 'text-[#52625D] hover:text-[#0F1D19]'
              }`}
            >
              All ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('due')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'due'
                  ? 'bg-white text-[#0F1D19] shadow-xs'
                  : 'text-[#52625D] hover:text-[#0F1D19]'
              }`}
            >
              With Dues
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs text-[#52625D] whitespace-nowrap">
            Receivable:{' '}
            <span
              className={`font-mono font-semibold ${
                totalDueSum > 0 ? 'text-[#B45309]' : 'text-[#0F1D19]'
              }`}
            >
              {formatMoney(totalDueSum, shop.currency)}
            </span>
          </span>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#0F1D19]">No customers yet</p>
            <p className="text-xs text-[#52625D] mt-1">
              Customers are saved automatically when you bill with their phone number, or you can
              add them here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6ECEA] bg-[#F8FAF9] text-xs font-semibold text-[#52625D]">
                  <th className="py-3.5 px-5">Customer</th>
                  <th className="py-3.5 px-4">Phone Number</th>
                  <th className="py-3.5 px-4 text-right">Bills</th>
                  <th className="py-3.5 px-4 text-right">UPI Proofs</th>
                  <th className="py-3.5 px-4 text-right">Total Spent</th>
                  <th className="py-3.5 px-4 text-right">Balance Due</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1] text-sm">
                {filtered.map((customer) => {
                  const proofCount = proofCountsByCustomer.get(customer.id) ?? 0;
                  return (
                    <tr key={customer.id} className="hover:bg-[#F7FAF8] transition-colors">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => onViewCustomerBills(customer.phone || customer.name)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <p className="font-semibold text-[#0F1D19]">{customer.name}</p>
                          {customer.address && (
                            <p className="text-xs text-[#6B7A75] truncate max-w-[240px]">
                              {customer.address}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#33443F] whitespace-nowrap">
                        {customer.phone}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#52625D]">
                        {customer.billCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setProofsCustomer(customer)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            proofCount > 0
                              ? 'text-[#0E5A46] bg-[#0E5A46]/10 hover:bg-[#0E5A46]/15'
                              : 'text-[#6B7A75] hover:bg-[#EFF3F1]'
                          }`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span className="font-mono tabular-nums">{proofCount}</span>
                          <span className="hidden sm:inline">
                            {proofCount === 1 ? 'photo' : 'photos'}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#0F1D19] whitespace-nowrap">
                        {formatMoney(customer.totalSpent, shop.currency)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          customer.totalDue > 0 ? 'text-[#B91C1C]' : 'text-[#6B7A75]'
                        }`}
                      >
                        {formatMoney(customer.totalDue, shop.currency)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {customer.totalDue > 0 && (
                            <a
                              href={buildPaymentReminderUrl(
                                customer.name,
                                customer.phone,
                                customer.totalDue,
                                shop,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0E5A46] hover:bg-[#0E5A46]/10 rounded-lg"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Remind
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(customer)}
                            aria-label={`Edit ${customer.name}`}
                            className="p-2 text-[#52625D] hover:text-[#0F1D19] hover:bg-[#EFF3F1] rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteCustomer(customer)}
                            aria-label={`Delete ${customer.name}`}
                            className="p-2 text-[#52625D] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal with Sticky Mobile Close Button */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Customer' : 'Add Customer'}
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
          />
          <form
            onSubmit={(e) => void handleSave(e)}
            className="relative z-10 w-full sm:max-w-md bg-white sm:rounded-2xl rounded-t-2xl border border-[#DCE2E0] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
              <h3 className="text-base font-bold text-[#0F1D19]">
                {editing ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <ModalCloseButton onClick={() => setModalOpen(false)} label="Close customer form" />
            </div>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">Full name</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">
                  Phone number (for direct bills)
                </label>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98201 44210"
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#33443F] mb-1">
                  Address (optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl"
                />
              </div>
              {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}
            </div>
            <div className="sticky bottom-0 flex items-center justify-end gap-2.5 px-5 sm:px-6 py-4 bg-[#F6F8F7] border-t border-[#E6ECEA] shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 text-sm font-medium text-[#52625D] hover:bg-[#E7ECEA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-sm font-semibold btn-primary disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {saving ? 'Saving...' : editing ? 'Save changes' : 'Add customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer UPI Payment Proofs Drawer */}
      {proofsCustomer && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`UPI payment proofs for ${proofsCustomer.name}`}
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
            onClick={() => setProofsCustomer(null)}
          />
          <aside className="relative z-10 w-full max-w-lg bg-white h-[100dvh] flex flex-col shadow-2xl border-l border-[#DCE2E0]">
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0F1D19] truncate">
                  {proofsCustomer.name}
                </h3>
                <p className="text-xs text-[#6B7A75] font-mono">
                  {proofsCustomer.phone} · Saved UPI payment proofs
                </p>
              </div>
              <ModalCloseButton
                onClick={() => setProofsCustomer(null)}
                label="Close payment proofs"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F6F8F7]">
              {activeCustomerProofs.length === 0 ? (
                <div className="card-surface rounded-2xl p-8 text-center">
                  <div className="w-11 h-11 rounded-xl bg-[#0E5A46]/10 text-[#0E5A46] flex items-center justify-center mx-auto mb-3">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#0F1D19]">No UPI photos saved yet</p>
                  <p className="text-xs text-[#52625D] mt-1">
                    When this customer pays by PhonePe, Google Pay, or any UPI app, upload a photo
                    during billing or from their bill drawer to keep a record here.
                  </p>
                </div>
              ) : (
                activeCustomerProofs.map((proof) => (
                  <div
                    key={proof.id}
                    className="card-surface rounded-2xl p-3.5 flex gap-3.5 items-start"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxProof(proof)}
                      className="w-20 h-20 rounded-xl overflow-hidden border border-[#DCE2E0] shrink-0 bg-[#EFF3F1] cursor-pointer hover:opacity-90 transition-opacity"
                      aria-label={`View full payment proof for ${proof.invoiceNumber}`}
                    >
                      <img
                        src={proof.imageDataUrl}
                        alt={`UPI payment proof for ${proof.invoiceNumber}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold font-mono tabular-nums text-[#0F1D19]">
                            {formatMoney(proof.amount, shop.currency)}
                          </p>
                          <p className="text-xs font-semibold text-[#0E5A46]">
                            {proof.upiApp} · {proof.invoiceNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProofClick(proof)}
                          disabled={deletingProofId === proof.id}
                          aria-label={`Delete payment proof for ${proof.invoiceNumber}`}
                          className="p-2 text-[#6B7A75] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {proof.utrRef && (
                        <p className="text-xs font-mono text-[#33443F] mt-1 truncate">
                          UTR / Ref: {proof.utrRef}
                        </p>
                      )}
                      {proof.note && (
                        <p className="text-xs text-[#52625D] mt-0.5 line-clamp-2">{proof.note}</p>
                      )}
                      <p className="text-[11px] text-[#6B7A75] mt-1.5">
                        {formatDateTime(proof.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="sticky bottom-0 px-5 py-3.5 bg-white border-t border-[#E6ECEA] flex items-center justify-between gap-3 shrink-0 sm:hidden">
              <button
                type="button"
                onClick={() => setProofsCustomer(null)}
                className="w-full py-2.5 text-sm font-semibold text-[#0F1D19] bg-[#EFF3F1] hover:bg-[#E2E8E6] rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Fullscreen Payment Proof Lightbox */}
      {lightboxProof && (
        <div
          className="fixed inset-0 z-[70] bg-[#0F1D19]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Payment proof photo"
        >
          <div className="absolute top-4 right-4 z-10">
            <ModalCloseButton
              onClick={() => setLightboxProof(null)}
              label="Close photo preview"
            />
          </div>
          <div className="max-w-2xl w-full flex flex-col items-center gap-3">
            <img
              src={lightboxProof.imageDataUrl}
              alt={`UPI proof for ${lightboxProof.invoiceNumber}`}
              className="max-h-[75dvh] w-auto rounded-2xl border border-white/15 shadow-2xl object-contain bg-black"
            />
            <div className="text-center text-white space-y-0.5">
              <p className="text-sm font-bold font-mono tabular-nums">
                {formatMoney(lightboxProof.amount, shop.currency)} · {lightboxProof.upiApp}
              </p>
              <p className="text-xs text-white/75 font-mono">
                {lightboxProof.invoiceNumber}
                {lightboxProof.utrRef ? ` · UTR: ${lightboxProof.utrRef}` : ''}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
