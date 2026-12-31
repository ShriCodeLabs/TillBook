import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  MessageCircle,
  PackagePlus,
  Plus,
  ScanBarcode,
  Send,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { buildPaymentReminderUrl } from '../lib/billing';
import {
  deliveryChannelLabel,
  formatDateTime,
  formatMoney,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../lib/format';
import type { Bill, Customer, NavTab, Product, ShopProfile } from '../types';

interface OverviewViewProps {
  shop: ShopProfile;
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  seeding: boolean;
  onSeedStarter: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onOpenBill: (bill: Bill) => void;
  onMarkBillPaid: (bill: Bill) => void;
  onOpenUdharReminders: () => void;
}

function getDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function OverviewView({
  shop,
  products,
  customers,
  bills,
  seeding,
  onSeedStarter,
  onNavigate,
  onOpenBill,
  onMarkBillPaid,
  onOpenUdharReminders,
}: OverviewViewProps) {
  const stats = useMemo(() => {
    const todayKey = getDateKey(new Date());
    let todaySales = 0;
    let todayBills = 0;
    let totalRevenue = 0;
    let totalDues = 0;
    let billsSent = 0;

    for (const bill of bills) {
      totalRevenue += bill.total;
      totalDues += bill.dueAmount;
      if (bill.deliveryStatus === 'sent') billsSent += 1;
      const dt =
        bill.createdAt && typeof bill.createdAt.toDate === 'function'
          ? bill.createdAt.toDate()
          : null;
      if (dt && getDateKey(dt) === todayKey) {
        todaySales += bill.total;
        todayBills += 1;
      }
    }

    const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);
    const outOfStockCount = products.filter((p) => p.stock <= 0).length;
    const customerCountWithDue = customers.filter((c) => c.totalDue > 0).length;

    return {
      todaySales,
      todayBills,
      totalRevenue,
      totalDues,
      billsSent,
      lowStockProducts,
      outOfStockCount,
      customerCountWithDue,
    };
  }, [bills, products, customers]);

  const chartData = useMemo(() => {
    const buckets = new Map<string, { day: string; sales: number; bills: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = getDateKey(d);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      buckets.set(key, { day: label, sales: 0, bills: 0 });
    }
    for (const bill of bills) {
      const dt =
        bill.createdAt && typeof bill.createdAt.toDate === 'function'
          ? bill.createdAt.toDate()
          : null;
      if (!dt) continue;
      const bucket = buckets.get(getDateKey(dt));
      if (bucket) {
        bucket.sales = Math.round((bucket.sales + bill.total) * 100) / 100;
        bucket.bills += 1;
      }
    }
    return Array.from(buckets.values());
  }, [bills]);

  const recentBills = bills.slice(0, 6);
  const pendingUdharBills = useMemo(
    () =>
      bills
        .filter((b) => b.dueAmount > 0)
        .slice()
        .sort((a, b) => {
          const at =
            a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
          const bt =
            b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
          return at - bt;
        }),
    [bills],
  );
  const lowStockList = stats.lowStockProducts
    .slice()
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Premium Dark Hero Command Strip */}
      <section className="rounded-2xl bg-[#0F1D19] text-white p-6 sm:p-7 border border-[#1E332C] shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="max-w-xl">
          <p className="text-xs font-semibold text-[#6EE7B7] mb-1.5 tracking-wide">
            {shop.name}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
            Ready to scan, bill, and collect payments.
          </h2>
          <p className="text-sm text-white/70 mt-2">
            Scan product barcodes to add items to inventory or ring up a full bill and send it
            straight to your customer&rsquo;s number.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-[#0F1D19] bg-[#6EE7B7] hover:bg-[#34D399] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanBarcode className="w-4 h-4" />
            Scan &amp; Bill
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Inventory
          </button>
        </div>
      </section>

      {/* Udhar / Pay Later Payment Reminders */}
      {pendingUdharBills.length > 0 && (
        <section className="rounded-2xl bg-[#FFFBEB] border border-[#E5C28E] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#B45309]/15 text-[#B45309] flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#78350F]">
                  Udhar / Pay Later Reminders ({pendingUdharBills.length})
                </h2>
                <p className="text-xs text-[#92400E] mt-0.5">
                  Check if these customers have paid. Mark paid to record it and reshare the updated
                  bill.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenUdharReminders}
              className="px-3.5 py-2 text-xs font-semibold text-[#78350F] bg-white hover:bg-[#FEF3C7] border border-[#E5C28E] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Review all ({pendingUdharBills.length})
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {pendingUdharBills.slice(0, 3).map((bill) => (
              <div
                key={bill.id}
                className="bg-white border border-[#F0D5A9] rounded-xl p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F1D19] truncate">{bill.customerName}</p>
                    <p className="text-xs font-mono text-[#52625D] truncate">
                      {bill.customerPhone || 'No number'} · {bill.invoiceNumber}
                    </p>
                  </div>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#B45309] shrink-0">
                    {formatMoney(bill.dueAmount, shop.currency)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onMarkBillPaid(bill)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold btn-primary rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Mark Paid
                  </button>
                  {bill.customerPhone && (
                    <a
                      href={buildPaymentReminderUrl(
                        bill.customerName,
                        bill.customerPhone,
                        bill.dueAmount,
                        shop,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0E5A46] bg-[#ECFDF5] hover:bg-[#D1FAE5] rounded-lg whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Remind
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* First-time starter setup banner when inventory is empty */}
      {products.length === 0 && (
        <div className="card-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-base font-bold text-[#0F1D19]">
              Your shop catalog is ready to set up
            </h2>
            <p className="text-sm text-[#52625D] mt-1">
              Scan or add your own products, or load 7 sample items (with barcodes) and 3 customers
              to test scanning, billing, and direct WhatsApp/SMS delivery right away.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void onSeedStarter()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F1D19] bg-[#F1F4F3] hover:bg-[#E2E8E6] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4 text-[#0E5A46]" />
              {seeding ? 'Loading...' : 'Load sample catalog'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add first product
            </button>
          </div>
        </div>
      )}

      {/* 4-Column Refined KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card-surface rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#52625D]">Today&rsquo;s Sales</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F1D19] mt-2">
              {formatMoney(stats.todaySales, shop.currency)}
            </p>
            <p className="text-xs text-[#6B7A75] mt-1.5">
              {stats.todayBills} {stats.todayBills === 1 ? 'bill' : 'bills'} ·{' '}
              {formatMoney(stats.totalRevenue, shop.currency)} total
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0E5A46]/10 text-[#0E5A46] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#52625D]">Pending Dues</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                stats.totalDues > 0 ? 'text-[#B45309]' : 'text-[#0F1D19]'
              }`}
            >
              {formatMoney(stats.totalDues, shop.currency)}
            </p>
            <p className="text-xs text-[#6B7A75] mt-1.5">
              {stats.customerCountWithDue}{' '}
              {stats.customerCountWithDue === 1 ? 'customer' : 'customers'} pending
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#B45309]/10 text-[#B45309] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#52625D]">Inventory Alerts</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                stats.lowStockProducts.length > 0 ? 'text-[#B91C1C]' : 'text-[#0F1D19]'
              }`}
            >
              {stats.lowStockProducts.length}
            </p>
            <p className="text-xs text-[#6B7A75] mt-1.5">
              {stats.outOfStockCount} out · {products.length} total products
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#B91C1C]/10 text-[#B91C1C] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#52625D]">Bills Dispatched</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F1D19] mt-2">
              {stats.billsSent}
            </p>
            <p className="text-xs text-[#6B7A75] mt-1.5">
              Of {bills.length} generated {bills.length === 1 ? 'invoice' : 'invoices'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0F1D19]/8 text-[#0F1D19] flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Split: 7-Day Sales Chart + Low Stock Reorder List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 card-surface rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-[#0F1D19]">Sales — Last 7 Days</h2>
              <p className="text-xs text-[#52625D] mt-0.5">
                Daily billed revenue in {shop.currency}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E5A46] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all bills
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[240px] w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EE" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#52625D', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6B7A75', fontSize: 11 }}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: '#F3F6F5' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #DCE2E0',
                    borderRadius: '12px',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px -12px rgba(15,29,25,0.2)',
                  }}
                  formatter={(value) => [formatMoney(Number(value), shop.currency), 'Revenue']}
                />
                <Bar dataKey="sales" fill="#0E5A46" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-[#0F1D19]">Low Stock</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#0E5A46] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage
            </button>
          </div>
          {lowStockList.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-semibold text-[#0F1D19]">All stocked up</p>
              <p className="text-xs text-[#6B7A75] mt-1">
                Items at or below their reorder threshold will appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFF3F1] flex-1">
              {lowStockList.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1D19] truncate">{item.name}</p>
                    <p className="text-xs text-[#6B7A75]">
                      {item.category}
                      {item.barcode ? <span className="font-mono"> · {item.barcode}</span> : ''} ·
                      Alert at {item.lowStockThreshold}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold font-mono tabular-nums ${
                        item.stock <= 0 ? 'text-[#B91C1C]' : 'text-[#B45309]'
                      }`}
                    >
                      {item.stock} {item.unit}
                    </p>
                    <p className="text-[11px] text-[#6B7A75]">
                      {item.stock <= 0 ? 'Out of stock' : 'Reorder'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Bills Table */}
      <div className="card-surface rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E6ECEA]">
          <h2 className="text-base font-bold text-[#0F1D19]">Recent Bills</h2>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="text-xs font-semibold text-[#0E5A46] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Create new bill
          </button>
        </div>

        {recentBills.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#0F1D19]">No bills generated yet</p>
            <p className="text-xs text-[#52625D] mt-1 mb-4">
              Scan items in Checkout to generate your first full bill and send it to a customer.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4" />
              Open checkout
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6ECEA] bg-[#F8FAF9] text-xs font-semibold text-[#52625D]">
                  <th className="py-3.5 px-6">Invoice</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Payment</th>
                  <th className="py-3.5 px-4">Delivery</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1] text-sm">
                {recentBills.map((bill) => {
                  const statusClass =
                    bill.paymentStatus === 'paid'
                      ? 'text-[#15803D]'
                      : bill.paymentStatus === 'partial'
                        ? 'text-[#B45309]'
                        : 'text-[#B91C1C]';
                  return (
                    <tr
                      key={bill.id}
                      onClick={() => onOpenBill(bill)}
                      className="hover:bg-[#F7FAF8] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-6 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#0F1D19]">{bill.invoiceNumber}</p>
                        <p className="text-xs text-[#6B7A75]">{formatDateTime(bill.createdAt)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0F1D19]">{bill.customerName}</p>
                        <p className="text-xs font-mono text-[#6B7A75]">
                          {bill.customerPhone || 'Walk-in'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52625D] whitespace-nowrap">
                        {paymentMethodLabel(bill.paymentMethod)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52625D] whitespace-nowrap">
                        {bill.deliveryStatus === 'sent'
                          ? `Sent · ${deliveryChannelLabel(bill.deliveryChannel)}`
                          : 'Not sent'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F1D19] whitespace-nowrap">
                        {formatMoney(bill.total, shop.currency)}
                      </td>
                      <td
                        className={`py-3 px-6 text-right text-xs font-semibold whitespace-nowrap ${statusClass}`}
                      >
                        {paymentStatusLabel(bill.paymentStatus)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
