import { and, asc, desc, eq, or } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from './index.ts';
import {
  branchInventory,
  branches,
  coupons,
  customerAccounts,
  customerEmailCampaigns,
  customerVisitLogs,
  customerWishlists,
  deliveryDrivers,
  deliveryZones,
  emailSmartRules,
  invoiceReturns,
  invoices,
  loyaltyCustomers,
  onlineOrders,
  posTerminals,
  productAnalyticsEvents,
  productColors,
  productReviews,
  productVariants,
  products,
  seoSettings,
  sizeGroups,
  staffAccounts,
  storeAds,
  storeSettings,
  supportMessages,
  supportSessions,
  transactions,
  users,
} from './schema.ts';
import {
  ALL_PERMISSIONS,
  type AdminCustomerSummary,
  type Branch,
  type BranchInventoryItem,
  type CampaignRecommendedProductItem,
  type CartDiscountType,
  type CustomerAccount,
  type CustomerEmailCampaign,
  type CustomerProfileData,
  DEFAULT_STORE_CATEGORIES,
  DEFAULT_STORE_NAVBAR_ITEMS,
  type DailySalesReport,
  type EmailSmartRule,
  type Invoice,
  type InvoiceReturn,
  type LineItem,
  type OrderTrackingResult,
  type OrderTrackingStep,
  type PosTerminal,
  PRODUCT_IMAGES,
  type Product,
  type ProductBranchStock,
  type ProductColorOption,
  type ProductInterestReport,
  type ProductReview,
  type ProductVariant,
  type ReturnLineItem,
  STORE_SECTION_ROUTES,
  type SalesAnalytics,
  type SectionSeoMeta,
  type SeoSettings,
  type SizeGroup,
  type StaffAccount,
  type StaffPermissions,
  type StoreAd,
  type StoreCategoryConfig,
  type StoreNavbarItem,
  type StoreSettings,
  type SupportSession,
  getEffectivePrice,
  getVariantEffectivePrice,
  normalizeStaffIdList,
} from '../types.ts';
import {
  hashPassword,
  parseIdArrayJson,
  toSafeCustomerAccount,
  toSafeStaffAccount,
  verifyPassword,
} from '../middleware/auth.ts';

