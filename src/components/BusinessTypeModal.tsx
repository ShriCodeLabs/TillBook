import { useState } from 'react';
import {
  Check,
  Cpu,
  Hammer,
  HeartPulse,
  Home,
  LayoutGrid,
  PencilRuler,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Store,
} from 'lucide-react';
import { BUSINESS_TYPES } from '../lib/categories';
import { ModalCloseButton } from './ModalCloseButton';

interface BusinessTypeModalProps {
  initialShopName: string;
  initialBusinessType?: string;
  onConfirm: (businessType: string, shopName: string) => Promise<void>;
  onSkip: () => Promise<void>;
}

const ICONS: Record<string, typeof Store> = {
  all_in_one: LayoutGrid,
  general_store: Store,
  stationery: PencilRuler,
  beauty: Sparkles,
  grocery_bakery: ShoppingBasket,
  electronics: Cpu,
  apparel: Shirt,
  pharmacy: HeartPulse,
  home_kitchen: Home,
  hardware: Hammer,
};

export function BusinessTypeModal({
  initialShopName,
  initialBusinessType = 'all_in_one',
  onConfirm,
  onSkip,
}: BusinessTypeModalProps) {
  const [selected, setSelected] = useState(initialBusinessType);
  const [shopName, setShopName] = useState(initialShopName);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(selected, shopName.trim() || initialShopName);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0F1D19]/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your business type"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full sm:max-w-3xl bg-white sm:rounded-2xl rounded-t-2xl border border-[#DCE2E0] shadow-2xl max-h-[94dvh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 px-5 sm:px-7 py-5 bg-white border-b border-[#E6ECEA] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-semibold text-[#0E5A46] mb-1">Welcome to Tillbook</p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F1D19]">
              Which type of business do you run?
            </h2>
            <p className="text-xs sm:text-sm text-[#52625D] mt-1">
              We&rsquo;ll set up your default product categories. You can always sell all types of
              products or switch later in Settings.
            </p>
          </div>
          <ModalCloseButton onClick={() => void onSkip()} label="Skip setup" />
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#33443F] mb-1.5">
              Your shop name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g. Sharma General & Stationery"
              className="w-full px-4 py-2.5 text-sm font-medium bg-[#F6F8F7] border border-[#CFD8D5] rounded-xl text-[#0F1D19] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BUSINESS_TYPES.map((opt) => {
              const Icon = ICONS[opt.id] ?? Store;
              const active = selected === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelected(opt.id)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                    opt.isAllInOne ? 'sm:col-span-2' : ''
                  } ${
                    active
                      ? 'border-[#0E5A46] bg-[#0E5A46]/[0.06] ring-1 ring-[#0E5A46]/25'
                      : 'border-[#E1E6E4] bg-white hover:border-[#B6C4BF] hover:bg-[#F9FBFA]'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#0E5A46] text-white' : 'bg-[#F1F4F3] text-[#33443F]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#0F1D19]">{opt.label}</p>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#0E5A46] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#52625D] mt-0.5 leading-relaxed">
                      {opt.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="sticky bottom-0 px-5 sm:px-7 py-4 bg-[#F6F8F7] border-t border-[#E6ECEA] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void onSkip()}
            className="px-4 py-2.5 text-sm font-medium text-[#52625D] hover:bg-[#E7ECEA] rounded-xl cursor-pointer"
          >
            Skip for now
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-bold btn-primary disabled:opacity-60 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving ? 'Setting up...' : 'Save & Open My Shop'}
          </button>
        </div>
      </form>
    </div>
  );
}
