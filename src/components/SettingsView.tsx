import { useState } from 'react';
import { Check, Download, RotateCcw, Save } from 'lucide-react';
import { BUSINESS_TYPES } from '../lib/categories';
import { COUNTRY_CODES, CURRENCY_OPTIONS } from '../lib/format';
import type { UpdateShopInput } from '../lib/shopService';
import type { CurrencyCode, ShopProfile } from '../types';

interface SettingsViewProps {
  shop: ShopProfile;
  offlineMode: boolean;
  onSave: (input: UpdateShopInput) => Promise<void>;
  onResetDemoData?: () => void;
  onExportOfflineBackup?: () => void;
  onSwitchToCloud?: () => void;
}

export function SettingsView({
  shop,
  offlineMode,
  onSave,
  onResetDemoData,
  onExportOfflineBackup,
  onSwitchToCloud,
}: SettingsViewProps) {
  const [form, setForm] = useState<UpdateShopInput>({
    name: shop.name,
    tagline: shop.tagline,
    businessType: shop.businessType || 'all_in_one',
    address: shop.address,
    phone: shop.phone,
    email: shop.email,
    taxId: shop.taxId,
    currency: shop.currency,
    defaultTaxRate: shop.defaultTaxRate,
    invoicePrefix: shop.invoicePrefix,
    defaultCountryCode: shop.defaultCountryCode,
    upiId: shop.upiId,
    receiptFooter: shop.receiptFooter,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedBiz = BUSINESS_TYPES.find((b) => b.id === form.businessType) ?? BUSINESS_TYPES[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Shop name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedMsg(false);
    try {
      await onSave(form);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {offlineMode && (
        <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#0F1D19]">On-Device Offline Mode</h2>
            <p className="text-xs text-[#52625D] mt-0.5">
              All products, bills, Udhar reminders, and UPI receipt photos are stored locally on
              this device. No internet connection is needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onExportOfflineBackup && (
              <button
                type="button"
                onClick={onExportOfflineBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F1D19] bg-[#F3F6F5] hover:bg-[#E7ECEA] border border-[#CFD8D5] rounded-xl cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Backup Data (.json)
              </button>
            )}
            {onResetDemoData && (
              <button
                type="button"
                onClick={onResetDemoData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#E5C28E] rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Demo Data
              </button>
            )}
            {onSwitchToCloud && (
              <button
                type="button"
                onClick={onSwitchToCloud}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0E5A46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#BFD8CE] rounded-xl cursor-pointer"
              >
                Switch to Google Cloud
              </button>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="card-surface rounded-2xl overflow-hidden"
      >
      <div className="px-6 py-5 border-b border-[#E6ECEA]">
        <h2 className="text-base font-bold text-[#0F1D19]">Shop &amp; Invoice Settings</h2>
        <p className="text-xs text-[#52625D] mt-0.5">
          These details appear on every Full Bill generated and sent as text or image to your
          customers.
        </p>
      </div>

      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Shop name</label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#33443F] mb-1">
              Business type
            </label>
            <select
              value={form.businessType}
              onChange={(e) => setForm({ ...form, businessType: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            >
              {BUSINESS_TYPES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#6B7A75] mt-1">{selectedBiz.description}</p>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#33443F] mb-1">
              Tagline (optional)
            </label>
            <input
              type="text"
              maxLength={140}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Shop phone</label>
            <input
              type="tel"
              maxLength={24}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Shop email</label>
            <input
              type="email"
              maxLength={120}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Store address</label>
            <input
              type="text"
              maxLength={240}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">GST / Tax ID</label>
            <input
              type="text"
              maxLength={40}
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">
              UPI ID (PhonePe / GPay / Paytm)
            </label>
            <input
              type="text"
              maxLength={80}
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              placeholder="shopname@ybl"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
        </div>

        <div className="border-t border-[#E6ECEA] pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Currency</label>
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">
              Default tax rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.defaultTaxRate}
              onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">Invoice prefix</label>
            <input
              type="text"
              maxLength={12}
              value={form.invoicePrefix}
              onChange={(e) =>
                setForm({
                  ...form,
                  invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                })
              }
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1">
              Default country code
            </label>
            <select
              value={form.defaultCountryCode}
              onChange={(e) => setForm({ ...form, defaultCountryCode: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            >
              {COUNTRY_CODES.map((cc) => (
                <option key={cc.code} value={cc.code}>
                  {cc.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-[#E6ECEA] pt-5">
          <label className="block text-xs font-semibold text-[#33443F] mb-1">
            Receipt footer note
          </label>
          <input
            type="text"
            maxLength={240}
            value={form.receiptFooter}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
            className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
          />
        </div>

        {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
      </div>

      <div className="px-6 py-4 bg-[#F6F8F7] border-t border-[#E6ECEA] flex items-center justify-between gap-4">
        <div className="text-xs text-[#15803D] font-semibold">
          {savedMsg && (
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              Settings saved
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold btn-primary disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
      </form>
    </div>
  );
}