function parseItemsJson(raw: string): LineItem[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseReturnItemsJson(raw: string): ReturnLineItem[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function computeLoyaltyTier(totalSpent: number): 'برونزي' | 'فضي' | 'ذهبي' {
  if (totalSpent >= 500) return 'ذهبي';
  if (totalSpent >= 200) return 'فضي';
  return 'برونزي';
}

function normalizePhone(phone: string): string {
  return phone.replace(/\s+/g, '').trim();
}

export async function ensureInitialData() {
  try {
    const existingSettings = await db.select().from(storeSettings).limit(1);
    if (existingSettings.length === 0) {
      await db.insert(storeSettings).values({
        storeName: 'مودانا',
        currency: '$',
        lowStockThreshold: 4,
        receiptFooter: 'الاستبدال والاسترجاع خلال 7 أيام من تاريخ الشراء مع إحضار الفاتورة.',
        freeDeliveryThreshold: 150,
        loyaltyPointsPerCurrency: 1,
        loyaltyPointValue: 0.1,
        loyaltyMinRedeem: 20,
      });
    }

    const existingZones = await db.select().from(deliveryZones).limit(1);
    if (existingZones.length === 0) {
      await db
        .insert(deliveryZones)
        .values([
          {
            name: 'وسط المدينة',
            fee: 3,
            estimatedTime: '30 - 45 دقيقة',
            vehiclePreference: 'دراجة',
            active: true,
          },
          {
            name: 'الأطراف والضواحي',
            fee: 5,
            estimatedTime: '45 - 60 دقيقة',
            vehiclePreference: 'الكل',
            active: true,
          },
          {
            name: 'محافظات أخرى',
            fee: 8,
            estimatedTime: '1 - 2 يوم عمل',
            vehiclePreference: 'سيارة',
            active: true,
          },
        ])
        .onConflictDoNothing();
    }

    const existingDrivers = await db.select().from(deliveryDrivers).limit(1);
    if (existingDrivers.length === 0) {
      await db.insert(deliveryDrivers).values([
        {
          name: 'أحمد العلي',
          phone: '0944112233',
          vehicleType: 'دراجة',
          vehicleDetails: 'دراجة سريعة #1',
          status: 'متاح',
          deliveriesCount: 18,
        },
        {
          name: 'سامر الخطيب',
          phone: '0955223344',
          vehicleType: 'سيارة',
          vehicleDetails: 'سيارة فان فضية',
          status: 'متاح',
          deliveriesCount: 24,
        },
        {
          name: 'كريم منصور',
          phone: '0933445566',
          vehicleType: 'دراجة',
          vehicleDetails: 'دراجة نارية #2',
          status: 'متاح',
          deliveriesCount: 11,
        },
      ]);
    }

    const existingCoupons = await db.select().from(coupons).limit(1);
    if (existingCoupons.length === 0) {
      await db
        .insert(coupons)
        .values([
          {
            code: 'MODANA10',
            type: 'percent',
            value: 10,
            minOrderAmount: 30,
            maxUses: 200,
            usedCount: 14,
            expiresAt: '2026-12-31',
            active: true,
          },
          {
            code: 'WELCOME5',
            type: 'fixed',
            value: 5,
            minOrderAmount: 25,
            maxUses: 100,
            usedCount: 8,
            expiresAt: '2026-12-31',
            active: true,
          },
          {
            code: 'VIP20',
            type: 'percent',
            value: 20,
            minOrderAmount: 120,
            maxUses: 50,
            usedCount: 3,
            expiresAt: '2026-12-31',
            active: true,
          },
        ])
        .onConflictDoNothing();
    }

    const existingLoyalty = await db.select().from(loyaltyCustomers).limit(1);
    if (existingLoyalty.length === 0) {
      await db
        .insert(loyaltyCustomers)
        .values([
          {
            fullName: 'ليلى المنصور',
            phone: '0933112233',
            points: 180,
            totalSpent: 260,
            ordersCount: 3,
            tier: 'فضي',
          },
          {
            fullName: 'منى الشامي',
            phone: '0944556677',
            points: 420,
            totalSpent: 540,
            ordersCount: 6,
            tier: 'ذهبي',
          },
          {
            fullName: 'كريم الصباغ',
            phone: '0988112244',
            points: 65,
            totalSpent: 110,
            ordersCount: 2,
            tier: 'برونزي',
          },
        ])
        .onConflictDoNothing();
    }

    const existingProducts = await db.select().from(products).limit(1);
    if (existingProducts.length === 0) {
      const seedProducts = [
        {
          code: 'MD-101',
          barcode: '6281001001015',
          name: 'فستان سهرة شيفون مطرز',
          category: 'نسائي',
          subType: 'فساتين',
          size: 'M',
          color: 'وردي ملكي',
          cost: 45,
          price: 85,
          stock: 8,
          badge: 'جديد',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.womenDress,
        },
        {
          code: 'MD-102',
          barcode: '6281001001022',
          name: 'فستان صيفي كتان ناعم',
          category: 'نسائي',
          subType: 'فساتين',
          size: 'L',
          color: 'أبيض كريمي',
          cost: 28,
          price: 55,
          stock: 12,
          badge: 'عرض',
          discountPercent: 25,
          imageUrl: PRODUCT_IMAGES.womenDress,
        },
        {
          code: 'MD-103',
          barcode: '6281001001039',
          name: 'بنطلون نسائي قماش واسع الأرجل',
          category: 'نسائي',
          subType: 'بنطلون',
          size: 'M',
          color: 'بيج فاتح',
          cost: 22,
          price: 44,
          stock: 10,
          badge: 'جديد',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.womenTrousers,
        },
        {
          code: 'MD-104',
          barcode: '6281001001046',
          name: 'كنزة نسائية صوف ناعم',
          category: 'نسائي',
          subType: 'كنزات وبلوزات',
          size: 'S',
          color: 'وردي باستيل',
          cost: 19,
          price: 38,
          stock: 3,
          badge: 'عادي',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.womenTrousers,
        },
        {
          code: 'MD-201',
          barcode: '6281001002012',
          name: 'قميص رجالي قطن فاخر',
          category: 'رجالي',
          subType: 'قمصان',
          size: 'L',
          color: 'أزرق سماوي',
          cost: 20,
          price: 42,
          stock: 14,
          badge: 'جديد',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.mensBlazer,
        },
        {
          code: 'MD-202',
          barcode: '6281001002029',
          name: 'جاكيت بليزر رجالي كاجوال',
          category: 'رجالي',
          subType: 'جاكيت وبليزر',
          size: 'XL',
          color: 'كحلي',
          cost: 40,
          price: 78,
          stock: 6,
          badge: 'عرض',
          discountPercent: 20,
          imageUrl: PRODUCT_IMAGES.mensBlazer,
        },
        {
          code: 'MD-203',
          barcode: '6281001002036',
          name: 'بنطال جينز رجالي قصة عصرية',
          category: 'رجالي',
          subType: 'بنطلون',
          size: 'M',
          color: 'أزرق غامق',
          cost: 22,
          price: 45,
          stock: 9,
          badge: 'عادي',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.mensBlazer,
        },
        {
          code: 'MD-301',
          barcode: '6281001003019',
          name: 'طقم أطفال قطني أنيق',
          category: 'أطفال',
          subType: 'أطقم أطفال',
          size: 'S',
          color: 'بيج ورمادي',
          cost: 15,
          price: 30,
          stock: 10,
          badge: 'جديد',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.kidsOutfit,
        },
        {
          code: 'MD-302',
          barcode: '6281001003026',
          name: 'فستان بناتي تول حفلات',
          category: 'أطفال',
          subType: 'فساتين بناتي',
          size: 'M',
          color: 'وردي فاتح',
          cost: 18,
          price: 36,
          stock: 2,
          badge: 'عرض',
          discountPercent: 30,
          imageUrl: PRODUCT_IMAGES.kidsOutfit,
        },
        {
          code: 'MD-601',
          barcode: '6281001006010',
          name: 'حذاء جلدي رسمي فاخر',
          category: 'أحذية',
          subType: 'أحذية رجالية',
          size: '42',
          color: 'بني داكن',
          cost: 32,
          price: 68,
          stock: 7,
          badge: 'عرض',
          discountPercent: 15,
          imageUrl: PRODUCT_IMAGES.shoesBag,
        },
        {
          code: 'MD-501',
          barcode: '6281001005013',
          name: 'حقيبة يد جلدية عنابية أنيقة',
          category: 'إكسسوارات',
          subType: 'حقائب',
          size: 'Free Size',
          color: 'عنابي',
          cost: 22,
          price: 48,
          stock: 9,
          badge: 'عرض',
          discountPercent: 25,
          imageUrl: PRODUCT_IMAGES.shoesBag,
        },
        {
          code: 'MD-502',
          barcode: '6281001005020',
          name: 'ساعة يد كلاسيكية فاخرة',
          category: 'إكسسوارات',
          subType: 'ساعات',
          size: 'Free Size',
          color: 'ذهبي',
          cost: 30,
          price: 65,
          stock: 11,
          badge: 'جديد',
          discountPercent: 0,
          imageUrl: PRODUCT_IMAGES.shoesBag,
        },
      ];

      await db.insert(products).values(seedProducts).onConflictDoNothing();
    }

    const existingInvoices = await db.select().from(invoices).limit(1);
    if (existingInvoices.length === 0) {
      const now = new Date();
      const formatIsoDate = (d: Date) => d.toISOString().split('T')[0];

      const sampleHistory: Array<{
        daysAgo: number;
        customer: string;
        method: string;
        source: string;
        items: LineItem[];
        discount: number;
      }> = [
        {
          daysAgo: 145,
          customer: 'منى الشامي',
          method: 'بطاقة بنكية',
          source: 'pos',
          discount: 10,
          items: [
            { id: 1, code: 'MD-101', barcode: '6281001001015', name: 'فستان سهرة شيفون مطرز', category: 'نسائي', size: 'M', color: 'وردي ملكي', price: 85, qty: 2, imageUrl: PRODUCT_IMAGES.womenDress },
            { id: 11, code: 'MD-501', barcode: '6281001005013', name: 'حقيبة يد جلدية عنابية أنيقة', category: 'إكسسوارات', size: 'Free Size', color: 'عنابي', price: 36, qty: 1, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
        {
          daysAgo: 115,
          customer: 'طارق العبدالله',
          method: 'نقدي (كاش)',
          source: 'pos',
          discount: 0,
          items: [
            { id: 6, code: 'MD-202', barcode: '6281001002029', name: 'جاكيت بليزر رجالي كاجوال', category: 'رجالي', size: 'XL', color: 'كحلي', price: 62.4, qty: 2, imageUrl: PRODUCT_IMAGES.mensBlazer },
            { id: 10, code: 'MD-601', barcode: '6281001006010', name: 'حذاء جلدي رسمي فاخر', category: 'أحذية', size: '42', color: 'بني داكن', price: 57.8, qty: 2, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
        {
          daysAgo: 82,
          customer: 'رنا الحسن',
          method: 'توصيل - الدفع عند الاستلام',
          source: 'online',
          discount: 5,
          items: [
            { id: 3, code: 'MD-103', barcode: '6281001001039', name: 'بنطلون نسائي قماش واسع الأرجل', category: 'نسائي', size: 'M', color: 'بيج فاتح', price: 44, qty: 3, imageUrl: PRODUCT_IMAGES.womenTrousers },
            { id: 8, code: 'MD-301', barcode: '6281001003019', name: 'طقم أطفال قطني أنيق', category: 'أطفال', size: 'S', color: 'بيج ورمادي', price: 30, qty: 2, imageUrl: PRODUCT_IMAGES.kidsOutfit },
          ],
        },
        {
          daysAgo: 50,
          customer: 'خالد النجار',
          method: 'بطاقة بنكية',
          source: 'pos',
          discount: 12,
          items: [
            { id: 5, code: 'MD-201', barcode: '6281001002012', name: 'قميص رجالي قطن فاخر', category: 'رجالي', size: 'L', color: 'أزرق سماوي', price: 42, qty: 4, imageUrl: PRODUCT_IMAGES.mensBlazer },
            { id: 12, code: 'MD-502', barcode: '6281001005020', name: 'ساعة يد كلاسيكية فاخرة', category: 'إكسسوارات', size: 'Free Size', color: 'ذهبي', price: 65, qty: 2, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
        {
          daysAgo: 25,
          customer: 'سلمى الدالي',
          method: 'نقدي (كاش)',
          source: 'pos',
          discount: 0,
          items: [
            { id: 1, code: 'MD-101', barcode: '6281001001015', name: 'فستان سهرة شيفون مطرز', category: 'نسائي', size: 'M', color: 'وردي ملكي', price: 85, qty: 2, imageUrl: PRODUCT_IMAGES.womenDress },
            { id: 2, code: 'MD-102', barcode: '6281001001022', name: 'فستان صيفي كتان ناعم', category: 'نسائي', size: 'L', color: 'أبيض كريمي', price: 41.25, qty: 2, imageUrl: PRODUCT_IMAGES.womenDress },
          ],
        },
        {
          daysAgo: 6,
          customer: 'دانا مراد',
          method: 'بطاقة بنكية',
          source: 'pos',
          discount: 5,
          items: [
            { id: 1, code: 'MD-101', barcode: '6281001001015', name: 'فستان سهرة شيفون مطرز', category: 'نسائي', size: 'M', color: 'وردي ملكي', price: 85, qty: 1, imageUrl: PRODUCT_IMAGES.womenDress },
            { id: 11, code: 'MD-501', barcode: '6281001005013', name: 'حقيبة يد جلدية عنابية أنيقة', category: 'إكسسوارات', size: 'Free Size', color: 'عنابي', price: 36, qty: 1, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
        {
          daysAgo: 5,
          customer: 'كريم الصباغ',
          method: 'نقدي (كاش)',
          source: 'pos',
          discount: 0,
          items: [
            { id: 6, code: 'MD-202', barcode: '6281001002029', name: 'جاكيت بليزر رجالي كاجوال', category: 'رجالي', size: 'XL', color: 'كحلي', price: 62.4, qty: 2, imageUrl: PRODUCT_IMAGES.mensBlazer },
            { id: 5, code: 'MD-201', barcode: '6281001002012', name: 'قميص رجالي قطن فاخر', category: 'رجالي', size: 'L', color: 'أزرق سماوي', price: 42, qty: 1, imageUrl: PRODUCT_IMAGES.mensBlazer },
          ],
        },
        {
          daysAgo: 4,
          customer: 'هبة العلي',
          method: 'توصيل - الدفع عند الاستلام',
          source: 'online',
          discount: 0,
          items: [
            { id: 3, code: 'MD-103', barcode: '6281001001039', name: 'بنطلون نسائي قماش واسع الأرجل', category: 'نسائي', size: 'M', color: 'بيج فاتح', price: 44, qty: 2, imageUrl: PRODUCT_IMAGES.womenTrousers },
            { id: 8, code: 'MD-301', barcode: '6281001003019', name: 'طقم أطفال قطني أنيق', category: 'أطفال', size: 'S', color: 'بيج ورمادي', price: 30, qty: 2, imageUrl: PRODUCT_IMAGES.kidsOutfit },
          ],
        },
        {
          daysAgo: 3,
          customer: 'سامي القاسم',
          method: 'بطاقة بنكية',
          source: 'pos',
          discount: 10,
          items: [
            { id: 10, code: 'MD-601', barcode: '6281001006010', name: 'حذاء جلدي رسمي فاخر', category: 'أحذية', size: '42', color: 'بني داكن', price: 57.8, qty: 2, imageUrl: PRODUCT_IMAGES.shoesBag },
            { id: 12, code: 'MD-502', barcode: '6281001005020', name: 'ساعة يد كلاسيكية فاخرة', category: 'إكسسوارات', size: 'Free Size', color: 'ذهبي', price: 65, qty: 1, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
        {
          daysAgo: 2,
          customer: 'نور الهدى',
          method: 'نقدي (كاش)',
          source: 'pos',
          discount: 0,
          items: [
            { id: 1, code: 'MD-101', barcode: '6281001001015', name: 'فستان سهرة شيفون مطرز', category: 'نسائي', size: 'M', color: 'وردي ملكي', price: 85, qty: 2, imageUrl: PRODUCT_IMAGES.womenDress },
            { id: 4, code: 'MD-104', barcode: '6281001001046', name: 'كنزة نسائية صوف ناعم', category: 'نسائي', size: 'S', color: 'وردي باستيل', price: 38, qty: 1, imageUrl: PRODUCT_IMAGES.womenTrousers },
          ],
        },
        {
          daysAgo: 1,
          customer: 'مازن خطاب',
          method: 'بطاقة بنكية',
          source: 'pos',
          discount: 8,
          items: [
            { id: 7, code: 'MD-203', barcode: '6281001002036', name: 'بنطال جينز رجالي قصة عصرية', category: 'رجالي', size: 'M', color: 'أزرق غامق', price: 45, qty: 2, imageUrl: PRODUCT_IMAGES.mensBlazer },
            { id: 6, code: 'MD-202', barcode: '6281001002029', name: 'جاكيت بليزر رجالي كاجوال', category: 'رجالي', size: 'XL', color: 'كحلي', price: 62.4, qty: 1, imageUrl: PRODUCT_IMAGES.mensBlazer },
          ],
        },
        {
          daysAgo: 0,
          customer: 'ريم الحلبي',
          method: 'نقدي (كاش)',
          source: 'pos',
          discount: 5,
          items: [
            { id: 2, code: 'MD-102', barcode: '6281001001022', name: 'فستان صيفي كتان ناعم', category: 'نسائي', size: 'L', color: 'أبيض كريمي', price: 41.25, qty: 2, imageUrl: PRODUCT_IMAGES.womenDress },
            { id: 11, code: 'MD-501', barcode: '6281001005013', name: 'حقيبة يد جلدية عنابية أنيقة', category: 'إكسسوارات', size: 'Free Size', color: 'عنابي', price: 36, qty: 1, imageUrl: PRODUCT_IMAGES.shoesBag },
          ],
        },
      ];

      for (let i = 0; i < sampleHistory.length; i++) {
        const row = sampleHistory[i];
        const d = new Date(now);
        d.setDate(now.getDate() - row.daysAgo);
        const iso = formatIsoDate(d);
        const subtotal = Number(
          row.items.reduce((acc, item) => acc + item.price * item.qty, 0).toFixed(2)
        );
        const total = Number(Math.max(0, subtotal - row.discount).toFixed(2));
        const invNum = `INV-${202601 + i}`;

        await db
          .insert(invoices)
          .values({
            invoiceNumber: invNum,
            customerName: row.customer,
            paymentMethod: row.method,
            source: row.source,
            subtotal,
            discountType: 'fixed',
            discountValue: row.discount,
            discount: row.discount,
            total,
            itemsJson: JSON.stringify(row.items),
            saleDate: iso,
            createdAt: d,
          })
          .onConflictDoNothing();

        await db
          .insert(transactions)
          .values({
            trxNumber: `TRX-S${202601 + i}`,
            type: 'وارد',
            category: row.source === 'online' ? 'مبيعات التوصيل والموقع' : 'مبيعات المحل (الكاشير)',
            description: `فاتورة مبيعات (${invNum}) - العميل: ${row.customer}`,
            amount: total,
            trxDate: iso,
            createdAt: d,
          })
          .onConflictDoNothing();
      }
    }

    const existingTrx = await db.select().from(transactions).limit(1);
    if (existingTrx.length <= 12) {
      const now = new Date();
      const isoDaysAgo = (days: number) => {
        const d = new Date(now);
        d.setDate(now.getDate() - days);
        return d.toISOString().split('T')[0];
      };
      await db
        .insert(transactions)
        .values([
          {
            trxNumber: 'TRX-1001',
            type: 'وارد',
            category: 'إيرادات أخرى',
            description: 'رصيد افتتاحي للخزينة',
            amount: 1800,
            trxDate: isoDaysAgo(150),
          },
          {
            trxNumber: 'TRX-1002',
            type: 'صادر',
            category: 'بضائع ومشتريات',
            description: 'توريد تشكيلة فساتين وملابس موسمية',
            amount: 520,
            trxDate: isoDaysAgo(120),
          },
          {
            trxNumber: 'TRX-1003',
            type: 'صادر',
            category: 'إيجار وفواتير',
            description: 'إيجار المعرض والكهرباء',
            amount: 240,
            trxDate: isoDaysAgo(60),
          },
          {
            trxNumber: 'TRX-1004',
            type: 'صادر',
            category: 'تغليف وشحن',
            description: 'مستلزمات تغليف فاخرة وأكياس مودانا',
            amount: 140,
            trxDate: isoDaysAgo(12),
          },
        ])
        .onConflictDoNothing();
    }

    const existingOrders = await db.select().from(onlineOrders).limit(1);
    if (existingOrders.length === 0) {
      await db
        .insert(onlineOrders)
        .values({
          orderNumber: 'ORD-5010',
          customerName: 'ليلى المنصور',
          phone: '0933112233',
          address: 'حي الروضة - شارع الجلاء - بناء 12',
          itemsJson: JSON.stringify([
            {
              id: 1,
              code: 'MD-101',
              barcode: '6281001001015',
              name: 'فستان سهرة شيفون مطرز',
              category: 'نسائي',
              size: 'M',
              color: 'وردي ملكي',
              price: 85,
              qty: 1,
              imageUrl: PRODUCT_IMAGES.womenDress,
            },
          ]),
          subtotal: 85,
          deliveryZoneName: 'وسط المدينة',
          deliveryFee: 3,
          total: 88,
          loyaltyPointsEarned: 85,
          driver: 'أحمد العلي (دراجة)',
          status: 'قيد الانتظار',
        })
        .onConflictDoNothing();
    }

    const existingSeo = await db.select().from(seoSettings).limit(1);
    if (existingSeo.length === 0) {
      await db.insert(seoSettings).values({
        siteTitle: 'مودانا للأزياء – تسوق أحدث الملابس والأحذية والإكسسوارات',
        metaDescription:
          'تسوق أحدث تشكيلات الأزياء النسائية والرجالية وملابس الأطفال والأحذية والإكسسوارات من متجر مودانا مع توصيل سريع والدفع عند الاستلام.',
        metaKeywords:
          'مودانا, أزياء, ملابس نسائية, ملابس رجالية, ملابس أطفال, أحذية, إكسسوارات, تسوق أونلاين',
        ogImage: '/src/assets/images/hero_modana_boutique_1796041636530.jpg',
        robotsDirective: 'index, follow',
        googleVerification: '',
        sectionMetaJson: JSON.stringify(buildDefaultSectionMeta()),
      });
    }

    const existingAnalytics = await db.select().from(productAnalyticsEvents).limit(1);
    if (existingAnalytics.length === 0) {
      const allSeedProds = await db.select().from(products);
      const byCode = new Map(allSeedProds.map((p) => [p.code, p]));
      const seedEvents: Array<{
        eventType: 'view' | 'search';
        productId?: number | null;
        searchQuery?: string | null;
        category?: string | null;
      }> = [];

      const viewCounts: Array<[string, number]> = [
        ['MD-101', 28],
        ['MD-302', 22],
        ['MD-104', 19],
        ['MD-202', 17],
        ['MD-501', 15],
        ['MD-102', 13],
        ['MD-601', 11],
        ['MD-201', 9],
      ];

      for (const [code, count] of viewCounts) {
        const prod = byCode.get(code);
        if (prod) {
          for (let i = 0; i < count; i++) {
            seedEvents.push({
              eventType: 'view',
              productId: prod.id,
              category: prod.category,
            });
          }
        }
      }

      const searchTerms: Array<[string, number]> = [
        ['فستان سهرة', 18],
        ['بليزر رجالي', 14],
        ['حقيبة يد', 12],
        ['فستان بناتي', 11],
        ['كنزة صوف', 9],
        ['حذاء جلدي', 7],
        ['عباية سوداء', 6],
      ];
      for (const [q, count] of searchTerms) {
        for (let i = 0; i < count; i++) {
          seedEvents.push({
            eventType: 'search',
            searchQuery: q,
          });
        }
      }

      if (seedEvents.length > 0) {
        await db.insert(productAnalyticsEvents).values(seedEvents);
      }
    }

    const existingSupport = await db.select().from(supportSessions).limit(1);
    if (existingSupport.length === 0) {
      const [s1] = await db
        .insert(supportSessions)
        .values({
          sessionKey: 'seed-chat-layla',
          customerName: 'ليلى المنصور',
          customerPhone: '0933112233',
          mode: 'human',
          status: 'open',
          unreadAdminCount: 1,
        })
        .returning();

      if (s1) {
        await db.insert(supportMessages).values([
          {
            sessionId: s1.id,
            sender: 'bot',
            senderName: 'مساعد مودانا الآلي',
            content: 'أهلاً بك في متجر مودانا! كيف يمكنني مساعدتك اليوم؟ يمكنك الاستفسار عن التوصيل، الكوبونات، المقاسات، أو التحدث مع موظف مباشرة.',
          },
          {
            sessionId: s1.id,
            sender: 'customer',
            senderName: 'ليلى المنصور',
            content: 'مرحباً، أرغب بتأكيد موعد توصيل طلبي رقم ORD-5010 وهل يتوفر مقاس L من فستان السهرة الشيفون؟',
          },
        ]);
      }

      const [s2] = await db
        .insert(supportSessions)
        .values({
          sessionKey: 'seed-chat-karim',
          customerName: 'كريم الصباغ',
          customerPhone: '0988112244',
          mode: 'bot',
          status: 'open',
          unreadAdminCount: 0,
        })
        .returning();

      if (s2) {
        await db.insert(supportMessages).values([
          {
            sessionId: s2.id,
            sender: 'customer',
            senderName: 'كريم الصباغ',
            content: 'ما هي كوبونات الخصم المتوفرة حالياً؟',
          },
          {
            sessionId: s2.id,
            sender: 'bot',
            senderName: 'مساعد مودانا الآلي',
            content: 'تتوفر لدينا الكوبونات الفعّالة التالية: MODANA10 (خصم 10%)، WELCOME5 (خصم 5$)، VIP20 (خصم 20% للطلبات فوق 120$).',
          },
        ]);
      }
    }
    const existingSizeGroups = await db.select().from(sizeGroups).limit(1);
    if (existingSizeGroups.length === 0) {
      await db
        .insert(sizeGroups)
        .values([
          {
            name: 'مقاسات الملابس العامة',
            categoryHint: 'ملابس',
            sizesJson: JSON.stringify(['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']),
            sortOrder: 1,
          },
          {
            name: 'مقاسات البنطلون (أرقام)',
            categoryHint: 'بنطلون',
            sizesJson: JSON.stringify(['28', '30', '32', '34', '36', '38', '40', '42', '44']),
            sortOrder: 2,
          },
          {
            name: 'أحذية أطفال (24 - 36)',
            categoryHint: 'أحذية أطفال',
            sizesJson: JSON.stringify([
              '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36',
            ]),
            sortOrder: 3,
          },
          {
            name: 'أحذية نسائية (37 - 40)',
            categoryHint: 'أحذية نسائية',
            sizesJson: JSON.stringify(['37', '38', '39', '40']),
            sortOrder: 4,
          },
          {
            name: 'أحذية رجالية (40 - 44)',
            categoryHint: 'أحذية رجالية',
            sizesJson: JSON.stringify(['40', '41', '42', '43', '44']),
            sortOrder: 5,
          },
          {
            name: 'مقاس موحد / إكسسوارات',
            categoryHint: 'إكسسوارات',
            sizesJson: JSON.stringify(['Free Size', 'Small', 'Medium', 'Large']),
            sortOrder: 6,
          },
        ])
        .onConflictDoNothing();
    }

    const existingColors = await db.select().from(productColors).limit(1);
    if (existingColors.length === 0) {
      await db
        .insert(productColors)
        .values([
          { name: 'أسود', hexCode: '#111827' },
          { name: 'أبيض كريمي', hexCode: '#F8FAFC' },
          { name: 'وردي ملكي', hexCode: '#BE185D' },
          { name: 'وردي باستيل', hexCode: '#F9A8D4' },
          { name: 'وردي فاتح', hexCode: '#F472B6' },
          { name: 'بيج فاتح', hexCode: '#E7D8C9' },
          { name: 'أزرق سماوي', hexCode: '#38BDF8' },
          { name: 'أزرق غامق', hexCode: '#1E3A8A' },
          { name: 'كحلي', hexCode: '#172554' },
          { name: 'بني داكن', hexCode: '#5C3A21' },
          { name: 'عنابي', hexCode: '#881337' },
          { name: 'ذهبي', hexCode: '#D97706' },
          { name: 'رمادي', hexCode: '#6B7280' },
          { name: 'أخضر زمردي', hexCode: '#047857' },
          { name: 'أحمر', hexCode: '#DC2626' },
        ])
        .onConflictDoNothing();
    }

    // Ensure showcase shoe products exist for women & kids sizes (37-40, 24-36)
    const extraShoeSeeds = [
      {
        code: 'MD-602',
        barcode: '6281001006027',
        name: 'حذاء نسائي كلاسيكي كعب مريح',
        category: 'أحذية',
        subType: 'أحذية نسائية',
        size: '37 - 40',
        color: 'أسود، بيج فاتح',
        cost: 28,
        price: 58,
        stock: 16,
        badge: 'جديد',
        discountPercent: 0,
        imageUrl: PRODUCT_IMAGES.shoesBag,
      },
      {
        code: 'MD-603',
        barcode: '6281001006034',
        name: 'حذاء أطفال رياضي خفيف',
        category: 'أحذية',
        subType: 'أحذية أطفال',
        size: '24 - 36',
        color: 'أزرق سماوي، وردي فاتح',
        cost: 16,
        price: 34,
        stock: 22,
        badge: 'عرض',
        discountPercent: 10,
        imageUrl: PRODUCT_IMAGES.shoesBag,
      },
    ];
    for (const shoe of extraShoeSeeds) {
      await db.insert(products).values(shoe).onConflictDoNothing();
    }

    const existingVariants = await db.select().from(productVariants).limit(1);
    if (existingVariants.length === 0) {
      const [allProds, allCols] = await Promise.all([
        db.select().from(products),
        db.select().from(productColors),
      ]);
      const colorHexMap = new Map(allCols.map((c) => [c.name, c.hexCode]));
      const getHex = (colorName: string) =>
        colorHexMap.get(colorName) ||
        colorHexMap.get(colorName.split('،')[0]?.trim() || '') ||
        '#1E293B';

      const variantSeeds: Array<{
        productId: number;
        size: string;
        color: string;
        colorHex: string;
        sku: string;
        price: number;
        discountPercent: number;
        stock: number;
      }> = [];

      const customProductMatrices: Record<
        string,
        Array<{ size: string; color: string; price: number; discountPercent: number; stock: number }>
      > = {
        'MD-601': [
          { size: '40', color: 'بني داكن', price: 68, discountPercent: 15, stock: 3 },
          { size: '41', color: 'بني داكن', price: 68, discountPercent: 15, stock: 4 },
          { size: '42', color: 'بني داكن', price: 68, discountPercent: 15, stock: 4 },
          { size: '43', color: 'بني داكن', price: 70, discountPercent: 15, stock: 3 },
          { size: '44', color: 'بني داكن', price: 72, discountPercent: 10, stock: 2 },
          { size: '41', color: 'أسود', price: 68, discountPercent: 0, stock: 4 },
          { size: '42', color: 'أسود', price: 68, discountPercent: 0, stock: 5 },
          { size: '43', color: 'أسود', price: 70, discountPercent: 0, stock: 3 },
          { size: '44', color: 'أسود', price: 72, discountPercent: 0, stock: 2 },
        ],
        'MD-602': [
          { size: '37', color: 'أسود', price: 58, discountPercent: 0, stock: 4 },
          { size: '38', color: 'أسود', price: 58, discountPercent: 0, stock: 4 },
          { size: '39', color: 'أسود', price: 58, discountPercent: 0, stock: 3 },
          { size: '40', color: 'أسود', price: 60, discountPercent: 0, stock: 2 },
          { size: '37', color: 'بيج فاتح', price: 58, discountPercent: 10, stock: 3 },
          { size: '38', color: 'بيج فاتح', price: 58, discountPercent: 10, stock: 4 },
          { size: '39', color: 'بيج فاتح', price: 58, discountPercent: 10, stock: 2 },
        ],
        'MD-603': [
          { size: '24', color: 'أزرق سماوي', price: 32, discountPercent: 0, stock: 4 },
          { size: '26', color: 'أزرق سماوي', price: 32, discountPercent: 0, stock: 4 },
          { size: '28', color: 'أزرق سماوي', price: 34, discountPercent: 10, stock: 3 },
          { size: '30', color: 'أزرق سماوي', price: 34, discountPercent: 10, stock: 3 },
          { size: '32', color: 'أزرق سماوي', price: 36, discountPercent: 15, stock: 2 },
          { size: '34', color: 'أزرق سماوي', price: 36, discountPercent: 15, stock: 2 },
          { size: '36', color: 'أزرق سماوي', price: 38, discountPercent: 15, stock: 2 },
          { size: '26', color: 'وردي فاتح', price: 32, discountPercent: 10, stock: 4 },
          { size: '28', color: 'وردي فاتح', price: 34, discountPercent: 10, stock: 3 },
          { size: '30', color: 'وردي فاتح', price: 34, discountPercent: 10, stock: 3 },
          { size: '32', color: 'وردي فاتح', price: 36, discountPercent: 15, stock: 2 },
        ],
        'MD-203': [
          { size: '30', color: 'أزرق غامق', price: 45, discountPercent: 0, stock: 3 },
          { size: '32', color: 'أزرق غامق', price: 45, discountPercent: 0, stock: 4 },
          { size: '34', color: 'أزرق غامق', price: 45, discountPercent: 0, stock: 3 },
          { size: '36', color: 'أزرق غامق', price: 48, discountPercent: 0, stock: 2 },
          { size: '32', color: 'أسود', price: 45, discountPercent: 10, stock: 3 },
          { size: '34', color: 'أسود', price: 45, discountPercent: 10, stock: 3 },
        ],
        'MD-103': [
          { size: '36', color: 'بيج فاتح', price: 44, discountPercent: 0, stock: 3 },
          { size: '38', color: 'بيج فاتح', price: 44, discountPercent: 0, stock: 4 },
          { size: '40', color: 'بيج فاتح', price: 44, discountPercent: 0, stock: 3 },
          { size: '38', color: 'أسود', price: 44, discountPercent: 0, stock: 3 },
        ],
        'MD-101': [
          { size: 'S', color: 'وردي ملكي', price: 85, discountPercent: 0, stock: 2 },
          { size: 'M', color: 'وردي ملكي', price: 85, discountPercent: 0, stock: 4 },
          { size: 'L', color: 'وردي ملكي', price: 88, discountPercent: 0, stock: 2 },
          { size: 'M', color: 'عنابي', price: 85, discountPercent: 10, stock: 3 },
        ],
      };

      for (const prod of allProds) {
        const custom = customProductMatrices[prod.code];
        if (custom && custom.length > 0) {
          let totalStock = 0;
          const uniqueSizes: string[] = [];
          const uniqueColors: string[] = [];
          for (const row of custom) {
            totalStock += row.stock;
            if (!uniqueSizes.includes(row.size)) uniqueSizes.push(row.size);
            if (!uniqueColors.includes(row.color)) uniqueColors.push(row.color);
            variantSeeds.push({
              productId: prod.id,
              size: row.size,
              color: row.color,
              colorHex: getHex(row.color),
              sku: `${prod.code}-${row.size}`,
              price: row.price,
              discountPercent: row.discountPercent,
              stock: row.stock,
            });
          }
          await db
            .update(products)
            .set({
              stock: totalStock,
              size: summarizeSizes(uniqueSizes),
              color: uniqueColors.join('، '),
            })
            .where(eq(products.id, prod.id));
        } else {
          const cleanSizes = prod.category === 'إكسسوارات' ? ['Free Size'] : ['S', 'M', 'L'];
          const perStock = Math.max(1, Math.floor(prod.stock / cleanSizes.length));
          const remainder = Math.max(0, prod.stock - perStock * cleanSizes.length);
          let assignedTotal = 0;
          cleanSizes.forEach((sz, idx) => {
            const qty = prod.size === sz && prod.stock <= 3 ? prod.stock : perStock + (idx === 0 ? remainder : 0);
            assignedTotal += qty;
            variantSeeds.push({
              productId: prod.id,
              size: sz,
              color: prod.color,
              colorHex: getHex(prod.color),
              sku: `${prod.code}-${sz}`,
              price: prod.price,
              discountPercent: prod.badge === 'عرض' ? prod.discountPercent : 0,
              stock: qty,
            });
          });
          if (assignedTotal !== prod.stock) {
            await db.update(products).set({ stock: assignedTotal }).where(eq(products.id, prod.id));
          }
        }
      }

      if (variantSeeds.length > 0) {
        await db.insert(productVariants).values(variantSeeds);
      }
    }

    const existingAds = await db.select().from(storeAds).limit(1);
    if (existingAds.length === 0) {
      const dressRows = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.code, 'MD-101'))
        .limit(1);
      const kidsOfferRows = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.code, 'MD-302'))
        .limit(1);

      await db.insert(storeAds).values([
        {
          slot: 'hero_slider',
          title: 'أناقة السهرة والإطلالات الكلاسيكية 2026',
          subtitle: 'فساتين حرير مختارة وبليزرات مفصلة بعناية لإطلالاتك المميزة',
          badgeText: 'تشكيلة مختارة',
          imageUrl: '/src/assets/images/ad_hero_spring_collection_1796154716746.jpg',
          ctaText: 'معاينة القطعة المميزة',
          linkType: dressRows[0] ? 'product' : 'section',
          targetProductId: dressRows[0]?.id ?? null,
          targetSection: 'women',
          active: true,
          sortOrder: 1,
        },
        {
          slot: 'hero_slider',
          title: 'تشكيلة الأحذية الجلدية والحقائب الفاخرة',
          subtitle: 'جلود إيطالية طبيعية ومقاسات متكاملة للنساء والرجال والأطفال',
          badgeText: 'وصل حديثاً',
          imageUrl: '/src/assets/images/ad_hero_leather_shoes_1796154716942.jpg',
          ctaText: 'تصفح قسم الأحذية',
          linkType: 'section',
          targetProductId: null,
          targetSection: 'shoes',
          active: true,
          sortOrder: 2,
        },
        {
          slot: 'home_top',
          title: 'عروض الموسم على الملابس الشتوية وأحذية الأطفال',
          subtitle: 'خصومات مختارة تصل إلى 30% مع توصيل سريع لجميع المناطق والدفع عند الاستلام',
          badgeText: 'عرض لفترة محدودة',
          imageUrl: '/src/assets/images/ad_spotlight_kids_sale_1796154718802.jpg',
          ctaText: kidsOfferRows[0] ? 'تسوق العرض الآن' : 'عرض التخفيضات',
          linkType: kidsOfferRows[0] ? 'product' : 'section',
          targetProductId: kidsOfferRows[0]?.id ?? null,
          targetSection: 'offers',
          active: true,
          sortOrder: 1,
        },
      ]);
    }

    const existingRules = await db.select().from(emailSmartRules).limit(1);
    if (existingRules.length === 0) {
      const seededCoupons = await db.select().from(coupons);
      const coupon10 = seededCoupons.find((c) => c.code === 'MODANA10') || seededCoupons[0] || null;
      const couponWelcome =
        seededCoupons.find((c) => c.code === 'WELCOME5') || seededCoupons[0] || null;

      await db.insert(emailSmartRules).values([
        {
          name: 'خصم 10% لمشتري قسم النساء خلال الشهر الماضي',
          active: true,
          triggerType: 'purchased_category',
          targetCategory: 'نسائي',
          lookbackDays: 30,
          targetZoneId: null,
          targetTier: 'الكل',
          productSelectionMode: 'category_collection',
          productCategoryFilter: 'نسائي',
          minDiscountPercent: 0,
          manualProductIdsJson: '[]',
          couponId: coupon10?.id ?? null,
          couponCode: coupon10?.code ?? 'MODANA10',
          discountPercent: coupon10?.type === 'percent' ? coupon10.value : 10,
          emailSubject:
            'هديتك الخاصة يا {اسم_العميل}: خصم {نسبة_الخصم}% على تشكيلة {القسم} بكود {كود_الخصم}',
          emailBody:
            'شكراً لتسوقك من قسم {القسم} خلال الشهر الماضي في {اسم_المتجر}! يسعدنا منحك خصماً خاصاً عبر الكوبون {كود_الخصم} على أحدث القطع المختارة لك.',
          totalSentCount: 0,
        },
        {
          name: 'تنبيه تخفيضات لأصحاب المفضلة (خصم 15% فأكثر)',
          active: true,
          triggerType: 'abandoned_wishlist',
          targetCategory: 'الكل',
          lookbackDays: 30,
          targetZoneId: null,
          targetTier: 'الكل',
          productSelectionMode: 'discounted_only',
          productCategoryFilter: 'الكل',
          minDiscountPercent: 15,
          manualProductIdsJson: '[]',
          couponId: couponWelcome?.id ?? null,
          couponCode: couponWelcome?.code ?? 'WELCOME5',
          discountPercent: couponWelcome?.value ?? 5,
          emailSubject: 'القطع التي تنال إعجابك عليها عروض الآن مع الكود {كود_الخصم}',
          emailBody:
            'مرحباً {اسم_العميل}، رصدنا اهتمامك بمفضلتك وجمعنا لك أقوى التخفيضات الحالية مع كود الخصم الإضافي {كود_الخصم}.',
      totalSentCount: 0,
        },
      ]);
    }

    // Seed Multi-Branch & Multi-POS structure + distribute initial branch inventory
    const existingBranches = await db.select().from(branches).limit(1);
    if (existingBranches.length === 0) {
      await db
        .insert(branches)
        .values([
          {
            code: 'BR-MAIN',
            name: 'الفرع الرئيسي - وسط المدينة',
            city: 'دمشق',
            address: 'شارع الحمراء - مجمع الأزياء',
            phone: '011-4455660',
            managerName: 'المدير العام',
            isMain: true,
            active: true,
          },
          {
            code: 'BR-02',
            name: 'فرع المول التجاري',
            city: 'دمشق',
            address: 'الطابق الثاني - جناح الأزياء',
            phone: '011-4455880',
            managerName: 'سارة الحسن',
            isMain: false,
            active: true,
          },
        ])
        .onConflictDoNothing();
    }

    const allSeededBranches = await db.select().from(branches).orderBy(asc(branches.id));
    const mainSeedBranch = allSeededBranches.find((b) => b.isMain) || allSeededBranches[0];
    const secondarySeedBranch = allSeededBranches.find((b) => !b.isMain);

    const existingTerminals = await db.select().from(posTerminals).limit(1);
    if (existingTerminals.length === 0 && mainSeedBranch) {
      const terminalSeeds: Array<{
        branchId: number;
        code: string;
        name: string;
        active: boolean;
      }> = [
        {
          branchId: mainSeedBranch.id,
          code: 'POS-01',
          name: 'كاشير 1 - الواجهة',
          active: true,
        },
        {
          branchId: mainSeedBranch.id,
          code: 'POS-02',
          name: 'كاشير 2 - السريع',
          active: true,
        },
      ];
      if (secondarySeedBranch) {
        terminalSeeds.push({
          branchId: secondarySeedBranch.id,
          code: 'POS-03',
          name: 'كاشير المول 1',
          active: true,
        });
      }
      await db.insert(posTerminals).values(terminalSeeds).onConflictDoNothing();
    }

    const existingBranchInv = await db.select().from(branchInventory).limit(1);
    if (existingBranchInv.length === 0 && mainSeedBranch) {
      const [allProds, allVars, seededTerms] = await Promise.all([
        db.select().from(products),
        db.select().from(productVariants),
        db.select().from(posTerminals).orderBy(asc(posTerminals.id)),
      ]);

      const varsByProd = new Map<number, Array<typeof productVariants.$inferSelect>>();
      for (const v of allVars) {
        const arr = varsByProd.get(v.productId) || [];
        arr.push(v);
        varsByProd.set(v.productId, arr);
      }

      const invRows: Array<{
        branchId: number;
        productId: number;
        variantId: number;
        stock: number;
      }> = [];

      for (const prod of allProds) {
        const pVars = varsByProd.get(prod.id) || [];
        if (pVars.length > 0) {
          for (const v of pVars) {
            if (secondarySeedBranch && v.stock >= 4) {
              const secQty = Math.max(1, Math.floor(v.stock * 0.3));
              const mainQty = Math.max(0, v.stock - secQty);
              invRows.push({
                branchId: mainSeedBranch.id,
                productId: prod.id,
                variantId: v.id,
                stock: mainQty,
              });
              invRows.push({
                branchId: secondarySeedBranch.id,
                productId: prod.id,
                variantId: v.id,
                stock: secQty,
              });
            } else {
              invRows.push({
                branchId: mainSeedBranch.id,
                productId: prod.id,
                variantId: v.id,
                stock: Math.max(0, v.stock),
              });
            }
          }
        } else {
          if (secondarySeedBranch && prod.stock >= 4) {
            const secQty = Math.max(1, Math.floor(prod.stock * 0.3));
            const mainQty = Math.max(0, prod.stock - secQty);
            invRows.push({
              branchId: mainSeedBranch.id,
              productId: prod.id,
              variantId: 0,
              stock: mainQty,
            });
            invRows.push({
              branchId: secondarySeedBranch.id,
              productId: prod.id,
              variantId: 0,
              stock: secQty,
            });
          } else {
            invRows.push({
              branchId: mainSeedBranch.id,
              productId: prod.id,
              variantId: 0,
              stock: Math.max(0, prod.stock),
            });
          }
        }
      }

      if (invRows.length > 0) {
        await db.insert(branchInventory).values(invRows);
      }

      // Backfill legacy null-branch records to main branch so reports are cohesive
      const mainPos = seededTerms.find((t) => t.branchId === mainSeedBranch.id) || seededTerms[0];
      const allInvRows = await db.select().from(invoices);
      for (const inv of allInvRows) {
        if (!inv.branchId) {
          const isPos = inv.source !== 'online';
          await db
            .update(invoices)
            .set({
              branchId: mainSeedBranch.id,
              branchName: mainSeedBranch.name,
              posTerminalId: isPos ? (mainPos?.id ?? null) : null,
              posTerminalName: isPos ? (mainPos?.name ?? '') : '',
            })
            .where(eq(invoices.id, inv.id));
        }
      }
      const allRetRows = await db.select().from(invoiceReturns);
      for (const ret of allRetRows) {
        if (!ret.branchId) {
          await db
            .update(invoiceReturns)
            .set({
              branchId: mainSeedBranch.id,
              branchName: mainSeedBranch.name,
              posTerminalId: mainPos?.id ?? null,
              posTerminalName: mainPos?.name ?? '',
            })
            .where(eq(invoiceReturns.id, ret.id));
        }
      }
      const allOrdRows = await db.select().from(onlineOrders);
      for (const ord of allOrdRows) {
        if (!ord.branchId) {
          await db
            .update(onlineOrders)
            .set({
              branchId: mainSeedBranch.id,
              branchName: mainSeedBranch.name,
            })
            .where(eq(onlineOrders.id, ord.id));
        }
      }
      const allTrxRows = await db.select().from(transactions);
      for (const trx of allTrxRows) {
        if (!trx.branchId) {
          const isPosTrx = trx.category.includes('الكاشير') || trx.category.includes('نقطة');
          await db
            .update(transactions)
            .set({
              branchId: mainSeedBranch.id,
              branchName: mainSeedBranch.name,
              posTerminalId: isPosTrx ? (mainPos?.id ?? null) : null,
              posTerminalName: isPosTrx ? (mainPos?.name ?? '') : '',
            })
            .where(eq(transactions.id, trx.id));
        }
      }
    }
  } catch (error) {
    console.error('Database seed check failed:', error);
    throw new Error('تعذر تهيئة بيانات المتجر.', { cause: error });
  }
}

function summarizeSizes(sizes: string[]): string {
  const unique = Array.from(new Set(sizes.map((s) => s.trim()).filter(Boolean)));
  if (unique.length === 0) return 'Free Size';
  if (unique.length <= 3) return unique.join('، ');
  const allNumeric = unique.every((s) => /^\d+$/.test(s));
  if (allNumeric) {
    const nums = unique.map(Number).sort((a, b) => a - b);
    return `${nums[0]} - ${nums[nums.length - 1]}`;
  }
  return `${unique[0]} .. ${unique[unique.length - 1]}`;
}

// =========================================================================
// Size Groups & Product Colors Master Lists
// =========================================================================
export async function listSizeGroups(): Promise<SizeGroup[]> {
  try {
    const rows = await db
      .select()
      .from(sizeGroups)
      .orderBy(asc(sizeGroups.sortOrder), asc(sizeGroups.id));
    return rows.map((r) => {
      let sizes: string[] = [];
      try {
        const parsed = JSON.parse(r.sizesJson);
        sizes = Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        sizes = [];
      }
      return {
        id: r.id,
        name: r.name,
        categoryHint: r.categoryHint,
        sizes,
        sortOrder: r.sortOrder,
        createdAt: r.createdAt,
      };
    });
  } catch (error) {
    console.error('Failed to list size groups:', error);
    throw new Error('تعذر تحميل قوائم المقاسات.', { cause: error });
  }
}

export async function createSizeGroup(data: {
  name: string;
  categoryHint: string;
  sizes: string[];
}): Promise<SizeGroup> {
  const cleanSizes = Array.from(new Set(data.sizes.map((s) => s.trim()).filter(Boolean)));
  if (cleanSizes.length === 0) {
    throw new Error('يرجى إدخال مقاس واحد على الأقل.');
  }
  const existing = await db.select().from(sizeGroups);
  const inserted = await db
    .insert(sizeGroups)
    .values({
      name: data.name.trim(),
      categoryHint: data.categoryHint.trim() || 'عام',
      sizesJson: JSON.stringify(cleanSizes),
      sortOrder: existing.length + 1,
    })
    .returning();
  const row = inserted[0];
  return {
    id: row.id,
    name: row.name,
    categoryHint: row.categoryHint,
    sizes: cleanSizes,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export async function updateSizeGroup(
  id: number,
  data: { name?: string; categoryHint?: string; sizes?: string[] }
): Promise<SizeGroup | null> {
  const rows = await db.select().from(sizeGroups).where(eq(sizeGroups.id, id)).limit(1);
  const current = rows[0];
  if (!current) return null;

  let nextSizes: string[] = [];
  try {
    nextSizes = JSON.parse(current.sizesJson);
  } catch {
    nextSizes = [];
  }
  if (data.sizes) {
    nextSizes = Array.from(new Set(data.sizes.map((s) => s.trim()).filter(Boolean)));
    if (nextSizes.length === 0) {
      throw new Error('يجب أن تحتوي القائمة على مقاس واحد على الأقل.');
    }
  }

  const updated = await db
    .update(sizeGroups)
    .set({
      name: data.name !== undefined ? data.name.trim() : current.name,
      categoryHint: data.categoryHint !== undefined ? data.categoryHint.trim() : current.categoryHint,
      sizesJson: JSON.stringify(nextSizes),
    })
    .where(eq(sizeGroups.id, id))
    .returning();
  const row = updated[0];
  return {
    id: row.id,
    name: row.name,
    categoryHint: row.categoryHint,
    sizes: nextSizes,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export async function deleteSizeGroupById(id: number): Promise<boolean> {
  const deleted = await db.delete(sizeGroups).where(eq(sizeGroups.id, id)).returning();
  return deleted.length > 0;
}

export async function listProductColors(): Promise<ProductColorOption[]> {
  try {
    return await db.select().from(productColors).orderBy(asc(productColors.id));
  } catch (error) {
    console.error('Failed to list product colors:', error);
    throw new Error('تعذر تحميل قائمة الألوان.', { cause: error });
  }
}

export async function createProductColor(data: {
  name: string;
  hexCode: string;
}): Promise<ProductColorOption> {
  const inserted = await db
    .insert(productColors)
    .values({
      name: data.name.trim(),
      hexCode: data.hexCode.trim() || '#1E293B',
    })
    .returning();
  return inserted[0];
}

export async function updateProductColor(
  id: number,
  data: { name?: string; hexCode?: string }
): Promise<ProductColorOption | null> {
  const rows = await db.select().from(productColors).where(eq(productColors.id, id)).limit(1);
  const current = rows[0];
  if (!current) return null;

  const updated = await db
    .update(productColors)
    .set({
      name: data.name !== undefined ? data.name.trim() : current.name,
      hexCode: data.hexCode !== undefined ? data.hexCode.trim() : current.hexCode,
    })
    .where(eq(productColors.id, id))
    .returning();
  return updated[0];
}

export async function deleteProductColorById(id: number): Promise<boolean> {
  const deleted = await db.delete(productColors).where(eq(productColors.id, id)).returning();
  return deleted.length > 0;
}

// =========================================================================
// Branches, POS Terminals & Multi-Branch Inventory Sync
// =========================================================================
type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

async function getMainBranchRow(tx: DbOrTx = db) {
  const all = await tx.select().from(branches).orderBy(asc(branches.id));
  return all.find((b) => b.isMain && b.active) || all.find((b) => b.isMain) || all.find((b) => b.active) || all[0] || null;
}

async function resolveBranchAndTerminal(
  branchId?: number | null,
  posTerminalId?: number | null,
  tx: DbOrTx = db
): Promise<{
  branch: typeof branches.$inferSelect;
  terminal: typeof posTerminals.$inferSelect | null;
}> {
  const allBranches = await tx.select().from(branches).orderBy(asc(branches.id));
  if (allBranches.length === 0) {
    throw new Error('لم يتم تهيئة أي فرع في النظام.');
  }

  let branch: typeof branches.$inferSelect | undefined;
  if (branchId && branchId > 0) {
    branch = allBranches.find((b) => b.id === branchId);
    if (!branch) {
      throw new Error('الفرع المحدد غير موجود.');
    }
    if (!branch.active) {
      throw new Error(`الفرع "${branch.name}" غير مفعل حالياً.`);
    }
  } else {
    branch = allBranches.find((b) => b.isMain && b.active) || allBranches.find((b) => b.active) || allBranches[0];
    if (!branch.active) {
      throw new Error('لا يوجد أي فرع نشط لإتمام العملية.');
    }
  }

  const branchTerminals = await tx
    .select()
    .from(posTerminals)
    .where(eq(posTerminals.branchId, branch.id))
    .orderBy(asc(posTerminals.id));

  let terminal: typeof posTerminals.$inferSelect | null = null;
  if (posTerminalId && posTerminalId > 0) {
    const found = branchTerminals.find((t) => t.id === posTerminalId);
    if (!found) {
      throw new Error('نقطة البيع المحددة لا تتبع لهذا الفرع أو غير موجودة.');
    }
    if (!found.active) {
      throw new Error(`نقطة البيع "${found.name}" معطلة حالياً.`);
    }
    terminal = found;
  } else {
    terminal = branchTerminals.find((t) => t.active) || null;
  }

  return { branch, terminal };
}

async function syncProductTotalFromBranchInventory(tx: DbOrTx, productId: number) {
  const [variants, invRows] = await Promise.all([
    tx.select().from(productVariants).where(eq(productVariants.productId, productId)),
    tx.select().from(branchInventory).where(eq(branchInventory.productId, productId)),
  ]);

  if (invRows.length === 0) {
    return;
  }

  if (variants.length > 0) {
    let totalStock = 0;
    for (const v of variants) {
      const vRows = invRows.filter((r) => r.variantId === v.id);
      const sumV = vRows.length > 0 ? vRows.reduce((s, r) => s + Math.max(0, r.stock), 0) : v.stock;
      totalStock += sumV;
      if (vRows.length > 0 && sumV !== v.stock) {
        await tx
          .update(productVariants)
          .set({ stock: sumV, updatedAt: new Date() })
          .where(eq(productVariants.id, v.id));
      }
    }
    await tx.update(products).set({ stock: totalStock }).where(eq(products.id, productId));
  } else {
    const baseRows = invRows.filter((r) => r.variantId === 0);
    if (baseRows.length > 0) {
      const totalStock = baseRows.reduce((s, r) => s + Math.max(0, r.stock), 0);
      await tx.update(products).set({ stock: totalStock }).where(eq(products.id, productId));
    }
  }
}

async function adjustBranchStock(
  tx: DbOrTx,
  params: {
    branchId: number;
    productId: number;
    variantId: number;
    delta: number;
  }
) {
  const existingRows = await tx
    .select()
    .from(branchInventory)
    .where(
      and(
        eq(branchInventory.branchId, params.branchId),
        eq(branchInventory.productId, params.productId),
        eq(branchInventory.variantId, params.variantId)
      )
    )
    .limit(1);

  const existing = existingRows[0];
  const currentStock = existing ? existing.stock : 0;
  const nextStock = Math.max(0, currentStock + params.delta);

  if (existing) {
    await tx
      .update(branchInventory)
      .set({ stock: nextStock, updatedAt: new Date() })
      .where(eq(branchInventory.id, existing.id));
  } else {
    await tx.insert(branchInventory).values({
      branchId: params.branchId,
      productId: params.productId,
      variantId: params.variantId,
      stock: nextStock,
      updatedAt: new Date(),
    });
  }

  await syncProductTotalFromBranchInventory(tx, params.productId);
  return nextStock;
}

export async function listBranches(): Promise<Branch[]> {
  try {
    const [branchRows, terminalRows, invRows, invoiceRows] = await Promise.all([
      db.select().from(branches).orderBy(desc(branches.isMain), asc(branches.id)),
      db.select().from(posTerminals).orderBy(asc(posTerminals.id)),
      db.select().from(branchInventory),
      db.select().from(invoices),
    ]);

    return branchRows.map((b) => {
      const terms = terminalRows.filter((t) => t.branchId === b.id);
      const bInv = invRows.filter((r) => r.branchId === b.id);
      const bInvs = invoiceRows.filter((inv) => inv.branchId === b.id);
      const totalSales = Number(
        bInvs
          .reduce((s, inv) => s + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
          .toFixed(2)
      );
      return {
        ...b,
        terminalsCount: terms.length,
        activeTerminalsCount: terms.filter((t) => t.active).length,
        totalUnitsInStock: bInv.reduce((s, r) => s + Math.max(0, r.stock), 0),
        totalSales,
        invoicesCount: bInvs.length,
      };
    });
  } catch (error) {
    console.error('Failed to list branches:', error);
    throw new Error('تعذر تحميل قائمة الفروع.', { cause: error });
  }
}

export async function createBranch(data: {
  code?: string;
  name: string;
  city?: string;
  address?: string;
  phone?: string;
  managerName?: string;
  isMain?: boolean;
  active?: boolean;
  createDefaultTerminal?: boolean;
}): Promise<Branch> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx.select().from(branches);
      const isMain = existing.length === 0 ? true : Boolean(data.isMain);
      const cleanCode = (data.code?.trim() || `BR-${String(existing.length + 1).padStart(2, '0')}`).toUpperCase();

      if (isMain) {
        await tx.update(branches).set({ isMain: false, updatedAt: new Date() });
      }

      const [created] = await tx
        .insert(branches)
        .values({
          code: cleanCode,
          name: data.name.trim(),
          city: (data.city || '').trim(),
          address: (data.address || '').trim(),
          phone: (data.phone || '').trim(),
          managerName: (data.managerName || '').trim(),
          isMain,
          active: data.active ?? true,
        })
        .returning();

      let terminalsCount = 0;
      if (data.createDefaultTerminal !== false) {
        const allTerms = await tx.select({ id: posTerminals.id }).from(posTerminals);
        const termCode = `POS-${String(allTerms.length + 1).padStart(2, '0')}-${Math.floor(10 + Math.random() * 90)}`;
        await tx.insert(posTerminals).values({
          branchId: created.id,
          code: termCode,
          name: `كاشير 1 - ${created.name}`,
          active: true,
        });
        terminalsCount = 1;
      }

      return {
        ...created,
        terminalsCount,
        activeTerminalsCount: terminalsCount,
        totalUnitsInStock: 0,
        totalSales: 0,
        invoicesCount: 0,
      };
    });
  } catch (error) {
    console.error('Failed to create branch:', error);
    throw new Error('تعذر إنشاء الفرع. تأكد من عدم تكرار رمز الفرع.', { cause: error });
  }
}

export async function updateBranch(
  id: number,
  updates: {
    code?: string;
    name?: string;
    city?: string;
    address?: string;
    phone?: string;
    managerName?: string;
    isMain?: boolean;
    active?: boolean;
  }
): Promise<Branch | null> {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx.select().from(branches).where(eq(branches.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) return null;

      if (existing.isMain && updates.active === false) {
        throw new Error('لا يمكن تعطيل الفرع الرئيسي للنظام.');
      }
      if (existing.isMain && updates.isMain === false) {
        throw new Error('يرجى تعيين فرع آخر كفرع رئيسي بدلاً من إلغاء الفرع الرئيسي مباشرة.');
      }

      if (updates.isMain === true && !existing.isMain) {
        await tx.update(branches).set({ isMain: false, updatedAt: new Date() });
      }

      const [updated] = await tx
        .update(branches)
        .set({
          code: updates.code ? updates.code.trim().toUpperCase() : existing.code,
          name: updates.name ? updates.name.trim() : existing.name,
          city: updates.city !== undefined ? updates.city.trim() : existing.city,
          address: updates.address !== undefined ? updates.address.trim() : existing.address,
          phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
          managerName: updates.managerName !== undefined ? updates.managerName.trim() : existing.managerName,
          isMain: updates.isMain !== undefined ? updates.isMain : existing.isMain,
          active: updates.isMain ? true : (updates.active ?? existing.active),
          updatedAt: new Date(),
        })
        .where(eq(branches.id, id))
        .returning();

      if (updates.name && updates.name.trim() !== existing.name) {
        await tx
          .update(invoices)
          .set({ branchName: updated.name })
          .where(eq(invoices.branchId, id));
      }

      return updated;
    });
  } catch (error) {
    console.error('Failed to update branch:', error);
    if (error instanceof Error && (error.message.startsWith('لا') || error.message.startsWith('ير'))) {
      throw error;
    }
    throw new Error('تعذر تحديث بيانات الفرع.', { cause: error });
  }
}

export async function deleteBranchById(id: number): Promise<boolean> {
  const rows = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  const existing = rows[0];
  if (!existing) return false;
  if (existing.isMain) {
    throw new Error('لا يمكن حذف الفرع الرئيسي.');
  }

  const [invRows, stockRows, termRows] = await Promise.all([
    db.select({ id: invoices.id }).from(invoices).where(eq(invoices.branchId, id)).limit(1),
    db.select().from(branchInventory).where(eq(branchInventory.branchId, id)),
    db.select({ id: posTerminals.id }).from(posTerminals).where(eq(posTerminals.branchId, id)).limit(1),
  ]);

  const remainingUnits = stockRows.reduce((s, r) => s + Math.max(0, r.stock), 0);
  if (remainingUnits > 0) {
    throw new Error(`يحتوي الفرع على ${remainingUnits} قطعة في المخزون. يرجى تحويل المخزون لفرع آخر قبل الحذف.`);
  }
  if (invRows.length > 0) {
    throw new Error('لا يمكن حذف فرع مرتبط بفواتير مبيعات سابقة؛ يمكنك تعطيله بدلاً من الحذف.');
  }
  if (termRows.length > 0) {
    await db.delete(posTerminals).where(eq(posTerminals.branchId, id));
  }
  await db.delete(branchInventory).where(eq(branchInventory.branchId, id));
  await db.delete(branches).where(eq(branches.id, id));
  return true;
}

export async function listPosTerminals(): Promise<PosTerminal[]> {
  try {
    const [terminalRows, branchRows, invoiceRows] = await Promise.all([
      db.select().from(posTerminals).orderBy(asc(posTerminals.branchId), asc(posTerminals.id)),
      db.select().from(branches),
      db.select().from(invoices),
    ]);
    const branchMap = new Map(branchRows.map((b) => [b.id, b]));

    return terminalRows.map((t) => {
      const br = branchMap.get(t.branchId);
      const tInvs = invoiceRows.filter((inv) => inv.posTerminalId === t.id);
      const totalSales = Number(
        tInvs
          .reduce((s, inv) => s + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
          .toFixed(2)
      );
      return {
        ...t,
        branchName: br?.name || '',
        branchCode: br?.code || '',
        invoicesCount: tInvs.length,
        totalSales,
      };
    });
  } catch (error) {
    console.error('Failed to list POS terminals:', error);
    throw new Error('تعذر تحميل قائمة نقاط البيع.', { cause: error });
  }
}

export async function createPosTerminal(data: {
  branchId: number;
  code?: string;
  name: string;
  active?: boolean;
}): Promise<PosTerminal> {
  try {
    const brRows = await db.select().from(branches).where(eq(branches.id, data.branchId)).limit(1);
    const branch = brRows[0];
    if (!branch) {
      throw new Error('الفرع المحدد غير موجود.');
    }

    const existing = await db.select({ id: posTerminals.id }).from(posTerminals);
    const cleanCode = (
      data.code?.trim() || `POS-${String(existing.length + 1).padStart(2, '0')}`
    ).toUpperCase();

    const [created] = await db
      .insert(posTerminals)
      .values({
        branchId: data.branchId,
        code: cleanCode,
        name: data.name.trim(),
        active: data.active ?? true,
      })
      .returning();

    return {
      ...created,
      branchName: branch.name,
      branchCode: branch.code,
      invoicesCount: 0,
      totalSales: 0,
    };
  } catch (error) {
    console.error('Failed to create POS terminal:', error);
    if (error instanceof Error && error.message.startsWith('ال')) {
      throw error;
    }
    throw new Error('تعذر إضافة نقطة البيع. تأكد من عدم تكرار الرمز.', { cause: error });
  }
}

export async function updatePosTerminal(
  id: number,
  updates: {
    branchId?: number;
    code?: string;
    name?: string;
    active?: boolean;
  }
): Promise<PosTerminal | null> {
  try {
    const rows = await db.select().from(posTerminals).where(eq(posTerminals.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) return null;

    let targetBranchId = existing.branchId;
    if (updates.branchId !== undefined) {
      const brRows = await db.select().from(branches).where(eq(branches.id, updates.branchId)).limit(1);
      if (!brRows[0]) {
        throw new Error('الفرع المختار غير موجود.');
      }
      targetBranchId = updates.branchId;
    }

    const [updated] = await db
      .update(posTerminals)
      .set({
        branchId: targetBranchId,
        code: updates.code ? updates.code.trim().toUpperCase() : existing.code,
        name: updates.name ? updates.name.trim() : existing.name,
        active: updates.active ?? existing.active,
        updatedAt: new Date(),
      })
      .where(eq(posTerminals.id, id))
      .returning();

    const brRows = await db.select().from(branches).where(eq(branches.id, targetBranchId)).limit(1);
    return {
      ...updated,
      branchName: brRows[0]?.name || '',
      branchCode: brRows[0]?.code || '',
    };
  } catch (error) {
    console.error('Failed to update POS terminal:', error);
    if (error instanceof Error && error.message.startsWith('ال')) {
      throw error;
    }
    throw new Error('تعذر تحديث بيانات نقطة البيع.', { cause: error });
  }
}

export async function deletePosTerminalById(id: number): Promise<boolean> {
  const rows = await db.select().from(posTerminals).where(eq(posTerminals.id, id)).limit(1);
  if (!rows[0]) return false;

  const invRows = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.posTerminalId, id))
    .limit(1);
  if (invRows.length > 0) {
    throw new Error('لا يمكن حذف نقطة البيع لوجود فواتير مرتبطة بها؛ يمكنك تعطيلها بدلاً من الحذف.');
  }

  await db.delete(posTerminals).where(eq(posTerminals.id, id));
  return true;
}

export async function listBranchInventory(): Promise<BranchInventoryItem[]> {
  try {
    return await db.select().from(branchInventory).orderBy(asc(branchInventory.branchId), asc(branchInventory.productId));
  } catch (error) {
    console.error('Failed to list branch inventory:', error);
    throw new Error('تعذر تحميل مخزون الفروع.', { cause: error });
  }
}

export async function transferBranchStock(payload: {
  fromBranchId: number;
  toBranchId: number;
  productId: number;
  variantId?: number;
  qty: number;
  note?: string;
}) {
  try {
    if (payload.fromBranchId === payload.toBranchId) {
      throw new Error('يجب أن يكون الفرع المستلم مختلفاً عن الفرع المرسل.');
    }
    if (!Number.isInteger(payload.qty) || payload.qty <= 0) {
      throw new Error('الكمية المحولة يجب أن تكون عدداً صحيحاً موجباً.');
    }

    return await db.transaction(async (tx) => {
      const [fromBrRows, toBrRows, prodRows, prodVars] = await Promise.all([
        tx.select().from(branches).where(eq(branches.id, payload.fromBranchId)).limit(1),
        tx.select().from(branches).where(eq(branches.id, payload.toBranchId)).limit(1),
        tx.select().from(products).where(eq(products.id, payload.productId)).limit(1),
        tx.select().from(productVariants).where(eq(productVariants.productId, payload.productId)),
      ]);

      const fromBranch = fromBrRows[0];
      const toBranch = toBrRows[0];
      const prod = prodRows[0];

      if (!fromBranch || !toBranch) {
        throw new Error('أحد الفروع المحددة غير موجود.');
      }
      if (!fromBranch.active || !toBranch.active) {
        throw new Error('يجب أن يكون كلا الفرعين مفعّلين لإجراء التحويل.');
      }
      if (!prod) {
        throw new Error('المنتج المحدد غير موجود.');
      }

      let resolvedVariantId = payload.variantId || 0;
      if (prodVars.length > 0) {
        if (resolvedVariantId === 0) {
          resolvedVariantId = prodVars[0].id;
        } else if (!prodVars.some((v) => v.id === resolvedVariantId)) {
          throw new Error('المقاس/اللون المحدد لا يتبع لهذا المنتج.');
        }
      } else {
        resolvedVariantId = 0;
      }

      const fromInvRows = await tx
        .select()
        .from(branchInventory)
        .where(
          and(
            eq(branchInventory.branchId, fromBranch.id),
            eq(branchInventory.productId, prod.id),
            eq(branchInventory.variantId, resolvedVariantId)
          )
        )
        .limit(1);

      const availableInFrom = fromInvRows[0]?.stock ?? 0;
      if (availableInFrom < payload.qty) {
        throw new Error(
          `الكمية المتوفرة في "${fromBranch.name}" (${availableInFrom}) لا تكفي لتحويل ${payload.qty} قطعة.`
        );
      }

      const nextFromStock = await adjustBranchStock(tx, {
        branchId: fromBranch.id,
        productId: prod.id,
        variantId: resolvedVariantId,
        delta: -payload.qty,
      });

      const nextToStock = await adjustBranchStock(tx, {
        branchId: toBranch.id,
        productId: prod.id,
        variantId: resolvedVariantId,
        delta: payload.qty,
      });

      return {
        fromBranchId: fromBranch.id,
        fromBranchName: fromBranch.name,
        toBranchId: toBranch.id,
        toBranchName: toBranch.name,
        productId: prod.id,
        productName: prod.name,
        variantId: resolvedVariantId,
        qty: payload.qty,
        fromStock: nextFromStock,
        toStock: nextToStock,
        note: (payload.note || '').trim(),
      };
    });
  } catch (error) {
    console.error('Failed to transfer branch stock:', error);
    if (
      error instanceof Error &&
      (error.message.startsWith('يج') ||
        error.message.startsWith('ال') ||
        error.message.startsWith('أح'))
    ) {
      throw error;
    }
    throw new Error('تعذر تحويل المخزون بين الفروع.', { cause: error });
  }
}

// =========================================================================
// Products & Variants
// =========================================================================
export async function getProductRatingMap(): Promise<
  Map<number, { avgRating: number; ratingCount: number }>
> {
  const rows = await db.select().from(productReviews);
  const acc = new Map<number, { sum: number; count: number }>();
  for (const r of rows) {
    const prev = acc.get(r.productId) || { sum: 0, count: 0 };
    prev.sum += r.rating;
    prev.count += 1;
    acc.set(r.productId, prev);
  }
  const result = new Map<number, { avgRating: number; ratingCount: number }>();
  for (const [productId, stats] of acc.entries()) {
    result.set(productId, {
      avgRating: stats.count > 0 ? Number((stats.sum / stats.count).toFixed(1)) : 0,
      ratingCount: stats.count,
    });
  }
  return result;
}

export async function listProducts(): Promise<Product[]> {
  try {
    const [rows, ratingMap, allVariants, allBranchInv, allBranches] = await Promise.all([
      db.select().from(products).orderBy(desc(products.id)),
      getProductRatingMap(),
      db.select().from(productVariants).orderBy(asc(productVariants.id)),
      db.select().from(branchInventory),
      db.select().from(branches),
    ]);

    const branchMap = new Map(allBranches.map((b) => [b.id, b]));
    const variantsByProduct = new Map<number, ProductVariant[]>();
    for (const v of allVariants) {
      const list = variantsByProduct.get(v.productId) || [];
      list.push({
        id: v.id,
        productId: v.productId,
        size: v.size,
        color: v.color,
        colorHex: v.colorHex,
        sku: v.sku,
        price: v.price,
        discountPercent: v.discountPercent,
        stock: v.stock,
      });
      variantsByProduct.set(v.productId, list);
    }

    const branchStocksByProduct = new Map<number, ProductBranchStock[]>();
    for (const bi of allBranchInv) {
      const br = branchMap.get(bi.branchId);
      if (!br) continue;
      const list = branchStocksByProduct.get(bi.productId) || [];
      list.push({
        branchId: bi.branchId,
        branchName: br.name,
        branchCode: br.code,
        variantId: bi.variantId,
        stock: bi.stock,
      });
      branchStocksByProduct.set(bi.productId, list);
    }

    return rows.map((p) => {
      const stats = ratingMap.get(p.id);
      return {
        ...p,
        variants: variantsByProduct.get(p.id) || [],
        branchStocks: branchStocksByProduct.get(p.id) || [],
        avgRating: stats?.avgRating ?? 0,
        ratingCount: stats?.ratingCount ?? 0,
      };
    });
  } catch (error) {
    console.error('Failed to list products:', error);
    throw new Error('تعذر تحميل قائمة المنتجات.', { cause: error });
  }
}

export async function findProductByBarcodeOrCode(query: string): Promise<Product | null> {
  try {
    const clean = query.trim();
    const rows = await db
      .select()
      .from(products)
      .where(or(eq(products.barcode, clean), eq(products.code, clean)))
      .limit(1);
    let prod = rows[0];
    if (!prod) {
      // Also check variant SKU match
      const variantMatch = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, clean))
        .limit(1);
      if (variantMatch[0]) {
        const parentRows = await db
          .select()
          .from(products)
          .where(eq(products.id, variantMatch[0].productId))
          .limit(1);
        prod = parentRows[0];
      }
    }
    if (!prod) return null;

    const [pVariants, bInvRows, allBranches] = await Promise.all([
      db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, prod.id))
        .orderBy(asc(productVariants.id)),
      db.select().from(branchInventory).where(eq(branchInventory.productId, prod.id)),
      db.select().from(branches),
    ]);
    const branchMap = new Map(allBranches.map((b) => [b.id, b]));
    const branchStocks: ProductBranchStock[] = bInvRows
      .map((bi) => {
        const br = branchMap.get(bi.branchId);
        if (!br) return null;
        return {
          branchId: bi.branchId,
          branchName: br.name,
          branchCode: br.code,
          variantId: bi.variantId,
          stock: bi.stock,
        };
      })
      .filter((x): x is ProductBranchStock => x !== null);

    return { ...prod, variants: pVariants, branchStocks };
  } catch (error) {
    console.error('Failed to lookup barcode:', error);
    throw new Error('تعذر البحث عن الباركود.', { cause: error });
  }
}

export async function createProduct(data: {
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
  syncAccounting?: boolean;
  branchId?: number;
  variants?: ProductVariant[];
}) {
  try {
    const variantsList = Array.isArray(data.variants)
      ? data.variants.filter((v) => v.size.trim() && v.color.trim())
      : [];

    const resolvedStock =
      variantsList.length > 0
        ? variantsList.reduce((sum, v) => sum + Math.max(0, Math.floor(v.stock || 0)), 0)
        : data.stock;
    const resolvedSize =
      variantsList.length > 0
        ? summarizeSizes(variantsList.map((v) => v.size))
        : data.size;
    const resolvedColor =
      variantsList.length > 0
        ? Array.from(new Set(variantsList.map((v) => v.color.trim()))).join('، ')
        : data.color;
    const resolvedPrice =
      variantsList.length > 0
        ? Math.min(...variantsList.map((v) => Number(v.price) || data.price))
        : data.price;

    const inserted = await db
      .insert(products)
      .values({
        code: data.code,
        barcode: data.barcode,
        name: data.name,
        category: data.category,
        subType: data.subType,
        size: resolvedSize,
        color: resolvedColor,
        cost: data.cost,
        price: resolvedPrice,
        stock: resolvedStock,
        badge: data.badge,
        discountPercent: data.discountPercent,
        imageUrl: data.imageUrl,
        details: (data.details || '').trim(),
      })
      .returning();

    const created = inserted[0];
    let savedVariants: Array<typeof productVariants.$inferSelect> = [];

    if (variantsList.length > 0) {
      savedVariants = await db
        .insert(productVariants)
        .values(
          variantsList.map((v) => ({
            productId: created.id,
            size: v.size.trim(),
            color: v.color.trim(),
            colorHex: v.colorHex?.trim() || '#1E293B',
            sku: v.sku?.trim() || `${data.code}-${v.size.trim()}`,
            price: Number(v.price) > 0 ? Number(v.price) : data.price,
            discountPercent: Math.min(95, Math.max(0, Number(v.discountPercent) || 0)),
            stock: Math.max(0, Math.floor(v.stock || 0)),
          }))
        )
        .returning();
    } else {
      savedVariants = await db
        .insert(productVariants)
        .values({
          productId: created.id,
          size: data.size.trim() || 'Free Size',
          color: data.color.trim() || 'أسود',
          colorHex: '#1E293B',
          sku: `${data.code}-${data.size.trim()}`,
          price: data.price,
          discountPercent: data.badge === 'عرض' ? data.discountPercent : 0,
          stock: resolvedStock,
        })
        .returning();
    }

    const targetBranch =
      (data.branchId
        ? (await db.select().from(branches).where(eq(branches.id, data.branchId)).limit(1))[0]
        : null) || (await getMainBranchRow());

    if (targetBranch && savedVariants.length > 0) {
      await db.insert(branchInventory).values(
        savedVariants.map((v) => ({
          branchId: targetBranch.id,
          productId: created.id,
          variantId: v.id,
          stock: Math.max(0, v.stock),
        }))
      );
    }

    if (data.syncAccounting && resolvedStock > 0 && data.cost > 0) {
      const totalExpense = Number((resolvedStock * data.cost).toFixed(2));
      const todayIso = new Date().toISOString().split('T')[0];
      await db.insert(transactions).values({
        trxNumber: `TRX-${Date.now().toString().slice(-6)}`,
        type: 'صادر',
        category: 'بضائع ومشتريات',
        description: `توريد مخزون: ${data.name} (${resolvedStock} قطعة × ${data.cost})${targetBranch ? ` · ${targetBranch.name}` : ''}`,
        amount: totalExpense,
        branchId: targetBranch?.id ?? null,
        branchName: targetBranch?.name ?? '',
        trxDate: todayIso,
      });
    }

    return { ...created, variants: savedVariants };
  } catch (error) {
    console.error('Failed to create product:', error);
    throw new Error('تعذر حفظ المنتج. تأكد من عدم تكرار الكود أو الباركود.', { cause: error });
  }
}

export async function updateProduct(
  id: number,
  data: {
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
    syncAccounting?: boolean;
    branchId?: number;
    variants?: ProductVariant[];
  }
) {
  try {
    const existingRows = await db.select().from(products).where(eq(products.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return null;
    }

    const variantsList = Array.isArray(data.variants)
      ? data.variants.filter((v) => v.size.trim() && v.color.trim())
      : [];

    const resolvedStock =
      variantsList.length > 0
        ? variantsList.reduce((sum, v) => sum + Math.max(0, Math.floor(v.stock || 0)), 0)
        : data.stock;
    const resolvedSize =
      variantsList.length > 0
        ? summarizeSizes(variantsList.map((v) => v.size))
        : data.size;
    const resolvedColor =
      variantsList.length > 0
        ? Array.from(new Set(variantsList.map((v) => v.color.trim()))).join('، ')
        : data.color;
    const resolvedPrice =
      variantsList.length > 0
        ? Math.min(...variantsList.map((v) => Number(v.price) || data.price))
        : data.price;

    const updated = await db
      .update(products)
      .set({
        code: data.code,
        barcode: data.barcode,
        name: data.name,
        category: data.category,
        subType: data.subType,
        size: resolvedSize,
        color: resolvedColor,
        cost: data.cost,
        price: resolvedPrice,
        stock: resolvedStock,
        badge: data.badge,
        discountPercent: data.discountPercent,
        imageUrl: data.imageUrl,
        details: data.details !== undefined ? data.details.trim() : existing.details,
      })
      .where(eq(products.id, id))
      .returning();

    const targetBranch =
      (data.branchId
        ? (await db.select().from(branches).where(eq(branches.id, data.branchId)).limit(1))[0]
        : null) || (await getMainBranchRow());

    let savedVariants: Array<typeof productVariants.$inferSelect> = [];
    if (Array.isArray(data.variants)) {
      const existingVariants = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, id))
        .orderBy(asc(productVariants.id));

      const matchedExistingIds = new Set<number>();

      for (const v of variantsList) {
        const cleanSize = v.size.trim();
        const cleanColor = v.color.trim();
        const cleanStock = Math.max(0, Math.floor(v.stock || 0));
        const matched =
          (v.id ? existingVariants.find((ev) => ev.id === v.id && !matchedExistingIds.has(ev.id)) : undefined) ||
          existingVariants.find(
            (ev) => !matchedExistingIds.has(ev.id) && ev.size === cleanSize && ev.color === cleanColor
          );

        if (matched) {
          matchedExistingIds.add(matched.id);
          const [updV] = await db
            .update(productVariants)
            .set({
              size: cleanSize,
              color: cleanColor,
              colorHex: v.colorHex?.trim() || '#1E293B',
              sku: v.sku?.trim() || `${data.code}-${cleanSize}`,
              price: Number(v.price) > 0 ? Number(v.price) : data.price,
              discountPercent: Math.min(95, Math.max(0, Number(v.discountPercent) || 0)),
              stock: cleanStock,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, matched.id))
            .returning();
          savedVariants.push(updV);

          if (targetBranch) {
            const vBranchRows = await db
              .select()
              .from(branchInventory)
              .where(
                and(
                  eq(branchInventory.productId, id),
                  eq(branchInventory.variantId, matched.id)
                )
              );
            const otherRows = vBranchRows.filter((r) => r.branchId !== targetBranch.id);
            const otherSum = otherRows.reduce((s, r) => s + Math.max(0, r.stock), 0);
            const mainRow = vBranchRows.find((r) => r.branchId === targetBranch.id);

            let nextMainStock = Math.max(0, cleanStock - otherSum);
            if (otherSum > cleanStock) {
              // Clamp other branches proportionally or sequentially to match explicit new total
              let remainingToKeep = cleanStock;
              for (const orow of otherRows) {
                const kept = Math.min(orow.stock, remainingToKeep);
                remainingToKeep = Math.max(0, remainingToKeep - kept);
                await txUpdateBranchInvStock(orow.id, kept);
              }
              nextMainStock = 0;
            }
            if (mainRow) {
              await txUpdateBranchInvStock(mainRow.id, nextMainStock);
            } else {
              await db.insert(branchInventory).values({
                branchId: targetBranch.id,
                productId: id,
                variantId: matched.id,
                stock: nextMainStock,
              });
            }
          }
        } else {
          const [insV] = await db
            .insert(productVariants)
            .values({
              productId: id,
              size: cleanSize,
              color: cleanColor,
              colorHex: v.colorHex?.trim() || '#1E293B',
              sku: v.sku?.trim() || `${data.code}-${cleanSize}`,
              price: Number(v.price) > 0 ? Number(v.price) : data.price,
              discountPercent: Math.min(95, Math.max(0, Number(v.discountPercent) || 0)),
              stock: cleanStock,
            })
            .returning();
          savedVariants.push(insV);

          if (targetBranch) {
            await db.insert(branchInventory).values({
              branchId: targetBranch.id,
              productId: id,
              variantId: insV.id,
              stock: cleanStock,
            });
          }
        }
      }

      // Remove obsolete variants and their branchInventory rows
      for (const oldV of existingVariants) {
        if (!matchedExistingIds.has(oldV.id)) {
          await db
            .delete(branchInventory)
            .where(and(eq(branchInventory.productId, id), eq(branchInventory.variantId, oldV.id)));
          await db.delete(productVariants).where(eq(productVariants.id, oldV.id));
        }
      }
    } else {
      savedVariants = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, id))
        .orderBy(asc(productVariants.id));

      if (targetBranch && savedVariants.length === 0) {
        const bInvRows = await db
          .select()
          .from(branchInventory)
          .where(and(eq(branchInventory.productId, id), eq(branchInventory.variantId, 0)));
        const otherSum = bInvRows
          .filter((r) => r.branchId !== targetBranch.id)
          .reduce((s, r) => s + Math.max(0, r.stock), 0);
        const mainRow = bInvRows.find((r) => r.branchId === targetBranch.id);
        const nextMain = Math.max(0, resolvedStock - otherSum);
        if (mainRow) {
          await txUpdateBranchInvStock(mainRow.id, nextMain);
        } else {
          await db.insert(branchInventory).values({
            branchId: targetBranch.id,
            productId: id,
            variantId: 0,
            stock: nextMain,
          });
        }
      }
    }

    const addedQty = Math.max(0, resolvedStock - existing.stock);
    if (data.syncAccounting && addedQty > 0 && data.cost > 0) {
      const totalExpense = Number((addedQty * data.cost).toFixed(2));
      const todayIso = new Date().toISOString().split('T')[0];
      await db.insert(transactions).values({
        trxNumber: `TRX-${Date.now().toString().slice(-6)}`,
        type: 'صادر',
        category: 'بضائع ومشتريات',
        description: `زيادة مخزون: ${data.name} (${addedQty} قطعة × ${data.cost})${targetBranch ? ` · ${targetBranch.name}` : ''}`,
        amount: totalExpense,
        branchId: targetBranch?.id ?? null,
        branchName: targetBranch?.name ?? '',
        trxDate: todayIso,
      });
    }

    return { ...updated[0], variants: savedVariants };
  } catch (error) {
    console.error('Failed to update product:', error);
    throw new Error('تعذر تحديث بيانات المنتج.', { cause: error });
  }
}

async function txUpdateBranchInvStock(branchInvId: number, stock: number) {
  await db
    .update(branchInventory)
    .set({ stock: Math.max(0, stock), updatedAt: new Date() })
    .where(eq(branchInventory.id, branchInvId));
}

export async function quickRestockProduct(
  productId: number,
  options?: { branchId?: number; amount?: number }
) {
  try {
    const settings = await getStoreSettings();
    const addedAmount =
      options?.amount && options.amount > 0
        ? Math.floor(options.amount)
        : Math.max(1, settings.quickRestockAmount || 10);

    return await db.transaction(async (tx) => {
      const [prodRows, prodVars] = await Promise.all([
        tx.select().from(products).where(eq(products.id, productId)).limit(1),
        tx
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, productId))
          .orderBy(asc(productVariants.stock), asc(productVariants.id)),
      ]);
      const prod = prodRows[0];
      if (!prod) return null;

      const targetBranch =
        (options?.branchId
          ? (
              await tx
                .select()
                .from(branches)
                .where(eq(branches.id, options.branchId))
                .limit(1)
            )[0]
          : null) || (await getMainBranchRow(tx));

      if (!targetBranch) {
        throw new Error('لا يوجد فرع مفعّل لإضافة المخزون إليه.');
      }

      let targetVariantId = 0;
      if (prodVars.length > 0) {
        const branchRows = await tx
          .select()
          .from(branchInventory)
          .where(
            and(
              eq(branchInventory.branchId, targetBranch.id),
              eq(branchInventory.productId, productId)
            )
          );
        const branchStockByVariant = new Map(branchRows.map((r) => [r.variantId, r.stock]));
        let chosen = prodVars[0];
        let minBranchStock = branchStockByVariant.get(chosen.id) ?? chosen.stock;
        for (const v of prodVars) {
          const st = branchStockByVariant.get(v.id) ?? 0;
          if (st < minBranchStock) {
            minBranchStock = st;
            chosen = v;
          }
        }
        targetVariantId = chosen.id;
      }

      const nextBranchVariantStock = await adjustBranchStock(tx, {
        branchId: targetBranch.id,
        productId: prod.id,
        variantId: targetVariantId,
        delta: addedAmount,
      });

      const [refreshed] = await tx
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);

      return {
        productId: prod.id,
        productName: prod.name,
        addedAmount,
        branchId: targetBranch.id,
        branchName: targetBranch.name,
        variantId: targetVariantId,
        newBranchStock: nextBranchVariantStock,
        newTotalStock: refreshed?.stock ?? prod.stock + addedAmount,
      };
    });
  } catch (error) {
    console.error('Failed to quick restock product:', error);
    if (error instanceof Error && error.message.startsWith('لا يوجد')) {
      throw error;
    }
    throw new Error('تعذر تزويد المخزون السريع للمنتج.', { cause: error });
  }
}

export async function deleteProductById(id: number) {
  try {
    await db.delete(branchInventory).where(eq(branchInventory.productId, id));
    await db.delete(productVariants).where(eq(productVariants.productId, id));
    const deleted = await db.delete(products).where(eq(products.id, id)).returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete product:', error);
    throw new Error('تعذر حذف المنتج.', { cause: error });
  }
}

// =========================================================================
// Coupons
// =========================================================================
export async function listCoupons() {
  try {
    return await db.select().from(coupons).orderBy(desc(coupons.id));
  } catch (error) {
    console.error('Failed to list coupons:', error);
    throw new Error('تعذر تحميل قائمة الكوبونات.', { cause: error });
  }
}

export async function validateCouponForSubtotal(rawCode: string, subtotal: number) {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false as const, message: 'يرجى إدخال رمز الكوبون.' };
  }
  const rows = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  const coupon = rows[0];
  if (!coupon) {
    return { valid: false as const, message: 'رمز الكوبون غير صحيح.' };
  }
  if (!coupon.active) {
    return { valid: false as const, message: 'هذا الكوبون غير مفعل حالياً.' };
  }
  if (coupon.expiresAt) {
    const todayIso = new Date().toISOString().split('T')[0];
    if (coupon.expiresAt < todayIso) {
      return { valid: false as const, message: 'انتهت صلاحية هذا الكوبون.' };
    }
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return { valid: false as const, message: 'تم استنفاد الحد الأقصى لاستخدام هذا الكوبون.' };
  }
  if (subtotal < coupon.minOrderAmount) {
    return {
      valid: false as const,
      message: `الحد الأدنى لتطبيق الكوبون هو ${coupon.minOrderAmount.toFixed(2)}.`,
    };
  }

  const rawDiscount =
    coupon.type === 'percent'
      ? (subtotal * Math.min(100, Math.max(0, coupon.value))) / 100
      : coupon.value;
  const discountAmount = Number(Math.min(subtotal, Math.max(0, rawDiscount)).toFixed(2));

  return {
    valid: true as const,
    coupon,
    discountAmount,
    message:
      coupon.type === 'percent'
        ? `تم تطبيق خصم ${coupon.value}% (${coupon.code})`
        : `تم تطبيق خصم بقيمة ${coupon.value} (${coupon.code})`,
  };
}

