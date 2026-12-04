import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('مدير النظام'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const staffAccounts = pgTable('staff_accounts', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('مدير النظام'),
  avatarUrl: text('avatar_url').notNull().default(''),
  permissionsJson: text('permissions_json').notNull(),
  branchId: integer('branch_id'),
  allowedBranchIdsJson: text('allowed_branch_ids_json').notNull().default('[]'),
  allowedTerminalIdsJson: text('allowed_terminal_ids_json').notNull().default('[]'),
  active: boolean('active').notNull().default(true),
  isOwner: boolean('is_owner').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const branches = pgTable('branches', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  city: text('city').notNull().default(''),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  managerName: text('manager_name').notNull().default(''),
  isMain: boolean('is_main').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const posTerminals = pgTable('pos_terminals', {
  id: serial('id').primaryKey(),
  branchId: integer('branch_id').notNull(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
  lastActiveAt: timestamp('last_active_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const branchInventory = pgTable('branch_inventory', {
  id: serial('id').primaryKey(),
  branchId: integer('branch_id').notNull(),
  productId: integer('product_id').notNull(),
  variantId: integer('variant_id').notNull().default(0),
  stock: integer('stock').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  barcode: text('barcode').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  subType: text('sub_type').notNull(),
  size: text('size').notNull(),
  color: text('color').notNull(),
  cost: doublePrecision('cost').notNull().default(0),
  price: doublePrecision('price').notNull(),
  stock: integer('stock').notNull().default(0),
  badge: text('badge').notNull().default('عادي'),
  discountPercent: doublePrecision('discount_percent').notNull().default(0),
  imageUrl: text('image_url').notNull(),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const sizeGroups = pgTable('size_groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  categoryHint: text('category_hint').notNull().default('عام'),
  sizesJson: text('sizes_json').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const productColors = pgTable('product_colors', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  hexCode: text('hex_code').notNull().default('#1E293B'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull(),
  size: text('size').notNull(),
  color: text('color').notNull(),
  colorHex: text('color_hex').notNull().default('#1E293B'),
  sku: text('sku').notNull().default(''),
  price: doublePrecision('price').notNull(),
  discountPercent: doublePrecision('discount_percent').notNull().default(0),
  stock: integer('stock').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone'),
  paymentMethod: text('payment_method').notNull(),
  source: text('source').notNull().default('pos'),
  subtotal: doublePrecision('subtotal').notNull(),
  discountType: text('discount_type').notNull().default('fixed'),
  discountValue: doublePrecision('discount_value').notNull().default(0),
  discount: doublePrecision('discount').notNull().default(0),
  couponCode: text('coupon_code'),
  couponDiscount: doublePrecision('coupon_discount').notNull().default(0),
  loyaltyPointsUsed: integer('loyalty_points_used').notNull().default(0),
  loyaltyDiscount: doublePrecision('loyalty_discount').notNull().default(0),
  loyaltyPointsEarned: integer('loyalty_points_earned').notNull().default(0),
  total: doublePrecision('total').notNull(),
  cashierUid: text('cashier_uid'),
  branchId: integer('branch_id'),
  branchName: text('branch_name').notNull().default(''),
  posTerminalId: integer('pos_terminal_id'),
  posTerminalName: text('pos_terminal_name').notNull().default(''),
  itemsJson: text('items_json').notNull(),
  returnedAmount: doublePrecision('returned_amount').notNull().default(0),
  returnStatus: text('return_status').notNull().default('none'), // 'none' | 'partial' | 'full'
  saleDate: text('sale_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const invoiceReturns = pgTable('invoice_returns', {
  id: serial('id').primaryKey(),
  returnNumber: text('return_number').notNull().unique(),
  invoiceId: integer('invoice_id').notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone'),
  refundMethod: text('refund_method').notNull(),
  itemsJson: text('items_json').notNull(),
  refundAmount: doublePrecision('refund_amount').notNull(),
  reason: text('reason').notNull().default(''),
  restockInventory: boolean('restock_inventory').notNull().default(true),
  accountingTrxNumber: text('accounting_trx_number').notNull(),
  processedBy: text('processed_by').notNull().default(''),
  branchId: integer('branch_id'),
  branchName: text('branch_name').notNull().default(''),
  posTerminalId: integer('pos_terminal_id'),
  posTerminalName: text('pos_terminal_name').notNull().default(''),
  returnDate: text('return_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const onlineOrders = pgTable('online_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  customerId: integer('customer_id'),
  customerName: text('customer_name').notNull(),
  phone: text('phone').notNull(),
  address: text('address').notNull(),
  itemsJson: text('items_json').notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  couponCode: text('coupon_code'),
  couponDiscount: doublePrecision('coupon_discount').notNull().default(0),
  loyaltyPointsUsed: integer('loyalty_points_used').notNull().default(0),
  loyaltyDiscount: doublePrecision('loyalty_discount').notNull().default(0),
  loyaltyPointsEarned: integer('loyalty_points_earned').notNull().default(0),
  deliveryZoneName: text('delivery_zone_name').notNull().default('وسط المدينة'),
  deliveryFee: doublePrecision('delivery_fee').notNull().default(3),
  total: doublePrecision('total').notNull(),
  driverId: integer('driver_id'),
  driver: text('driver').notNull().default('غير معين'),
  branchId: integer('branch_id'),
  branchName: text('branch_name').notNull().default(''),
  status: text('status').notNull().default('قيد الانتظار'),
  currentLocation: text('current_location').notNull().default('مستودع مودانا - قيد التجهيز'),
  trackingUpdatedAt: timestamp('tracking_updated_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  trxNumber: text('trx_number').notNull().unique(),
  type: text('type').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  amount: doublePrecision('amount').notNull(),
  branchId: integer('branch_id'),
  branchName: text('branch_name').notNull().default(''),
  posTerminalId: integer('pos_terminal_id'),
  posTerminalName: text('pos_terminal_name').notNull().default(''),
  trxDate: text('trx_date').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  storeName: text('store_name').notNull().default('مودانا'),
  currency: text('currency').notNull().default('$'),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(4),
  quickRestockAmount: integer('quick_restock_amount').notNull().default(10),
  receiptFooter: text('receipt_footer')
    .notNull()
    .default('الاستبدال والاسترجاع خلال 7 أيام من تاريخ الشراء مع إحضار الفاتورة.'),
  freeDeliveryThreshold: doublePrecision('free_delivery_threshold').notNull().default(150),
  loyaltyPointsPerCurrency: doublePrecision('loyalty_points_per_currency').notNull().default(1),
  loyaltyPointValue: doublePrecision('loyalty_point_value').notNull().default(0.1),
  loyaltyMinRedeem: integer('loyalty_min_redeem').notNull().default(20),
  storeCategoriesJson: text('store_categories_json').notNull().default('[]'),
  navbarItemsJson: text('navbar_items_json').notNull().default('[]'),
  heroKicker: text('hero_kicker').notNull().default('تشكيلة 2026 · نسائي · رجالي · أطفال'),
  heroTitle: text('hero_title').notNull().default('أناقة معاصرة بتفاصيل مختارة لكل مناسبة'),
  heroSubtitle: text('hero_subtitle')
    .notNull()
    .default(
      'اكتشف أحدث تشكيلات الأزياء النسائية والرجالية وملابس الأطفال والأحذية والإكسسوارات من متجر مودانا مع توصيل سريع والدفع عند الاستلام.'
    ),
  heroPrimaryText: text('hero_primary_text').notNull().default('تسوق التشكيلة النسائية'),
  heroPrimaryTarget: text('hero_primary_target').notNull().default('women'),
  heroSecondaryText: text('hero_secondary_text').notNull().default('قسم الرجالي'),
  heroSecondaryTarget: text('hero_secondary_target').notNull().default('men'),
  heroTertiaryText: text('hero_tertiary_text').notNull().default('عرض التخفيضات ←'),
  heroTertiaryTarget: text('hero_tertiary_target').notNull().default('offers'),
  envAdminName: text('env_admin_name').notNull().default('المدير العام'),
  envAdminAvatarUrl: text('env_admin_avatar_url').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  type: text('type').notNull().default('percent'),
  value: doublePrecision('value').notNull(),
  minOrderAmount: doublePrecision('min_order_amount').notNull().default(0),
  maxUses: integer('max_uses').notNull().default(100),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: text('expires_at'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const loyaltyCustomers = pgTable('loyalty_customers', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull().unique(),
  points: integer('points').notNull().default(0),
  totalSpent: doublePrecision('total_spent').notNull().default(0),
  ordersCount: integer('orders_count').notNull().default(0),
  tier: text('tier').notNull().default('برونزي'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const deliveryDrivers = pgTable('delivery_drivers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  vehicleType: text('vehicle_type').notNull().default('دراجة'),
  vehicleDetails: text('vehicle_details').notNull().default(''),
  status: text('status').notNull().default('متاح'),
  deliveriesCount: integer('deliveries_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const deliveryZones = pgTable('delivery_zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  fee: doublePrecision('fee').notNull().default(3),
  estimatedTime: text('estimated_time').notNull().default('30 - 45 دقيقة'),
  vehiclePreference: text('vehicle_preference').notNull().default('الكل'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const supportSessions = pgTable('support_sessions', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(),
  customerName: text('customer_name').notNull().default('زائر المتجر'),
  customerPhone: text('customer_phone').notNull().default(''),
  mode: text('mode').notNull().default('bot'), // 'bot' | 'human'
  status: text('status').notNull().default('open'), // 'open' | 'closed'
  unreadAdminCount: integer('unread_admin_count').notNull().default(0),
  lastMessageAt: timestamp('last_message_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const supportMessages = pgTable('support_messages', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').notNull(),
  sender: text('sender').notNull(), // 'customer' | 'bot' | 'agent'
  senderName: text('sender_name').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const productAnalyticsEvents = pgTable('product_analytics_events', {
  id: serial('id').primaryKey(),
  eventType: text('event_type').notNull(), // 'view' | 'search'
  productId: integer('product_id'),
  customerId: integer('customer_id'),
  searchQuery: text('search_query'),
  category: text('category'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const customerAccounts = pgTable('customer_accounts', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull().default(''),
  shippingAddress: text('shipping_address').notNull().default(''),
  shippingZoneId: integer('shipping_zone_id'),
  emailSubscribed: boolean('email_subscribed').notNull().default(true),
  totalVisitSeconds: integer('total_visit_seconds').notNull().default(0),
  visitCount: integer('visit_count').notNull().default(1),
  lastVisitAt: timestamp('last_visit_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const customerWishlists = pgTable('customer_wishlists', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').notNull(),
  productId: integer('product_id').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const customerVisitLogs = pgTable('customer_visit_logs', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').notNull(),
  sectionPath: text('section_path').notNull().default('/'),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  visitedAt: timestamp('visited_at').defaultNow(),
});

export const customerEmailCampaigns = pgTable('customer_email_campaigns', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerName: text('customer_name').notNull(),
  campaignName: text('campaign_name').notNull().default('حملة مقترحات مخصصة'),
  subject: text('subject').notNull(),
  bodyNote: text('body_note').notNull().default(''),
  couponCode: text('coupon_code'),
  couponSummary: text('coupon_summary').notNull().default(''),
  ruleId: integer('rule_id'),
  targetingSummary: text('targeting_summary').notNull().default('مختارات شخصية تلقائية'),
  recommendedProductsJson: text('recommended_products_json').notNull(),
  loyaltyPointsSnapshot: integer('loyalty_points_snapshot').notNull().default(0),
  status: text('status').notNull().default('تم الإرسال'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const emailSmartRules = pgTable('email_smart_rules', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
  triggerType: text('trigger_type').notNull().default('purchased_category'),
  targetCategory: text('target_category').notNull().default('نسائي'),
  lookbackDays: integer('lookback_days').notNull().default(30),
  targetZoneId: integer('target_zone_id'),
  targetTier: text('target_tier').notNull().default('الكل'),
  productSelectionMode: text('product_selection_mode').notNull().default('smart_personalized'),
  productCategoryFilter: text('product_category_filter').notNull().default('الكل'),
  minDiscountPercent: integer('min_discount_percent').notNull().default(0),
  manualProductIdsJson: text('manual_product_ids_json').notNull().default('[]'),
  couponId: integer('coupon_id'),
  couponCode: text('coupon_code').notNull().default(''),
  discountPercent: doublePrecision('discount_percent').notNull().default(10),
  emailSubject: text('email_subject').notNull().default(''),
  emailBody: text('email_body').notNull().default(''),
  lastRunAt: timestamp('last_run_at'),
  totalSentCount: integer('total_sent_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const seoSettings = pgTable('seo_settings', {
  id: serial('id').primaryKey(),
  siteTitle: text('site_title').notNull().default('مودانا للأزياء – تسوق أحدث الملابس والأحذية والإكسسوارات'),
  metaDescription: text('meta_description')
    .notNull()
    .default('تسوق أحدث تشكيلات الأزياء النسائية والرجالية وملابس الأطفال والأحذية والإكسسوارات من متجر مودانا مع توصيل سريع والدفع عند الاستلام.'),
  metaKeywords: text('meta_keywords')
    .notNull()
    .default('مودانا, أزياء, ملابس نسائية, ملابس رجالية, ملابس أطفال, أحذية, إكسسوارات, تسوق أونلاين'),
  ogImage: text('og_image').notNull().default('/src/assets/images/hero_modana_boutique_1796041636530.jpg'),
  robotsDirective: text('robots_directive').notNull().default('index, follow'),
  googleVerification: text('google_verification').notNull().default(''),
  sectionMetaJson: text('section_meta_json').notNull().default('{}'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const productReviews = pgTable('product_reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull(),
  customerId: integer('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  verifiedPurchase: boolean('verified_purchase').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const storeAds = pgTable('store_ads', {
  id: serial('id').primaryKey(),
  slot: text('slot').notNull().default('hero_slider'), // 'hero_slider' | 'home_top' | 'home_bottom'
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  badgeText: text('badge_text').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  ctaText: text('cta_text').notNull().default('تسوق الآن'),
  linkType: text('link_type').notNull().default('section'), // 'product' | 'section' | 'none'
  targetProductId: integer('target_product_id'),
  targetSection: text('target_section').notNull().default('offers'),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

