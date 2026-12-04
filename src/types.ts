export interface SizeGroup {
  id: number;
  name: string;
  categoryHint: string;
  sizes: string[];
  sortOrder: number;
  createdAt?: string | Date | null;
}

export interface ProductColorOption {
  id: number;
  name: string;
  hexCode: string;
  createdAt?: string | Date | null;
}

export interface ProductVariant {
  id?: number;
  productId?: number;
  size: string;
  color: string;
  colorHex: string;
  sku?: string;
  price: number;
  discountPercent: number;
  stock: number;
}

export interface Branch {
  id: number;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  managerName: string;
  isMain: boolean;
  active: boolean;
  terminalsCount?: number;
  activeTerminalsCount?: number;
  totalUnitsInStock?: number;
  totalSales?: number;
  invoicesCount?: number;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface PosTerminal {
  id: number;
  branchId: number;
  branchName?: string;
  branchCode?: string;
  code: string;
  name: string;
  active: boolean;
  lastActiveAt?: string | Date | null;
  invoicesCount?: number;
  totalSales?: number;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface BranchInventoryItem {
  id: number;
  branchId: number;
  productId: number;
  variantId: number;
  stock: number;
  updatedAt?: string | Date | null;
}

export interface ProductBranchStock {
  branchId: number;
  branchName: string;
  branchCode: string;
  variantId: number; // 0 for base product, >0 for specific variant
  stock: number;
}

export interface Product {
  id: number;
  code: string;
  barcode: string;
  name: string;
  category: string;
  subType: string;
  size: string;
  color: string;
  cost: number;
  price: number;
  stock: number;
  badge: string;
  discountPercent: number;
  imageUrl: string;
  details?: string;
  variants?: ProductVariant[];
  branchStocks?: ProductBranchStock[];
  avgRating?: number;
  ratingCount?: number;
  createdAt?: string | Date | null;
}

export interface ProductReview {
  id: number;
  productId: number;
  customerId: number;
  customerName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface LineItem {
  id: number;
  variantId?: number;
  code: string;
  barcode: string;
  name: string;
  category: string;
  size: string;
  color: string;
  colorHex?: string;
  price: number;
  originalPrice?: number;
  qty: number;
  imageUrl: string;
}

export type CartDiscountType = 'fixed' | 'percent';

export interface Invoice {
  id: number;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string | null;
  paymentMethod: string;
  source: string;
  subtotal: number;
  discountType?: CartDiscountType | string;
  discountValue?: number;
  discount: number;
  couponCode?: string | null;
  couponDiscount?: number;
  loyaltyPointsUsed?: number;
  loyaltyDiscount?: number;
  loyaltyPointsEarned?: number;
  total: number;
  cashierUid?: string | null;
  branchId?: number | null;
  branchName?: string;
  posTerminalId?: number | null;
  posTerminalName?: string;
  items: LineItem[];
  returnedAmount?: number;
  returnStatus?: 'none' | 'partial' | 'full' | string;
  returns?: InvoiceReturn[];
  saleDate: string;
  createdAt?: string | Date | null;
}

export interface ReturnLineItem {
  itemIndex: number;
  id: number;
  variantId?: number;
  code: string;
  name: string;
  size: string;
  color: string;
  unitPrice: number;
  returnedQty: number;
  refundAmount: number;
  imageUrl: string;
}

export interface InvoiceReturn {
  id: number;
  returnNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string | null;
  refundMethod: string;
  items: ReturnLineItem[];
  refundAmount: number;
  reason: string;
  restockInventory: boolean;
  accountingTrxNumber: string;
  processedBy: string;
  branchId?: number | null;
  branchName?: string;
  posTerminalId?: number | null;
  posTerminalName?: string;
  returnDate: string;
  createdAt?: string | Date | null;
}

export interface OnlineOrder {
  id: number;
  orderNumber: string;
  customerId?: number | null;
  customerName: string;
  phone: string;
  address: string;
  items: LineItem[];
  subtotal: number;
  couponCode?: string | null;
  couponDiscount?: number;
  loyaltyPointsUsed?: number;
  loyaltyDiscount?: number;
  loyaltyPointsEarned?: number;
  deliveryZoneName?: string;
  deliveryFee: number;
  total: number;
  driverId?: number | null;
  driver: string;
  branchId?: number | null;
  branchName?: string;
  status: string;
  currentLocation?: string;
  trackingUpdatedAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export interface OrderTrackingStep {
  key: 'pending' | 'shipping' | 'delivered' | 'cancelled';
  label: string;
  description: string;
  completed: boolean;
  active: boolean;
}

export interface OrderTrackingResult {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  status: string;
  currentLocation: string;
  trackingUpdatedAt?: string | Date | null;
  deliveryZoneName: string;
  estimatedTime: string;
  deliveryFee: number;
  subtotal: number;
  total: number;
  driver: {
    id: number | null;
    name: string;
    phone?: string;
    vehicleType?: string;
    vehicleDetails?: string;
  };
  items: LineItem[];
  createdAt?: string | Date | null;
  steps: OrderTrackingStep[];
}

export interface AccountingTransaction {
  id: number;
  trxNumber: string;
  type: 'وارد' | 'صادر' | string;
  category: string;
  description: string;
  amount: number;
  branchId?: number | null;
  branchName?: string;
  posTerminalId?: number | null;
  posTerminalName?: string;
  trxDate: string;
  createdAt?: string | Date | null;
}

export interface StoreCategoryConfig {
  id: string;
  name: string;
  slug: string;
  parentGroup: string;
  subTypes: string[];
  active: boolean;
  sortOrder: number;
}

export interface StoreNavbarItem {
  id: string;
  label: string;
  slug: string;
  path: string;
  mainSection: string;
  subCategory: string;
  visible: boolean;
  sortOrder: number;
}

export interface StoreSettings {
  id: number;
  storeName: string;
  currency: string;
  lowStockThreshold: number;
  quickRestockAmount: number;
  receiptFooter: string;
  freeDeliveryThreshold: number;
  loyaltyPointsPerCurrency: number;
  loyaltyPointValue: number;
  loyaltyMinRedeem: number;
  heroKicker?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroPrimaryText?: string;
  heroPrimaryTarget?: string;
  heroSecondaryText?: string;
  heroSecondaryTarget?: string;
  heroTertiaryText?: string;
  heroTertiaryTarget?: string;
  storeCategories?: StoreCategoryConfig[];
  navbarItems?: StoreNavbarItem[];
}

export interface Coupon {
  id: number;
  code: string;
  type: 'percent' | 'fixed' | string;
  value: number;
  minOrderAmount: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: string | null;
  active: boolean;
  createdAt?: string | Date | null;
}

export interface LoyaltyCustomer {
  id: number;
  fullName: string;
  phone: string;
  points: number;
  totalSpent: number;
  ordersCount: number;
  tier: 'برونزي' | 'فضي' | 'ذهبي' | string;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export type DriverVehicleType = 'سيارة' | 'دراجة';

export interface DeliveryDriver {
  id: number;
  name: string;
  phone: string;
  vehicleType: DriverVehicleType | string;
  vehicleDetails: string;
  status: 'متاح' | 'في مهمة' | 'غير متاح' | string;
  deliveriesCount: number;
  createdAt?: string | Date | null;
}

export interface DeliveryZone {
  id: number;
  name: string;
  fee: number;
  estimatedTime: string;
  vehiclePreference: 'دراجة' | 'سيارة' | 'الكل' | string;
  active: boolean;
  createdAt?: string | Date | null;
}

export interface StaffPermissions {
  viewAnalytics: boolean;
  usePos: boolean;
  manageInventory: boolean;
  manageDelivery: boolean;
  manageLoyalty: boolean;
  manageSupport: boolean;
  viewFinancials: boolean;
  viewInvoices: boolean;
  deleteInvoices: boolean;
  manageSeo: boolean;
  manageBranches: boolean;
  manageStaff: boolean;
  manageSettings: boolean;
}

export type PermissionKey = keyof StaffPermissions;

export const ALL_PERMISSIONS: StaffPermissions = {
  viewAnalytics: true,
  usePos: true,
  manageInventory: true,
  manageDelivery: true,
  manageLoyalty: true,
  manageSupport: true,
  viewFinancials: true,
  viewInvoices: true,
  deleteInvoices: true,
  manageSeo: true,
  manageBranches: true,
  manageStaff: true,
  manageSettings: true,
};

export const ROLE_PERMISSION_PRESETS: Record<string, StaffPermissions> = {
  'مدير النظام': { ...ALL_PERMISSIONS },
  'كاشير ومبيعات': {
    viewAnalytics: false,
    usePos: true,
    manageInventory: false,
    manageDelivery: false,
    manageLoyalty: true,
    manageSupport: true,
    viewFinancials: false,
    viewInvoices: true,
    deleteInvoices: false,
    manageSeo: false,
    manageBranches: false,
    manageStaff: false,
    manageSettings: false,
  },
  'مسؤول مخزن وتوصيل': {
    viewAnalytics: true,
    usePos: false,
    manageInventory: true,
    manageDelivery: true,
    manageLoyalty: false,
    manageSupport: false,
    viewFinancials: false,
    viewInvoices: false,
    deleteInvoices: false,
    manageSeo: false,
    manageBranches: true,
    manageStaff: false,
    manageSettings: false,
  },
  'دعم العملاء': {
    viewAnalytics: false,
    usePos: false,
    manageInventory: false,
    manageDelivery: true,
    manageLoyalty: true,
    manageSupport: true,
    viewFinancials: false,
    viewInvoices: true,
    deleteInvoices: false,
    manageSeo: false,
    manageBranches: false,
    manageStaff: false,
    manageSettings: false,
  },
  'سائق توصيل': {
    viewAnalytics: false,
    usePos: false,
    manageInventory: false,
    manageDelivery: true,
    manageLoyalty: false,
    manageSupport: false,
    viewFinancials: false,
    viewInvoices: false,
    deleteInvoices: false,
    manageSeo: false,
    manageBranches: false,
    manageStaff: false,
    manageSettings: false,
  },
  'مسؤول محتوى و SEO': {
    viewAnalytics: true,
    usePos: false,
    manageInventory: true,
    manageDelivery: false,
    manageLoyalty: false,
    manageSupport: false,
    viewFinancials: false,
    viewInvoices: false,
    deleteInvoices: false,
    manageSeo: true,
    manageBranches: false,
    manageStaff: false,
    manageSettings: false,
  },
};

export interface StaffAccount {
  id: number;
  username: string;
  fullName: string;
  role: string;
  avatarUrl?: string;
  branchId?: number | null;
  branchName?: string;
  allowedBranchIds: number[];
  allowedTerminalIds: number[];
  allowedBranchNames?: string[];
  allowedTerminalNames?: string[];
  permissions: StaffPermissions;
  active: boolean;
  isOwner: boolean;
  createdAt?: string | Date | null;
}

export interface CustomerAccount {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  shippingAddress: string;
  shippingZoneId: number | null;
  emailSubscribed: boolean;
  totalVisitSeconds: number;
  visitCount: number;
  lastVisitAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export interface CustomerVisitLog {
  id: number;
  customerId: number;
  sectionPath: string;
  durationSeconds: number;
  visitedAt?: string | Date | null;
}

export type SmartRuleTriggerType =
  | 'purchased_category'
  | 'abandoned_wishlist'
  | 'high_engagement_browse'
  | 'dormant_vip'
  | 'loyalty_tier_reward';

export type ProductSelectionMode =
  | 'smart_personalized'
  | 'category_collection'
  | 'discounted_only'
  | 'manual_pick';

export type CustomerSegmentFilter =
  | 'all_subscribed'
  | 'vip_gold_silver'
  | 'with_wishlist'
  | 'high_engagement'
  | 'recent_buyers'
  | 'no_orders_yet';

export interface CampaignRecommendedProductItem {
  id: number;
  code: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  imageUrl: string;
  reason: string;
  avgRating?: number;
  ratingCount?: number;
}

export interface CustomerEmailCampaign {
  id: number;
  customerId: number;
  customerEmail: string;
  customerName: string;
  campaignName?: string;
  subject: string;
  bodyNote?: string;
  couponCode?: string | null;
  couponSummary?: string;
  ruleId?: number | null;
  targetingSummary?: string;
  recommendedProducts: CampaignRecommendedProductItem[];
  loyaltyPointsSnapshot: number;
  status: string;
  createdAt?: string | Date | null;
}

export interface EmailSmartRule {
  id: number;
  name: string;
  active: boolean;
  triggerType: SmartRuleTriggerType | string;
  targetCategory: string;
  lookbackDays: number;
  targetZoneId: number | null;
  targetTier: string;
  productSelectionMode: ProductSelectionMode | string;
  productCategoryFilter: string;
  minDiscountPercent: number;
  manualProductIds: number[];
  couponId: number | null;
  couponCode: string;
  discountPercent: number;
  emailSubject: string;
  emailBody: string;
  lastRunAt?: string | Date | null;
  totalSentCount: number;
  matchingCustomersCount?: number;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface CustomerProfileData {
  customer: CustomerAccount;
  wishlistIds: number[];
  purchasedProductIds: number[];
  orders: OnlineOrder[];
  loyalty: {
    points: number;
    tier: string;
    totalSpent: number;
    ordersCount: number;
    redeemableValue: number;
  };
  recentVisits: CustomerVisitLog[];
  preferredCategories: Array<{ category: string; score: number }>;
  recommendations: Array<
    Product & { matchReason: string; avgRating: number; ratingCount: number }
  >;
}

export interface AdminCustomerSummary extends CustomerAccount {
  wishlistCount: number;
  ordersCount: number;
  loyaltyPoints: number;
  loyaltyTier: string;
  totalSpent: number;
  purchasedCategories?: string[];
  browsedCategories?: string[];
  lastOrderAt?: string | Date | null;
  recommendedProducts: CampaignRecommendedProductItem[];
}

export interface SupportMessage {
  id: number;
  sessionId: number;
  sender: 'customer' | 'bot' | 'agent' | string;
  senderName: string;
  content: string;
  createdAt?: string | Date | null;
}

export interface SupportSession {
  id: number;
  sessionKey: string;
  customerName: string;
  customerPhone: string;
  mode: 'bot' | 'human' | string;
  status: 'open' | 'closed' | string;
  unreadAdminCount: number;
  lastMessageAt?: string | Date | null;
  createdAt?: string | Date | null;
  messages?: SupportMessage[];
}

export interface ProductInterestReport {
  topViewed: Array<{
    productId: number;
    code: string;
    name: string;
    category: string;
    imageUrl: string;
    stock: number;
    price: number;
    views: number;
    searches: number;
  }>;
  topSearches: Array<{
    query: string;
    count: number;
    matchingProducts: number;
    avgStock: number;
  }>;
  totalViews: number;
  totalSearches: number;
}

export interface SectionSeoMeta {
  title: string;
  description: string;
  keywords: string;
  h1: string;
  kicker?: string;
  subtitle?: string;
  ogImage?: string;
  robots?: string;
  ctaText?: string;
  ctaTarget?: string;
}

export interface SeoSettings {
  id: number;
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  ogImage: string;
  robotsDirective: string;
  googleVerification: string;
  sectionMeta: Record<string, SectionSeoMeta>;
}

export type AdSlot = 'hero_slider' | 'home_top' | 'home_bottom';
export type AdLinkType = 'product' | 'section' | 'none';

export interface StoreAd {
  id: number;
  slot: AdSlot | string;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  ctaText: string;
  linkType: AdLinkType | string;
  targetProductId: number | null;
  targetSection: string;
  active: boolean;
  sortOrder: number;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export const AD_SLOT_INFO: Record<
  AdSlot,
  {
    label: string;
    shortLabel: string;
    description: string;
    recommendedSize: string;
  }
> = {
  hero_slider: {
    label: 'سلايدر منطقة الهيد الرئيسي',
    shortLabel: 'سلايدر الهيد',
    description:
      'شرائح متحركة في منطقة الهيد بالأعلى؛ إذا فُعّل أكثر من إعلان يتحول تلقائياً لسلايدر، وإذا أُطفئ جميعها يظهر غلاف المتجر الافتراضي.',
    recommendedSize: 'عرض أفقي عريض (16:9)',
  },
  home_top: {
    label: 'المنطقة الإعلانية الأولى (أسفل الهيد - قبل المنتجات)',
    shortLabel: 'المنطقة الأولى (أعلى الشبكة)',
    description:
      'بانر إعلاني مميز يظهر مباشرة أسفل الهيد لإبراز عرض أو منتج جديد، ويختفي تماماً عند عدم التفعيل.',
    recommendedSize: 'بانر أفقي (16:9)',
  },
  home_bottom: {
    label: 'المنطقة الإعلانية الثانية (أسفل المنتجات - قبل التذييل)',
    shortLabel: 'المنطقة الثانية (أسفل الشبكة)',
    description:
      'مساحة إعلانية ختامية أنيقة بعد عرض المنتجات، تظهر فقط عند تفعيل إعلان فيها وتختفي تماماً إن كانت فارغة.',
    recommendedSize: 'بانر أفقي (16:9)',
  },
};

export interface SalesAnalytics {
  summary: {
    totalRevenue: number;
    totalOrders: number;
    totalItemsSold: number;
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    lowStockCount: number;
    pendingOrdersCount: number;
  };
  weekly: Array<{
    label: string;
    date: string;
    sales: number;
    orders: number;
    items: number;
  }>;
  monthly: Array<{
    label: string;
    monthKey: string;
    sales: number;
    expenses: number;
    profit: number;
    orders: number;
  }>;
  byCategory: Array<{
    category: string;
    revenue: number;
    units: number;
  }>;
  topProducts: Array<{
    id: number;
    code: string;
    name: string;
    imageUrl: string;
    units: number;
    revenue: number;
  }>;
  byBranch?: Array<{
    branchId: number;
    branchName: string;
    branchCode: string;
    revenue: number;
    orders: number;
    items: number;
  }>;
  byTerminal?: Array<{
    posTerminalId: number;
    posTerminalName: string;
    branchId: number;
    branchName: string;
    revenue: number;
    orders: number;
  }>;
  productInterest?: ProductInterestReport;
}

export interface DailySalesReport {
  date: string;
  branchId?: number | null;
  branchName?: string;
  posTerminalId?: number | null;
  posTerminalName?: string;
  totalRevenue: number;
  totalInvoicesCount: number;
  posRevenue: number;
  posInvoicesCount: number;
  onlineRevenue: number;
  onlineInvoicesCount: number;
  totalItemsSold: number;
  posItemsSold: number;
  totalDiscounts: number;
  totalReturnsAmount?: number;
  returnsCount?: number;
  averagePosInvoiceValue: number;
  paymentBreakdown: Array<{
    method: string;
    count: number;
    revenue: number;
  }>;
  branchBreakdown?: Array<{
    branchId: number;
    branchName: string;
    invoicesCount: number;
    revenue: number;
  }>;
  terminalBreakdown?: Array<{
    posTerminalId: number;
    posTerminalName: string;
    branchName: string;
    invoicesCount: number;
    revenue: number;
  }>;
  topProducts: Array<{
    id: number;
    code: string;
    name: string;
    units: number;
    revenue: number;
  }>;
  posInvoices: Invoice[];
  allInvoices: Invoice[];
  generatedAt: string;
}

export interface StoreSectionRoute {
  slug: string;
  path: string;
  label: string;
  mainSection: string;
  subCategory: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultKeywords: string;
  defaultH1: string;
}

export const STORE_SECTION_ROUTES: StoreSectionRoute[] = [
  {
    slug: 'home',
    path: '/',
    label: 'الرئيسية',
    mainSection: 'الكل',
    subCategory: 'الكل',
    defaultTitle: 'مودانا للأزياء – تسوق أحدث الملابس والأحذية والإكسسوارات',
    defaultDescription:
      'اكتشف أحدث تشكيلات الأزياء النسائية والرجالية وملابس الأطفال والأحذية والإكسسوارات من متجر مودانا مع توصيل سريع والدفع عند الاستلام.',
    defaultKeywords: 'مودانا, متجر ملابس, أزياء نسائية, أزياء رجالية, تسوق أونلاين',
    defaultH1: 'أناقة معاصرة بتفاصيل مختارة لكل مناسبة',
  },
  {
    slug: 'clothing',
    path: '/section/clothing',
    label: 'الملابس',
    mainSection: 'ملابس',
    subCategory: 'الكل',
    defaultTitle: 'قسم الملابس | مودانا للأزياء',
    defaultDescription:
      'تصفح تشكيلة الملابس العصرية للنساء والرجال والأطفال في متجر مودانا بأفضل الخامات والأسعار مع توصيل لباب المنزل.',
    defaultKeywords: 'ملابس عصرية, ملابس نسائية, ملابس رجالية, ملابس أطفال, مودانا',
    defaultH1: 'تشكيلة الملابس العصرية',
  },
  {
    slug: 'women',
    path: '/section/women',
    label: 'ملابس نسائية',
    mainSection: 'ملابس',
    subCategory: 'نسائي',
    defaultTitle: 'أزياء وملابس نسائية | مودانا للأزياء',
    defaultDescription:
      'أرقى فساتين السهرة والملابس اليومية النسائية والبنطلونات والبلوزات من متجر مودانا بمقاسات متنوعة وتوصيل سريع.',
    defaultKeywords: 'فساتين سهرة, ملابس نسائية, أزياء نسائية, بنطلون نسائي, مودانا',
    defaultH1: 'تشكيلة الأزياء النسائية الفاخرة',
  },
  {
    slug: 'men',
    path: '/section/men',
    label: 'ملابس رجالية',
    mainSection: 'ملابس',
    subCategory: 'رجالي',
    defaultTitle: 'أزياء وملابس رجالية | مودانا للأزياء',
    defaultDescription:
      'تسوق القمصان القطنية والجاكيتات والبليزرات وبناطيل الجينز الرجالية العصرية من متجر مودانا مع خدمة الدفع عند الاستلام.',
    defaultKeywords: 'ملابس رجالية, بليزر رجالي, قمصان رجالية, جينز رجالي, مودانا',
    defaultH1: 'أناقة الأزياء الرجالية الكلاسيكية والعصرية',
  },
  {
    slug: 'kids',
    path: '/section/kids',
    label: 'ملابس أطفال',
    mainSection: 'ملابس',
    subCategory: 'أطفال',
    defaultTitle: 'ملابس وأطقم أطفال | مودانا للأزياء',
    defaultDescription:
      'أجمل أطقم الأطفال القطنية وفساتين البنات المريحة والأنيقة للمناسبات والاستخدام اليومي في متجر مودانا.',
    defaultKeywords: 'ملابس أطفال, أطقم أطفال, فساتين بناتي, مودانا',
    defaultH1: 'تشكيلة ملابس الأطفال المريحة والأنيقة',
  },
  {
    slug: 'shoes',
    path: '/section/shoes',
    label: 'الأحذية',
    mainSection: 'أحذية',
    subCategory: 'الكل',
    defaultTitle: 'تشكيلة الأحذية الجلدية والرياضية | مودانا',
    defaultDescription:
      'اكتشف الأحذية الجلدية الرسمية والأحذية اليومية والرياضية للرجال والنساء والأطفال بجودة عالية من متجر مودانا.',
    defaultKeywords: 'أحذية جلدية, أحذية رجالية, أحذية نسائية, أحذية رياضية, مودانا',
    defaultH1: 'تشكيلة الأحذية الفاخرة واليومية',
  },
  {
    slug: 'accessories',
    path: '/section/accessories',
    label: 'الإكسسوارات',
    mainSection: 'إكسسوارات',
    subCategory: 'الكل',
    defaultTitle: 'الحقائب والساعات والإكسسوارات | مودانا',
    defaultDescription:
      'أكمل إطلالتك مع حقائب اليد الجلدية والساعات الكلاسيكية والإكسسوارات المختارة بعناية من متجر مودانا.',
    defaultKeywords: 'حقائب يد, ساعات كلاسيكية, إكسسوارات أزياء, مودانا',
    defaultH1: 'الحقائب والساعات والإكسسوارات الفاخرة',
  },
  {
    slug: 'offers',
    path: '/section/offers',
    label: 'التخفيضات',
    mainSection: 'تخفيضات',
    subCategory: 'الكل',
    defaultTitle: 'تخفيضات وعروض الموسم | مودانا للأزياء',
    defaultDescription:
      'اغتنم أقوى تخفيضات الموسم وعروض الخصم الحصرية على الملابس والأحذية والإكسسوارات في متجر مودانا مع إمكانية استخدام كوبونات الخصم.',
    defaultKeywords: 'تخفيضات ملابس, عروض أزياء, خصومات مودانا, كوبونات خصم',
    defaultH1: 'تخفيضات وعروض الموسم الحصرية',
  },
];

export const BRAND_LOGO = '/assets/aistudio/Glossy_Pink-Orange_Fashion_M_Icon_b2dfad2e.png';

export const HERO_IMAGE = '/src/assets/images/hero_modana_boutique_1796041636530.jpg';

export const DEFAULT_STAFF_AVATAR = '/src/assets/images/staff_avatar_male_1796189376924.jpg';

export const STAFF_AVATAR_PRESETS = [
  {
    label: 'مدير تنفيذي',
    url: '/src/assets/images/staff_avatar_male_1796189376924.jpg',
  },
  {
    label: 'مشرفة مبيعات',
    url: '/src/assets/images/staff_avatar_default_1796189363901.jpg',
  },
] as const;

export const PRODUCT_IMAGES = {
  womenDress: '/src/assets/images/product_women_dress_1796041637307.jpg',
  womenTrousers: '/src/assets/images/product_women_trousers_1796041638120.jpg',
  mensBlazer: '/src/assets/images/product_mens_blazer_1796041639062.jpg',
  kidsOutfit: '/src/assets/images/product_kids_outfit_1796041639174.jpg',
  shoesBag: '/src/assets/images/product_shoes_bag_1796041641143.jpg',
} as const;

export const CATEGORY_SUBTYPES: Record<string, string[]> = {
  نسائي: ['فساتين', 'بنطلون', 'كنزات وبلوزات', 'عبايات', 'أطقم وتنانير'],
  رجالي: ['قمصان', 'بنطلون', 'كنزات وتيشيرت', 'جاكيت وبليزر', 'أطقم'],
  أطفال: ['أطقم أطفال', 'فساتين بناتي', 'بنطلون', 'كنزات'],
  أحذية: ['أحذية نسائية', 'أحذية رجالية', 'أحذية أطفال', 'أحذية رياضية'],
  إكسسوارات: ['حقائب', 'ساعات', 'أوشحة ونظارات'],
};

export const DEFAULT_STORE_CATEGORIES: StoreCategoryConfig[] = [
  {
    id: 'cat-women',
    name: 'نسائي',
    slug: 'women',
    parentGroup: 'ملابس',
    subTypes: [...CATEGORY_SUBTYPES['نسائي']],
    active: true,
    sortOrder: 0,
  },
  {
    id: 'cat-men',
    name: 'رجالي',
    slug: 'men',
    parentGroup: 'ملابس',
    subTypes: [...CATEGORY_SUBTYPES['رجالي']],
    active: true,
    sortOrder: 1,
  },
  {
    id: 'cat-kids',
    name: 'أطفال',
    slug: 'kids',
    parentGroup: 'ملابس',
    subTypes: [...CATEGORY_SUBTYPES['أطفال']],
    active: true,
    sortOrder: 2,
  },
  {
    id: 'cat-shoes',
    name: 'أحذية',
    slug: 'shoes',
    parentGroup: 'أحذية',
    subTypes: [...CATEGORY_SUBTYPES['أحذية']],
    active: true,
    sortOrder: 3,
  },
  {
    id: 'cat-accessories',
    name: 'إكسسوارات',
    slug: 'accessories',
    parentGroup: 'إكسسوارات',
    subTypes: [...CATEGORY_SUBTYPES['إكسسوارات']],
    active: true,
    sortOrder: 4,
  },
];

export const DEFAULT_STORE_NAVBAR_ITEMS: StoreNavbarItem[] = [
  {
    id: 'nav-home',
    label: 'الرئيسية',
    slug: 'home',
    path: '/',
    mainSection: 'الكل',
    subCategory: 'الكل',
    visible: true,
    sortOrder: 0,
  },
  {
    id: 'nav-clothing',
    label: 'الملابس',
    slug: 'clothing',
    path: '/section/clothing',
    mainSection: 'ملابس',
    subCategory: 'الكل',
    visible: true,
    sortOrder: 1,
  },
  {
    id: 'nav-shoes',
    label: 'الأحذية',
    slug: 'shoes',
    path: '/section/shoes',
    mainSection: 'أحذية',
    subCategory: 'الكل',
    visible: true,
    sortOrder: 2,
  },
  {
    id: 'nav-accessories',
    label: 'الإكسسوارات',
    slug: 'accessories',
    path: '/section/accessories',
    mainSection: 'إكسسوارات',
    subCategory: 'الكل',
    visible: true,
    sortOrder: 3,
  },
  {
    id: 'nav-offers',
    label: 'التخفيضات',
    slug: 'offers',
    path: '/section/offers',
    mainSection: 'تخفيضات',
    subCategory: 'الكل',
    visible: true,
    sortOrder: 4,
  },
];

export function sanitizeSectionSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `section-${Date.now().toString().slice(-4)}`;
}

export function getResolvedSectionRoutes(
  settings?: Pick<StoreSettings, 'storeCategories' | 'navbarItems'> | null
): StoreSectionRoute[] {
  const routeMap = new Map<string, StoreSectionRoute>();
  for (const r of STORE_SECTION_ROUTES) {
    routeMap.set(r.slug, { ...r });
  }

  const navItems = settings?.navbarItems;
  if (Array.isArray(navItems)) {
    for (const item of navItems) {
      const slug = (item.slug || '').trim();
      if (!slug) continue;
      const existing = routeMap.get(slug);
      if (existing) {
        routeMap.set(slug, {
          ...existing,
          label: item.label || existing.label,
          path: item.path || existing.path,
          mainSection: item.mainSection || existing.mainSection,
          subCategory: item.subCategory || existing.subCategory,
        });
      } else {
        routeMap.set(slug, {
          slug,
          path: slug === 'home' ? '/' : `/section/${slug}`,
          label: item.label || slug,
          mainSection: item.mainSection || 'الكل',
          subCategory: item.subCategory || 'الكل',
          defaultTitle: `${item.label || slug} | مودانا للأزياء`,
          defaultDescription: `تسوق أحدث تشكيلات ${item.label || slug} من متجر مودانا للأزياء بأفضل الخامات والأسعار مع توصيل سريع.`,
          defaultKeywords: `${item.label || slug}, مودانا, تسوق أونلاين`,
          defaultH1: `تشكيلة ${item.label || slug}`,
        });
      }
    }
  }

  const cats = settings?.storeCategories;
  if (Array.isArray(cats)) {
    for (const cat of cats) {
      const slug = (cat.slug || '').trim();
      if (!slug) continue;
      const mainSec =
        cat.parentGroup === 'أحذية'
          ? 'أحذية'
          : cat.parentGroup === 'إكسسوارات'
            ? 'إكسسوارات'
            : cat.parentGroup === 'ملابس'
              ? 'ملابس'
              : cat.name;
      const existing = routeMap.get(slug);
      if (!existing) {
        routeMap.set(slug, {
          slug,
          path: `/section/${slug}`,
          label: cat.name,
          mainSection: mainSec,
          subCategory: cat.name,
          defaultTitle: `${cat.name} | مودانا للأزياء`,
          defaultDescription: `اكتشف أفضل منتجات قسم ${cat.name} في متجر مودانا مع خيارات متعددة وتوصيل سريع لباب المنزل.`,
          defaultKeywords: `${cat.name}, ${cat.subTypes.join(', ')}, مودانا`,
          defaultH1: `تشكيلة ${cat.name}`,
        });
      }
    }
  }

  return Array.from(routeMap.values());
}

export function getEffectivePrice(p: Pick<Product, 'price' | 'badge' | 'discountPercent'>): number {
  if (p.badge === 'عرض' && p.discountPercent > 0) {
    return Number((p.price * (1 - p.discountPercent / 100)).toFixed(2));
  }
  return Number(p.price.toFixed(2));
}

export function getVariantEffectivePrice(
  variant: Pick<ProductVariant, 'price' | 'discountPercent'>,
  product?: Pick<Product, 'badge' | 'discountPercent'>
): number {
  const basePrice = Number(variant.price || 0);
  const vDisc = Number(variant.discountPercent || 0);
  if (vDisc > 0) {
    return Number((basePrice * (1 - vDisc / 100)).toFixed(2));
  }
  if (product && product.badge === 'عرض' && product.discountPercent > 0) {
    return Number((basePrice * (1 - product.discountPercent / 100)).toFixed(2));
  }
  return Number(basePrice.toFixed(2));
}

export function getProductPriceRange(p: Product): {
  minPrice: number;
  maxPrice: number;
  hasMultiplePrices: boolean;
} {
  const variants = p.variants || [];
  if (variants.length === 0) {
    const eff = getEffectivePrice(p);
    return { minPrice: eff, maxPrice: eff, hasMultiplePrices: false };
  }
  const prices = variants.map((v) => getVariantEffectivePrice(v, p));
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  return {
    minPrice,
    maxPrice,
    hasMultiplePrices: Math.abs(maxPrice - minPrice) > 0.009,
  };
}

export function normalizeStaffIdList(ids: unknown): number[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const raw of ids) {
    const n = Number(raw);
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

export function getStaffAllowedBranchIds(
  user:
    | Pick<StaffAccount, 'isOwner' | 'branchId' | 'allowedBranchIds' | 'allowedTerminalIds'>
    | null
    | undefined,
  allTerminals?: Array<Pick<PosTerminal, 'id' | 'branchId'>>
): number[] {
  if (!user || user.isOwner) return [];
  const explicitBranches = normalizeStaffIdList(user.allowedBranchIds);
  if (explicitBranches.length > 0) return explicitBranches;
  if (user.branchId && user.branchId > 0) return [user.branchId];
  const explicitTerminals = normalizeStaffIdList(user.allowedTerminalIds);
  if (explicitTerminals.length > 0 && allTerminals && allTerminals.length > 0) {
    const derived = new Set<number>();
    for (const t of allTerminals) {
      if (explicitTerminals.includes(t.id) && t.branchId > 0) {
        derived.add(t.branchId);
      }
    }
    return Array.from(derived);
  }
  return [];
}

export function getStaffAllowedTerminalIds(
  user: Pick<StaffAccount, 'isOwner' | 'allowedTerminalIds'> | null | undefined
): number[] {
  if (!user || user.isOwner) return [];
  return normalizeStaffIdList(user.allowedTerminalIds);
}

export function isBranchAllowedForStaff(
  user:
    | Pick<StaffAccount, 'isOwner' | 'branchId' | 'allowedBranchIds' | 'allowedTerminalIds'>
    | null
    | undefined,
  branchId: number | null | undefined,
  allTerminals?: Array<Pick<PosTerminal, 'id' | 'branchId'>>
): boolean {
  if (!user || user.isOwner) return true;
  const allowed = getStaffAllowedBranchIds(user, allTerminals);
  if (allowed.length === 0) return true;
  if (!branchId || branchId <= 0) return false;
  return allowed.includes(branchId);
}

export function isTerminalAllowedForStaff(
  user:
    | Pick<StaffAccount, 'isOwner' | 'branchId' | 'allowedBranchIds' | 'allowedTerminalIds'>
    | null
    | undefined,
  terminalId: number | null | undefined,
  terminalBranchId?: number | null,
  allTerminals?: Array<Pick<PosTerminal, 'id' | 'branchId'>>
): boolean {
  if (!user || user.isOwner) return true;
  if (terminalBranchId !== undefined && terminalBranchId !== null) {
    if (!isBranchAllowedForStaff(user, terminalBranchId, allTerminals)) return false;
  }
  const allowedTerminals = getStaffAllowedTerminalIds(user);
  if (allowedTerminals.length === 0) return true;
  if (!terminalId || terminalId <= 0) return false;
  return allowedTerminals.includes(terminalId);
}

export function filterBranchesForStaff<T extends Pick<Branch, 'id'>>(
  user:
    | Pick<StaffAccount, 'isOwner' | 'branchId' | 'allowedBranchIds' | 'allowedTerminalIds'>
    | null
    | undefined,
  branchList: T[],
  allTerminals?: Array<Pick<PosTerminal, 'id' | 'branchId'>>
): T[] {
  if (!user || user.isOwner) return branchList;
  const allowed = getStaffAllowedBranchIds(user, allTerminals);
  if (allowed.length === 0) return branchList;
  return branchList.filter((b) => allowed.includes(b.id));
}

export function filterTerminalsForStaff<T extends Pick<PosTerminal, 'id' | 'branchId'>>(
  user:
    | Pick<StaffAccount, 'isOwner' | 'branchId' | 'allowedBranchIds' | 'allowedTerminalIds'>
    | null
    | undefined,
  terminalList: T[]
): T[] {
  if (!user || user.isOwner) return terminalList;
  const allowedBranches = getStaffAllowedBranchIds(user, terminalList);
  const allowedTerminals = getStaffAllowedTerminalIds(user);
  return terminalList.filter((t) => {
    if (allowedBranches.length > 0 && !allowedBranches.includes(t.branchId)) return false;
    if (allowedTerminals.length > 0 && !allowedTerminals.includes(t.id)) return false;
    return true;
  });
}