export async function createCoupon(data: {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderAmount: number;
  maxUses: number;
  expiresAt?: string | null;
  active?: boolean;
}) {
  try {
    const inserted = await db
      .insert(coupons)
      .values({
        code: data.code.trim().toUpperCase(),
        type: data.type,
        value: data.value,
        minOrderAmount: data.minOrderAmount,
        maxUses: data.maxUses,
        expiresAt: data.expiresAt?.trim() || null,
        active: data.active ?? true,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to create coupon:', error);
    throw new Error('تعذر إنشاء الكوبون. تأكد من عدم تكرار الرمز.', { cause: error });
  }
}

export async function updateCoupon(
  id: number,
  updates: {
    active?: boolean;
    value?: number;
    minOrderAmount?: number;
    maxUses?: number;
    expiresAt?: string | null;
  }
) {
  try {
    const existingRows = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) return null;

    const updated = await db
      .update(coupons)
      .set({
        active: updates.active ?? existing.active,
        value: updates.value ?? existing.value,
        minOrderAmount: updates.minOrderAmount ?? existing.minOrderAmount,
        maxUses: updates.maxUses ?? existing.maxUses,
        expiresAt: updates.expiresAt !== undefined ? updates.expiresAt : existing.expiresAt,
      })
      .where(eq(coupons.id, id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Failed to update coupon:', error);
    throw new Error('تعذر تحديث الكوبون.', { cause: error });
  }
}

export async function deleteCouponById(id: number) {
  try {
    const deleted = await db.delete(coupons).where(eq(coupons.id, id)).returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete coupon:', error);
    throw new Error('تعذر حذف الكوبون.', { cause: error });
  }
}

// =========================================================================
// Loyalty Customers
// =========================================================================
export async function listLoyaltyCustomers() {
  try {
    return await db.select().from(loyaltyCustomers).orderBy(desc(loyaltyCustomers.points));
  } catch (error) {
    console.error('Failed to list loyalty customers:', error);
    throw new Error('تعذر تحميل قائمة عملاء الولاء.', { cause: error });
  }
}

export async function findLoyaltyCustomerByPhone(phone: string) {
  const clean = normalizePhone(phone);
  if (!clean) return null;
  const rows = await db
    .select()
    .from(loyaltyCustomers)
    .where(eq(loyaltyCustomers.phone, clean))
    .limit(1);
  return rows[0] || null;
}

export async function createLoyaltyCustomer(data: {
  fullName: string;
  phone: string;
  points?: number;
}) {
  try {
    const cleanPhone = normalizePhone(data.phone);
    const inserted = await db
      .insert(loyaltyCustomers)
      .values({
        fullName: data.fullName.trim(),
        phone: cleanPhone,
        points: Math.max(0, Math.floor(data.points ?? 0)),
        totalSpent: 0,
        ordersCount: 0,
        tier: 'برونزي',
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to create loyalty customer:', error);
    throw new Error('تعذر تسجيل العميل. قد يكون رقم الهاتف مسجلاً مسبقاً.', { cause: error });
  }
}

export async function adjustLoyaltyCustomer(
  id: number,
  updates: { pointsDelta?: number; fullName?: string }
) {
  try {
    const rows = await db
      .select()
      .from(loyaltyCustomers)
      .where(eq(loyaltyCustomers.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;

    const nextPoints = Math.max(0, existing.points + Math.floor(updates.pointsDelta ?? 0));
    const updated = await db
      .update(loyaltyCustomers)
      .set({
        fullName: updates.fullName?.trim() || existing.fullName,
        points: nextPoints,
        updatedAt: new Date(),
      })
      .where(eq(loyaltyCustomers.id, id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Failed to adjust loyalty customer:', error);
    throw new Error('تعذر تحديث رصيد نقاط العميل.', { cause: error });
  }
}

export async function deleteLoyaltyCustomerById(id: number) {
  try {
    const deleted = await db
      .delete(loyaltyCustomers)
      .where(eq(loyaltyCustomers.id, id))
      .returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete loyalty customer:', error);
    throw new Error('تعذر حذف سجل العميل.', { cause: error });
  }
}

// =========================================================================
// Delivery Drivers (Car / Bike)
// =========================================================================
export async function listDeliveryDrivers() {
  try {
    return await db.select().from(deliveryDrivers).orderBy(desc(deliveryDrivers.id));
  } catch (error) {
    console.error('Failed to list delivery drivers:', error);
    throw new Error('تعذر تحميل قائمة السائقين.', { cause: error });
  }
}

export async function createDeliveryDriver(data: {
  name: string;
  phone: string;
  vehicleType: 'سيارة' | 'دراجة';
  vehicleDetails?: string;
  status?: 'متاح' | 'في مهمة' | 'غير متاح';
}) {
  try {
    const inserted = await db
      .insert(deliveryDrivers)
      .values({
        name: data.name.trim(),
        phone: normalizePhone(data.phone),
        vehicleType: data.vehicleType,
        vehicleDetails: (data.vehicleDetails || '').trim(),
        status: data.status || 'متاح',
        deliveriesCount: 0,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to create delivery driver:', error);
    throw new Error('تعذر إضافة سائق التوصيل.', { cause: error });
  }
}

export async function updateDeliveryDriver(
  id: number,
  updates: {
    name?: string;
    phone?: string;
    vehicleType?: 'سيارة' | 'دراجة';
    vehicleDetails?: string;
    status?: 'متاح' | 'في مهمة' | 'غير متاح';
  }
) {
  try {
    const rows = await db
      .select()
      .from(deliveryDrivers)
      .where(eq(deliveryDrivers.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;

    const updated = await db
      .update(deliveryDrivers)
      .set({
        name: updates.name?.trim() || existing.name,
        phone: updates.phone ? normalizePhone(updates.phone) : existing.phone,
        vehicleType: updates.vehicleType ?? existing.vehicleType,
        vehicleDetails:
          updates.vehicleDetails !== undefined
            ? updates.vehicleDetails.trim()
            : existing.vehicleDetails,
        status: updates.status ?? existing.status,
      })
      .where(eq(deliveryDrivers.id, id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Failed to update delivery driver:', error);
    throw new Error('تعذر تحديث بيانات السائق.', { cause: error });
  }
}

export async function deleteDeliveryDriverById(id: number) {
  try {
    const deleted = await db
      .delete(deliveryDrivers)
      .where(eq(deliveryDrivers.id, id))
      .returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete delivery driver:', error);
    throw new Error('تعذر حذف السائق.', { cause: error });
  }
}

// =========================================================================
// Delivery Zones & Fees
// =========================================================================
export async function listDeliveryZones() {
  try {
    return await db.select().from(deliveryZones).orderBy(deliveryZones.fee);
  } catch (error) {
    console.error('Failed to list delivery zones:', error);
    throw new Error('تعذر تحميل مناطق وتكاليف التوصيل.', { cause: error });
  }
}

export async function createDeliveryZone(data: {
  name: string;
  fee: number;
  estimatedTime: string;
  vehiclePreference: 'دراجة' | 'سيارة' | 'الكل';
  active?: boolean;
}) {
  try {
    const inserted = await db
      .insert(deliveryZones)
      .values({
        name: data.name.trim(),
        fee: Number(Math.max(0, data.fee).toFixed(2)),
        estimatedTime: data.estimatedTime.trim() || '30 - 45 دقيقة',
        vehiclePreference: data.vehiclePreference,
        active: data.active ?? true,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to create delivery zone:', error);
    throw new Error('تعذر إضافة منطقة التوصيل. تأكد من عدم تكرار الاسم.', { cause: error });
  }
}

export async function updateDeliveryZone(
  id: number,
  updates: {
    name?: string;
    fee?: number;
    estimatedTime?: string;
    vehiclePreference?: 'دراجة' | 'سيارة' | 'الكل';
    active?: boolean;
  }
) {
  try {
    const rows = await db
      .select()
      .from(deliveryZones)
      .where(eq(deliveryZones.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;

    const updated = await db
      .update(deliveryZones)
      .set({
        name: updates.name?.trim() || existing.name,
        fee: updates.fee !== undefined ? Number(Math.max(0, updates.fee).toFixed(2)) : existing.fee,
        estimatedTime: updates.estimatedTime?.trim() || existing.estimatedTime,
        vehiclePreference: updates.vehiclePreference ?? existing.vehiclePreference,
        active: updates.active ?? existing.active,
      })
      .where(eq(deliveryZones.id, id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Failed to update delivery zone:', error);
    throw new Error('تعذر تحديث منطقة التوصيل.', { cause: error });
  }
}

export async function deleteDeliveryZoneById(id: number) {
  try {
    const deleted = await db
      .delete(deliveryZones)
      .where(eq(deliveryZones.id, id))
      .returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete delivery zone:', error);
    throw new Error('تعذر حذف منطقة التوصيل.', { cause: error });
  }
}

// =========================================================================
// POS Checkout (Multi-Branch + Multi-POS + Discounts + Coupons + Loyalty)
// =========================================================================
export async function createPosCheckout(payload: {
  customerName: string;
  customerPhone?: string;
  paymentMethod: string;
  discountType?: CartDiscountType;
  discountValue?: number;
  discount?: number;
  couponCode?: string;
  redeemPoints?: number;
  cashierUid?: string;
  branchId?: number;
  posTerminalId?: number;
  items: Array<{ productId: number; variantId?: number; qty: number }>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [settings, { branch, terminal }] = await Promise.all([
        getStoreSettings(),
        resolveBranchAndTerminal(payload.branchId, payload.posTerminalId, tx),
      ]);

      const resolvedItems: LineItem[] = [];
      let subtotal = 0;

      for (const reqItem of payload.items) {
        const rows = await tx
          .select()
          .from(products)
          .where(eq(products.id, reqItem.productId))
          .limit(1);
        const prod = rows[0];
        if (!prod) {
          throw new Error(`المنتج رقم ${reqItem.productId} غير موجود.`);
        }

        let chosenVariant: (typeof productVariants.$inferSelect) | null = null;
        if (reqItem.variantId) {
          const vRows = await tx
            .select()
            .from(productVariants)
            .where(
              and(
                eq(productVariants.id, reqItem.variantId),
                eq(productVariants.productId, prod.id)
              )
            )
            .limit(1);
          chosenVariant = vRows[0] || null;
        }

        const targetVariantId = chosenVariant?.id || 0;
        const allBranchRowsForItem = await tx
          .select()
          .from(branchInventory)
          .where(
            and(
              eq(branchInventory.productId, prod.id),
              eq(branchInventory.variantId, targetVariantId)
            )
          );
        const branchInvRow = allBranchRowsForItem.find((r) => r.branchId === branch.id);
        const availableStock =
          allBranchRowsForItem.length > 0
            ? (branchInvRow?.stock ?? 0)
            : (chosenVariant ? chosenVariant.stock : prod.stock);

        if (availableStock < reqItem.qty) {
          const label = chosenVariant
            ? `${prod.name} (${chosenVariant.size} - ${chosenVariant.color})`
            : prod.name;
          throw new Error(
            `الكمية المطلوبة من "${label}" غير متوفرة في "${branch.name}" (المتوفر بالفرع: ${availableStock}).`
          );
        }

        const unitPrice = chosenVariant
          ? getVariantEffectivePrice(chosenVariant, prod)
          : getEffectivePrice(prod);
        subtotal += unitPrice * reqItem.qty;
        resolvedItems.push({
          id: prod.id,
          variantId: chosenVariant?.id,
          code: prod.code,
          barcode: prod.barcode,
          name: prod.name,
          category: prod.category,
          size: chosenVariant?.size || prod.size,
          color: chosenVariant?.color || prod.color,
          colorHex: chosenVariant?.colorHex,
          price: unitPrice,
          originalPrice: chosenVariant ? chosenVariant.price : prod.price,
          qty: reqItem.qty,
          imageUrl: prod.imageUrl,
        });
      }

      subtotal = Number(subtotal.toFixed(2));

      // 1. Cart-level manual discount (% or fixed)
      const discountType: CartDiscountType = payload.discountType === 'percent' ? 'percent' : 'fixed';
      const rawDiscountVal =
        payload.discountValue !== undefined ? payload.discountValue : (payload.discount ?? 0);
      const safeDiscountValue =
        discountType === 'percent'
          ? Math.min(100, Math.max(0, Number(rawDiscountVal) || 0))
          : Math.min(subtotal, Math.max(0, Number(rawDiscountVal) || 0));

      const manualDiscount = Number(
        (discountType === 'percent'
          ? (subtotal * safeDiscountValue) / 100
          : safeDiscountValue
        ).toFixed(2)
      );

      // 2. Coupon validation & discount
      let appliedCouponCode: string | null = null;
      let appliedCouponId: number | null = null;
      let appliedCouponUsedCount = 0;
      let couponDiscount = 0;

      if (payload.couponCode && payload.couponCode.trim()) {
        const check = await validateCouponForSubtotal(payload.couponCode, subtotal);
        if (!check.valid) {
          throw new Error(check.message);
        }
        appliedCouponCode = check.coupon.code;
        appliedCouponId = check.coupon.id;
        appliedCouponUsedCount = check.coupon.usedCount;
        couponDiscount = check.discountAmount;
      }

      const remainingBeforeLoyalty = Number(
        Math.max(0, subtotal - manualDiscount - couponDiscount).toFixed(2)
      );

      // 3. Loyalty points redemption & earning
      const cleanPhone = normalizePhone(payload.customerPhone || '');
      const loyaltyCustomer = cleanPhone ? await findLoyaltyCustomerByPhone(cleanPhone) : null;
      let loyaltyPointsUsed = 0;
      let loyaltyDiscount = 0;
      const reqRedeem = Math.max(0, Math.floor(payload.redeemPoints ?? 0));

      if (reqRedeem > 0) {
        if (!loyaltyCustomer) {
          throw new Error('لم يتم العثور على حساب ولاء لهذا الرقم لاستبدال النقاط.');
        }
        if (reqRedeem < settings.loyaltyMinRedeem) {
          throw new Error(`الحد الأدنى لاستبدال النقاط هو ${settings.loyaltyMinRedeem} نقطة.`);
        }
        if (reqRedeem > loyaltyCustomer.points) {
          throw new Error(`رصيد العميل الحالي (${loyaltyCustomer.points} نقطة) غير كافٍ.`);
        }
        const pointValue = settings.loyaltyPointValue > 0 ? settings.loyaltyPointValue : 0.1;
        const maxRedeemablePoints = Math.floor(remainingBeforeLoyalty / pointValue);
        loyaltyPointsUsed = Math.min(reqRedeem, maxRedeemablePoints);
        loyaltyDiscount = Number(
          Math.min(remainingBeforeLoyalty, loyaltyPointsUsed * pointValue).toFixed(2)
        );
      }

      const totalDiscount = Number(
        Math.min(subtotal, manualDiscount + couponDiscount + loyaltyDiscount).toFixed(2)
      );
      const total = Number(Math.max(0, subtotal - totalDiscount).toFixed(2));
      const loyaltyPointsEarned =
        cleanPhone.length >= 6
          ? Math.floor(total * Math.max(0, settings.loyaltyPointsPerCurrency))
          : 0;

      // Deduct stock from active branch + sync global product/variant totals
      for (const item of resolvedItems) {
        const targetVariantId = item.variantId || 0;
        const existingBranchRows = await tx
          .select()
          .from(branchInventory)
          .where(
            and(
              eq(branchInventory.productId, item.id),
              eq(branchInventory.variantId, targetVariantId)
            )
          );

        if (existingBranchRows.length > 0) {
          await adjustBranchStock(tx, {
            branchId: branch.id,
            productId: item.id,
            variantId: targetVariantId,
            delta: -item.qty,
          });
        } else if (item.variantId) {
          const vRows = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.id, item.variantId))
            .limit(1);
          const curVStock = vRows[0]?.stock ?? 0;
          await tx
            .update(productVariants)
            .set({ stock: Math.max(0, curVStock - item.qty), updatedAt: new Date() })
            .where(eq(productVariants.id, item.variantId));

          const remainingVariants = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.productId, item.id));
          const totalRemaining = remainingVariants.reduce((s, v) => s + v.stock, 0);
          await tx
            .update(products)
            .set({ stock: totalRemaining })
            .where(eq(products.id, item.id));
        } else {
          const prodRows = await tx.select().from(products).where(eq(products.id, item.id)).limit(1);
          const currentStock = prodRows[0]?.stock ?? 0;
          await tx
            .update(products)
            .set({ stock: Math.max(0, currentStock - item.qty) })
            .where(eq(products.id, item.id));
        }
      }

      // Increment coupon usage
      if (appliedCouponId !== null) {
        await tx
          .update(coupons)
          .set({ usedCount: appliedCouponUsedCount + 1 })
          .where(eq(coupons.id, appliedCouponId));
      }

      // Update or create loyalty customer
      const resolvedCustomerName =
        payload.customerName.trim() || loyaltyCustomer?.fullName || 'عميل نقدي (المحل)';

      if (cleanPhone.length >= 6) {
        if (loyaltyCustomer) {
          const nextSpent = Number((loyaltyCustomer.totalSpent + total).toFixed(2));
          const nextPoints = Math.max(
            0,
            loyaltyCustomer.points - loyaltyPointsUsed + loyaltyPointsEarned
          );
          await tx
            .update(loyaltyCustomers)
            .set({
              fullName: payload.customerName.trim() || loyaltyCustomer.fullName,
              points: nextPoints,
              totalSpent: nextSpent,
              ordersCount: loyaltyCustomer.ordersCount + 1,
              tier: computeLoyaltyTier(nextSpent),
              updatedAt: new Date(),
            })
            .where(eq(loyaltyCustomers.id, loyaltyCustomer.id));
        } else {
          await tx.insert(loyaltyCustomers).values({
            fullName: resolvedCustomerName,
            phone: cleanPhone,
            points: loyaltyPointsEarned,
            totalSpent: total,
            ordersCount: 1,
            tier: computeLoyaltyTier(total),
          });
        }
      }

      const invoiceNumber = `INV-${Math.floor(100000 + Math.random() * 900000)}`;
      const todayIso = new Date().toISOString().split('T')[0];

      const createdInv = await tx
        .insert(invoices)
        .values({
          invoiceNumber,
          customerName: resolvedCustomerName,
          customerPhone: cleanPhone || null,
          paymentMethod: payload.paymentMethod,
          source: 'pos',
          subtotal,
          discountType,
          discountValue: safeDiscountValue,
          discount: totalDiscount,
          couponCode: appliedCouponCode,
          couponDiscount,
          loyaltyPointsUsed,
          loyaltyDiscount,
          loyaltyPointsEarned,
          total,
          cashierUid: payload.cashierUid || null,
          branchId: branch.id,
          branchName: branch.name,
          posTerminalId: terminal?.id ?? null,
          posTerminalName: terminal?.name ?? '',
          itemsJson: JSON.stringify(resolvedItems),
          saleDate: todayIso,
        })
        .returning();

      const posLabel = terminal ? `${branch.name} · ${terminal.name}` : branch.name;
      await tx.insert(transactions).values({
        trxNumber: `TRX-${Math.floor(100000 + Math.random() * 900000)}`,
        type: 'وارد',
        category: 'مبيعات المحل (الكاشير)',
        description: `فاتورة مبيعات (${invoiceNumber}) [${posLabel}] - العميل: ${resolvedCustomerName}`,
        amount: total,
        branchId: branch.id,
        branchName: branch.name,
        posTerminalId: terminal?.id ?? null,
        posTerminalName: terminal?.name ?? '',
        trxDate: todayIso,
      });

      if (terminal) {
        await tx
          .update(posTerminals)
          .set({ lastActiveAt: new Date(), updatedAt: new Date() })
          .where(eq(posTerminals.id, terminal.id));
      }

      const inv = createdInv[0];
      return {
        ...inv,
        items: resolvedItems,
      };
    });
  } catch (error) {
    console.error('POS checkout failed:', error);
    if (error instanceof Error && (error.message.startsWith('ال') || error.message.startsWith('لم') || error.message.startsWith('رمز') || error.message.startsWith('هذا') || error.message.startsWith('انتهت') || error.message.startsWith('تم') || error.message.startsWith('رصيد') || error.message.startsWith('نق') || error.message.startsWith('لا'))) {
      throw error;
    }
    throw new Error('تعذر إتمام عملية البيع. يرجى المحاولة مجدداً.', { cause: error });
  }
}

// =========================================================================
// Online Orders (Integrated Delivery Zones + Free Shipping + Coupons + Loyalty)
// =========================================================================
export async function createOnlineOrder(payload: {
  customerId?: number | null;
  customerName: string;
  phone: string;
  address: string;
  deliveryZoneId?: number;
  deliveryFee?: number;
  couponCode?: string;
  redeemPoints?: number;
  items: Array<{ productId: number; variantId?: number; qty: number }>;
}) {
  try {
    const [settings, zones] = await Promise.all([getStoreSettings(), listDeliveryZones()]);
    const resolvedItems: LineItem[] = [];
    let subtotal = 0;

    for (const reqItem of payload.items) {
      const rows = await db
        .select()
        .from(products)
        .where(eq(products.id, reqItem.productId))
        .limit(1);
      const prod = rows[0];
      if (!prod) {
        throw new Error('أحد المنتجات المختارة غير موجود.');
      }

      let chosenVariant: (typeof productVariants.$inferSelect) | null = null;
      if (reqItem.variantId) {
        const vRows = await db
          .select()
          .from(productVariants)
          .where(
            and(
              eq(productVariants.id, reqItem.variantId),
              eq(productVariants.productId, prod.id)
            )
          )
          .limit(1);
        chosenVariant = vRows[0] || null;
      }

      const availableStock = chosenVariant ? chosenVariant.stock : prod.stock;
      if (availableStock < reqItem.qty) {
        const label = chosenVariant
          ? `${prod.name} (${chosenVariant.size} - ${chosenVariant.color})`
          : prod.name;
        throw new Error(`الكمية المطلوبة من "${label}" غير متوفرة حالياً.`);
      }

      const unitPrice = chosenVariant
        ? getVariantEffectivePrice(chosenVariant, prod)
        : getEffectivePrice(prod);
      subtotal += unitPrice * reqItem.qty;
      resolvedItems.push({
        id: prod.id,
        variantId: chosenVariant?.id,
        code: prod.code,
        barcode: prod.barcode,
        name: prod.name,
        category: prod.category,
        size: chosenVariant?.size || prod.size,
        color: chosenVariant?.color || prod.color,
        colorHex: chosenVariant?.colorHex,
        price: unitPrice,
        originalPrice: chosenVariant ? chosenVariant.price : prod.price,
        qty: reqItem.qty,
        imageUrl: prod.imageUrl,
      });
    }

    subtotal = Number(subtotal.toFixed(2));

    // Resolve delivery zone server-side
    const activeZones = zones.filter((z) => z.active);
    const chosenZone =
      (payload.deliveryZoneId
        ? activeZones.find((z) => z.id === payload.deliveryZoneId)
        : undefined) || activeZones[0];

    const deliveryZoneName = chosenZone ? chosenZone.name : 'وسط المدينة';
    const rawZoneFee = chosenZone ? chosenZone.fee : 3;
    const isFreeDelivery =
      settings.freeDeliveryThreshold > 0 && subtotal >= settings.freeDeliveryThreshold;
    const safeFee = isFreeDelivery ? 0 : Number(rawZoneFee.toFixed(2));

    // Coupon validation
    let appliedCouponCode: string | null = null;
    let appliedCouponId: number | null = null;
    let appliedCouponUsedCount = 0;
    let couponDiscount = 0;

    if (payload.couponCode && payload.couponCode.trim()) {
      const check = await validateCouponForSubtotal(payload.couponCode, subtotal);
      if (!check.valid) {
        throw new Error(check.message);
      }
      appliedCouponCode = check.coupon.code;
      appliedCouponId = check.coupon.id;
      appliedCouponUsedCount = check.coupon.usedCount;
      couponDiscount = check.discountAmount;
    }

    const cleanPhone = normalizePhone(payload.phone);
    const loyaltyCustomer = await findLoyaltyCustomerByPhone(cleanPhone);
    const remainingBeforeLoyalty = Number(Math.max(0, subtotal - couponDiscount).toFixed(2));
    let loyaltyPointsUsed = 0;
    let loyaltyDiscount = 0;
    const reqRedeem = Math.max(0, Math.floor(payload.redeemPoints ?? 0));

    if (reqRedeem > 0) {
      if (!loyaltyCustomer) {
        throw new Error('لا يوجد رصيد نقاط ولاء مسجل لهذا الرقم.');
      }
      if (reqRedeem < settings.loyaltyMinRedeem) {
        throw new Error(`الحد الأدنى لاستبدال النقاط هو ${settings.loyaltyMinRedeem} نقطة.`);
      }
      if (reqRedeem > loyaltyCustomer.points) {
        throw new Error(`رصيد نقاطك الحالي (${loyaltyCustomer.points} نقطة) غير كافٍ.`);
      }
      const pointValue = settings.loyaltyPointValue > 0 ? settings.loyaltyPointValue : 0.1;
      const maxRedeemablePoints = Math.floor(remainingBeforeLoyalty / pointValue);
      loyaltyPointsUsed = Math.min(reqRedeem, maxRedeemablePoints);
      loyaltyDiscount = Number(
        Math.min(remainingBeforeLoyalty, loyaltyPointsUsed * pointValue).toFixed(2)
      );
    }

    const netMerchandise = Number(
      Math.max(0, subtotal - couponDiscount - loyaltyDiscount).toFixed(2)
    );
    const total = Number((netMerchandise + safeFee).toFixed(2));
    const loyaltyPointsEarned = Math.floor(
      netMerchandise * Math.max(0, settings.loyaltyPointsPerCurrency)
    );

    const mainBranch = await getMainBranchRow();

    // Deduct stock (branchInventory + variant + parent product)
    for (const item of resolvedItems) {
      const targetVariantId = item.variantId || 0;
      const existingBranchRows = await db
        .select()
        .from(branchInventory)
        .where(
          and(
            eq(branchInventory.productId, item.id),
            eq(branchInventory.variantId, targetVariantId)
          )
        );

      if (existingBranchRows.length > 0) {
        let remainingToDeduct = item.qty;
        // Deduct from mainBranch first, then any other branch holding stock
        const orderedRows = [...existingBranchRows].sort((a, b) => {
          if (mainBranch && a.branchId === mainBranch.id) return -1;
          if (mainBranch && b.branchId === mainBranch.id) return 1;
          return b.stock - a.stock;
        });
        for (const row of orderedRows) {
          if (remainingToDeduct <= 0) break;
          const take = Math.min(row.stock, remainingToDeduct);
          if (take > 0) {
            await adjustBranchStock(db, {
              branchId: row.branchId,
              productId: item.id,
              variantId: targetVariantId,
              delta: -take,
            });
            remainingToDeduct -= take;
          }
        }
      } else if (item.variantId) {
        const vRows = await db
          .select()
          .from(productVariants)
          .where(eq(productVariants.id, item.variantId))
          .limit(1);
        const curVStock = vRows[0]?.stock ?? 0;
        await db
          .update(productVariants)
          .set({ stock: Math.max(0, curVStock - item.qty), updatedAt: new Date() })
          .where(eq(productVariants.id, item.variantId));

        const remainingVariants = await db
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, item.id));
        const totalRemaining = remainingVariants.reduce((s, v) => s + v.stock, 0);
        await db
          .update(products)
          .set({ stock: totalRemaining })
          .where(eq(products.id, item.id));
      } else {
        const prodRows = await db.select().from(products).where(eq(products.id, item.id)).limit(1);
        const currentStock = prodRows[0]?.stock ?? 0;
        await db
          .update(products)
          .set({ stock: Math.max(0, currentStock - item.qty) })
          .where(eq(products.id, item.id));
      }
    }

    // Increment coupon usage
    if (appliedCouponId !== null) {
      await db
        .update(coupons)
        .set({ usedCount: appliedCouponUsedCount + 1 })
        .where(eq(coupons.id, appliedCouponId));
    }

    // Reserve redeemed points & register loyalty customer if new
    if (loyaltyCustomer) {
      if (loyaltyPointsUsed > 0) {
        await db
          .update(loyaltyCustomers)
          .set({
            points: Math.max(0, loyaltyCustomer.points - loyaltyPointsUsed),
            updatedAt: new Date(),
          })
          .where(eq(loyaltyCustomers.id, loyaltyCustomer.id));
      }
    } else if (cleanPhone.length >= 6) {
      await db
        .insert(loyaltyCustomers)
        .values({
          fullName: payload.customerName.trim(),
          phone: cleanPhone,
          points: 0,
          totalSpent: 0,
          ordersCount: 0,
          tier: 'برونزي',
        })
        .onConflictDoNothing();
    }

    const orderNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const inserted = await db
      .insert(onlineOrders)
      .values({
        orderNumber,
        customerId: payload.customerId ?? null,
        customerName: payload.customerName.trim(),
        phone: cleanPhone,
        address: payload.address.trim(),
        itemsJson: JSON.stringify(resolvedItems),
        subtotal,
        couponCode: appliedCouponCode,
        couponDiscount,
        loyaltyPointsUsed,
        loyaltyDiscount,
        loyaltyPointsEarned,
        deliveryZoneName,
        deliveryFee: safeFee,
        total,
        driverId: null,
        driver: 'غير معين',
        branchId: mainBranch?.id ?? null,
        branchName: mainBranch?.name ?? '',
        status: 'قيد الانتظار',
        currentLocation: 'مستودع مودانا - تم استلام الطلب وجاري التجهيز',
        trackingUpdatedAt: now,
      })
      .returning();

    return {
      ...inserted[0],
      items: resolvedItems,
    };
  } catch (error) {
    console.error('Online order creation failed:', error);
    if (
      error instanceof Error &&
      (error.message.startsWith('ال') ||
        error.message.startsWith('أحد') ||
        error.message.startsWith('لا') ||
        error.message.startsWith('رمز') ||
        error.message.startsWith('هذا') ||
        error.message.startsWith('انتهت') ||
        error.message.startsWith('تم') ||
        error.message.startsWith('رصيد'))
    ) {
      throw error;
    }
    throw new Error('تعذر إرسال الطلب. يرجى المحاولة لاحقاً.', { cause: error });
  }
}

export async function listInvoiceReturns(): Promise<InvoiceReturn[]> {
  try {
    const rows = await db.select().from(invoiceReturns).orderBy(desc(invoiceReturns.id));
    return rows.map((row) => ({
      ...row,
      items: parseReturnItemsJson(row.itemsJson),
    }));
  } catch (error) {
    console.error('Failed to list invoice returns:', error);
    throw new Error('تعذر تحميل سجل مرتجعات الفواتير.', { cause: error });
  }
}

export async function listInvoices(): Promise<Invoice[]> {
  try {
    const [rows, returnRows] = await Promise.all([
      db.select().from(invoices).orderBy(desc(invoices.id)),
      db.select().from(invoiceReturns).orderBy(desc(invoiceReturns.id)),
    ]);

    const returnsByInvoice = new Map<number, InvoiceReturn[]>();
    for (const r of returnRows) {
      const mapped: InvoiceReturn = {
        ...r,
        items: parseReturnItemsJson(r.itemsJson),
      };
      const existingList = returnsByInvoice.get(r.invoiceId) || [];
      existingList.push(mapped);
      returnsByInvoice.set(r.invoiceId, existingList);
    }

    return rows.map((inv) => ({
      ...inv,
      items: parseItemsJson(inv.itemsJson),
      returns: returnsByInvoice.get(inv.id) || [],
    }));
  } catch (error) {
    console.error('Failed to list invoices:', error);
    throw new Error('تعذر تحميل سجل الفواتير.', { cause: error });
  }
}

export async function createInvoiceReturn(
  invoiceId: number,
  payload: {
    items: Array<{ itemIndex: number; qty: number }>;
    refundMethod: string;
    reason?: string;
    restockInventory?: boolean;
    refundAmount?: number;
    processedBy?: string;
  }
) {
  try {
    return await db.transaction(async (tx) => {
      const invRows = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceId))
        .limit(1);
      const inv = invRows[0];
      if (!inv) {
        throw new Error('الفاتورة المطلوبة غير موجودة.');
      }

      const invoiceItems = parseItemsJson(inv.itemsJson);
      if (invoiceItems.length === 0) {
        throw new Error('لا توجد أصناف قابلة للإرجاع في هذه الفاتورة.');
      }

      const existingReturns = await tx
        .select()
        .from(invoiceReturns)
        .where(eq(invoiceReturns.invoiceId, invoiceId));

      const returnedQtyByIndex = new Map<number, number>();
      for (const ret of existingReturns) {
        const parsedRetItems = parseReturnItemsJson(ret.itemsJson);
        for (const ri of parsedRetItems) {
          if (typeof ri.itemIndex === 'number' && ri.itemIndex >= 0) {
            returnedQtyByIndex.set(
              ri.itemIndex,
              (returnedQtyByIndex.get(ri.itemIndex) || 0) + (ri.returnedQty || 0)
            );
          }
        }
      }

      if (!Array.isArray(payload.items) || payload.items.length === 0) {
        throw new Error('يرجى تحديد منتج واحد على الأقل لإجراء الإرجاع.');
      }

      // Merge duplicate itemIndex entries if sent
      const requestedMap = new Map<number, number>();
      for (const reqItem of payload.items) {
        if (!Number.isInteger(reqItem.itemIndex) || reqItem.itemIndex < 0 || reqItem.itemIndex >= invoiceItems.length) {
          throw new Error('أحد المنتجات المحددة غير موجود ضمن بنود الفاتورة.');
        }
        if (!Number.isInteger(reqItem.qty) || reqItem.qty <= 0) {
          throw new Error('كمية الإرجاع يجب أن تكون عدداً صحيحاً أكبر من صفر.');
        }
        requestedMap.set(
          reqItem.itemIndex,
          (requestedMap.get(reqItem.itemIndex) || 0) + reqItem.qty
        );
      }

      const alreadyReturnedTotal = Number((inv.returnedAmount || 0).toFixed(2));
      const remainingRefundable = Number(Math.max(0, inv.total - alreadyReturnedTotal).toFixed(2));
      if (remainingRefundable <= 0) {
        throw new Error('تم إرجاع كامل قيمة هذه الفاتورة مسبقاً.');
      }

      const itemsGross = invoiceItems.reduce((sum, it) => sum + it.price * it.qty, 0);
      const goodsShareRatio =
        itemsGross > 0 ? Math.min(1, Math.max(0, inv.total / itemsGross)) : 1;

      const returnLines: ReturnLineItem[] = [];
      let suggestedRefund = 0;

      for (const [itemIndex, reqQty] of requestedMap.entries()) {
        const line = invoiceItems[itemIndex];
        const prevReturned = returnedQtyByIndex.get(itemIndex) || 0;
        const remainingQty = Math.max(0, line.qty - prevReturned);
        if (reqQty > remainingQty) {
          throw new Error(
            `الكمية المطلوب إرجاعها من "${line.name}" (${reqQty}) تتجاوز المتبقي القابل للإرجاع (${remainingQty}).`
          );
        }

        const effectiveUnitRefund = Number((line.price * goodsShareRatio).toFixed(2));
        const lineRefund = Number((effectiveUnitRefund * reqQty).toFixed(2));
        suggestedRefund = Number((suggestedRefund + lineRefund).toFixed(2));

        returnLines.push({
          itemIndex,
          id: line.id,
          variantId: line.variantId,
          code: line.code,
          name: line.name,
          size: line.size,
          color: line.color,
          unitPrice: line.price,
          returnedQty: reqQty,
          refundAmount: lineRefund,
          imageUrl: line.imageUrl,
        });
      }

      // Check if this return finishes every remaining unit on the invoice
      const allUnitsReturned = invoiceItems.every((line, idx) => {
        const prevRet = returnedQtyByIndex.get(idx) || 0;
        const reqRet = requestedMap.get(idx) || 0;
        return prevRet + reqRet >= line.qty;
      });

      if (allUnitsReturned && Math.abs(suggestedRefund - remainingRefundable) <= 0.5) {
        suggestedRefund = remainingRefundable;
      }

      let finalRefundAmount =
        payload.refundAmount !== undefined && Number.isFinite(payload.refundAmount)
          ? Number(payload.refundAmount.toFixed(2))
          : suggestedRefund;

      if (finalRefundAmount <= 0) {
        throw new Error('مبلغ الاسترداد المحاسبي يجب أن يكون أكبر من صفر.');
      }
      if (finalRefundAmount > remainingRefundable + 0.01) {
        throw new Error(
          `مبلغ الاسترداد (${finalRefundAmount.toFixed(2)}) يتجاوز الرصيد المتبقي في الفاتورة (${remainingRefundable.toFixed(2)}).`
        );
      }
      finalRefundAmount = Number(Math.min(remainingRefundable, finalRefundAmount).toFixed(2));

      // Rescale line refund amounts proportionally if admin adjusted finalRefundAmount
      if (suggestedRefund > 0 && Math.abs(finalRefundAmount - suggestedRefund) >= 0.01) {
        const adjRatio = finalRefundAmount / suggestedRefund;
        for (const rl of returnLines) {
          rl.refundAmount = Number((rl.refundAmount * adjRatio).toFixed(2));
        }
      }

      const fallbackMain = await getMainBranchRow(tx);
      const targetBranchId = inv.branchId || fallbackMain?.id || null;
      const targetBranchName = inv.branchName || fallbackMain?.name || '';
      const targetTerminalId = inv.posTerminalId || null;
      const targetTerminalName = inv.posTerminalName || '';

      const restockInventory = payload.restockInventory !== false;
      if (restockInventory) {
        for (const rl of returnLines) {
          const targetVariantId = rl.variantId || 0;
          const existingBranchRows = targetBranchId
            ? await tx
                .select()
                .from(branchInventory)
                .where(eq(branchInventory.productId, rl.id))
            : [];

          if (targetBranchId && existingBranchRows.length > 0) {
            await adjustBranchStock(tx, {
              branchId: targetBranchId,
              productId: rl.id,
              variantId: targetVariantId,
              delta: rl.returnedQty,
            });
          } else if (rl.variantId) {
            const vRows = await tx
              .select()
              .from(productVariants)
              .where(eq(productVariants.id, rl.variantId))
              .limit(1);
            if (vRows[0]) {
              await tx
                .update(productVariants)
                .set({
                  stock: vRows[0].stock + rl.returnedQty,
                  updatedAt: new Date(),
                })
                .where(eq(productVariants.id, rl.variantId));

              const allVariants = await tx
                .select()
                .from(productVariants)
                .where(eq(productVariants.productId, rl.id));
              const totalStock = allVariants.reduce((s, v) => s + v.stock, 0);
              await tx
                .update(products)
                .set({ stock: totalStock })
                .where(eq(products.id, rl.id));
              continue;
            }
          } else {
            const prodRows = await tx
              .select()
              .from(products)
              .where(eq(products.id, rl.id))
              .limit(1);
            if (prodRows[0]) {
              await tx
                .update(products)
                .set({ stock: prodRows[0].stock + rl.returnedQty })
                .where(eq(products.id, rl.id));
            }
          }
        }
      }

      const todayIso = new Date().toISOString().split('T')[0];
      const returnNumber = `RET-${Math.floor(100000 + Math.random() * 900000)}`;
      const accountingTrxNumber = `TRX-R${Math.floor(100000 + Math.random() * 900000)}`;
      const refundMethod = (payload.refundMethod || inv.paymentMethod || 'نقدي (كاش)').trim();
      const reasonText = (payload.reason || '').trim();
      const itemsSummary = returnLines
        .map((rl) => `${rl.name} (${rl.size}) ×${rl.returnedQty}`)
        .join('، ');
      const branchLabel = targetBranchName
        ? targetTerminalName
          ? ` [${targetBranchName} · ${targetTerminalName}]`
          : ` [${targetBranchName}]`
        : '';

      const createdTrxRows = await tx
        .insert(transactions)
        .values({
          trxNumber: accountingTrxNumber,
          type: 'صادر',
          category: 'مرتجعات المبيعات',
          description: `مرتجع (${returnNumber}) على فاتورة (${inv.invoiceNumber})${branchLabel} — العميل: ${inv.customerName} [${itemsSummary}] · الاسترداد: ${refundMethod}${reasonText ? ` · السبب: ${reasonText}` : ''}`,
          amount: finalRefundAmount,
          branchId: targetBranchId,
          branchName: targetBranchName,
          posTerminalId: targetTerminalId,
          posTerminalName: targetTerminalName,
          trxDate: todayIso,
        })
        .returning();

      const nextReturnedAmount = Number((alreadyReturnedTotal + finalRefundAmount).toFixed(2));
      const nextReturnStatus =
        allUnitsReturned || nextReturnedAmount >= inv.total - 0.01 ? 'full' : 'partial';

      const updatedInvRows = await tx
        .update(invoices)
        .set({
          returnedAmount: nextReturnedAmount,
          returnStatus: nextReturnStatus,
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      // Proportionally reverse earned loyalty points if applicable
      const cleanPhone = normalizePhone(inv.customerPhone || '');
      if (cleanPhone.length >= 6 && inv.total > 0) {
        const custRows = await tx
          .select()
          .from(loyaltyCustomers)
          .where(eq(loyaltyCustomers.phone, cleanPhone))
          .limit(1);
        const cust = custRows[0];
        if (cust) {
          const pointsToReverse =
            inv.loyaltyPointsEarned > 0
              ? Math.round((finalRefundAmount / inv.total) * inv.loyaltyPointsEarned)
              : 0;
          const nextSpent = Number(Math.max(0, cust.totalSpent - finalRefundAmount).toFixed(2));
          await tx
            .update(loyaltyCustomers)
            .set({
              points: Math.max(0, cust.points - pointsToReverse),
              totalSpent: nextSpent,
              tier: computeLoyaltyTier(nextSpent),
              updatedAt: new Date(),
            })
            .where(eq(loyaltyCustomers.id, cust.id));
        }
      }

      const createdReturnRows = await tx
        .insert(invoiceReturns)
        .values({
          returnNumber,
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName,
          customerPhone: inv.customerPhone || null,
          refundMethod,
          itemsJson: JSON.stringify(returnLines),
          refundAmount: finalRefundAmount,
          reason: reasonText,
          restockInventory,
          accountingTrxNumber,
          processedBy: (payload.processedBy || '').trim(),
          branchId: targetBranchId,
          branchName: targetBranchName,
          posTerminalId: targetTerminalId,
          posTerminalName: targetTerminalName,
          returnDate: todayIso,
        })
        .returning();

      const retRecord: InvoiceReturn = {
        ...createdReturnRows[0],
        items: returnLines,
      };

      return {
        invoiceReturn: retRecord,
        invoice: {
          ...updatedInvRows[0],
          items: invoiceItems,
        },
        transaction: createdTrxRows[0],
      };
    });
  } catch (error) {
    console.error('Failed to process invoice return:', error);
    if (
      error instanceof Error &&
      (error.message.startsWith('ال') ||
        error.message.startsWith('لا') ||
        error.message.startsWith('ير') ||
        error.message.startsWith('أحد') ||
        error.message.startsWith('كم') ||
        error.message.startsWith('تم') ||
        error.message.startsWith('مب'))
    ) {
      throw error;
    }
    throw new Error('تعذر تنفيذ عملية الإرجاع على الفاتورة.', { cause: error });
  }
}

export async function getInvoiceScopeById(id: number): Promise<{
  id: number;
  branchId: number | null;
  posTerminalId: number | null;
} | null> {
  const rows = await db
    .select({
      id: invoices.id,
      branchId: invoices.branchId,
      posTerminalId: invoices.posTerminalId,
    })
    .from(invoices)
    .where(eq(invoices.id, id))
    .limit(1);
  return rows[0] || null;
}

export async function deleteInvoiceById(id: number) {
  try {
    const deleted = await db.delete(invoices).where(eq(invoices.id, id)).returning();
    return deleted[0] || null;
  } catch (error) {
    console.error('Failed to delete invoice:', error);
    throw new Error('تعذر حذف الفاتورة.', { cause: error });
  }
}

export async function listOnlineOrders() {
  try {
    const rows = await db.select().from(onlineOrders).orderBy(desc(onlineOrders.id));
    return rows.map((ord) => ({
      ...ord,
      items: parseItemsJson(ord.itemsJson),
    }));
  } catch (error) {
    console.error('Failed to list online orders:', error);
    throw new Error('تعذر تحميل طلبات التوصيل.', { cause: error });
  }
}

export async function updateOnlineOrder(
  id: number,
  updates: {
    driverId?: number | null;
    driver?: string;
    deliveryZoneName?: string;
    deliveryFee?: number;
    status?: string;
    currentLocation?: string;
  }
) {
  try {
    const rows = await db.select().from(onlineOrders).where(eq(onlineOrders.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) return null;

    let nextDriverId = existing.driverId;
    let nextDriver = updates.driver ?? existing.driver;

    if (updates.driverId !== undefined) {
      nextDriverId = updates.driverId;
      if (updates.driverId === null) {
        nextDriver = 'غير معين';
      } else {
        const drvRows = await db
          .select()
          .from(deliveryDrivers)
          .where(eq(deliveryDrivers.id, updates.driverId))
          .limit(1);
        if (drvRows[0]) {
          nextDriver = `${drvRows[0].name} (${drvRows[0].vehicleType})`;
        }
      }
    }

    const nextZoneName = updates.deliveryZoneName ?? existing.deliveryZoneName;
    const nextDeliveryFee =
      updates.deliveryFee !== undefined
        ? Number(Math.max(0, updates.deliveryFee).toFixed(2))
        : existing.deliveryFee;

    const netMerchandise = Number(
      Math.max(
        0,
        existing.subtotal - (existing.couponDiscount || 0) - (existing.loyaltyDiscount || 0)
      ).toFixed(2)
    );
    const nextTotal = Number((netMerchandise + nextDeliveryFee).toFixed(2));
    const nextStatus = updates.status ?? existing.status;

    let nextLocation = existing.currentLocation || 'مستودع مودانا - قيد التجهيز';
    let shouldBumpTrackingTime = false;

    if (updates.currentLocation && updates.currentLocation.trim()) {
      nextLocation = updates.currentLocation.trim();
      shouldBumpTrackingTime = true;
    } else if (updates.status && updates.status !== existing.status) {
      shouldBumpTrackingTime = true;
      if (nextStatus === 'قيد الانتظار') {
        nextLocation = 'مستودع مودانا - جاري تجهيز وتغليف الطلب';
      } else if (nextStatus === 'جاري التوصيل') {
        nextLocation =
          nextDriver && nextDriver !== 'غير معين'
            ? `مع السائق ${nextDriver} - في الطريق إلى ${nextZoneName}`
            : `خرج للتوصيل - في الطريق إلى ${nextZoneName}`;
      } else if (nextStatus === 'تم التسليم') {
        nextLocation = `تم التسليم في عنوان العميل (${existing.address})`;
      } else if (nextStatus === 'ملغي') {
        nextLocation = 'تم إلغاء الطلب وإعادة القطع للمستودع';
      }
    } else if (updates.driverId !== undefined && nextStatus === 'جاري التوصيل') {
      shouldBumpTrackingTime = true;
      nextLocation =
        nextDriver && nextDriver !== 'غير معين'
          ? `مع السائق ${nextDriver} - في الطريق إلى ${nextZoneName}`
          : `خرج للتوصيل - في الطريق إلى ${nextZoneName}`;
    }

    const updated = await db
      .update(onlineOrders)
      .set({
        driverId: nextDriverId,
        driver: nextDriver,
        deliveryZoneName: nextZoneName,
        deliveryFee: nextDeliveryFee,
        total: nextTotal,
        status: nextStatus,
        currentLocation: nextLocation,
        trackingUpdatedAt: shouldBumpTrackingTime ? new Date() : existing.trackingUpdatedAt,
      })
      .where(eq(onlineOrders.id, id))
      .returning();

    const items = parseItemsJson(existing.itemsJson);

    // Update driver status when dispatched
    if (existing.status !== 'جاري التوصيل' && nextStatus === 'جاري التوصيل' && nextDriverId) {
      await db
        .update(deliveryDrivers)
        .set({ status: 'في مهمة' })
        .where(eq(deliveryDrivers.id, nextDriverId));
    }

    // Cancel order: restore stock + refund redeemed loyalty points
    const orderBranch =
      (existing.branchId
        ? (await db.select().from(branches).where(eq(branches.id, existing.branchId)).limit(1))[0]
        : null) || (await getMainBranchRow());

    if (existing.status !== 'ملغي' && nextStatus === 'ملغي') {
      for (const item of items) {
        const targetVariantId = item.variantId || 0;
        const existingBInv = orderBranch
          ? await db
              .select()
              .from(branchInventory)
              .where(eq(branchInventory.productId, item.id))
          : [];

        if (orderBranch && existingBInv.length > 0) {
          await adjustBranchStock(db, {
            branchId: orderBranch.id,
            productId: item.id,
            variantId: targetVariantId,
            delta: item.qty,
          });
        } else {
          const prodRows = await db.select().from(products).where(eq(products.id, item.id)).limit(1);
          if (prodRows[0]) {
            await db
              .update(products)
              .set({ stock: prodRows[0].stock + item.qty })
              .where(eq(products.id, item.id));
          }
        }
      }
      if (existing.loyaltyPointsUsed > 0) {
        const cust = await findLoyaltyCustomerByPhone(existing.phone);
        if (cust) {
          await db
            .update(loyaltyCustomers)
            .set({
              points: cust.points + existing.loyaltyPointsUsed,
              updatedAt: new Date(),
            })
            .where(eq(loyaltyCustomers.id, cust.id));
        }
      }
    }

    // Deliver order: issue invoice, accounting transaction, award loyalty points, increment driver deliveries
    if (existing.status !== 'تم التسليم' && nextStatus === 'تم التسليم') {
      const todayIso = new Date().toISOString().split('T')[0];
      const invoiceNumber = `INV-${Math.floor(100000 + Math.random() * 900000)}`;
      const totalDiscount = Number(
        ((existing.couponDiscount || 0) + (existing.loyaltyDiscount || 0)).toFixed(2)
      );

      await db.insert(invoices).values({
        invoiceNumber,
        customerName: `${existing.customerName} (طلب #${existing.orderNumber})`,
        customerPhone: existing.phone,
        paymentMethod: 'توصيل - الدفع عند الاستلام',
        source: 'online',
        subtotal: Number((existing.subtotal + nextDeliveryFee).toFixed(2)),
        discountType: 'fixed',
        discountValue: totalDiscount,
        discount: totalDiscount,
        couponCode: existing.couponCode,
        couponDiscount: existing.couponDiscount || 0,
        loyaltyPointsUsed: existing.loyaltyPointsUsed || 0,
        loyaltyDiscount: existing.loyaltyDiscount || 0,
        loyaltyPointsEarned: existing.loyaltyPointsEarned || 0,
        total: nextTotal,
        branchId: orderBranch?.id ?? null,
        branchName: existing.branchName || orderBranch?.name || '',
        itemsJson: existing.itemsJson,
        saleDate: todayIso,
      });

      await db.insert(transactions).values({
        trxNumber: `TRX-${Math.floor(100000 + Math.random() * 900000)}`,
        type: 'وارد',
        category: 'مبيعات التوصيل والموقع',
        description: `تحصيل طلب موقع (${existing.orderNumber}) - الزبون: ${existing.customerName} (شامل التوصيل ${nextDeliveryFee})`,
        amount: nextTotal,
        branchId: orderBranch?.id ?? null,
        branchName: existing.branchName || orderBranch?.name || '',
        trxDate: todayIso,
      });

      // Award loyalty points to customer
      const cust = await findLoyaltyCustomerByPhone(existing.phone);
      const earned = existing.loyaltyPointsEarned || 0;
      if (cust) {
        const nextSpent = Number((cust.totalSpent + nextTotal).toFixed(2));
        await db
          .update(loyaltyCustomers)
          .set({
            points: cust.points + earned,
            totalSpent: nextSpent,
            ordersCount: cust.ordersCount + 1,
            tier: computeLoyaltyTier(nextSpent),
            updatedAt: new Date(),
          })
          .where(eq(loyaltyCustomers.id, cust.id));
      } else if (existing.phone && existing.phone.length >= 6) {
        await db.insert(loyaltyCustomers).values({
          fullName: existing.customerName,
          phone: normalizePhone(existing.phone),
          points: earned,
          totalSpent: nextTotal,
          ordersCount: 1,
          tier: computeLoyaltyTier(nextTotal),
        });
      }

      // Increment driver deliveriesCount and mark available
      if (nextDriverId) {
        const drvRows = await db
          .select()
          .from(deliveryDrivers)
          .where(eq(deliveryDrivers.id, nextDriverId))
          .limit(1);
        if (drvRows[0]) {
          await db
            .update(deliveryDrivers)
            .set({
              deliveriesCount: drvRows[0].deliveriesCount + 1,
              status: 'متاح',
            })
            .where(eq(deliveryDrivers.id, nextDriverId));
        }
      }
    }

    return {
      ...updated[0],
      items,
    };
  } catch (error) {
    console.error('Failed to update online order:', error);
    throw new Error('تعذر تحديث حالة الطلب.', { cause: error });
  }
}

// =========================================================================
// Accounting & Settings & Staff & Analytics
// =========================================================================
export async function listTransactions() {
  try {
    return await db.select().from(transactions).orderBy(desc(transactions.id));
  } catch (error) {
    console.error('Failed to list transactions:', error);
    throw new Error('تعذر تحميل السجل المحاسبي.', { cause: error });
  }
}

export async function createTransaction(data: {
  type: 'وارد' | 'صادر';
  category: string;
  description: string;
  amount: number;
  branchId?: number | null;
  posTerminalId?: number | null;
}) {
  try {
    let resolvedBranchId: number | null = null;
    let resolvedBranchName = '';
    let resolvedTerminalId: number | null = null;
    let resolvedTerminalName = '';

    if (data.branchId && data.branchId > 0) {
      const brRows = await db.select().from(branches).where(eq(branches.id, data.branchId)).limit(1);
      if (brRows[0]) {
        resolvedBranchId = brRows[0].id;
        resolvedBranchName = brRows[0].name;
      }
    }
    if (data.posTerminalId && data.posTerminalId > 0) {
      const tRows = await db
        .select()
        .from(posTerminals)
        .where(eq(posTerminals.id, data.posTerminalId))
        .limit(1);
      if (tRows[0]) {
        resolvedTerminalId = tRows[0].id;
        resolvedTerminalName = tRows[0].name;
      }
    }

    const todayIso = new Date().toISOString().split('T')[0];
    const inserted = await db
      .insert(transactions)
      .values({
        trxNumber: `TRX-${Math.floor(100000 + Math.random() * 900000)}`,
        type: data.type,
        category: data.category,
        description: data.description,
        amount: data.amount,
        branchId: resolvedBranchId,
        branchName: resolvedBranchName,
        posTerminalId: resolvedTerminalId,
        posTerminalName: resolvedTerminalName,
        trxDate: todayIso,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Failed to create transaction:', error);
    throw new Error('تعذر تسجيل الحركة المالية.', { cause: error });
  }
}

function parseStoreCategoriesJson(raw: string | null | undefined): StoreCategoryConfig[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_STORE_CATEGORIES.map((c) => ({ ...c, subTypes: [...c.subTypes] }));
}

function parseNavbarItemsJson(raw: string | null | undefined): StoreNavbarItem[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_STORE_NAVBAR_ITEMS.map((item) => ({ ...item }));
}

function formatStoreSettingsRow(row: typeof storeSettings.$inferSelect): StoreSettings {
  const {
    envAdminName: _n,
    envAdminAvatarUrl: _a,
    storeCategoriesJson,
    navbarItemsJson,
    ...publicSettings
  } = row;
  return {
    ...publicSettings,
    quickRestockAmount: Math.max(1, Number(row.quickRestockAmount) || 10),
    storeCategories: parseStoreCategoriesJson(storeCategoriesJson),
    navbarItems: parseNavbarItemsJson(navbarItemsJson),
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  try {
    const rows = await db.select().from(storeSettings).limit(1);
    const row =
      rows[0] ||
      (
        await db
          .insert(storeSettings)
          .values({
            storeName: 'مودانا',
            currency: '$',
            lowStockThreshold: 4,
            quickRestockAmount: 10,
            receiptFooter: 'الاستبدال والاسترجاع خلال 7 أيام من تاريخ الشراء مع إحضار الفاتورة.',
            freeDeliveryThreshold: 150,
            loyaltyPointsPerCurrency: 1,
            loyaltyPointValue: 0.1,
            loyaltyMinRedeem: 20,
            storeCategoriesJson: JSON.stringify(DEFAULT_STORE_CATEGORIES),
            navbarItemsJson: JSON.stringify(DEFAULT_STORE_NAVBAR_ITEMS),
          })
          .returning()
      )[0];
    return formatStoreSettingsRow(row);
  } catch (error) {
    console.error('Failed to load settings:', error);
    throw new Error('تعذر تحميل إعدادات المتجر.', { cause: error });
  }
}

export async function getEnvAdminDisplay(): Promise<{ fullName: string; avatarUrl: string }> {
  try {
    const rows = await db
      .select({
        envAdminName: storeSettings.envAdminName,
        envAdminAvatarUrl: storeSettings.envAdminAvatarUrl,
      })
      .from(storeSettings)
      .limit(1);
    return {
      fullName: rows[0]?.envAdminName || 'المدير العام',
      avatarUrl: rows[0]?.envAdminAvatarUrl || '',
    };
  } catch {
    return { fullName: 'المدير العام', avatarUrl: '' };
  }
}

export async function updateEnvAdminDisplay(updates: {
  fullName?: string;
  avatarUrl?: string;
}): Promise<{ fullName: string; avatarUrl: string }> {
  const existing = await getStoreSettings();
  const current = await getEnvAdminDisplay();
  const nextName = updates.fullName?.trim() || current.fullName || 'المدير العام';
  const nextAvatar = updates.avatarUrl !== undefined ? updates.avatarUrl.trim() : current.avatarUrl;
  await db
    .update(storeSettings)
    .set({
      envAdminName: nextName,
      envAdminAvatarUrl: nextAvatar,
      updatedAt: new Date(),
    })
    .where(eq(storeSettings.id, existing.id));
  return { fullName: nextName, avatarUrl: nextAvatar };
}

export async function updateStoreSettings(data: {
  storeName: string;
  currency: string;
  lowStockThreshold: number;
  quickRestockAmount?: number;
  receiptFooter: string;
  freeDeliveryThreshold?: number;
  loyaltyPointsPerCurrency?: number;
  loyaltyPointValue?: number;
  loyaltyMinRedeem?: number;
}): Promise<StoreSettings> {
  try {
    const existing = await getStoreSettings();
    const updated = await db
      .update(storeSettings)
      .set({
        storeName: data.storeName,
        currency: data.currency,
        lowStockThreshold: data.lowStockThreshold,
        quickRestockAmount: data.quickRestockAmount ?? existing.quickRestockAmount ?? 10,
        receiptFooter: data.receiptFooter,
        freeDeliveryThreshold: data.freeDeliveryThreshold ?? existing.freeDeliveryThreshold,
        loyaltyPointsPerCurrency:
          data.loyaltyPointsPerCurrency ?? existing.loyaltyPointsPerCurrency,
        loyaltyPointValue: data.loyaltyPointValue ?? existing.loyaltyPointValue,
        loyaltyMinRedeem: data.loyaltyMinRedeem ?? existing.loyaltyMinRedeem,
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, existing.id))
      .returning();
    return formatStoreSettingsRow(updated[0]);
  } catch (error) {
    console.error('Failed to update settings:', error);
    throw new Error('تعذر حفظ الإعدادات.', { cause: error });
  }
}

export async function updateStoreNavigation(data: {
  storeCategories: StoreCategoryConfig[];
  navbarItems: StoreNavbarItem[];
}): Promise<StoreSettings> {
  try {
    const existing = await getStoreSettings();
    const cleanCategories = data.storeCategories.map((c, idx) => ({
      ...c,
      id: c.id.trim() || `cat-${idx + 1}`,
      name: c.name.trim(),
      slug: c.slug.trim(),
      parentGroup: c.parentGroup.trim() || 'ملابس',
      subTypes: Array.from(new Set(c.subTypes.map((s) => s.trim()).filter(Boolean))),
      active: Boolean(c.active),
      sortOrder: idx,
    }));
    const cleanNavbar = data.navbarItems.map((n, idx) => ({
      ...n,
      id: n.id.trim() || `nav-${idx + 1}`,
      label: n.label.trim(),
      slug: n.slug.trim(),
      path: n.slug.trim() === 'home' ? '/' : `/section/${n.slug.trim()}`,
      mainSection: n.mainSection.trim() || 'الكل',
      subCategory: n.subCategory.trim() || 'الكل',
      visible: Boolean(n.visible),
      sortOrder: idx,
    }));
    const updated = await db
      .update(storeSettings)
      .set({
        storeCategoriesJson: JSON.stringify(cleanCategories),
        navbarItemsJson: JSON.stringify(cleanNavbar),
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, existing.id))
      .returning();
    return formatStoreSettingsRow(updated[0]);
  } catch (error) {
    console.error('Failed to update store navigation:', error);
    throw new Error('تعذر حفظ أقسام المنتجات وروابط الناف بار.', { cause: error });
  }
}

export async function updateHeroContent(data: {
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryText: string;
  heroPrimaryTarget: string;
  heroSecondaryText: string;
  heroSecondaryTarget: string;
  heroTertiaryText: string;
  heroTertiaryTarget: string;
}): Promise<StoreSettings> {
  try {
    const existing = await getStoreSettings();
    const updated = await db
      .update(storeSettings)
      .set({
        heroKicker: data.heroKicker,
        heroTitle: data.heroTitle,
        heroSubtitle: data.heroSubtitle,
        heroPrimaryText: data.heroPrimaryText,
        heroPrimaryTarget: data.heroPrimaryTarget,
        heroSecondaryText: data.heroSecondaryText,
        heroSecondaryTarget: data.heroSecondaryTarget,
        heroTertiaryText: data.heroTertiaryText,
        heroTertiaryTarget: data.heroTertiaryTarget,
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, existing.id))
      .returning();
    return formatStoreSettingsRow(updated[0]);
  } catch (error) {
    console.error('Failed to update hero content:', error);
    throw new Error('تعذر حفظ محتوى منطقة الترحيب الرئيسية.', { cause: error });
  }
}

export async function listStaffUsers() {
  try {
    return await db.select().from(users).orderBy(desc(users.id));
  } catch (error) {
    console.error('Failed to list users:', error);
    throw new Error('تعذر تحميل قائمة المستخدمين.', { cause: error });
  }
}

export async function updateStaffUserRole(id: number, role: string, fullName: string) {
  try {
    const updated = await db
      .update(users)
      .set({ role, fullName })
      .where(eq(users.id, id))
      .returning();
    return updated[0] || null;
  } catch (error) {
    console.error('Failed to update staff user:', error);
    throw new Error('تعذر تحديث بيانات المستخدم.', { cause: error });
  }
}

export async function getSalesAnalytics(
  branchFilter?: number | number[] | null,
  terminalFilter?: number | number[] | null
): Promise<SalesAnalytics> {
  try {
    const [allProducts, rawInvoices, rawTrx, rawOrders, settings, allBranches, allTerminals] =
      await Promise.all([
        db.select().from(products),
        db.select().from(invoices),
        db.select().from(transactions),
        db.select().from(onlineOrders),
        getStoreSettings(),
        db.select().from(branches),
        db.select().from(posTerminals),
      ]);

    const filterBranchIds = Array.isArray(branchFilter)
      ? normalizeStaffIdList(branchFilter)
      : branchFilter && branchFilter > 0
        ? [branchFilter]
        : [];
    const filterTerminalIds = Array.isArray(terminalFilter)
      ? normalizeStaffIdList(terminalFilter)
      : terminalFilter && terminalFilter > 0
        ? [terminalFilter]
        : [];

    const allInvoices = rawInvoices.filter((inv) => {
      if (filterBranchIds.length > 0 && (!inv.branchId || !filterBranchIds.includes(inv.branchId))) {
        return false;
      }
      if (
        filterTerminalIds.length > 0 &&
        (!inv.posTerminalId || !filterTerminalIds.includes(inv.posTerminalId))
      ) {
        return false;
      }
      return true;
    });
    const allTrx = rawTrx.filter((t) => {
      if (filterBranchIds.length > 0 && (!t.branchId || !filterBranchIds.includes(t.branchId))) {
        return false;
      }
      if (
        filterTerminalIds.length > 0 &&
        (!t.posTerminalId || !filterTerminalIds.includes(t.posTerminalId))
      ) {
        return false;
      }
      return true;
    });
    const allOrders =
      filterBranchIds.length > 0
        ? rawOrders.filter((o) => o.branchId && filterBranchIds.includes(o.branchId))
        : rawOrders;

    const parsedInvoices = allInvoices.map((inv) => ({
      ...inv,
      items: parseItemsJson(inv.itemsJson),
    }));

    const totalRevenue = Number(
      parsedInvoices
        .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
        .toFixed(2)
    );
    const totalOrders = parsedInvoices.length;
    const totalItemsSold = parsedInvoices.reduce(
      (sum, inv) => sum + inv.items.reduce((s, i) => s + i.qty, 0),
      0
    );
    const totalIncome = Number(
      allTrx
        .filter((t) => t.type === 'وارد')
        .reduce((s, t) => s + t.amount, 0)
        .toFixed(2)
    );
    const totalExpense = Number(
      allTrx
        .filter((t) => t.type === 'صادر')
        .reduce((s, t) => s + t.amount, 0)
        .toFixed(2)
    );
    const netBalance = Number((totalIncome - totalExpense).toFixed(2));
    const lowStockCount = allProducts.filter(
      (p) => p.stock <= (settings.lowStockThreshold || 4)
    ).length;
    const pendingOrdersCount = allOrders.filter(
      (o) => o.status === 'قيد الانتظار'
    ).length;

    const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const now = new Date();
    const weekly = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      const dayInvoices = parsedInvoices.filter((inv) => inv.saleDate === iso);
      const sales = Number(
        dayInvoices
          .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
          .toFixed(2)
      );
      const items = dayInvoices.reduce(
        (sum, inv) => sum + inv.items.reduce((s, it) => s + it.qty, 0),
        0
      );
      weekly.push({
        label: dayNames[d.getDay()],
        date: iso,
        sales,
        orders: dayInvoices.length,
        items,
      });
    }

    const monthNames = [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ];
    const monthly = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const mInvoices = parsedInvoices.filter((inv) => inv.saleDate.startsWith(monthKey));
      const mExpenses = allTrx
        .filter((t) => t.type === 'صادر' && t.trxDate.startsWith(monthKey))
        .reduce((s, t) => s + t.amount, 0);
      const sales = Number(
        mInvoices
          .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
          .toFixed(2)
      );
      const expenses = Number(mExpenses.toFixed(2));
      monthly.push({
        label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
        monthKey,
        sales,
        expenses,
        profit: Number((sales - expenses).toFixed(2)),
        orders: mInvoices.length,
      });
    }

    const categoryMap = new Map<string, { revenue: number; units: number }>();
    const productSalesMap = new Map<
      number,
      { id: number; code: string; name: string; imageUrl: string; units: number; revenue: number }
    >();

    for (const inv of parsedInvoices) {
      for (const item of inv.items) {
        const cat = item.category || 'أخرى';
        const curCat = categoryMap.get(cat) || { revenue: 0, units: 0 };
        curCat.revenue = Number((curCat.revenue + item.price * item.qty).toFixed(2));
        curCat.units += item.qty;
        categoryMap.set(cat, curCat);

        const curProd = productSalesMap.get(item.id) || {
          id: item.id,
          code: item.code,
          name: item.name,
          imageUrl: item.imageUrl,
          units: 0,
          revenue: 0,
        };
        curProd.units += item.qty;
        curProd.revenue = Number((curProd.revenue + item.price * item.qty).toFixed(2));
        productSalesMap.set(item.id, curProd);
      }
    }

    const byCategory = Array.from(categoryMap.entries())
      .map(([category, val]) => ({ category, ...val }))
      .sort((a, b) => b.revenue - a.revenue);

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const visibleBranches =
      filterBranchIds.length > 0
        ? allBranches.filter((b) => filterBranchIds.includes(b.id))
        : allBranches;
    const visibleTerminals = allTerminals.filter((t) => {
      if (filterBranchIds.length > 0 && !filterBranchIds.includes(t.branchId)) return false;
      if (filterTerminalIds.length > 0 && !filterTerminalIds.includes(t.id)) return false;
      return true;
    });

    const byBranch = visibleBranches
      .map((b) => {
        const bInvs = parsedInvoices.filter((inv) => inv.branchId === b.id);
        return {
          branchId: b.id,
          branchName: b.name,
          branchCode: b.code,
          revenue: Number(
            bInvs
              .reduce((s, inv) => s + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
              .toFixed(2)
          ),
          orders: bInvs.length,
          items: bInvs.reduce((s, inv) => s + inv.items.reduce((x, i) => x + i.qty, 0), 0),
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const branchNameMap = new Map(allBranches.map((b) => [b.id, b.name]));
    const byTerminal = visibleTerminals
      .map((t) => {
        const tInvs = parsedInvoices.filter((inv) => inv.posTerminalId === t.id);
        return {
          posTerminalId: t.id,
          posTerminalName: t.name,
          branchId: t.branchId,
          branchName: branchNameMap.get(t.branchId) || '',
          revenue: Number(
            tInvs
              .reduce((s, inv) => s + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
              .toFixed(2)
          ),
          orders: tInvs.length,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const productInterest = await getProductInterestReport();

    return {
      summary: {
        totalRevenue,
        totalOrders,
        totalItemsSold,
        totalIncome,
        totalExpense,
        netBalance,
        lowStockCount,
        pendingOrdersCount,
      },
      weekly,
      monthly,
      byCategory,
      topProducts,
      byBranch,
      byTerminal,
      productInterest,
    };
  } catch (error) {
    console.error('Failed to compute sales analytics:', error);
    throw new Error('تعذر حساب تحليلات المبيعات.', { cause: error });
  }
}

export async function getDailySalesReport(
  targetDate?: string,
  branchFilter?: number | number[] | null,
  terminalFilter?: number | number[] | null
): Promise<DailySalesReport> {
  try {
    const cleanDate =
      targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())
        ? targetDate.trim()
        : new Date().toISOString().split('T')[0];

    const [rows, dayReturnRows, allBranches, allTerminals] = await Promise.all([
      db
        .select()
        .from(invoices)
        .where(eq(invoices.saleDate, cleanDate))
        .orderBy(desc(invoices.id)),
      db
        .select()
        .from(invoiceReturns)
        .where(eq(invoiceReturns.returnDate, cleanDate)),
      db.select().from(branches),
      db.select().from(posTerminals),
    ]);

    const filterBranchIds = Array.isArray(branchFilter)
      ? normalizeStaffIdList(branchFilter)
      : branchFilter && branchFilter > 0
        ? [branchFilter]
        : [];
    const filterTerminalIds = Array.isArray(terminalFilter)
      ? normalizeStaffIdList(terminalFilter)
      : terminalFilter && terminalFilter > 0
        ? [terminalFilter]
        : [];

    const filteredInvRows = rows.filter((inv) => {
      if (filterBranchIds.length > 0 && (!inv.branchId || !filterBranchIds.includes(inv.branchId))) {
        return false;
      }
      if (
        filterTerminalIds.length > 0 &&
        (!inv.posTerminalId || !filterTerminalIds.includes(inv.posTerminalId))
      ) {
        return false;
      }
      return true;
    });

    const filteredReturnRows = dayReturnRows.filter((ret) => {
      if (filterBranchIds.length > 0 && (!ret.branchId || !filterBranchIds.includes(ret.branchId))) {
        return false;
      }
      if (
        filterTerminalIds.length > 0 &&
        (!ret.posTerminalId || !filterTerminalIds.includes(ret.posTerminalId))
      ) {
        return false;
      }
      return true;
    });

    const allInvoices: Invoice[] = filteredInvRows.map((inv) => ({
      ...inv,
      items: parseItemsJson(inv.itemsJson),
    }));

    const posInvoices = allInvoices.filter((inv) => inv.source !== 'online');
    const onlineInvoices = allInvoices.filter((inv) => inv.source === 'online');

    const totalRevenue = Number(
      allInvoices
        .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
        .toFixed(2)
    );
    const posRevenue = Number(
      posInvoices
        .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
        .toFixed(2)
    );
    const onlineRevenue = Number(
      onlineInvoices
        .reduce((sum, inv) => sum + Math.max(0, inv.total - (inv.returnedAmount || 0)), 0)
        .toFixed(2)
    );
    const totalReturnsAmount = Number(
      filteredReturnRows.reduce((sum, r) => sum + (r.refundAmount || 0), 0).toFixed(2)
    );
    const returnsCount = filteredReturnRows.length;
    const totalDiscounts = Number(
      allInvoices.reduce((sum, inv) => sum + (inv.discount || 0), 0).toFixed(2)
    );
    const totalItemsSold = allInvoices.reduce(
      (sum, inv) => sum + inv.items.reduce((s, item) => s + item.qty, 0),
      0
    );
    const posItemsSold = posInvoices.reduce(
      (sum, inv) => sum + inv.items.reduce((s, item) => s + item.qty, 0),
      0
    );
    const averagePosInvoiceValue =
      posInvoices.length > 0 ? Number((posRevenue / posInvoices.length).toFixed(2)) : 0;

    const paymentMap = new Map<string, { count: number; revenue: number }>();
    const branchAgg = new Map<number, { branchId: number; branchName: string; invoicesCount: number; revenue: number }>();
    const terminalAgg = new Map<number, { posTerminalId: number; posTerminalName: string; branchName: string; invoicesCount: number; revenue: number }>();
    const productMap = new Map<
      number,
      { id: number; code: string; name: string; units: number; revenue: number }
    >();

    for (const inv of allInvoices) {
      const netInvTotal = Math.max(0, inv.total - (inv.returnedAmount || 0));
      const methodKey = inv.paymentMethod || 'غير محدد';
      const curMethod = paymentMap.get(methodKey) || { count: 0, revenue: 0 };
      curMethod.count += 1;
      curMethod.revenue = Number((curMethod.revenue + netInvTotal).toFixed(2));
      paymentMap.set(methodKey, curMethod);

      if (inv.branchId) {
        const prevB = branchAgg.get(inv.branchId) || {
          branchId: inv.branchId,
          branchName: inv.branchName || `فرع #${inv.branchId}`,
          invoicesCount: 0,
          revenue: 0,
        };
        prevB.invoicesCount += 1;
        prevB.revenue = Number((prevB.revenue + netInvTotal).toFixed(2));
        branchAgg.set(inv.branchId, prevB);
      }

      if (inv.posTerminalId) {
        const prevT = terminalAgg.get(inv.posTerminalId) || {
          posTerminalId: inv.posTerminalId,
          posTerminalName: inv.posTerminalName || `نقطة بيع #${inv.posTerminalId}`,
          branchName: inv.branchName || '',
          invoicesCount: 0,
          revenue: 0,
        };
        prevT.invoicesCount += 1;
        prevT.revenue = Number((prevT.revenue + netInvTotal).toFixed(2));
        terminalAgg.set(inv.posTerminalId, prevT);
      }

      for (const item of inv.items) {
        const curProd = productMap.get(item.id) || {
          id: item.id,
          code: item.code,
          name: item.name,
          units: 0,
          revenue: 0,
        };
        curProd.units += item.qty;
        curProd.revenue = Number((curProd.revenue + item.price * item.qty).toFixed(2));
        productMap.set(item.id, curProd);
      }
    }

    const paymentBreakdown = Array.from(paymentMap.entries())
      .map(([method, val]) => ({ method, ...val }))
      .sort((a, b) => b.revenue - a.revenue);

    const branchBreakdown = Array.from(branchAgg.values()).sort((a, b) => b.revenue - a.revenue);
    const terminalBreakdown = Array.from(terminalAgg.values()).sort((a, b) => b.revenue - a.revenue);

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    const matchedBranches =
      filterBranchIds.length > 0
        ? allBranches.filter((b) => filterBranchIds.includes(b.id))
        : [];
    const matchedTerminals =
      filterTerminalIds.length > 0
        ? allTerminals.filter((t) => filterTerminalIds.includes(t.id))
        : [];

    const resolvedBranchId = filterBranchIds.length === 1 ? filterBranchIds[0] : null;
    const resolvedBranchName =
      matchedBranches.length > 0
        ? matchedBranches.map((b) => b.name).join('، ')
        : filterBranchIds.length === 1
          ? `فرع #${filterBranchIds[0]}`
          : 'جميع الفروع';

    const resolvedTerminalId = filterTerminalIds.length === 1 ? filterTerminalIds[0] : null;
    const resolvedTerminalName =
      matchedTerminals.length > 0
        ? matchedTerminals.map((t) => t.name).join('، ')
        : filterTerminalIds.length === 1
          ? `نقطة بيع #${filterTerminalIds[0]}`
          : 'جميع نقاط البيع';

    return {
      date: cleanDate,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      posTerminalId: resolvedTerminalId,
      posTerminalName: resolvedTerminalName,
      totalRevenue,
      totalInvoicesCount: allInvoices.length,
      posRevenue,
      posInvoicesCount: posInvoices.length,
      onlineRevenue,
      onlineInvoicesCount: onlineInvoices.length,
      totalItemsSold,
      posItemsSold,
      totalDiscounts,
      totalReturnsAmount,
      returnsCount,
      averagePosInvoiceValue,
      paymentBreakdown,
      branchBreakdown,
      terminalBreakdown,
      topProducts,
      posInvoices,
      allInvoices,
      generatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Failed to generate daily sales report:', error);
    throw new Error('تعذر توليد التقرير اليومي للمبيعات.', { cause: error });
  }
}

// =========================================================================
// Staff Accounts & Granular RBAC Permissions
// =========================================================================
export async function countStaffAccounts(): Promise<number> {
  const rows = await db.select({ id: staffAccounts.id }).from(staffAccounts);
  return rows.length;
}

export async function findStaffRowByUsername(username: string) {
  const normalized = username.trim().toLowerCase();
  const rows = await db
    .select()
    .from(staffAccounts)
    .where(eq(staffAccounts.username, normalized))
    .limit(1);
  return rows[0] || null;
}

async function validateAndNormalizeStaffScope(params: {
  isOwner: boolean;
  allowedBranchIds?: number[];
  allowedTerminalIds?: number[];
  legacyBranchId?: number | null;
}): Promise<{
  branchId: number | null;
  allowedBranchIds: number[];
  allowedTerminalIds: number[];
  branchName?: string;
  allowedBranchNames: string[];
  allowedTerminalNames: string[];
}> {
  if (params.isOwner) {
    return {
      branchId: null,
      allowedBranchIds: [],
      allowedTerminalIds: [],
      branchName: undefined,
      allowedBranchNames: [],
      allowedTerminalNames: [],
    };
  }

  let branchIds =
    params.allowedBranchIds !== undefined
      ? normalizeStaffIdList(params.allowedBranchIds)
      : params.legacyBranchId && params.legacyBranchId > 0
        ? [params.legacyBranchId]
        : [];
  const terminalIds = normalizeStaffIdList(params.allowedTerminalIds || []);

  const [allBranches, allTerminals] = await Promise.all([
    db.select().from(branches),
    db.select().from(posTerminals),
  ]);
  const branchMap = new Map(allBranches.map((b) => [b.id, b]));
  const terminalMap = new Map(allTerminals.map((t) => [t.id, t]));

  for (const bId of branchIds) {
    if (!branchMap.has(bId)) {
      throw new Error('أحد الفروع المحددة للموظف غير موجود.');
    }
  }

  for (const tId of terminalIds) {
    const term = terminalMap.get(tId);
    if (!term) {
      throw new Error('إحدى نقاط البيع المحددة غير موجودة.');
    }
    if (branchIds.length > 0 && !branchIds.includes(term.branchId)) {
      throw new Error(
        `نقطة البيع "${term.name}" لا تتبع للفروع المصرح بها لهذا الموظف.`
      );
    }
  }

  // If specific POS terminals were chosen without explicit branches, scope branches to those terminals' parent branches
  if (branchIds.length === 0 && terminalIds.length > 0) {
    const inferred = new Set<number>();
    for (const tId of terminalIds) {
      const term = terminalMap.get(tId);
      if (term) inferred.add(term.branchId);
    }
    branchIds = Array.from(inferred);
  }

  const allowedBranchNames = branchIds
    .map((id) => branchMap.get(id)?.name || '')
    .filter(Boolean);
  const allowedTerminalNames = terminalIds
    .map((id) => {
      const term = terminalMap.get(id);
      if (!term) return '';
      const bName = branchMap.get(term.branchId)?.name;
      return bName ? `${term.name} (${bName})` : term.name;
    })
    .filter(Boolean);

  return {
    branchId: branchIds.length === 1 ? branchIds[0] : null,
    allowedBranchIds: branchIds,
    allowedTerminalIds: terminalIds,
    branchName:
      allowedBranchNames.length > 0 ? allowedBranchNames.join('، ') : undefined,
    allowedBranchNames,
    allowedTerminalNames,
  };
}

export async function listStaffAccounts(): Promise<StaffAccount[]> {
  try {
    const [rows, allBranches, allTerminals] = await Promise.all([
      db.select().from(staffAccounts).orderBy(asc(staffAccounts.id)),
      db.select().from(branches),
      db.select().from(posTerminals),
    ]);
    const branchMap = new Map(allBranches.map((b) => [b.id, b.name]));
    const terminalMap = new Map(allTerminals.map((t) => [t.id, t]));
    return rows.map((row) => {
      const safe = toSafeStaffAccount(row);
      const allowedBranchNames = safe.allowedBranchIds
        .map((id) => branchMap.get(id) || '')
        .filter(Boolean);
      const allowedTerminalNames = safe.allowedTerminalIds
        .map((id) => {
          const term = terminalMap.get(id);
          if (!term) return '';
          const bName = branchMap.get(term.branchId);
          return bName ? `${term.name} (${bName})` : term.name;
        })
        .filter(Boolean);
      return {
        ...safe,
        branchName:
          allowedBranchNames.length > 0 ? allowedBranchNames.join('، ') : undefined,
        allowedBranchNames,
        allowedTerminalNames,
      };
    });
  } catch (error) {
    console.error('Failed to list staff accounts:', error);
    throw new Error('تعذر تحميل حسابات الموظفين.', { cause: error });
  }
}

export async function createStaffAccount(data: {
  username: string;
  password: string;
  fullName: string;
  role: string;
  avatarUrl?: string;
  branchId?: number | null;
  allowedBranchIds?: number[];
  allowedTerminalIds?: number[];
  permissions: StaffPermissions;
  isOwner?: boolean;
}): Promise<StaffAccount> {
  try {
    const normalizedUsername = data.username.trim().toLowerCase();
    const effectivePerms = data.isOwner ? { ...ALL_PERMISSIONS } : data.permissions;
    const scope = await validateAndNormalizeStaffScope({
      isOwner: Boolean(data.isOwner),
      allowedBranchIds: data.allowedBranchIds,
      allowedTerminalIds: data.allowedTerminalIds,
      legacyBranchId: data.branchId,
    });

    const inserted = await db
      .insert(staffAccounts)
      .values({
        username: normalizedUsername,
        passwordHash: hashPassword(data.password),
        fullName: data.fullName.trim(),
        role: data.role.trim() || 'كاشير ومبيعات',
        avatarUrl: data.avatarUrl?.trim() || '',
        branchId: scope.branchId,
        allowedBranchIdsJson: JSON.stringify(scope.allowedBranchIds),
        allowedTerminalIdsJson: JSON.stringify(scope.allowedTerminalIds),
        permissionsJson: JSON.stringify(effectivePerms),
        active: true,
        isOwner: Boolean(data.isOwner),
      })
      .returning();
    return {
      ...toSafeStaffAccount(inserted[0]),
      branchName: scope.branchName,
      allowedBranchNames: scope.allowedBranchNames,
      allowedTerminalNames: scope.allowedTerminalNames,
    };
  } catch (error) {
    console.error('Failed to create staff account:', error);
    if (
      error instanceof Error &&
      (error.message.startsWith('ال') ||
        error.message.startsWith('أح') ||
        error.message.startsWith('إح') ||
        error.message.startsWith('نق'))
    ) {
      throw error;
    }
    throw new Error('تعذر إنشاء حساب الموظف. قد يكون اسم المستخدم مستخدماً مسبقاً.', {
      cause: error,
    });
  }
}

export async function updateStaffAccount(
  id: number,
  updates: {
    fullName?: string;
    role?: string;
    avatarUrl?: string;
    branchId?: number | null;
    allowedBranchIds?: number[];
    allowedTerminalIds?: number[];
    permissions?: StaffPermissions;
    active?: boolean;
    password?: string;
  }
): Promise<StaffAccount | null> {
  try {
    const rows = await db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;

    const existingSafe = toSafeStaffAccount(existing);
    const nextPermissionsJson = existing.isOwner
      ? JSON.stringify(ALL_PERMISSIONS)
      : updates.permissions
        ? JSON.stringify(updates.permissions)
        : existing.permissionsJson;

    const rawNextBranchIds =
      updates.allowedBranchIds !== undefined
        ? updates.allowedBranchIds
        : updates.branchId !== undefined
          ? updates.branchId && updates.branchId > 0
            ? [updates.branchId]
            : []
          : existingSafe.allowedBranchIds;

    const rawNextTerminalIds =
      updates.allowedTerminalIds !== undefined
        ? updates.allowedTerminalIds
        : existingSafe.allowedTerminalIds;

    const scope = await validateAndNormalizeStaffScope({
      isOwner: existing.isOwner,
      allowedBranchIds: rawNextBranchIds,
      allowedTerminalIds: rawNextTerminalIds,
    });

    const updated = await db
      .update(staffAccounts)
      .set({
        fullName: updates.fullName?.trim() || existing.fullName,
        role: updates.role?.trim() || existing.role,
        avatarUrl:
          updates.avatarUrl !== undefined ? updates.avatarUrl.trim() : existing.avatarUrl,
        branchId: scope.branchId,
        allowedBranchIdsJson: JSON.stringify(scope.allowedBranchIds),
        allowedTerminalIdsJson: JSON.stringify(scope.allowedTerminalIds),
        permissionsJson: nextPermissionsJson,
        active: existing.isOwner ? true : (updates.active ?? existing.active),
        passwordHash:
          updates.password && updates.password.length >= 6
            ? hashPassword(updates.password)
            : existing.passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(staffAccounts.id, id))
      .returning();

    return {
      ...toSafeStaffAccount(updated[0]),
      branchName: scope.branchName,
      allowedBranchNames: scope.allowedBranchNames,
      allowedTerminalNames: scope.allowedTerminalNames,
    };
  } catch (error) {
    console.error('Failed to update staff account:', error);
    if (
      error instanceof Error &&
      (error.message.startsWith('أح') ||
        error.message.startsWith('إح') ||
        error.message.startsWith('نق'))
    ) {
      throw error;
    }
    throw new Error('تعذر تحديث بيانات حساب الموظف.', { cause: error });
  }
}

export async function updateStaffSelfProfile(
  id: number,
  updates: {
    fullName: string;
    avatarUrl?: string;
    currentPassword?: string;
    newPassword?: string;
  }
): Promise<StaffAccount | null> {
  const rows = await db
    .select()
    .from(staffAccounts)
    .where(eq(staffAccounts.id, id))
    .limit(1);
  const existing = rows[0];
  if (!existing || !existing.active) return null;

  let nextPasswordHash = existing.passwordHash;
  if (updates.newPassword && updates.newPassword.length > 0) {
    if (!updates.currentPassword || !verifyPassword(updates.currentPassword, existing.passwordHash)) {
      throw new Error('كلمة المرور الحالية غير صحيحة.');
    }
    if (updates.newPassword.length < 6) {
      throw new Error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.');
    }
    nextPasswordHash = hashPassword(updates.newPassword);
  }

  const updated = await db
    .update(staffAccounts)
    .set({
      fullName: updates.fullName.trim() || existing.fullName,
      avatarUrl:
        updates.avatarUrl !== undefined ? updates.avatarUrl.trim() : existing.avatarUrl,
      passwordHash: nextPasswordHash,
      updatedAt: new Date(),
    })
    .where(eq(staffAccounts.id, id))
    .returning();

  return toSafeStaffAccount(updated[0]);
}

export async function deleteStaffAccountById(id: number): Promise<boolean> {
  const rows = await db
    .select()
    .from(staffAccounts)
    .where(eq(staffAccounts.id, id))
    .limit(1);
  const existing = rows[0];
  if (!existing) return false;
  if (existing.isOwner) {
    throw new Error('لا يمكن حذف حساب المدير العام الأساسي.');
  }
  await db.delete(staffAccounts).where(eq(staffAccounts.id, id));
  return true;
}

// =========================================================================
// Product Views & Search Interest Analytics
// =========================================================================
export async function recordProductAnalyticsEvent(data: {
  eventType: 'view' | 'search';
  productId?: number | null;
  customerId?: number | null;
  searchQuery?: string | null;
  category?: string | null;
}) {
  try {
    const cleanQuery = data.searchQuery?.trim().slice(0, 120) || null;
    if (data.eventType === 'search' && (!cleanQuery || cleanQuery.length < 2)) {
      return;
    }
    await db.insert(productAnalyticsEvents).values({
      eventType: data.eventType,
      productId: data.productId ?? null,
      customerId: data.customerId ?? null,
      searchQuery: cleanQuery,
      category: data.category?.trim() || null,
    });
  } catch (error) {
    console.error('Analytics event record failed:', error);
  }
}

export async function getProductInterestReport(): Promise<ProductInterestReport> {
  try {
    const [events, allProducts] = await Promise.all([
      db.select().from(productAnalyticsEvents),
      db.select().from(products),
    ]);

    const viewCountByProduct = new Map<number, number>();
    const searchCountByQuery = new Map<string, { raw: string; count: number }>();
    let totalViews = 0;
    let totalSearches = 0;

    for (const ev of events) {
      if (ev.eventType === 'view' && ev.productId) {
        totalViews += 1;
        viewCountByProduct.set(ev.productId, (viewCountByProduct.get(ev.productId) || 0) + 1);
      } else if (ev.eventType === 'search' && ev.searchQuery) {
        totalSearches += 1;
        const normalized = ev.searchQuery.trim().toLowerCase();
        if (normalized.length >= 2) {
          const cur = searchCountByQuery.get(normalized);
          if (cur) {
            cur.count += 1;
          } else {
            searchCountByQuery.set(normalized, { raw: ev.searchQuery.trim(), count: 1 });
          }
        }
      }
    }

    const productSearchHits = new Map<number, number>();
    const topSearches = Array.from(searchCountByQuery.entries())
      .map(([normQuery, info]) => {
        const matches = allProducts.filter(
          (p) =>
            p.name.toLowerCase().includes(normQuery) ||
            p.category.toLowerCase().includes(normQuery) ||
            p.subType.toLowerCase().includes(normQuery) ||
            p.color.toLowerCase().includes(normQuery) ||
            p.code.toLowerCase().includes(normQuery)
        );
        for (const m of matches) {
          productSearchHits.set(m.id, (productSearchHits.get(m.id) || 0) + info.count);
        }
        const avgStock =
          matches.length > 0
            ? Number((matches.reduce((s, p) => s + p.stock, 0) / matches.length).toFixed(1))
            : 0;
        return {
          query: info.raw,
          count: info.count,
          matchingProducts: matches.length,
          avgStock,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topViewed = allProducts
      .map((p) => ({
        productId: p.id,
        code: p.code,
        name: p.name,
        category: p.category,
        imageUrl: p.imageUrl,
        stock: p.stock,
        price: getEffectivePrice(p),
        views: viewCountByProduct.get(p.id) || 0,
        searches: productSearchHits.get(p.id) || 0,
      }))
      .filter((p) => p.views > 0 || p.searches > 0)
      .sort((a, b) => b.views + b.searches * 1.5 - (a.views + a.searches * 1.5))
      .slice(0, 8);

    return {
      topViewed,
      topSearches,
      totalViews,
      totalSearches,
    };
  } catch (error) {
    console.error('Failed to compute product interest report:', error);
    return {
      topViewed: [],
      topSearches: [],
      totalViews: 0,
      totalSearches: 0,
    };
  }
}

// =========================================================================
// Support Chat (Auto-Replies + Conversation History + Human Agent Handoff)
// =========================================================================
async function generateAutomatedSupportReply(message: string): Promise<{
  reply: string;
  switchToHuman?: boolean;
}> {
  const q = message.trim().toLowerCase();

  if (
    q.includes('موظف') ||
    q.includes('بشري') ||
    q.includes('خدمة العملاء') ||
    q.includes('تحدث مع') ||
    q.includes('دعم مباشر') ||
    q.includes('شكوى') ||
    q.includes('مشكلة في الطلب')
  ) {
    return {
      switchToHuman: true,
      reply:
        'تم تحويل المحادثة إلى وضع الدردشة المباشرة مع فريق خدمة العملاء. سيقوم أحد موظفي مودانا بالرد عليك هنا في أقرب وقت، ويمكنك متابعة كتابة استفسارك الآن.',
    };
  }

  const [settings, activeCoupons, zones, allProducts] = await Promise.all([
    getStoreSettings(),
    listCoupons(),
    listDeliveryZones(),
    listProducts(),
  ]);

  if (q.includes('كوبون') || q.includes('خصم') || q.includes('كود') || q.includes('عروض')) {
    const valid = activeCoupons.filter((c) => c.active).slice(0, 3);
    if (valid.length > 0) {
      const list = valid
        .map((c) =>
          c.type === 'percent'
            ? `${c.code} (خصم ${c.value}%${c.minOrderAmount > 0 ? ` للطلبات فوق ${c.minOrderAmount}${settings.currency}` : ''})`
            : `${c.code} (خصم ${c.value}${settings.currency})`
        )
        .join(' • ');
      return {
        reply: `كوبونات الخصم المتاحة حالياً في ${settings.storeName}: ${list}. يمكنك إدخال الكوبون داخل سلة المشتريات قبل تأكيد الطلب.`,
      };
    }
    return {
      reply: 'يمكنك تصفح قسم التخفيضات في أعلى المتجر للاطلاع على أحدث العروض الموسمية.',
    };
  }

  if (
    q.includes('توصيل') ||
    q.includes('شحن') ||
    q.includes('سائق') ||
    q.includes('رسوم') ||
    q.includes('مدة')
  ) {
    const activeZones = zones.filter((z) => z.active);
    const zoneDesc = activeZones
      .map((z) => `${z.name}: ${z.fee}${settings.currency} (${z.estimatedTime})`)
      .join(' | ');
    const freeNote =
      settings.freeDeliveryThreshold > 0
        ? ` التوصيل مجاني للطلبات التي تتجاوز ${settings.freeDeliveryThreshold}${settings.currency}.`
        : '';
    return {
      reply: `تتوفر لدينا خدمة التوصيل السريع والدفع عند الاستلام. مناطق التوصيل: ${zoneDesc}.${freeNote}`,
    };
  }

  if (q.includes('استرجاع') || q.includes('استبدال') || q.includes('ارجاع') || q.includes('ضمان')) {
    return {
      reply: `سياسة الاستبدال والاسترجاع لدينا: ${settings.receiptFooter}`,
    };
  }

  if (q.includes('نقاط') || q.includes('ولاء') || q.includes('مكاف')) {
    return {
      reply: `في برنامج الولاء تكسب ${settings.loyaltyPointsPerCurrency} نقطة لكل 1${settings.currency} من مشترياتك، ويمكنك استبدال النقاط بدءاً من ${settings.loyaltyMinRedeem} نقطة (كل نقطة = ${settings.loyaltyPointValue}${settings.currency}) برقم هاتفك المسجل.`,
    };
  }

  if (q.includes('مقاس') || q.includes('قياس') || q.includes('size')) {
    return {
      reply:
        'تتوفر مقاسات S و M و L و XL للملابس، ومقاسات 38–44 للأحذية. يمكنك الضغط على زر "دليل المقاسات" في شريط التصفية لعرض جدول القياسات بالسنتيمتر.',
    };
  }

  // Try matching a product name or category from the live catalog
  const matchedProduct = allProducts.find(
    (p) =>
      (p.name.length >= 3 && q.includes(p.name.toLowerCase())) ||
      (p.subType.length >= 3 && q.includes(p.subType.toLowerCase())) ||
      (q.length >= 3 && p.name.toLowerCase().includes(q))
  );
  if (matchedProduct) {
    const effPrice = getEffectivePrice(matchedProduct);
    return {
      reply: `يتوفر لدينا "${matchedProduct.name}" بسعر ${effPrice}${settings.currency} (اللون: ${matchedProduct.color}، المقاس: ${matchedProduct.size})، المتوفر حالياً بالمخزون: ${matchedProduct.stock} قطعة. يمكنك إضافته للسلة مباشرة من المتجر.`,
    };
  }

  if (q.includes('مرحبا') || q.includes('اهلا') || q.includes('السلام') || q.includes('هلا')) {
    return {
      reply: `أهلاً وسهلاً بك في ${settings.storeName}! يسعدني مساعدتك في الاستفسار عن: 1) التوصيل والأسعار 2) كوبونات الخصم 3) نقاط الولاء 4) سياسة الاستبدال. كما يمكنك الضغط على "التحويل لموظف دعم" للدردشة المباشرة في أي وقت.`,
    };
  }

  return {
    reply:
      'شكراً لتواصلك معنا! يمكنني الإجابة فوراً عن استفسارات التوصيل، الكوبونات، المقاسات، نقاط الولاء، وسياسة الاستبدال. وإذا كنت تفضل التحدث مع أحد موظفينا اضغط على زر "تحويل لدردشة مباشرة مع موظف" بالأعلى.',
  };
}

export async function getOrCreateSupportSession(payload: {
  sessionKey?: string;
  customerName?: string;
  customerPhone?: string;
}): Promise<SupportSession> {
  const key =
    payload.sessionKey && payload.sessionKey.trim().length >= 6
      ? payload.sessionKey.trim().slice(0, 64)
      : `chat-${crypto.randomBytes(8).toString('hex')}`;

  const existing = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.sessionKey, key))
    .limit(1);

  if (existing[0]) {
    const sess = existing[0];
    if (
      (payload.customerName && payload.customerName.trim() && payload.customerName.trim() !== sess.customerName) ||
      (payload.customerPhone && payload.customerPhone.trim() && payload.customerPhone.trim() !== sess.customerPhone)
    ) {
      await db
        .update(supportSessions)
        .set({
          customerName: payload.customerName?.trim() || sess.customerName,
          customerPhone: payload.customerPhone?.trim() || sess.customerPhone,
        })
        .where(eq(supportSessions.id, sess.id));
    }
    return (await getSupportSessionByKey(key))!;
  }

  const [created] = await db
    .insert(supportSessions)
    .values({
      sessionKey: key,
      customerName: payload.customerName?.trim() || 'زائر المتجر',
      customerPhone: payload.customerPhone?.trim() || '',
      mode: 'bot',
      status: 'open',
      unreadAdminCount: 0,
    })
    .returning();

  await db.insert(supportMessages).values({
    sessionId: created.id,
    sender: 'bot',
    senderName: 'مساعد مودانا الآلي',
    content:
      'أهلاً بك في الدعم الفوري لمتجر مودانا! أنا المساعد الآلي، اسألني عن التوصيل، كوبونات الخصم، المقاسات، أو نقاط الولاء — أو اطلب التحويل لموظف دعم مباشر في أي لحظة.',
  });

  return (await getSupportSessionByKey(key))!;
}

export async function getSupportSessionByKey(sessionKey: string): Promise<SupportSession | null> {
  const rows = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.sessionKey, sessionKey))
    .limit(1);
  const sess = rows[0];
  if (!sess) return null;

  const msgs = await db
    .select()
    .from(supportMessages)
    .where(eq(supportMessages.sessionId, sess.id))
    .orderBy(asc(supportMessages.id));

  return {
    ...sess,
    messages: msgs,
  };
}

export async function listSupportSessions(): Promise<SupportSession[]> {
  try {
    const [sessions, allMsgs] = await Promise.all([
      db.select().from(supportSessions).orderBy(desc(supportSessions.lastMessageAt)),
      db.select().from(supportMessages).orderBy(asc(supportMessages.id)),
    ]);

    const msgsBySession = new Map<number, typeof allMsgs>();
    for (const m of allMsgs) {
      const arr = msgsBySession.get(m.sessionId) || [];
      arr.push(m);
      msgsBySession.set(m.sessionId, arr);
    }

    return sessions.map((s) => ({
      ...s,
      messages: msgsBySession.get(s.id) || [],
    }));
  } catch (error) {
    console.error('Failed to list support sessions:', error);
    throw new Error('تعذر تحميل سجل محادثات الدعم.', { cause: error });
  }
}

export async function addCustomerSupportMessage(
  sessionKey: string,
  content: string,
  customerName?: string,
  customerPhone?: string
): Promise<SupportSession | null> {
  const rows = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.sessionKey, sessionKey))
    .limit(1);
  const sess = rows[0];
  if (!sess) return null;

  const resolvedName = customerName?.trim() || sess.customerName || 'زائر المتجر';
  const resolvedPhone = customerPhone?.trim() || sess.customerPhone || '';

  await db.insert(supportMessages).values({
    sessionId: sess.id,
    sender: 'customer',
    senderName: resolvedName,
    content: content.trim(),
  });

  let nextMode = sess.mode;
  let nextUnread = sess.unreadAdminCount + (sess.mode === 'human' ? 1 : 0);

  if (sess.mode === 'bot') {
    const botResp = await generateAutomatedSupportReply(content);
    if (botResp.switchToHuman) {
      nextMode = 'human';
      nextUnread = sess.unreadAdminCount + 1;
    }
    await db.insert(supportMessages).values({
      sessionId: sess.id,
      sender: 'bot',
      senderName: 'مساعد مودانا الآلي',
      content: botResp.reply,
    });
  }

  await db
    .update(supportSessions)
    .set({
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      mode: nextMode,
      status: 'open',
      unreadAdminCount: nextUnread,
      lastMessageAt: new Date(),
    })
    .where(eq(supportSessions.id, sess.id));

  return getSupportSessionByKey(sessionKey);
}

export async function setSupportSessionModeByKey(
  sessionKey: string,
  mode: 'bot' | 'human'
): Promise<SupportSession | null> {
  const rows = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.sessionKey, sessionKey))
    .limit(1);
  const sess = rows[0];
  if (!sess) return null;

  if (sess.mode !== mode) {
    await db
      .update(supportSessions)
      .set({
        mode,
        status: 'open',
        unreadAdminCount: mode === 'human' ? sess.unreadAdminCount + 1 : sess.unreadAdminCount,
        lastMessageAt: new Date(),
      })
      .where(eq(supportSessions.id, sess.id));

    await db.insert(supportMessages).values({
      sessionId: sess.id,
      sender: 'bot',
      senderName: 'النظام',
      content:
        mode === 'human'
          ? 'تم تحويل المحادثة من وضع الرد الآلي إلى وضع الدردشة العادية مع موظف الدعم. سيصلك الرد قريباً.'
          : 'تمت إعادة تفعيل وضع الرد الآلي الفوري. يمكنك طرح أي سؤال وسأجيبك مباشرة.',
    });
  }

  return getSupportSessionByKey(sessionKey);
}

export async function addAgentSupportMessage(
  sessionId: number,
  content: string,
  agentName: string
): Promise<SupportSession | null> {
  const rows = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.id, sessionId))
    .limit(1);
  const sess = rows[0];
  if (!sess) return null;

  await db.insert(supportMessages).values({
    sessionId: sess.id,
    sender: 'agent',
    senderName: agentName,
    content: content.trim(),
  });

  await db
    .update(supportSessions)
    .set({
      mode: 'human',
      status: 'open',
      unreadAdminCount: 0,
      lastMessageAt: new Date(),
    })
    .where(eq(supportSessions.id, sess.id));

  return getSupportSessionByKey(sess.sessionKey);
}

export async function updateSupportSessionAdmin(
  sessionId: number,
  updates: { mode?: 'bot' | 'human'; status?: 'open' | 'closed'; markRead?: boolean }
): Promise<SupportSession | null> {
  const rows = await db
    .select()
    .from(supportSessions)
    .where(eq(supportSessions.id, sessionId))
    .limit(1);
  const sess = rows[0];
  if (!sess) return null;

  const nextMode = updates.mode ?? sess.mode;
  const nextStatus = updates.status ?? sess.status;

  await db
    .update(supportSessions)
    .set({
      mode: nextMode,
      status: nextStatus,
      unreadAdminCount: updates.markRead ? 0 : sess.unreadAdminCount,
      lastMessageAt: new Date(),
    })
    .where(eq(supportSessions.id, sess.id));

  if (updates.mode && updates.mode !== sess.mode) {
    await db.insert(supportMessages).values({
      sessionId: sess.id,
      sender: 'bot',
      senderName: 'النظام',
      content:
        updates.mode === 'human'
          ? 'انضم موظف الدعم إلى المحادثة (تم التحويل إلى وضع الدردشة العادية).'
          : 'تم تحويل المحادثة إلى وضع الرد الآلي.',
    });
  }

  return getSupportSessionByKey(sess.sessionKey);
}

// =========================================================================
// SEO Settings
// =========================================================================
export function buildDefaultSectionMeta(): Record<string, SectionSeoMeta> {
  const map: Record<string, SectionSeoMeta> = {};
  for (const r of STORE_SECTION_ROUTES) {
    map[r.slug] = {
      title: r.defaultTitle,
      description: r.defaultDescription,
      keywords: r.defaultKeywords,
      h1: r.defaultH1,
    };
  }
  return map;
}

export async function getSeoSettings(): Promise<SeoSettings> {
  try {
    const rows = await db.select().from(seoSettings).limit(1);
    const defaults = buildDefaultSectionMeta();
    if (rows[0]) {
      let parsedSectionMeta: Record<string, SectionSeoMeta> = {};
      try {
        parsedSectionMeta = JSON.parse(rows[0].sectionMetaJson || '{}');
      } catch {
        parsedSectionMeta = {};
      }
      const merged: Record<string, SectionSeoMeta> = { ...defaults };
      for (const [slug, val] of Object.entries(parsedSectionMeta)) {
        if (!val || typeof val !== 'object') continue;
        const def = defaults[slug];
        merged[slug] = {
          title: val.title || def?.title || `${slug} | مودانا للأزياء`,
          description: val.description || def?.description || '',
          keywords: val.keywords ?? def?.keywords ?? '',
          h1: val.h1 || def?.h1 || slug,
          kicker: val.kicker || '',
          subtitle: val.subtitle || '',
          ogImage: val.ogImage || '',
          robots: val.robots || '',
          ctaText: val.ctaText || '',
          ctaTarget: val.ctaTarget || '',
        };
      }
      return {
        id: rows[0].id,
        siteTitle: rows[0].siteTitle,
        metaDescription: rows[0].metaDescription,
        metaKeywords: rows[0].metaKeywords,
        ogImage: rows[0].ogImage,
        robotsDirective: rows[0].robotsDirective,
        googleVerification: rows[0].googleVerification,
        sectionMeta: merged,
      };
    }

    const [created] = await db
      .insert(seoSettings)
      .values({
        siteTitle: defaults.home.title,
        metaDescription: defaults.home.description,
        metaKeywords: defaults.home.keywords,
        ogImage: '/src/assets/images/hero_modana_boutique_1796041636530.jpg',
        robotsDirective: 'index, follow',
        googleVerification: '',
        sectionMetaJson: JSON.stringify(defaults),
      })
      .returning();

    return {
      id: created.id,
      siteTitle: created.siteTitle,
      metaDescription: created.metaDescription,
      metaKeywords: created.metaKeywords,
      ogImage: created.ogImage,
      robotsDirective: created.robotsDirective,
      googleVerification: created.googleVerification,
      sectionMeta: defaults,
    };
  } catch (error) {
    console.error('Failed to load SEO settings:', error);
    throw new Error('تعذر تحميل إعدادات SEO.', { cause: error });
  }
}

export async function updateSeoSettings(data: {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  ogImage: string;
  robotsDirective: string;
  googleVerification: string;
  sectionMeta: Record<string, SectionSeoMeta>;
}): Promise<SeoSettings> {
  try {
    const existing = await getSeoSettings();
    const mergedSectionMeta = { ...existing.sectionMeta, ...data.sectionMeta };
    await db
      .update(seoSettings)
      .set({
        siteTitle: data.siteTitle.trim(),
        metaDescription: data.metaDescription.trim(),
        metaKeywords: data.metaKeywords.trim(),
        ogImage: data.ogImage.trim(),
        robotsDirective: data.robotsDirective.trim() || 'index, follow',
        googleVerification: data.googleVerification.trim(),
        sectionMetaJson: JSON.stringify(mergedSectionMeta),
        updatedAt: new Date(),
      })
      .where(eq(seoSettings.id, existing.id));
    return getSeoSettings();
  } catch (error) {
    console.error('Failed to update SEO settings:', error);
    throw new Error('تعذر حفظ إعدادات SEO.', { cause: error });
  }
}

// =========================================================================
// Customer Accounts, Visit Tracking, Wishlist & Personalized Emails
// =========================================================================
export async function findCustomerRowByEmail(email: string) {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const rows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.email, clean))
    .limit(1);
  return rows[0] || null;
}

export async function createCustomerAccount(data: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  shippingAddress?: string;
  shippingZoneId?: number | null;
  emailSubscribed?: boolean;
}): Promise<CustomerAccount> {
  const cleanEmail = data.email.trim().toLowerCase();
  const existing = await findCustomerRowByEmail(cleanEmail);
  if (existing) {
    throw new Error('البريد الإلكتروني مسجّل مسبقاً. يرجى تسجيل الدخول بدلاً من ذلك.');
  }

  const cleanPhone = normalizePhone(data.phone || '');
  const [inserted] = await db
    .insert(customerAccounts)
    .values({
      email: cleanEmail,
      passwordHash: hashPassword(data.password),
      fullName: data.fullName.trim(),
      phone: cleanPhone,
      shippingAddress: (data.shippingAddress || '').trim(),
      shippingZoneId: data.shippingZoneId ?? null,
      emailSubscribed: data.emailSubscribed ?? true,
      totalVisitSeconds: 0,
      visitCount: 1,
      lastVisitAt: new Date(),
    })
    .returning();

  // Ensure a matching loyalty record exists when phone is provided
  if (cleanPhone.length >= 6) {
    const existingLoyalty = await findLoyaltyCustomerByPhone(cleanPhone);
    if (!existingLoyalty) {
      await db
        .insert(loyaltyCustomers)
        .values({
          fullName: data.fullName.trim(),
          phone: cleanPhone,
          points: 20, // Welcome loyalty bonus for registered customers
          totalSpent: 0,
          ordersCount: 0,
          tier: 'برونزي',
        })
        .onConflictDoNothing();
    }
  }

  return toSafeCustomerAccount(inserted);
}

export async function recordCustomerLoginVisit(customerId: number) {
  const rows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, customerId))
    .limit(1);
  const existing = rows[0];
  if (!existing) return;
  await db
    .update(customerAccounts)
    .set({
      visitCount: existing.visitCount + 1,
      lastVisitAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(customerAccounts.id, customerId));
}

export async function updateCustomerProfile(
  customerId: number,
  updates: {
    fullName: string;
    phone: string;
    shippingAddress: string;
    shippingZoneId?: number | null;
    emailSubscribed: boolean;
  }
): Promise<CustomerAccount | null> {
  const cleanPhone = normalizePhone(updates.phone || '');
  const updated = await db
    .update(customerAccounts)
    .set({
      fullName: updates.fullName.trim(),
      phone: cleanPhone,
      shippingAddress: updates.shippingAddress.trim(),
      shippingZoneId: updates.shippingZoneId ?? null,
      emailSubscribed: updates.emailSubscribed,
      updatedAt: new Date(),
    })
    .where(eq(customerAccounts.id, customerId))
    .returning();

  const row = updated[0];
  if (!row) return null;

  if (cleanPhone.length >= 6) {
    const existingLoyalty = await findLoyaltyCustomerByPhone(cleanPhone);
    if (!existingLoyalty) {
      await db
        .insert(loyaltyCustomers)
        .values({
          fullName: updates.fullName.trim(),
          phone: cleanPhone,
          points: 0,
          totalSpent: 0,
          ordersCount: 0,
          tier: 'برونزي',
        })
        .onConflictDoNothing();
    }
  }

  return toSafeCustomerAccount(row);
}

export async function getCustomerWishlistIds(customerId: number): Promise<number[]> {
  const rows = await db
    .select({ productId: customerWishlists.productId })
    .from(customerWishlists)
    .where(eq(customerWishlists.customerId, customerId))
    .orderBy(desc(customerWishlists.id));
  return rows.map((r) => r.productId);
}

export async function toggleCustomerWishlistItem(
  customerId: number,
  productId: number
): Promise<{ added: boolean; wishlistIds: number[] }> {
  const existing = await db
    .select()
    .from(customerWishlists)
    .where(
      and(
        eq(customerWishlists.customerId, customerId),
        eq(customerWishlists.productId, productId)
      )
    )
    .limit(1);

  let added = false;
  if (existing[0]) {
    await db.delete(customerWishlists).where(eq(customerWishlists.id, existing[0].id));
  } else {
    await db.insert(customerWishlists).values({ customerId, productId });
    added = true;
  }

  const wishlistIds = await getCustomerWishlistIds(customerId);
  return { added, wishlistIds };
}

export async function recordCustomerVisitHeartbeat(
  customerId: number,
  seconds: number,
  sectionPath: string
): Promise<number> {
  const clampedSeconds = Math.min(120, Math.max(1, Math.floor(seconds)));
  const cleanPath = (sectionPath || '/').trim().slice(0, 120) || '/';

  const rows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, customerId))
    .limit(1);
  const existing = rows[0];
  if (!existing) return 0;

  const nextTotal = existing.totalVisitSeconds + clampedSeconds;
  await db
    .update(customerAccounts)
    .set({
      totalVisitSeconds: nextTotal,
      lastVisitAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(customerAccounts.id, customerId));

  // Merge into latest visit log if same section within last 10 minutes
  const recentLogs = await db
    .select()
    .from(customerVisitLogs)
    .where(eq(customerVisitLogs.customerId, customerId))
    .orderBy(desc(customerVisitLogs.id))
    .limit(1);

  const latest = recentLogs[0];
  const withinTenMin =
    latest &&
    latest.sectionPath === cleanPath &&
    latest.visitedAt &&
    Date.now() - new Date(latest.visitedAt).getTime() < 10 * 60 * 1000;

  if (withinTenMin && latest) {
    await db
      .update(customerVisitLogs)
      .set({
        durationSeconds: latest.durationSeconds + clampedSeconds,
        visitedAt: new Date(),
      })
      .where(eq(customerVisitLogs.id, latest.id));
  } else {
    await db.insert(customerVisitLogs).values({
      customerId,
      sectionPath: cleanPath,
      durationSeconds: clampedSeconds,
      visitedAt: new Date(),
    });
  }

  return nextTotal;
}

function mapSectionPathToCategory(sectionPath: string): string | null {
  const path = (sectionPath || '').toLowerCase();
  if (path.includes('/section/women')) return 'نسائي';
  if (path.includes('/section/men')) return 'رجالي';
  if (path.includes('/section/kids')) return 'أطفال';
  if (path.includes('/section/shoes')) return 'أحذية';
  if (path.includes('/section/accessories')) return 'إكسسوارات';
  return null;
}

function buildPersonalizedRecommendations(
  allProducts: Product[],
  wishlistIds: number[],
  purchasedProductIds: number[],
  viewedProductIds: number[],
  visitLogs: Array<{ sectionPath: string; durationSeconds: number }> = [],
  searchQueries: string[] = [],
  customerLowRatedIds: number[] = []
): {
  recommendations: Array<Product & { matchReason: string; avgRating: number; ratingCount: number }>;
  preferredCategories: Array<{ category: string; score: number }>;
} {
  const inStock = allProducts.filter((p) => p.stock > 0);
  const productById = new Map(allProducts.map((p) => [p.id, p]));
  const productByCode = new Map(allProducts.map((p) => [p.code.toLowerCase(), p]));
  const wishlistSet = new Set(wishlistIds);
  const purchasedSet = new Set(purchasedProductIds);
  const lowRatedSet = new Set(customerLowRatedIds);

  const categoryAffinity = new Map<string, number>();
  const subTypeAffinity = new Map<string, number>();
  const addCategoryScore = (cat: string, pts: number) => {
    if (!cat) return;
    categoryAffinity.set(cat, (categoryAffinity.get(cat) || 0) + pts);
  };
  const addSubTypeScore = (sub: string, pts: number) => {
    if (!sub) return;
    subTypeAffinity.set(sub, (subTypeAffinity.get(sub) || 0) + pts);
  };

  for (const id of wishlistIds) {
    const p = productById.get(id);
    if (p) {
      addCategoryScore(p.category, 30);
      addSubTypeScore(p.subType, 40);
    }
  }

  for (const id of purchasedProductIds) {
    const p = productById.get(id);
    if (p) {
      addCategoryScore(p.category, 26);
      addSubTypeScore(p.subType, 28);
    }
  }

  for (const id of viewedProductIds) {
    const p = productById.get(id);
    if (p) {
      addCategoryScore(p.category, 16);
      addSubTypeScore(p.subType, 20);
    }
  }

  let prefersOffers = false;
  for (const log of visitLogs) {
    const weight = Math.min(35, Math.max(6, Math.round(log.durationSeconds / 15) * 4));
    if (log.sectionPath.toLowerCase().includes('/section/offers')) {
      prefersOffers = true;
    }
    const mappedCat = mapSectionPathToCategory(log.sectionPath);
    if (mappedCat) {
      addCategoryScore(mappedCat, weight);
    }
    if (log.sectionPath.startsWith('/product/')) {
      const code = decodeURIComponent(log.sectionPath.replace('/product/', '')).toLowerCase();
      const prod = productByCode.get(code);
      if (prod) {
        addCategoryScore(prod.category, weight);
        addSubTypeScore(prod.subType, weight + 6);
      }
    }
  }

  const normalizedQueries = searchQueries
    .map((q) => q.trim().toLowerCase())
    .filter((q) => q.length >= 2);

  for (const q of normalizedQueries) {
    for (const p of allProducts) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.subType.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q)
      ) {
        addCategoryScore(p.category, 12);
        addSubTypeScore(p.subType, 16);
      }
    }
  }

  const preferredCategories = Array.from(categoryAffinity.entries())
    .map(([category, score]) => ({ category, score: Math.round(score) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const scored = inStock.map((p) => {
    let score = 0;
    let reason = 'مختارات مودانا الرائجة';
    const avgRating = Number((p.avgRating ?? 0).toFixed(1));
    const ratingCount = p.ratingCount ?? 0;

    const subScore = subTypeAffinity.get(p.subType) || 0;
    const catScore = categoryAffinity.get(p.category) || 0;

    const matchedSearch = normalizedQueries.some(
      (q) =>
        p.name.toLowerCase().includes(q) ||
        p.subType.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q)
    );

    if (matchedSearch && !purchasedSet.has(p.id)) {
      score += 58;
      reason = 'يتطابق مع عبارات بحثك الأخيرة';
    } else if (subScore > 0 && !wishlistSet.has(p.id)) {
      score += Math.min(60, 28 + subScore);
      reason = 'مشابه لتفضيلاتك وتصفحك';
    } else if (catScore > 0 && !wishlistSet.has(p.id)) {
      score += Math.min(50, 18 + catScore);
      reason = `بناءً على اهتمامك وتصفحك لقسم ${p.category}`;
    }

    if (p.badge === 'عرض' && p.discountPercent > 0) {
      score += prefersOffers ? 26 : 16;
      if (reason === 'مختارات مودانا الرائجة') {
        reason = `عرض خاص بخصم ${p.discountPercent}%`;
      }
    } else if (p.badge === 'جديد') {
      score += 10;
      if (reason === 'مختارات مودانا الرائجة') {
        reason = 'وصل حديثاً للمتجر';
      }
    }

    // Quality signal from customer ratings
    if (avgRating >= 4 && ratingCount > 0) {
      score += Math.round(avgRating * 4) + Math.min(10, ratingCount * 2);
      if (reason === 'مختارات مودانا الرائجة') {
        reason = `الأعلى تقييماً (${avgRating} ★)`;
      }
    } else if (avgRating > 0 && avgRating < 2.5 && ratingCount >= 2) {
      score -= 10;
    }

    // Highlight discounted wishlisted products
    if (wishlistSet.has(p.id) && p.badge === 'عرض' && p.discountPercent > 0) {
      score += 48;
      reason = `خصم ${p.discountPercent}% على منتج في مفضلتك`;
    } else if (purchasedSet.has(p.id)) {
      score -= 22;
    }

    if (lowRatedSet.has(p.id)) {
      score -= 60;
    }

    return {
      product: {
        ...p,
        avgRating,
        ratingCount,
      },
      score,
      reason,
    };
  });

  const recommendations = scored
    .sort((a, b) => b.score - a.score || b.product.avgRating - a.product.avgRating)
    .slice(0, 6)
    .map((entry) => ({
      ...entry.product,
      matchReason: entry.reason,
    }));

  return { recommendations, preferredCategories };
}

export async function getCustomerProfileData(
  customerId: number
): Promise<CustomerProfileData | null> {
  const rows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, customerId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  const customer = toSafeCustomerAccount(row);
  const cleanPhone = normalizePhone(customer.phone);

  const [
    wishlistIds,
    allProducts,
    allOrders,
    allInvoices,
    settings,
    recentVisits,
    analyticsRows,
    loyaltyRow,
    customerReviewsRows,
  ] = await Promise.all([
    getCustomerWishlistIds(customerId),
    listProducts(),
    listOnlineOrders(),
    listInvoices(),
    getStoreSettings(),
    db
      .select()
      .from(customerVisitLogs)
      .where(eq(customerVisitLogs.customerId, customerId))
      .orderBy(desc(customerVisitLogs.id))
      .limit(20),
    db
      .select()
      .from(productAnalyticsEvents)
      .where(eq(productAnalyticsEvents.customerId, customerId))
      .orderBy(desc(productAnalyticsEvents.id))
      .limit(40),
    cleanPhone ? findLoyaltyCustomerByPhone(cleanPhone) : Promise.resolve(null),
    db.select().from(productReviews).where(eq(productReviews.customerId, customerId)),
  ]);

  const customerOrders = allOrders.filter(
    (o) =>
      o.customerId === customerId ||
      (cleanPhone.length >= 6 && normalizePhone(o.phone) === cleanPhone)
  );

  const purchasedSet = new Set<number>();
  for (const ord of customerOrders) {
    if (ord.status === 'ملغي') continue;
    for (const item of ord.items) {
      if (item.id) purchasedSet.add(item.id);
    }
  }
  if (cleanPhone.length >= 6) {
    for (const inv of allInvoices) {
      if (normalizePhone(inv.customerPhone || '') === cleanPhone) {
        for (const item of inv.items) {
          if (item.id) purchasedSet.add(item.id);
        }
      }
    }
  }
  const purchasedProductIds = Array.from(purchasedSet);

  const viewedProductIds = analyticsRows
    .filter((ev) => ev.eventType === 'view' && ev.productId)
    .map((ev) => ev.productId as number);

  const searchQueries = analyticsRows
    .filter((ev) => ev.eventType === 'search' && ev.searchQuery)
    .map((ev) => ev.searchQuery as string);

  const customerLowRatedIds = customerReviewsRows
    .filter((r) => r.rating <= 2)
    .map((r) => r.productId);

  const { recommendations, preferredCategories } = buildPersonalizedRecommendations(
    allProducts,
    wishlistIds,
    purchasedProductIds,
    viewedProductIds,
    recentVisits.map((v) => ({
      sectionPath: v.sectionPath,
      durationSeconds: v.durationSeconds,
    })),
    searchQueries,
    customerLowRatedIds
  );

  const loyaltyPoints = loyaltyRow?.points ?? 0;
  return {
    customer,
    wishlistIds,
    purchasedProductIds,
    orders: customerOrders,
    loyalty: {
      points: loyaltyPoints,
      tier: loyaltyRow?.tier ?? 'برونزي',
      totalSpent: loyaltyRow?.totalSpent ?? 0,
      ordersCount: loyaltyRow?.ordersCount ?? customerOrders.length,
      redeemableValue: Number((loyaltyPoints * settings.loyaltyPointValue).toFixed(2)),
    },
    recentVisits,
    preferredCategories,
    recommendations,
  };
}

// =========================================================================
// Product Ratings & Verified Purchase Reviews
// =========================================================================
export async function listProductReviews(productId: number): Promise<{
  avgRating: number;
  ratingCount: number;
  reviews: ProductReview[];
}> {
  const rows = await db
    .select()
    .from(productReviews)
    .where(eq(productReviews.productId, productId))
    .orderBy(desc(productReviews.updatedAt), desc(productReviews.id));

  const ratingCount = rows.length;
  const sum = rows.reduce((s, r) => s + r.rating, 0);
  const avgRating = ratingCount > 0 ? Number((sum / ratingCount).toFixed(1)) : 0;

  return { avgRating, ratingCount, reviews: rows };
}

export async function hasCustomerPurchasedProduct(
  customerId: number,
  productId: number
): Promise<boolean> {
  const custRows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, customerId))
    .limit(1);
  const cust = custRows[0];
  if (!cust) return false;

  const cleanPhone = normalizePhone(cust.phone);
  const [allOrders, allInvoices] = await Promise.all([listOnlineOrders(), listInvoices()]);

  for (const ord of allOrders) {
    if (ord.status === 'ملغي') continue;
    const matchesCustomer =
      ord.customerId === customerId ||
      (cleanPhone.length >= 6 && normalizePhone(ord.phone) === cleanPhone);
    if (matchesCustomer && ord.items.some((item) => item.id === productId)) {
      return true;
    }
  }

  if (cleanPhone.length >= 6) {
    for (const inv of allInvoices) {
      if (
        normalizePhone(inv.customerPhone || '') === cleanPhone &&
        inv.items.some((item) => item.id === productId)
      ) {
        return true;
      }
    }
  }

  return false;
}

export async function upsertCustomerProductReview(payload: {
  productId: number;
  customerId: number;
  rating: number;
  comment: string;
}): Promise<{
  review: ProductReview;
  avgRating: number;
  ratingCount: number;
  reviews: ProductReview[];
}> {
  const [prodRows, custRows] = await Promise.all([
    db.select().from(products).where(eq(products.id, payload.productId)).limit(1),
    db.select().from(customerAccounts).where(eq(customerAccounts.id, payload.customerId)).limit(1),
  ]);

  if (!prodRows[0]) {
    throw new Error('المنتج غير موجود.');
  }
  const customer = custRows[0];
  if (!customer) {
    throw new Error('حساب العميل غير موجود.');
  }

  const purchased = await hasCustomerPurchasedProduct(payload.customerId, payload.productId);
  if (!purchased) {
    throw new Error('التقييم متاح فقط للعملاء المسجلين الذين قاموا بشراء هذا المنتج.');
  }

  const safeRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
  const cleanComment = payload.comment.trim();

  const existing = await db
    .select()
    .from(productReviews)
    .where(
      and(
        eq(productReviews.productId, payload.productId),
        eq(productReviews.customerId, payload.customerId)
      )
    )
    .limit(1);

  let savedReview: ProductReview;
  if (existing[0]) {
    const updated = await db
      .update(productReviews)
      .set({
        rating: safeRating,
        comment: cleanComment,
        customerName: customer.fullName,
        updatedAt: new Date(),
      })
      .where(eq(productReviews.id, existing[0].id))
      .returning();
    savedReview = updated[0];
  } else {
    const inserted = await db
      .insert(productReviews)
      .values({
        productId: payload.productId,
        customerId: payload.customerId,
        customerName: customer.fullName,
        rating: safeRating,
        comment: cleanComment,
        verifiedPurchase: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    savedReview = inserted[0];
  }

  const summary = await listProductReviews(payload.productId);
  return {
    review: savedReview,
    ...summary,
  };
}

// =========================================================================
// Order Tracking for Signed-In Customers (Strict Ownership + Stored Location)
// =========================================================================
async function buildOrderTrackingResult(
  ord: typeof onlineOrders.$inferSelect
): Promise<OrderTrackingResult> {
  const [driverRows, zoneRows] = await Promise.all([
    ord.driverId
      ? db.select().from(deliveryDrivers).where(eq(deliveryDrivers.id, ord.driverId)).limit(1)
      : Promise.resolve([]),
    db
      .select()
      .from(deliveryZones)
      .where(eq(deliveryZones.name, ord.deliveryZoneName))
      .limit(1),
  ]);

  const driver = driverRows[0];
  const zone = zoneRows[0];
  const items = parseItemsJson(ord.itemsJson);

  const isCancelled = ord.status === 'ملغي';
  const isPending = ord.status === 'قيد الانتظار';
  const isShipping = ord.status === 'جاري التوصيل';
  const isDelivered = ord.status === 'تم التسليم';

  const steps: OrderTrackingStep[] = isCancelled
    ? [
        {
          key: 'pending',
          label: 'تم استلام الطلب',
          description: 'تم تسجيل طلبك في مستودع مودانا',
          completed: true,
          active: false,
        },
        {
          key: 'cancelled',
          label: 'تم إلغاء الطلب',
          description: ord.currentLocation || 'تم إلغاء الطلب وإعادة القطع للمخزون',
          completed: true,
          active: true,
        },
      ]
    : [
        {
          key: 'pending',
          label: 'تم استلام الطلب والتجهيز',
          description: 'مستودع مودانا - مراجعة القطع والتغليف',
          completed: isPending || isShipping || isDelivered,
          active: isPending,
        },
        {
          key: 'shipping',
          label: 'جاري التوصيل مع السائق',
          description: driver
            ? `${driver.name} (${driver.vehicleType}) متجه إلى ${ord.deliveryZoneName}`
            : `متجه إلى ${ord.deliveryZoneName}`,
          completed: isShipping || isDelivered,
          active: isShipping,
        },
        {
          key: 'delivered',
          label: 'تم التسليم',
          description: `التوصيل إلى: ${ord.address}`,
          completed: isDelivered,
          active: isDelivered,
        },
      ];

  return {
    orderNumber: ord.orderNumber,
    customerName: ord.customerName,
    phone: ord.phone,
    address: ord.address,
    status: ord.status,
    currentLocation: ord.currentLocation || 'مستودع مودانا - قيد التجهيز',
    trackingUpdatedAt: ord.trackingUpdatedAt || ord.createdAt,
    deliveryZoneName: ord.deliveryZoneName,
    estimatedTime: zone?.estimatedTime || '30 - 45 دقيقة',
    deliveryFee: ord.deliveryFee,
    subtotal: ord.subtotal,
    total: ord.total,
    driver: {
      id: ord.driverId ?? null,
      name: driver ? driver.name : ord.driver || 'غير معين',
      phone: driver?.phone,
      vehicleType: driver?.vehicleType,
      vehicleDetails: driver?.vehicleDetails,
    },
    items,
    createdAt: ord.createdAt,
    steps,
  };
}

export async function trackCustomerOrder(
  customerId: number,
  rawOrderNumber: string
): Promise<
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'ok'; tracking: OrderTrackingResult }
> {
  const custRows = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, customerId))
    .limit(1);
  const cust = custRows[0];
  if (!cust) return { status: 'forbidden' };

  const cleaned = rawOrderNumber.trim().toUpperCase();
  if (!cleaned) return { status: 'not_found' };
  const candidateNumbers = cleaned.startsWith('ORD-') ? [cleaned] : [cleaned, `ORD-${cleaned}`];

  const allMatching = await db
    .select()
    .from(onlineOrders)
    .where(or(...candidateNumbers.map((num) => eq(onlineOrders.orderNumber, num))))
    .limit(1);

  const ord = allMatching[0];
  if (!ord) return { status: 'not_found' };

  const cleanCustPhone = normalizePhone(cust.phone);
  const cleanOrdPhone = normalizePhone(ord.phone);
  const ownsById = ord.customerId !== null && ord.customerId === customerId;
  const ownsByPhone = cleanCustPhone.length >= 6 && cleanCustPhone === cleanOrdPhone;

  if (!ownsById && !ownsByPhone) {
    return { status: 'forbidden' };
  }

  return {
    status: 'ok',
    tracking: await buildOrderTrackingResult(ord),
  };
}

export async function trackGuestOrder(
  rawOrderNumber: string,
  rawPhone: string
): Promise<
  | { status: 'not_found' }
  | { status: 'forbidden' }
  | { status: 'ok'; tracking: OrderTrackingResult }
> {
  const cleaned = rawOrderNumber.trim().toUpperCase();
  const cleanPhone = normalizePhone(rawPhone);
  if (!cleaned || cleanPhone.length < 6) return { status: 'not_found' };

  const candidateNumbers = cleaned.startsWith('ORD-') ? [cleaned] : [cleaned, `ORD-${cleaned}`];
  const allMatching = await db
    .select()
    .from(onlineOrders)
    .where(or(...candidateNumbers.map((num) => eq(onlineOrders.orderNumber, num))))
    .limit(1);

  const ord = allMatching[0];
  if (!ord) return { status: 'not_found' };

  const ordPhone = normalizePhone(ord.phone);
  if (ordPhone !== cleanPhone) {
    return { status: 'forbidden' };
  }

  return {
    status: 'ok',
    tracking: await buildOrderTrackingResult(ord),
  };
}

interface InternalCustomerContext {
  summary: AdminCustomerSummary;
  wishlistProductIds: number[];
  purchasedEvents: Array<{ category: string; date: Date }>;
  browsedCategories: string[];
  lastOrderDate: Date | null;
}

async function buildAdminCustomerContexts(): Promise<{
  contexts: InternalCustomerContext[];
  allProducts: Product[];
  allCoupons: Array<typeof coupons.$inferSelect>;
  allZones: Array<typeof deliveryZones.$inferSelect>;
}> {
  const [
    accounts,
    wishlists,
    allProducts,
    allOrders,
    allInvoices,
    allLoyalty,
    allViews,
    allVisits,
    allCoupons,
    allZones,
  ] = await Promise.all([
    db.select().from(customerAccounts).orderBy(desc(customerAccounts.lastVisitAt)),
    db.select().from(customerWishlists),
    listProducts(),
    listOnlineOrders(),
    listInvoices(),
    listLoyaltyCustomers(),
    db.select().from(productAnalyticsEvents),
    db.select().from(customerVisitLogs),
    db.select().from(coupons).orderBy(desc(coupons.id)),
    listDeliveryZones(),
  ]);

  const productById = new Map(allProducts.map((p) => [p.id, p]));
  const wishlistByCustomer = new Map<number, number[]>();
  for (const w of wishlists) {
    const arr = wishlistByCustomer.get(w.customerId) || [];
    arr.push(w.productId);
    wishlistByCustomer.set(w.customerId, arr);
  }

  const loyaltyByPhone = new Map(allLoyalty.map((l) => [normalizePhone(l.phone), l]));

  const viewsByCustomer = new Map<number, number[]>();
  const searchesByCustomer = new Map<number, string[]>();
  const viewedCatsByCustomer = new Map<number, Set<string>>();
  for (const ev of allViews) {
    if (ev.customerId && ev.eventType === 'view' && ev.productId) {
      const arr = viewsByCustomer.get(ev.customerId) || [];
      arr.push(ev.productId);
      viewsByCustomer.set(ev.customerId, arr);
      const cat = ev.category || productById.get(ev.productId)?.category;
      if (cat) {
        const set = viewedCatsByCustomer.get(ev.customerId) || new Set<string>();
        set.add(cat);
        viewedCatsByCustomer.set(ev.customerId, set);
      }
    } else if (ev.customerId && ev.eventType === 'search' && ev.searchQuery) {
      const arr = searchesByCustomer.get(ev.customerId) || [];
      arr.push(ev.searchQuery);
      searchesByCustomer.set(ev.customerId, arr);
    }
  }

  const visitsByCustomer = new Map<
    number,
    Array<{ sectionPath: string; durationSeconds: number }>
  >();
  for (const v of allVisits) {
    const arr = visitsByCustomer.get(v.customerId) || [];
    arr.push({ sectionPath: v.sectionPath, durationSeconds: v.durationSeconds });
    visitsByCustomer.set(v.customerId, arr);
    const mapped = mapSectionPathToCategory(v.sectionPath);
    if (mapped) {
      const set = viewedCatsByCustomer.get(v.customerId) || new Set<string>();
      set.add(mapped);
      viewedCatsByCustomer.set(v.customerId, set);
    }
  }

  const contexts: InternalCustomerContext[] = accounts.map((acc) => {
    const safe = toSafeCustomerAccount(acc);
    const cleanPhone = normalizePhone(safe.phone);
    const loyalty = cleanPhone ? loyaltyByPhone.get(cleanPhone) : undefined;

    const customerOrders = allOrders.filter(
      (o) =>
        o.customerId === safe.id ||
        (cleanPhone.length >= 6 && normalizePhone(o.phone) === cleanPhone)
    );
    const customerInvoices =
      cleanPhone.length >= 6
        ? allInvoices.filter((inv) => normalizePhone(inv.customerPhone || '') === cleanPhone)
        : [];

    const purchasedIds: number[] = [];
    const purchasedEvents: Array<{ category: string; date: Date }> = [];
    const purchasedCategorySet = new Set<string>();
    let lastOrderDate: Date | null = null;

    for (const ord of customerOrders) {
      if (ord.status === 'ملغي') continue;
      const ordDate = ord.createdAt ? new Date(ord.createdAt) : new Date();
      if (!lastOrderDate || ordDate > lastOrderDate) {
        lastOrderDate = ordDate;
      }
      for (const it of ord.items) {
        if (it.id) purchasedIds.push(it.id);
        const cat = it.category || (it.id ? productById.get(it.id)?.category : '') || '';
        if (cat) {
          purchasedCategorySet.add(cat);
          purchasedEvents.push({ category: cat, date: ordDate });
        }
      }
    }

    for (const inv of customerInvoices) {
      const invDate = inv.createdAt
        ? new Date(inv.createdAt)
        : inv.saleDate
          ? new Date(inv.saleDate)
          : new Date();
      if (!lastOrderDate || invDate > lastOrderDate) {
        lastOrderDate = invDate;
      }
      for (const it of inv.items) {
        if (it.id) purchasedIds.push(it.id);
        const cat = it.category || (it.id ? productById.get(it.id)?.category : '') || '';
        if (cat) {
          purchasedCategorySet.add(cat);
          purchasedEvents.push({ category: cat, date: invDate });
        }
      }
    }

    const wIds = wishlistByCustomer.get(safe.id) || [];
    const vIds = viewsByCustomer.get(safe.id) || [];
    const qList = searchesByCustomer.get(safe.id) || [];
    const cVisits = visitsByCustomer.get(safe.id) || [];
    const browsedCategories = Array.from(viewedCatsByCustomer.get(safe.id) || []);

    const { recommendations } = buildPersonalizedRecommendations(
      allProducts,
      wIds,
      purchasedIds,
      vIds,
      cVisits,
      qList
    );

    const recs: CampaignRecommendedProductItem[] = recommendations.slice(0, 6).map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      category: p.category,
      price: getEffectivePrice(p),
      originalPrice: p.price,
      discountPercent: p.badge === 'عرض' ? p.discountPercent : 0,
      imageUrl: p.imageUrl,
      reason: p.matchReason,
      avgRating: p.avgRating,
      ratingCount: p.ratingCount,
    }));

    return {
      summary: {
        ...safe,
        wishlistCount: wIds.length,
        ordersCount: customerOrders.length + customerInvoices.length,
        loyaltyPoints: loyalty?.points ?? 0,
        loyaltyTier: loyalty?.tier ?? 'برونزي',
        totalSpent:
          loyalty?.totalSpent ??
          customerOrders.filter((o) => o.status !== 'ملغي').reduce((s, o) => s + o.total, 0),
        purchasedCategories: Array.from(purchasedCategorySet),
        browsedCategories,
        lastOrderAt: lastOrderDate,
        recommendedProducts: recs,
      },
      wishlistProductIds: wIds,
      purchasedEvents,
      browsedCategories,
      lastOrderDate,
    };
  });

  return { contexts, allProducts, allCoupons, allZones };
}

export async function listAdminCustomerSummaries(): Promise<AdminCustomerSummary[]> {
  try {
    const { contexts } = await buildAdminCustomerContexts();
    return contexts.map((c) => c.summary);
  } catch (error) {
    console.error('Failed to list admin customer summaries:', error);
    return [];
  }
}

export async function listCustomerEmailCampaigns(): Promise<CustomerEmailCampaign[]> {
  try {
    const rows = await db
      .select()
      .from(customerEmailCampaigns)
      .orderBy(desc(customerEmailCampaigns.id))
      .limit(100);

    return rows.map((r) => {
      let parsed: CustomerEmailCampaign['recommendedProducts'] = [];
      try {
        const raw = JSON.parse(r.recommendedProductsJson);
        if (Array.isArray(raw)) parsed = raw;
      } catch {
        parsed = [];
      }
      return {
        id: r.id,
        customerId: r.customerId,
        customerEmail: r.customerEmail,
        customerName: r.customerName,
        campaignName: r.campaignName || 'حملة مقترحات مخصصة',
        subject: r.subject,
        bodyNote: r.bodyNote || '',
        couponCode: r.couponCode || null,
        couponSummary: r.couponSummary || '',
        ruleId: r.ruleId ?? null,
        targetingSummary: r.targetingSummary || 'مختارات شخصية تلقائية',
        recommendedProducts: parsed,
        loyaltyPointsSnapshot: r.loyaltyPointsSnapshot,
        status: r.status,
        createdAt: r.createdAt,
      };
    });
  } catch (error) {
    console.error('Failed to list customer email campaigns:', error);
    return [];
  }
}

function toCampaignProductItem(
  p: Product,
  reason: string
): CampaignRecommendedProductItem {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    category: p.category,
    price: getEffectivePrice(p),
    originalPrice: p.price,
    discountPercent: p.badge === 'عرض' ? p.discountPercent : 0,
    imageUrl: p.imageUrl,
    reason,
    avgRating: p.avgRating ?? 0,
    ratingCount: p.ratingCount ?? 0,
  };
}

function resolveCampaignProducts(
  ctx: InternalCustomerContext,
  allProducts: Product[],
  options: {
    productSelectionMode?: string;
    productCategoryFilter?: string;
    minDiscountPercent?: number;
    manualProductIds?: number[];
  }
): CampaignRecommendedProductItem[] {
  const mode = options.productSelectionMode || 'smart_personalized';
  const catFilter = (options.productCategoryFilter || 'الكل').trim();
  const minDisc = Math.max(0, Number(options.minDiscountPercent) || 0);
  const inStock = allProducts.filter((p) => p.stock > 0);
  const pool = inStock.length > 0 ? inStock : allProducts;

  if (mode === 'manual_pick' && options.manualProductIds && options.manualProductIds.length > 0) {
    const prodMap = new Map(allProducts.map((p) => [p.id, p]));
    const picked = options.manualProductIds
      .map((id) => prodMap.get(id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 6)
      .map((p) =>
        toCampaignProductItem(
          p,
          p.badge === 'عرض' && p.discountPercent > 0
            ? `مختار لك · خصم ${p.discountPercent}%`
            : `مختار من تشكيلة ${p.category}`
        )
      );
    if (picked.length > 0) return picked;
  }

  if (mode === 'category_collection') {
    const filtered =
      catFilter && catFilter !== 'الكل'
        ? pool.filter((p) => p.category === catFilter)
        : pool;
    const sorted = [...filtered].sort((a, b) => {
      const aScore = (a.badge === 'عرض' ? 20 + a.discountPercent : a.badge === 'جديد' ? 15 : 0) + (a.avgRating || 0) * 3;
      const bScore = (b.badge === 'عرض' ? 20 + b.discountPercent : b.badge === 'جديد' ? 15 : 0) + (b.avgRating || 0) * 3;
      return bScore - aScore;
    });
    if (sorted.length > 0) {
      return sorted
        .slice(0, 4)
        .map((p) => toCampaignProductItem(p, `تشكيلة قسم ${p.category} · ${p.subType}`));
    }
  }

  if (mode === 'discounted_only') {
    const threshold = minDisc > 0 ? minDisc : 1;
    const discounted = pool.filter(
      (p) =>
        p.badge === 'عرض' &&
        p.discountPercent >= threshold &&
        (!catFilter || catFilter === 'الكل' || p.category === catFilter)
    );
    const sorted = [...discounted].sort((a, b) => b.discountPercent - a.discountPercent);
    if (sorted.length > 0) {
      return sorted
        .slice(0, 4)
        .map((p) => toCampaignProductItem(p, `تخفيض خاص ${p.discountPercent}%`));
    }
  }

  // Default: smart_personalized (with optional category/discount filter bias)
  let baseRecs = ctx.summary.recommendedProducts;
  if (catFilter && catFilter !== 'الكل') {
    const catMatched = baseRecs.filter((r) => r.category === catFilter);
    if (catMatched.length >= 2) {
      baseRecs = catMatched;
    } else {
      const extraFromCat = pool
        .filter((p) => p.category === catFilter)
        .slice(0, 4)
        .map((p) => toCampaignProductItem(p, `مقترح من قسم ${p.category}`));
      if (extraFromCat.length > 0) baseRecs = [...catMatched, ...extraFromCat];
    }
  }
  if (minDisc > 0) {
    const discMatched = baseRecs.filter((r) => (r.discountPercent || 0) >= minDisc);
    if (discMatched.length > 0) baseRecs = discMatched;
  }
  return baseRecs.slice(0, 4);
}

function matchesCampaignAudience(
  ctx: InternalCustomerContext,
  options: {
    customerId?: number;
    customerIds?: number[];
    includeUnsubscribed?: boolean;
    segment?: string;
    zoneId?: number | null;
    tier?: string;
    purchasedCategory?: string;
    lookbackDays?: number;
  }
): boolean {
  const c = ctx.summary;
  if (options.customerId) {
    return c.id === options.customerId;
  }
  if (options.customerIds && options.customerIds.length > 0) {
    return options.customerIds.includes(c.id);
  }
  if (!options.includeUnsubscribed && !c.emailSubscribed) {
    return false;
  }
  if (options.zoneId && options.zoneId > 0 && c.shippingZoneId !== options.zoneId) {
    return false;
  }
  if (options.tier && options.tier !== 'الكل' && c.loyaltyTier !== options.tier) {
    return false;
  }

  const days = Math.max(1, Number(options.lookbackDays) || 30);
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  if (options.purchasedCategory && options.purchasedCategory !== 'الكل') {
    const boughtCatRecently = ctx.purchasedEvents.some(
      (ev) => ev.category === options.purchasedCategory && ev.date >= cutoff
    );
    if (!boughtCatRecently) return false;
  }

  switch (options.segment) {
    case 'vip_gold_silver':
      return c.loyaltyTier === 'ذهبي' || c.loyaltyTier === 'فضي' || c.totalSpent >= 120;
    case 'with_wishlist':
      return c.wishlistCount > 0;
    case 'high_engagement':
      return c.totalVisitSeconds >= 120 || c.visitCount >= 3;
    case 'recent_buyers':
      return ctx.lastOrderDate !== null && ctx.lastOrderDate >= cutoff;
    case 'no_orders_yet':
      return c.ordersCount === 0;
    case 'all_subscribed':
    default:
      return true;
  }
}

function evaluateCustomerAgainstRule(
  ctx: InternalCustomerContext,
  rule: {
    triggerType: string;
    targetCategory: string;
    lookbackDays: number;
    targetZoneId: number | null;
    targetTier: string;
  }
): boolean {
  const c = ctx.summary;
  if (!c.emailSubscribed) return false;
  if (rule.targetZoneId && rule.targetZoneId > 0 && c.shippingZoneId !== rule.targetZoneId) {
    return false;
  }
  if (rule.targetTier && rule.targetTier !== 'الكل' && c.loyaltyTier !== rule.targetTier) {
    return false;
  }

  const days = Math.max(1, Number(rule.lookbackDays) || 30);
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const targetCat = (rule.targetCategory || 'الكل').trim();

  switch (rule.triggerType) {
    case 'purchased_category': {
      return ctx.purchasedEvents.some(
        (ev) => (targetCat === 'الكل' || ev.category === targetCat) && ev.date >= cutoff
      );
    }
    case 'abandoned_wishlist': {
      const hasWishlist = ctx.wishlistProductIds.length > 0;
      const boughtRecently = ctx.lastOrderDate !== null && ctx.lastOrderDate >= cutoff;
      return hasWishlist && !boughtRecently;
    }
    case 'high_engagement_browse': {
      const browsedMatch =
        targetCat === 'الكل'
          ? c.totalVisitSeconds >= 60 || c.visitCount >= 2
          : ctx.browsedCategories.includes(targetCat);
      const boughtCatRecently = ctx.purchasedEvents.some(
        (ev) => (targetCat === 'الكل' || ev.category === targetCat) && ev.date >= cutoff
      );
      return browsedMatch && !boughtCatRecently;
    }
    case 'dormant_vip': {
      const hasHistory = c.ordersCount > 0 || c.loyaltyPoints > 0;
      const lastActivity = c.lastVisitAt ? new Date(c.lastVisitAt) : ctx.lastOrderDate;
      return hasHistory && (!lastActivity || lastActivity <= cutoff);
    }
    case 'loyalty_tier_reward': {
      return rule.targetTier === 'الكل' ? c.loyaltyPoints > 0 : c.loyaltyTier === rule.targetTier;
    }
    default:
      return true;
  }
}

function interpolateEmailTemplate(
  template: string,
  vars: {
    customerName: string;
    couponCode: string;
    discountPercent: number;
    category: string;
    loyaltyPoints: number;
    storeName: string;
  }
): string {
  return template
    .replace(/\{اسم_العميل\}/g, vars.customerName)
    .replace(/\{كود_الخصم\}/g, vars.couponCode || '—')
    .replace(/\{نسبة_الخصم\}/g, String(vars.discountPercent || 10))
    .replace(/\{القسم\}/g, vars.category || 'المتجر')
    .replace(/\{نقاط_الولاء\}/g, String(vars.loyaltyPoints))
    .replace(/\{اسم_المتجر\}/g, vars.storeName);
}

function formatCouponSummaryText(
  coupon: typeof coupons.$inferSelect | null,
  currency: string
): string {
  if (!coupon) return '';
  const disc =
    coupon.type === 'percent' ? `خصم ${coupon.value}%` : `خصم ${coupon.value} ${currency}`;
  const minNote =
    coupon.minOrderAmount > 0 ? ` (أدنى طلب ${coupon.minOrderAmount} ${currency})` : '';
  return `كود ${coupon.code} · ${disc}${minNote}`;
}

function buildTargetingDescription(options: {
  customerId?: number;
  customerIds?: number[];
  segment?: string;
  zoneName?: string;
  tier?: string;
  purchasedCategory?: string;
  productSelectionMode?: string;
  productCategoryFilter?: string;
  minDiscountPercent?: number;
}): string {
  const parts: string[] = [];
  if (options.customerId) {
    parts.push('عميل محدد');
  } else if (options.customerIds && options.customerIds.length > 0) {
    parts.push(`${options.customerIds.length} عملاء محددين`);
  } else {
    const segLabels: Record<string, string> = {
      all_subscribed: 'جميع المشتركين',
      vip_gold_silver: 'شريحة VIP (ذهبي/فضي)',
      with_wishlist: 'أصحاب المفضلة',
      high_engagement: 'تفاعل وتصفح مرتفع',
      recent_buyers: 'المشترون مؤخراً',
      no_orders_yet: 'مسجلون بلا طلبات',
    };
    parts.push(segLabels[options.segment || 'all_subscribed'] || 'جميع المشتركين');
  }
  if (options.zoneName) parts.push(`منطقة: ${options.zoneName}`);
  if (options.tier && options.tier !== 'الكل') parts.push(`مستوى: ${options.tier}`);
  if (options.purchasedCategory && options.purchasedCategory !== 'الكل') {
    parts.push(`اشترى من: ${options.purchasedCategory}`);
  }
  if (options.productSelectionMode === 'category_collection') {
    parts.push(`كولكشن: ${options.productCategoryFilter || 'الكل'}`);
  } else if (options.productSelectionMode === 'discounted_only') {
    parts.push(`تخفيضات ≥ ${options.minDiscountPercent || 1}%`);
  } else if (options.productSelectionMode === 'manual_pick') {
    parts.push('منتجات مختارة يدوياً');
  }
  return parts.join(' · ');
}

export interface CampaignSendOptions {
  customerId?: number;
  customerIds?: number[];
  campaignName?: string;
  subject?: string;
  bodyNote?: string;
  segment?: string;
  zoneId?: number | null;
  tier?: string;
  purchasedCategory?: string;
  lookbackDays?: number;
  productSelectionMode?: string;
  productCategoryFilter?: string;
  minDiscountPercent?: number;
  manualProductIds?: number[];
  couponId?: number | null;
  couponCode?: string;
  ruleId?: number | null;
  includeUnsubscribed?: boolean;
}

export async function previewTargetedEmailCampaign(options: CampaignSendOptions): Promise<{
  matchedCount: number;
  sampleCustomers: Array<{
    id: number;
    fullName: string;
    email: string;
    loyaltyTier: string;
    loyaltyPoints: number;
    shippingZoneId: number | null;
  }>;
  sampleProducts: CampaignRecommendedProductItem[];
  couponCode: string | null;
  couponSummary: string;
  targetingSummary: string;
}> {
  const [{ contexts, allProducts, allCoupons, allZones }, settings] = await Promise.all([
    buildAdminCustomerContexts(),
    getStoreSettings(),
  ]);

  const matched = contexts.filter((ctx) => matchesCampaignAudience(ctx, options));
  const zoneName = options.zoneId
    ? allZones.find((z) => z.id === options.zoneId)?.name
    : undefined;

  const coupon =
    (options.couponId ? allCoupons.find((c) => c.id === options.couponId) : undefined) ||
    (options.couponCode
      ? allCoupons.find((c) => c.code.toUpperCase() === options.couponCode?.trim().toUpperCase())
      : undefined) ||
    null;

  const sampleCtx = matched[0] || contexts[0];
  const sampleProducts = sampleCtx
    ? resolveCampaignProducts(sampleCtx, allProducts, options)
    : allProducts
        .slice(0, 4)
        .map((p) => toCampaignProductItem(p, `تشكيلة ${p.category}`));

  return {
    matchedCount: matched.length,
    sampleCustomers: matched.slice(0, 12).map((m) => ({
      id: m.summary.id,
      fullName: m.summary.fullName,
      email: m.summary.email,
      loyaltyTier: m.summary.loyaltyTier,
      loyaltyPoints: m.summary.loyaltyPoints,
      shippingZoneId: m.summary.shippingZoneId,
    })),
    sampleProducts,
    couponCode: coupon?.code ?? null,
    couponSummary: formatCouponSummaryText(coupon, settings.currency),
    targetingSummary: buildTargetingDescription({ ...options, zoneName }),
  };
}

export async function sendPersonalizedEmailCampaign(
  options: CampaignSendOptions
): Promise<{ sentCount: number; campaigns: CustomerEmailCampaign[] }> {
  const [{ contexts, allProducts, allCoupons, allZones }, settings] = await Promise.all([
    buildAdminCustomerContexts(),
    getStoreSettings(),
  ]);

  const targets = contexts.filter((ctx) => matchesCampaignAudience(ctx, options));

  if (targets.length === 0) {
    throw new Error(
      options.customerId
        ? 'لم يتم العثور على حساب العميل المطلوب.'
        : 'لا يوجد عملاء مطابقون لمعايير الشريحة والموقع المحددة حالياً.'
    );
  }

  const coupon =
    (options.couponId ? allCoupons.find((c) => c.id === options.couponId) : undefined) ||
    (options.couponCode
      ? allCoupons.find((c) => c.code.toUpperCase() === options.couponCode?.trim().toUpperCase())
      : undefined) ||
    null;

  const couponSummary = formatCouponSummaryText(coupon, settings.currency);
  const couponDiscVal = coupon?.value ?? 10;
  const zoneName = options.zoneId
    ? allZones.find((z) => z.id === options.zoneId)?.name
    : undefined;
  const targetingSummary = buildTargetingDescription({ ...options, zoneName });
  const campaignName = options.campaignName?.trim() || 'حملة مقترحات مخصصة';

  const createdCampaigns: CustomerEmailCampaign[] = [];
  for (const ctx of targets) {
    const target = ctx.summary;
    const recs = resolveCampaignProducts(ctx, allProducts, options);

    const templateVars = {
      customerName: target.fullName,
      couponCode: coupon?.code || '',
      discountPercent: couponDiscVal,
      category:
        options.productCategoryFilter && options.productCategoryFilter !== 'الكل'
          ? options.productCategoryFilter
          : options.purchasedCategory && options.purchasedCategory !== 'الكل'
            ? options.purchasedCategory
            : recs[0]?.category || 'المتجر',
      loyaltyPoints: target.loyaltyPoints,
      storeName: settings.storeName,
    };

    const customSubject = options.subject?.trim()
      ? interpolateEmailTemplate(options.subject.trim(), templateVars)
      : coupon
        ? `مختارات لك يا ${target.fullName} مع كود خصم ${coupon.code} من ${settings.storeName}`
        : `مختارات خصيصاً لك يا ${target.fullName} من ${settings.storeName} (${target.loyaltyPoints} نقطة ولاء)`;

    const customBodyNote = options.bodyNote?.trim()
      ? interpolateEmailTemplate(options.bodyNote.trim(), templateVars)
      : coupon
        ? `استفد من كود الخصم المخصص لك (${coupon.code}) — ${couponSummary} عند التسوق من مختارات ${settings.storeName}.`
        : '';

    const [inserted] = await db
      .insert(customerEmailCampaigns)
      .values({
        customerId: target.id,
        customerEmail: target.email,
        customerName: target.fullName,
        campaignName,
        subject: customSubject,
        bodyNote: customBodyNote,
        couponCode: coupon?.code ?? null,
        couponSummary,
        ruleId: options.ruleId ?? null,
        targetingSummary,
        recommendedProductsJson: JSON.stringify(recs),
        loyaltyPointsSnapshot: target.loyaltyPoints,
        status: 'تم الإرسال',
      })
      .returning();

    createdCampaigns.push({
      id: inserted.id,
      customerId: inserted.customerId,
      customerEmail: inserted.customerEmail,
      customerName: inserted.customerName,
      campaignName: inserted.campaignName,
      subject: inserted.subject,
      bodyNote: inserted.bodyNote,
      couponCode: inserted.couponCode,
      couponSummary: inserted.couponSummary,
      ruleId: inserted.ruleId,
      targetingSummary: inserted.targetingSummary,
      recommendedProducts: recs,
      loyaltyPointsSnapshot: inserted.loyaltyPointsSnapshot,
      status: inserted.status,
      createdAt: inserted.createdAt,
    });
  }

  return { sentCount: createdCampaigns.length, campaigns: createdCampaigns };
}

// =========================================================================
// Smart Email Rules (Automated Customer Triggers Linked to Coupons)
// =========================================================================
function mapSmartRuleRow(
  r: typeof emailSmartRules.$inferSelect,
  matchingCustomersCount?: number
): EmailSmartRule {
  let manualProductIds: number[] = [];
  try {
    const parsed = JSON.parse(r.manualProductIdsJson || '[]');
    if (Array.isArray(parsed)) {
      manualProductIds = parsed.filter((id): id is number => Number.isInteger(Number(id))).map(Number);
    }
  } catch {
    manualProductIds = [];
  }
  return {
    id: r.id,
    name: r.name,
    active: r.active,
    triggerType: r.triggerType,
    targetCategory: r.targetCategory,
    lookbackDays: r.lookbackDays,
    targetZoneId: r.targetZoneId ?? null,
    targetTier: r.targetTier,
    productSelectionMode: r.productSelectionMode,
    productCategoryFilter: r.productCategoryFilter,
    minDiscountPercent: r.minDiscountPercent,
    manualProductIds,
    couponId: r.couponId ?? null,
    couponCode: r.couponCode,
    discountPercent: r.discountPercent,
    emailSubject: r.emailSubject,
    emailBody: r.emailBody,
    lastRunAt: r.lastRunAt,
    totalSentCount: r.totalSentCount,
    matchingCustomersCount,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export async function listEmailSmartRules(): Promise<EmailSmartRule[]> {
  try {
    const [rows, { contexts }] = await Promise.all([
      db.select().from(emailSmartRules).orderBy(desc(emailSmartRules.id)),
      buildAdminCustomerContexts(),
    ]);
    return rows.map((r) => {
      const matchedCount = contexts.filter((ctx) => evaluateCustomerAgainstRule(ctx, r)).length;
      return mapSmartRuleRow(r, matchedCount);
    });
  } catch (error) {
    console.error('Failed to list email smart rules:', error);
    return [];
  }
}

async function resolveOrAutoCreateRuleCoupon(input: {
  couponId?: number | null;
  couponCode?: string;
  autoCreateCoupon?: boolean;
  discountPercent?: number;
  minOrderAmount?: number;
}): Promise<{ couponId: number | null; couponCode: string; discountPercent: number }> {
  const discPct = Math.min(100, Math.max(1, Number(input.discountPercent) || 10));

  if (input.autoCreateCoupon) {
    const desiredCode = (
      input.couponCode?.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') ||
      `SMART${Math.round(discPct)}-${Math.floor(100 + Math.random() * 899)}`
    ).slice(0, 24);

    const existing = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, desiredCode))
      .limit(1);
    if (existing[0]) {
      return {
        couponId: existing[0].id,
        couponCode: existing[0].code,
        discountPercent: existing[0].value,
      };
    }

    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 90);
    const created = await createCoupon({
      code: desiredCode,
      type: 'percent',
      value: discPct,
      minOrderAmount: Math.max(0, Number(input.minOrderAmount) || 0),
      maxUses: 500,
      expiresAt: expiry.toISOString().split('T')[0],
      active: true,
    });
    return {
      couponId: created.id,
      couponCode: created.code,
      discountPercent: created.value,
    };
  }

  if (input.couponId) {
    const rows = await db
      .select()
      .from(coupons)
      .where(eq(coupons.id, input.couponId))
      .limit(1);
    if (rows[0]) {
      return {
        couponId: rows[0].id,
        couponCode: rows[0].code,
        discountPercent: rows[0].type === 'percent' ? rows[0].value : discPct,
      };
    }
  }

  if (input.couponCode && input.couponCode.trim()) {
    const cleanCode = input.couponCode.trim().toUpperCase();
    const rows = await db.select().from(coupons).where(eq(coupons.code, cleanCode)).limit(1);
    if (rows[0]) {
      return {
        couponId: rows[0].id,
        couponCode: rows[0].code,
        discountPercent: rows[0].type === 'percent' ? rows[0].value : discPct,
      };
    }
  }

  return { couponId: null, couponCode: '', discountPercent: discPct };
}

export async function createEmailSmartRule(payload: {
  name: string;
  active?: boolean;
  triggerType: string;
  targetCategory?: string;
  lookbackDays?: number;
  targetZoneId?: number | null;
  targetTier?: string;
  productSelectionMode?: string;
  productCategoryFilter?: string;
  minDiscountPercent?: number;
  manualProductIds?: number[];
  couponId?: number | null;
  couponCode?: string;
  autoCreateCoupon?: boolean;
  discountPercent?: number;
  couponMinOrder?: number;
  emailSubject?: string;
  emailBody?: string;
}): Promise<EmailSmartRule> {
  const couponInfo = await resolveOrAutoCreateRuleCoupon({
    couponId: payload.couponId,
    couponCode: payload.couponCode,
    autoCreateCoupon: payload.autoCreateCoupon,
    discountPercent: payload.discountPercent,
    minOrderAmount: payload.couponMinOrder,
  });

  const [inserted] = await db
    .insert(emailSmartRules)
    .values({
      name: payload.name.trim(),
      active: payload.active ?? true,
      triggerType: payload.triggerType,
      targetCategory: (payload.targetCategory || 'الكل').trim(),
      lookbackDays: Math.max(1, Math.min(365, Math.floor(payload.lookbackDays ?? 30))),
      targetZoneId: payload.targetZoneId ?? null,
      targetTier: (payload.targetTier || 'الكل').trim(),
      productSelectionMode: payload.productSelectionMode || 'smart_personalized',
      productCategoryFilter: (payload.productCategoryFilter || 'الكل').trim(),
      minDiscountPercent: Math.max(0, Math.min(90, Math.floor(payload.minDiscountPercent ?? 0))),
      manualProductIdsJson: JSON.stringify(payload.manualProductIds || []),
      couponId: couponInfo.couponId,
      couponCode: couponInfo.couponCode,
      discountPercent: couponInfo.discountPercent,
      emailSubject: (payload.emailSubject || '').trim(),
      emailBody: (payload.emailBody || '').trim(),
      totalSentCount: 0,
    })
    .returning();

  const { contexts } = await buildAdminCustomerContexts();
  const matched = contexts.filter((ctx) => evaluateCustomerAgainstRule(ctx, inserted)).length;
  return mapSmartRuleRow(inserted, matched);
}

export async function updateEmailSmartRule(
  id: number,
  updates: Partial<{
    name: string;
    active: boolean;
    triggerType: string;
    targetCategory: string;
    lookbackDays: number;
    targetZoneId: number | null;
    targetTier: string;
    productSelectionMode: string;
    productCategoryFilter: string;
    minDiscountPercent: number;
    manualProductIds: number[];
    couponId: number | null;
    couponCode: string;
    autoCreateCoupon: boolean;
    discountPercent: number;
    couponMinOrder: number;
    emailSubject: string;
    emailBody: string;
  }>
): Promise<EmailSmartRule | null> {
  const existingRows = await db
    .select()
    .from(emailSmartRules)
    .where(eq(emailSmartRules.id, id))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) return null;

  let couponId = existing.couponId;
  let couponCode = existing.couponCode;
  let discountPercent = existing.discountPercent;

  if (
    updates.couponId !== undefined ||
    updates.couponCode !== undefined ||
    updates.autoCreateCoupon
  ) {
    const resolved = await resolveOrAutoCreateRuleCoupon({
      couponId: updates.couponId !== undefined ? updates.couponId : existing.couponId,
      couponCode: updates.couponCode !== undefined ? updates.couponCode : existing.couponCode,
      autoCreateCoupon: updates.autoCreateCoupon,
      discountPercent:
        updates.discountPercent !== undefined ? updates.discountPercent : existing.discountPercent,
      minOrderAmount: updates.couponMinOrder,
    });
    couponId = resolved.couponId;
    couponCode = resolved.couponCode;
    discountPercent = resolved.discountPercent;
  } else if (updates.discountPercent !== undefined) {
    discountPercent = Math.min(100, Math.max(1, Number(updates.discountPercent) || 10));
  }

  const [updated] = await db
    .update(emailSmartRules)
    .set({
      name: updates.name !== undefined ? updates.name.trim() : existing.name,
      active: updates.active !== undefined ? updates.active : existing.active,
      triggerType: updates.triggerType !== undefined ? updates.triggerType : existing.triggerType,
      targetCategory:
        updates.targetCategory !== undefined ? updates.targetCategory.trim() : existing.targetCategory,
      lookbackDays:
        updates.lookbackDays !== undefined
          ? Math.max(1, Math.min(365, Math.floor(updates.lookbackDays)))
          : existing.lookbackDays,
      targetZoneId:
        updates.targetZoneId !== undefined ? updates.targetZoneId : existing.targetZoneId,
      targetTier: updates.targetTier !== undefined ? updates.targetTier.trim() : existing.targetTier,
      productSelectionMode:
        updates.productSelectionMode !== undefined
          ? updates.productSelectionMode
          : existing.productSelectionMode,
      productCategoryFilter:
        updates.productCategoryFilter !== undefined
          ? updates.productCategoryFilter.trim()
          : existing.productCategoryFilter,
      minDiscountPercent:
        updates.minDiscountPercent !== undefined
          ? Math.max(0, Math.min(90, Math.floor(updates.minDiscountPercent)))
          : existing.minDiscountPercent,
      manualProductIdsJson:
        updates.manualProductIds !== undefined
          ? JSON.stringify(updates.manualProductIds)
          : existing.manualProductIdsJson,
      couponId,
      couponCode,
      discountPercent,
      emailSubject:
        updates.emailSubject !== undefined ? updates.emailSubject.trim() : existing.emailSubject,
      emailBody: updates.emailBody !== undefined ? updates.emailBody.trim() : existing.emailBody,
      updatedAt: new Date(),
    })
    .where(eq(emailSmartRules.id, id))
    .returning();

  const { contexts } = await buildAdminCustomerContexts();
  const matched = contexts.filter((ctx) => evaluateCustomerAgainstRule(ctx, updated)).length;
  return mapSmartRuleRow(updated, matched);
}

export async function deleteEmailSmartRuleById(id: number): Promise<boolean> {
  const deleted = await db
    .delete(emailSmartRules)
    .where(eq(emailSmartRules.id, id))
    .returning();
  return deleted.length > 0;
}

export async function executeEmailSmartRule(id: number): Promise<{
  sentCount: number;
  campaigns: CustomerEmailCampaign[];
  rule: EmailSmartRule;
}> {
  const rows = await db
    .select()
    .from(emailSmartRules)
    .where(eq(emailSmartRules.id, id))
    .limit(1);
  const rule = rows[0];
  if (!rule) {
    throw new Error('القاعدة الذكية غير موجودة.');
  }
  if (!rule.active) {
    throw new Error('هذه القاعدة متوقفة حالياً — قم بتفعيلها أولاً لتشغيل الإرسال.');
  }

  const { contexts } = await buildAdminCustomerContexts();
  const matchedIds = contexts
    .filter((ctx) => evaluateCustomerAgainstRule(ctx, rule))
    .map((ctx) => ctx.summary.id);

  if (matchedIds.length === 0) {
    throw new Error('لا يوجد عملاء مطابقون لشروط هذه القاعدة حالياً.');
  }

  let manualProductIds: number[] = [];
  try {
    const parsed = JSON.parse(rule.manualProductIdsJson || '[]');
    if (Array.isArray(parsed)) manualProductIds = parsed.map(Number);
  } catch {
    manualProductIds = [];
  }

  const sendResult = await sendPersonalizedEmailCampaign({
    customerIds: matchedIds,
    campaignName: rule.name,
    subject: rule.emailSubject || undefined,
    bodyNote: rule.emailBody || undefined,
    productSelectionMode: rule.productSelectionMode,
    productCategoryFilter: rule.productCategoryFilter,
    minDiscountPercent: rule.minDiscountPercent,
    manualProductIds,
    couponId: rule.couponId,
    couponCode: rule.couponCode || undefined,
    ruleId: rule.id,
  });

  const [updatedRule] = await db
    .update(emailSmartRules)
    .set({
      lastRunAt: new Date(),
      totalSentCount: rule.totalSentCount + sendResult.sentCount,
      updatedAt: new Date(),
    })
    .where(eq(emailSmartRules.id, rule.id))
    .returning();

  return {
    sentCount: sendResult.sentCount,
    campaigns: sendResult.campaigns,
    rule: mapSmartRuleRow(updatedRule, matchedIds.length),
  };
}

// =========================================================================
// Storefront Promotional Ad Zones (Fixed Slots + Hero Slider)
// =========================================================================
export async function listStoreAds(activeOnly = false): Promise<StoreAd[]> {
  try {
    const query = activeOnly
      ? db
          .select()
          .from(storeAds)
          .where(eq(storeAds.active, true))
          .orderBy(asc(storeAds.sortOrder), asc(storeAds.id))
      : db.select().from(storeAds).orderBy(asc(storeAds.sortOrder), asc(storeAds.id));
    return await query;
  } catch (error) {
    console.error('Failed to list store ads:', error);
    return [];
  }
}

export async function createStoreAd(data: {
  slot: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  imageUrl: string;
  ctaText?: string;
  linkType: string;
  targetProductId?: number | null;
  targetSection?: string;
  active?: boolean;
  sortOrder?: number;
}): Promise<StoreAd> {
  const inserted = await db
    .insert(storeAds)
    .values({
      slot: data.slot,
      title: data.title.trim(),
      subtitle: (data.subtitle || '').trim(),
      badgeText: (data.badgeText || '').trim(),
      imageUrl: data.imageUrl.trim(),
      ctaText: (data.ctaText || 'تسوق الآن').trim(),
      linkType: data.linkType || 'section',
      targetProductId: data.linkType === 'product' && data.targetProductId ? data.targetProductId : null,
      targetSection: (data.targetSection || 'offers').trim(),
      active: data.active ?? true,
      sortOrder: Number.isFinite(data.sortOrder) ? Number(data.sortOrder) : 0,
    })
    .returning();
  return inserted[0];
}

export async function updateStoreAd(
  id: number,
  updates: Partial<{
    slot: string;
    title: string;
    subtitle: string;
    badgeText: string;
    imageUrl: string;
    ctaText: string;
    linkType: string;
    targetProductId: number | null;
    targetSection: string;
    active: boolean;
    sortOrder: number;
  }>
): Promise<StoreAd | null> {
  const rows = await db.select().from(storeAds).where(eq(storeAds.id, id)).limit(1);
  const existing = rows[0];
  if (!existing) return null;

  const nextLinkType = updates.linkType !== undefined ? updates.linkType : existing.linkType;
  const nextTargetProd =
    nextLinkType === 'product'
      ? updates.targetProductId !== undefined
        ? updates.targetProductId
        : existing.targetProductId
      : null;

  const updated = await db
    .update(storeAds)
    .set({
      slot: updates.slot !== undefined ? updates.slot : existing.slot,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      subtitle: updates.subtitle !== undefined ? updates.subtitle.trim() : existing.subtitle,
      badgeText: updates.badgeText !== undefined ? updates.badgeText.trim() : existing.badgeText,
      imageUrl: updates.imageUrl !== undefined ? updates.imageUrl.trim() : existing.imageUrl,
      ctaText: updates.ctaText !== undefined ? updates.ctaText.trim() : existing.ctaText,
      linkType: nextLinkType,
      targetProductId: nextTargetProd,
      targetSection:
        updates.targetSection !== undefined ? updates.targetSection.trim() : existing.targetSection,
      active: updates.active !== undefined ? updates.active : existing.active,
      sortOrder:
        updates.sortOrder !== undefined ? Number(updates.sortOrder) || 0 : existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(storeAds.id, id))
    .returning();
  return updated[0] || null;
}

export async function deleteStoreAdById(id: number): Promise<boolean> {
  const deleted = await db.delete(storeAds).where(eq(storeAds.id, id)).returning();
  return deleted.length > 0;
}


