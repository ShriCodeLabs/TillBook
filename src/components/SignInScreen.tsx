import { ArrowRight, Package, ReceiptText, Smartphone, WifiOff } from 'lucide-react';

interface SignInScreenProps {
  onSignIn: () => void;
  onStartOffline: () => void;
  loading: boolean;
  error: string | null;
}

export function SignInScreen({ onSignIn, onStartOffline, loading, error }: SignInScreenProps) {
  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col lg:flex-row">
      {/* Left column: Value proposition & sign-in */}
      <div className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
        <div className="flex items-center justify-between">
          <span className="text-xl font-bold tracking-tight text-[#111820] font-display whitespace-nowrap shrink-0">
            Tillbook
          </span>
          <span className="text-xs font-medium text-[#52606D] whitespace-nowrap shrink-0">
            Retail POS &amp; Billing
          </span>
        </div>

        <div className="max-w-lg py-12 lg:py-0">
          <p className="text-xs font-medium text-[#0E5A46] mb-3 tracking-wide">
            Shop Counter Workspace
          </p>
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight text-[#111820] leading-[1.12] mb-5"
            style={{ textWrap: 'balance' }}
          >
            Run inventory, sales, and customer billing from one counter.
          </h1>
          <p className="text-[15px] text-[#52606D] leading-relaxed mb-8">
            Track real-time stock, collect cash, UPI, card, or Udhar / Pay Later, and send full itemized
            bills directly to your customer&rsquo;s phone number on WhatsApp or SMS.
          </p>

          <div className="space-y-4 mb-9 border-t border-[#E2E6EA] pt-6">
            <div className="flex items-start gap-3">
              <Package className="w-4 h-4 text-[#0E5A46] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#111820]">Live stock &amp; reorder alerts</p>
                <p className="text-xs text-[#52606D] mt-0.5">
                  Quantities deduct automatically whenever a bill is generated.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ReceiptText className="w-4 h-4 text-[#0E5A46] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#111820]">Full itemized bills &amp; partial dues</p>
                <p className="text-xs text-[#52606D] mt-0.5">
                  Handle discounts, taxes, credit sales, and follow-up payment collection.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Smartphone className="w-4 h-4 text-[#0E5A46] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#111820]">Direct delivery to customer numbers</p>
                <p className="text-xs text-[#52606D] mt-0.5">
                  Send complete invoices via WhatsApp, SMS, print, or downloadable receipt.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-5 px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartOffline}
              className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-6 py-3 text-sm font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              Use Offline (No Internet)
            </button>
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-5 py-3 text-sm font-semibold text-[#0F1D19] bg-white hover:bg-[#EFF3F1] border border-[#CFD8D5] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign in with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#52606D] mt-3 max-w-md">
            Offline mode runs completely on this device with zero internet required — ideal for
            demonstrating inventory, barcode billing, Udhar reminders, and UPI proof photos to
            nearby shop owners.
          </p>
        </div>

        <div className="text-xs text-[#6B7785] pt-6">
          Works 100% locally on your phone in Offline mode, or syncs to the cloud with Google.
        </div>
      </div>

      {/* Right column: Full-height editorial shop photograph */}
      <div className="relative lg:w-[48%] xl:w-[52%] min-h-[280px] lg:min-h-screen bg-[#E9ECEF] overflow-hidden">
        <img
          src="/src/assets/images/shop_counter_editorial_1798728741367.jpg"
          alt="Sunlit modern neighborhood shop counter with matte-black point of sale terminal and stocked shelves"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111820]/65 via-[#111820]/15 to-transparent" />
        <div className="relative h-full flex flex-col justify-end p-8 lg:p-12 text-white">
          <p className="text-sm font-medium text-white/95 max-w-md leading-relaxed">
            Built for neighborhood grocers, boutiques, hardware stores, and daily retail counters
            that bill customers on the spot.
          </p>
        </div>
      </div>
    </div>
  );
}
