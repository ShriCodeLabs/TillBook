import { useEffect, useMemo, useState } from 'react';
import { Minus, Pencil, Plus, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { getDefaultCategoryForBusiness, STORE_CATEGORIES } from '../lib/categories';
import { formatMoney } from '../lib/format';
import type { ProductInput } from '../lib/shopService';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ModalCloseButton } from './ModalCloseButton';
import type { Product, ShopProfile } from '../types';

interface InventoryViewProps {
  shop: ShopProfile;
  products: Product[];
  onCreateProduct: (input: ProductInput) => Promise<void>;
  onUpdateProduct: (productId: string, input: ProductInput) => Promise<void>;
  onAdjustStock: (product: Product, nextStock: number) => Promise<void>;
  onDeleteProduct: (product: Product) => Promise<void>;
}

const CUSTOM_CATEGORY_KEY = '__custom__';

export function InventoryView({
  shop,
  products,
  onCreateProduct,
  onUpdateProduct,
  onAdjustStock,
  onDeleteProduct,
}: InventoryViewProps) {
  const defaultCategory = getDefaultCategoryForBusiness(shop.businessType);

  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductInput>({
    name: '',
    category: defaultCategory,
    unit: 'pcs',
    costPrice: 0,
    price: 0,
    stock: 0,
    lowStockThreshold: 5,
    barcode: '',
  });
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const [scannerMode, setScannerMode] = useState<'closed' | 'lookup' | 'fill'>('closed');

  useEffect(() => {
    if (!modalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && scannerMode === 'closed') {
        setModalOpen(false);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, deleteTarget, scannerMode]);

  const filterCategories = useMemo(() => {
    const set = new Set<string>(['All', ...STORE_CATEGORIES]);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= p.lowStockThreshold)) return false;
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search, stockFilter, categoryFilter]);

  const inventoryValue = useMemo(
    () => products.reduce((sum, p) => sum + p.stock * p.costPrice, 0),
    [products],
  );

  const openCreate = (prefillBarcode = '') => {
    setEditing(null);
    setForm({
      name: '',
      category: defaultCategory,
      unit: 'pcs',
      costPrice: 0,
      price: 0,
      stock: 0,
      lowStockThreshold: 5,
      barcode: prefillBarcode,
    });
    setUseCustomCategory(false);
    setFormError(null);
    setScanNotice(
      prefillBarcode
        ? `Scanned barcode ${prefillBarcode} — enter product details below to save.`
        : null,
    );
    setModalOpen(true);
  };

  const openEdit = (product: Product, notice: string | null = null) => {
    setEditing(product);
    const isPreset = (STORE_CATEGORIES as readonly string[]).includes(product.category);
    setUseCustomCategory(!isPreset);
    setForm({
      name: product.name,
      category: product.category,
      unit: product.unit,
      costPrice: product.costPrice,
      price: product.price,
      stock: product.stock,
      lowStockThreshold: product.lowStockThreshold,
      barcode: product.barcode,
    });
    setFormError(null);
    setScanNotice(notice);
    setModalOpen(true);
  };

  const handleBarcodeScanned = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;

    if (scannerMode === 'fill') {
      setForm((prev) => ({ ...prev, barcode: code }));
      setScanNotice(`Barcode updated to ${code}.`);
      return;
    }

    const match = products.find(
      (p) => p.barcode && p.barcode.trim().toLowerCase() === code.toLowerCase(),
    );
    if (match) {
      openEdit(match, `Matched existing item for barcode ${code} — update details or stock below.`);
    } else {
      openCreate(code);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Item name is required.');
      return;
    }
    if (!form.category.trim()) {
      setFormError('Please select or enter a category.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await onUpdateProduct(editing.id, form);
      } else {
        await onCreateProduct(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#6B7A75] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, category, barcode..."
              className="pl-10 pr-3.5 py-2 text-sm bg-white border border-[#DCE2E0] rounded-xl w-full sm:w-60 text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm bg-white border border-[#DCE2E0] rounded-xl text-[#0F1D19] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25"
          >
            {filterCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 p-1 bg-[#E7ECEA] rounded-xl">
            {(
              [
                ['all', 'All'],
                ['low', 'Low Stock'],
                ['out', 'Out'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stockFilter === key
                    ? 'bg-white text-[#0F1D19] shadow-xs'
                    : 'text-[#52625D] hover:text-[#0F1D19]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#52625D] whitespace-nowrap mr-1">
            Cost value:{' '}
            <span className="font-mono font-semibold text-[#0F1D19]">
              {formatMoney(inventoryValue, shop.currency)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setScannerMode('lookup')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1D19] bg-white hover:bg-[#EDF1EF] border border-[#CFD8D5] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanBarcode className="w-4 h-4 text-[#0E5A46]" />
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={() => openCreate('')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold btn-primary rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Table (no SKU column) */}
      <div className="card-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#0F1D19]">No products found</p>
            <p className="text-xs text-[#52625D] mt-1 mb-5">
              {products.length === 0
                ? 'Scan a product barcode or add your first item manually to start tracking stock.'
                : 'Try adjusting your search, category, or stock filter.'}
            </p>
            {products.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setScannerMode('lookup')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1D19] bg-white border border-[#CFD8D5] hover:bg-[#EDF1EF] rounded-xl cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 text-[#0E5A46]" />
                  Scan &amp; Add
                </button>
                <button
                  type="button"
                  onClick={() => openCreate('')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold btn-primary rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Product
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6ECEA] bg-[#F8FAF9] text-xs font-semibold text-[#52625D]">
                  <th className="py-3.5 px-5">Item</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Barcode</th>
                  <th className="py-3.5 px-4 text-right">Cost</th>
                  <th className="py-3.5 px-4 text-right">Price</th>
                  <th className="py-3.5 px-4 text-center">Stock</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1] text-sm">
                {filtered.map((product) => {
                  const statusText =
                    product.stock <= 0
                      ? 'Out of stock'
                      : product.stock <= product.lowStockThreshold
                        ? 'Low stock'
                        : 'In stock';
                  const statusColor =
                    product.stock <= 0
                      ? 'text-[#B91C1C]'
                      : product.stock <= product.lowStockThreshold
                        ? 'text-[#B45309]'
                        : 'text-[#15803D]';
                  return (
                    <tr key={product.id} className="hover:bg-[#F7FAF8] transition-colors">
                      <td className="py-3 px-5">
                        <p className="font-semibold text-[#0F1D19]">{product.name}</p>
                        <p className="text-xs text-[#6B7A75]">per {product.unit}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#33443F] whitespace-nowrap">
                        {product.category}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#52625D] whitespace-nowrap">
                        {product.barcode || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#52625D] whitespace-nowrap">
                        {formatMoney(product.costPrice, shop.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F1D19] whitespace-nowrap">
                        {formatMoney(product.price, shop.currency)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center justify-center gap-1.5 w-full">
                          <button
                            type="button"
                            onClick={() => void onAdjustStock(product, Math.max(0, product.stock - 1))}
                            aria-label={`Decrease stock for ${product.name}`}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#DCE2E0] text-[#52625D] hover:text-[#0F1D19] hover:bg-[#EFF3F1] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="min-w-[42px] text-center font-mono tabular-nums text-xs font-semibold text-[#0F1D19]">
                            {product.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onAdjustStock(product, product.stock + 1)}
                            aria-label={`Increase stock for ${product.name}`}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#DCE2E0] text-[#52625D] hover:text-[#0F1D19] hover:bg-[#EFF3F1] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                        {statusText}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            aria-label={`Edit ${product.name}`}
                            className="p-2 text-[#52625D] hover:text-[#0F1D19] hover:bg-[#EFF3F1] rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`Delete ${product.name}`}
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

      {/* Add / Edit Product Modal (no SKU field, rich store category picker) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Product' : 'Add Product'}
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
          />
          <form
            onSubmit={(e) => void handleSave(e)}
            className="relative z-10 w-full sm:max-w-lg bg-white sm:rounded-2xl rounded-t-2xl border border-[#DCE2E0] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-white border-b border-[#E6ECEA] shrink-0">
              <h3 className="text-base font-bold text-[#0F1D19]">
                {editing ? 'Edit Product' : 'Add Product'}
              </h3>
              <ModalCloseButton onClick={() => setModalOpen(false)} label="Close product form" />
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {scanNotice && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-medium text-[#065F46]">
                  {scanNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Barcode (scan or type)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={form.barcode}
                      onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                      placeholder="e.g. 890101001"
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono bg-[#F6F8F7] border border-[#CFD8D5] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                    />
                    <button
                      type="button"
                      onClick={() => setScannerMode('fill')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0E5A46] bg-[#0E5A46]/10 hover:bg-[#0E5A46]/15 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ScanBarcode className="w-4 h-4" />
                      Scan
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">Item name</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">Category</label>
                  <select
                    value={useCustomCategory ? CUSTOM_CATEGORY_KEY : form.category}
                    onChange={(e) => {
                      if (e.target.value === CUSTOM_CATEGORY_KEY) {
                        setUseCustomCategory(true);
                        setForm({ ...form, category: '' });
                      } else {
                        setUseCustomCategory(false);
                        setForm({ ...form, category: e.target.value });
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                  >
                    {STORE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value={CUSTOM_CATEGORY_KEY}>Other / Custom category...</option>
                  </select>
                  {useCustomCategory && (
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      placeholder="Enter custom category name"
                      className="mt-2 w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/25 focus:border-[#0E5A46]"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">Cost price</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Selling price
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Stock on hand
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="pcs, kg, pack..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#CFD8D5] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#33443F] mb-1">
                    Low stock alert threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#CFD8D5] rounded-xl"
                  />
                </div>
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
                {saving ? 'Saving...' : editing ? 'Save changes' : 'Add product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Remove product confirmation"
        >
          <div
            className="absolute inset-0 bg-[#0F1D19]/50 backdrop-blur-[2px]"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative z-10 w-full max-w-sm bg-white border border-[#DCE2E0] rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E6ECEA]">
              <h3 className="text-base font-bold text-[#0F1D19]">Remove product?</h3>
              <ModalCloseButton onClick={() => setDeleteTarget(null)} label="Close confirmation" />
            </div>
            <div className="p-5">
              <p className="text-sm text-[#52625D] leading-relaxed">
                Delete <strong className="text-[#0F1D19]">{deleteTarget.name}</strong> from your
                inventory catalog. Existing bills remain intact.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 bg-[#F6F8F7] border-t border-[#E6ECEA]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#52625D] hover:bg-[#E7ECEA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  await onDeleteProduct(target);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-xl cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerMode !== 'closed'}
        title={scannerMode === 'fill' ? 'Scan Product Barcode' : 'Scan to Add / Find Product'}
        subtitle={
          scannerMode === 'fill'
            ? 'Capture the barcode into this product form'
            : 'Automatically opens existing item or starts a new product'
        }
        onScan={handleBarcodeScanned}
        onClose={() => setScannerMode('closed')}
      />
    </div>
  );
}
