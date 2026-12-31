export const STORE_CATEGORIES = [
  'Stationery & Office',
  'General & Grocery',
  'Beauty & Cosmetics',
  'Personal Care & Hygiene',
  'Beverages & Snacks',
  'Dairy & Bakery',
  'Electronics & Accessories',
  'Apparel & Footwear',
  'Home & Kitchen',
  'Pharmacy & Health',
  'Hardware & Tools',
  'Toys & Gifts',
  'Baby & Kids',
  'Pet Supplies',
] as const;

export const UPI_APPS = [
  'PhonePe',
  'Google Pay',
  'Paytm',
  'BHIM UPI',
  'Amazon Pay',
  'Other UPI App',
] as const;

export interface BusinessTypeOption {
  id: string;
  label: string;
  description: string;
  defaultCategory: string;
  suggestedTagline: string;
  isAllInOne?: boolean;
}

export const BUSINESS_TYPES: BusinessTypeOption[] = [
  {
    id: 'all_in_one',
    label: 'All-in-One / Multi-Category',
    description: 'Sell all types of products — stationery, general, beauty, grocery & more',
    defaultCategory: 'General & Grocery',
    suggestedTagline: 'General, stationery, beauty & everyday essentials',
    isAllInOne: true,
  },
  {
    id: 'general_store',
    label: 'General Store & Kirana',
    description: 'Daily household goods, staples, snacks, and packaged essentials',
    defaultCategory: 'General & Grocery',
    suggestedTagline: 'Everyday grocery & household essentials',
  },
  {
    id: 'stationery',
    label: 'Stationery & Bookshop',
    description: 'Notebooks, pens, art supplies, school kits, and office items',
    defaultCategory: 'Stationery & Office',
    suggestedTagline: 'Quality stationery, books & office supplies',
  },
  {
    id: 'beauty',
    label: 'Beauty & Cosmetics',
    description: 'Skincare, makeup, haircare, fragrances, and grooming products',
    defaultCategory: 'Beauty & Cosmetics',
    suggestedTagline: 'Beauty, skincare & personal care store',
  },
  {
    id: 'grocery_bakery',
    label: 'Supermarket / Dairy & Bakery',
    description: 'Fresh foods, dairy, baked goods, beverages, and snacks',
    defaultCategory: 'Beverages & Snacks',
    suggestedTagline: 'Fresh dairy, bakery & daily provisions',
  },
  {
    id: 'electronics',
    label: 'Electronics & Mobile Shop',
    description: 'Chargers, cables, earbuds, gadgets, and phone accessories',
    defaultCategory: 'Electronics & Accessories',
    suggestedTagline: 'Electronics, gadgets & mobile accessories',
  },
  {
    id: 'apparel',
    label: 'Clothing & Footwear',
    description: 'Garments, seasonal fashion, footwear, and everyday wear',
    defaultCategory: 'Apparel & Footwear',
    suggestedTagline: 'Apparel, footwear & accessories',
  },
  {
    id: 'pharmacy',
    label: 'Medical & Wellness',
    description: 'Medicines, wellness items, personal hygiene, and baby care',
    defaultCategory: 'Pharmacy & Health',
    suggestedTagline: 'Health, wellness & personal care',
  },
  {
    id: 'home_kitchen',
    label: 'Home, Kitchen & Gifts',
    description: 'Cookware, home decor, gift items, toys, and storage goods',
    defaultCategory: 'Home & Kitchen',
    suggestedTagline: 'Homeware, kitchen goods & gifts',
  },
  {
    id: 'hardware',
    label: 'Hardware & Electricals',
    description: 'Tools, paints, bulbs, plumbing, and home repair supplies',
    defaultCategory: 'Hardware & Tools',
    suggestedTagline: 'Hardware, tools & electrical supplies',
  },
];

export function getBusinessTypeOption(id: string | undefined): BusinessTypeOption {
  return BUSINESS_TYPES.find((b) => b.id === id) ?? BUSINESS_TYPES[0];
}

export function getDefaultCategoryForBusiness(businessType: string | undefined): string {
  return getBusinessTypeOption(businessType).defaultCategory;
}
