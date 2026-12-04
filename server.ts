import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { z } from 'zod';
import {
  type AuthRequest,
  type CustomerAuthRequest,
  buildEnvAdminAccount,
  hasEnvAdminConfigured,
  optionalCustomerAuth,
  requireAuth,
  requireCustomerAuth,
  requirePermission,
  signCustomerToken,
  signStaffToken,
  toSafeStaffAccount,
  verifyEnvAdminCredentials,
  verifyPassword,
} from './src/middleware/auth.ts';
import {
  addAgentSupportMessage,
  addCustomerSupportMessage,
  adjustLoyaltyCustomer,
  countStaffAccounts,
  createBranch,
  createCoupon,
  createCustomerAccount,
  createDeliveryDriver,
  createDeliveryZone,
  createEmailSmartRule,
  createInvoiceReturn,
  createLoyaltyCustomer,
  createOnlineOrder,
  createPosCheckout,
  createPosTerminal,
  createProduct,
  createProductColor,
  createSizeGroup,
  createStaffAccount,
  createStoreAd,
  createTransaction,
  deleteBranchById,
  deleteCouponById,
  deleteDeliveryDriverById,
  deleteDeliveryZoneById,
  deleteEmailSmartRuleById,
  deleteInvoiceById,
  deleteLoyaltyCustomerById,
  deletePosTerminalById,
  deleteProductById,
  deleteProductColorById,
  deleteSizeGroupById,
  deleteStaffAccountById,
  deleteStoreAdById,
  ensureInitialData,
  executeEmailSmartRule,
  findCustomerRowByEmail,
  findLoyaltyCustomerByPhone,
  findProductByBarcodeOrCode,
  findStaffRowByUsername,
  getCustomerProfileData,
  getDailySalesReport,
  getEnvAdminDisplay,
  getInvoiceScopeById,
  getOrCreateSupportSession,
  getSalesAnalytics,
  getSeoSettings,
  getStoreSettings,
  getSupportSessionByKey,
  listAdminCustomerSummaries,
  listBranches,
  listCoupons,
  listCustomerEmailCampaigns,
  listDeliveryDrivers,
  listDeliveryZones,
  listEmailSmartRules,
  listInvoiceReturns,
  listInvoices,
  listLoyaltyCustomers,
  listOnlineOrders,
  listPosTerminals,
  listProductColors,
  listProductReviews,
  listProducts,
  listSizeGroups,
  listStaffAccounts,
  listStoreAds,
  listSupportSessions,
  listTransactions,
  previewTargetedEmailCampaign,
  quickRestockProduct,
  recordCustomerLoginVisit,
  recordCustomerVisitHeartbeat,
  recordProductAnalyticsEvent,
  sendPersonalizedEmailCampaign,
  setSupportSessionModeByKey,
  toggleCustomerWishlistItem,
  trackCustomerOrder,
  trackGuestOrder,
  transferBranchStock,
  updateBranch,
  updateCoupon,
  updateCustomerProfile,
  updateDeliveryDriver,
  updateDeliveryZone,
  updateEmailSmartRule,
  updateEnvAdminDisplay,
  updateHeroContent,
  updateOnlineOrder,
  updatePosTerminal,
  updateProduct,
  updateProductColor,
  updateSeoSettings,
  updateSizeGroup,
  updateStaffAccount,
  updateStaffSelfProfile,
  updateStoreAd,
  updateStoreNavigation,
  updateStoreSettings,
  updateSupportSessionAdmin,
  upsertCustomerProductReview,
  validateCouponForSubtotal,
} from './src/db/repository.ts';
import {
  ALL_PERMISSIONS,
  STORE_SECTION_ROUTES,
  filterBranchesForStaff,
  filterTerminalsForStaff,
  getResolvedSectionRoutes,
  getStaffAllowedBranchIds,
  getStaffAllowedTerminalIds,
  isBranchAllowedForStaff,
  isTerminalAllowedForStaff,
} from './src/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));

// Confined uploads directory for device-uploaded product images
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.jpg';
    const randomId = crypto.randomBytes(8).toString('hex');
    cb(null, `prod_${Date.now()}_${randomId}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('صيغة الصورة غير مدعومة. يرجى رفع JPG أو PNG أو WEBP.'));
    }
  },
});

app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'مسار ملف غير صالح' });
  }
  if (!fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'الصورة غير موجودة' });
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.sendFile(resolved);
});

// Lazy one-time database seed guard (runs on first request, never at startup)
let seedPromise: Promise<void> | null = null;
async function ensureSeededOnce() {
  if (!seedPromise) {
    seedPromise = ensureInitialData().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

function resolveCanonicalOrigin(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && (envUrl.startsWith('https://') || envUrl.startsWith('http://'))) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// =========================================================================
// Validation Schemas
// =========================================================================
const safeImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (val) =>
      val.startsWith('/uploads/') ||
      val.startsWith('/src/assets/images/') ||
      val.startsWith('/assets/') ||
      val.startsWith('https://') ||
      val.startsWith('http://'),
    'رابط الصورة غير صالح'
  );

const permissionsSchema = z.object({
  viewAnalytics: z.boolean(),
  usePos: z.boolean(),
  manageInventory: z.boolean(),
  manageDelivery: z.boolean(),
  manageLoyalty: z.boolean(),
  manageSupport: z.boolean(),
  viewFinancials: z.boolean(),
  viewInvoices: z.boolean(),
  deleteInvoices: z.boolean(),
  manageSeo: z.boolean(),
  manageBranches: z.boolean().optional().default(false),
  manageStaff: z.boolean(),
  manageSettings: z.boolean(),
});

const productVariantSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  size: z.string().trim().min(1).max(30),
  color: z.string().trim().min(1).max(50),
  colorHex: z.string().trim().max(20).optional().default('#1E293B'),
  sku: z.string().trim().max(60).optional().default(''),
  price: z.coerce.number().min(0.01),
  discountPercent: z.coerce.number().min(0).max(95).optional().default(0),
  stock: z.coerce.number().int().min(0),
});

const productPayloadSchema = z.object({
  code: z.string().trim().min(2).max(40),
  barcode: z.string().trim().min(3).max(60),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(50),
  subType: z.string().trim().min(1).max(60),
  size: z.string().trim().min(1).max(80),
  color: z.string().trim().min(1).max(160),
  cost: z.coerce.number().min(0),
  price: z.coerce.number().min(0.01),
  stock: z.coerce.number().int().min(0),
  badge: z.enum(['عادي', 'جديد', 'عرض']).default('عادي'),
  discountPercent: z.coerce.number().min(0).max(95).default(0),
  imageUrl: safeImageUrlSchema,
  details: z.string().trim().max(4000).optional().default(''),
  syncAccounting: z.boolean().optional(),
  branchId: z.coerce.number().int().positive().optional(),
  variants: z.array(productVariantSchema).optional(),
});

const onlineOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  address: z.string().trim().min(4).max(240),
  deliveryZoneId: z.coerce.number().int().positive().optional(),
  deliveryFee: z.coerce.number().min(0).max(500).optional(),
  couponCode: z.string().trim().max(40).optional(),
  redeemPoints: z.coerce.number().int().min(0).max(1000000).optional().default(0),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        variantId: z.coerce.number().int().positive().optional(),
        qty: z.coerce.number().int().min(1).max(99),
      })
    )
    .min(1),
});

const posCheckoutSchema = z.object({
  customerName: z.string().trim().max(120).optional().default(''),
  customerPhone: z.string().trim().max(30).optional().default(''),
  paymentMethod: z.string().trim().min(2).max(60),
  discountType: z.enum(['fixed', 'percent']).optional().default('fixed'),
  discountValue: z.coerce.number().min(0).optional(),
  discount: z.coerce.number().min(0).optional().default(0),
  couponCode: z.string().trim().max(40).optional(),
  redeemPoints: z.coerce.number().int().min(0).max(1000000).optional().default(0),
  branchId: z.coerce.number().int().positive().optional(),
  posTerminalId: z.coerce.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        variantId: z.coerce.number().int().positive().optional(),
        qty: z.coerce.number().int().min(1).max(99),
      })
    )
    .min(1),
});

const invoiceReturnPayloadSchema = z.object({
  items: z
    .array(
      z.object({
        itemIndex: z.coerce.number().int().min(0),
        qty: z.coerce.number().int().positive().max(999),
      })
    )
    .min(1, 'يرجى تحديد منتج واحد على الأقل للإرجاع'),
  refundMethod: z.string().trim().min(2).max(60),
  reason: z.string().trim().max(300).optional().default(''),
  restockInventory: z.boolean().optional().default(true),
  refundAmount: z.coerce.number().positive().optional(),
});

const transactionSchema = z.object({
  type: z.enum(['وارد', 'صادر']),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(240),
  amount: z.coerce.number().positive(),
  branchId: z.coerce.number().int().positive().nullable().optional(),
  posTerminalId: z.coerce.number().int().positive().nullable().optional(),
});

const settingsSchema = z.object({
  storeName: z.string().trim().min(2).max(80),
  currency: z.string().trim().min(1).max(12),
  lowStockThreshold: z.coerce.number().int().min(1).max(500),
  quickRestockAmount: z.coerce.number().int().min(1).max(10000).optional(),
  receiptFooter: z.string().trim().max(300),
  freeDeliveryThreshold: z.coerce.number().min(0).max(100000).optional(),
  loyaltyPointsPerCurrency: z.coerce.number().min(0).max(1000).optional(),
  loyaltyPointValue: z.coerce.number().min(0.001).max(1000).optional(),
  loyaltyMinRedeem: z.coerce.number().int().min(1).max(100000).optional(),
});

const couponCreateSchema = z.object({
  code: z.string().trim().min(2).max(32),
  type: z.enum(['percent', 'fixed']),
  value: z.coerce.number().positive().max(100000),
  minOrderAmount: z.coerce.number().min(0).max(100000).default(0),
  maxUses: z.coerce.number().int().min(1).max(100000).default(100),
  expiresAt: z.string().trim().max(20).optional().nullable(),
  active: z.boolean().optional().default(true),
});

const driverCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(30),
  vehicleType: z.enum(['سيارة', 'دراجة']),
  vehicleDetails: z.string().trim().max(120).optional().default(''),
  status: z.enum(['متاح', 'في مهمة', 'غير متاح']).optional().default('متاح'),
});

const deliveryZoneCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  fee: z.coerce.number().min(0).max(5000),
  estimatedTime: z.string().trim().min(2).max(60).default('30 - 45 دقيقة'),
  vehiclePreference: z.enum(['دراجة', 'سيارة', 'الكل']).default('الكل'),
  active: z.boolean().optional().default(true),
});

// =========================================================================
// SEO Crawlers: /robots.txt & /sitemap.xml
// =========================================================================
app.get('/robots.txt', async (req, res) => {
  try {
    await ensureSeededOnce();
    const seo = await getSeoSettings();
    const origin = resolveCanonicalOrigin(req);
    const disallowAll = seo.robotsDirective.toLowerCase().includes('noindex');
    const lines = disallowAll
      ? ['User-agent: *', 'Disallow: /', '']
      : [
          'User-agent: *',
          'Allow: /',
          'Disallow: /admin',
          'Disallow: /api/',
          `Sitemap: ${origin}/sitemap.xml`,
          '',
        ];
    res.type('text/plain').send(lines.join('\n'));
  } catch (error) {
    console.error('robots.txt error:', error);
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\n');
  }
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    await ensureSeededOnce();
    const [productsList, storeSettingsRow] = await Promise.all([
      listProducts(),
      getStoreSettings(),
    ]);
    const origin = resolveCanonicalOrigin(req);
    const today = new Date().toISOString().split('T')[0];

    const resolvedRoutes = getResolvedSectionRoutes(storeSettingsRow);
    const sectionUrls = resolvedRoutes.map(
      (route) => `  <url>
    <loc>${escapeXml(`${origin}${route.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route.path === '/' ? 'daily' : 'weekly'}</changefreq>
    <priority>${route.path === '/' ? '1.0' : '0.85'}</priority>
  </url>`
    );

    const productUrls = productsList.map(
      (p) => `  <url>
    <loc>${escapeXml(`${origin}/product/${encodeURIComponent(p.code)}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.75</priority>
  </url>`
    );

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...sectionUrls, ...productUrls].join('\n')}
</urlset>`;

    res.type('application/xml').send(xml);
  } catch (error) {
    console.error('sitemap.xml error:', error);
    res.status(500).send('Unable to generate sitemap');
  }
});

// =========================================================================
// Custom Username & Password Authentication (Replaces Google Sign-In)
// =========================================================================
app.get('/api/auth/status', async (_req, res) => {
  try {
    await ensureSeededOnce();
    const staffCount = await countStaffAccounts();
    res.json({
      hasAdminAccount: staffCount > 0,
      envAdminConfigured: hasEnvAdminConfigured(),
    });
  } catch (error) {
    console.error('Auth status error:', error);
    res.status(500).json({ error: 'تعذر التحقق من حالة الحسابات.' });
  }
});

app.post('/api/auth/setup-admin', async (req, res) => {
  try {
    await ensureSeededOnce();
    const existingCount = await countStaffAccounts();
    if (existingCount > 0) {
      return res.status(409).json({
        error: 'تم إعداد حساب المدير العام مسبقاً. يرجى تسجيل الدخول باسم المستخدم وكلمة المرور.',
      });
    }

    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3, 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل')
        .max(32)
        .regex(/^[a-zA-Z0-9._-]+$/, 'يسمح بالأحرف الإنجليزية والأرقام والرموز . _ - فقط'),
      password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(128),
      fullName: z.string().trim().min(2).max(80),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'يرجى التحقق من البيانات المدخلة.',
      });
    }

    const account = await createStaffAccount({
      username: parsed.data.username,
      password: parsed.data.password,
      fullName: parsed.data.fullName,
      role: 'مدير النظام',
      permissions: { ...ALL_PERMISSIONS },
      isOwner: true,
    });

    const token = signStaffToken({
      sub: account.id,
      username: account.username,
    });

    res.status(201).json({ token, user: account });
  } catch (error) {
    console.error('Setup admin error:', error);
    const message = error instanceof Error ? error.message : 'تعذر إنشاء حساب المدير العام.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      username: z.string().trim().min(1).max(64),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
    }

    const { username, password } = parsed.data;

    // 1. Optional environment-configured owner admin override
    if (verifyEnvAdminCredentials(username, password)) {
      const display = await getEnvAdminDisplay();
      const envAdmin = buildEnvAdminAccount(display);
      const token = signStaffToken({
        sub: 0,
        username: envAdmin.username,
        isEnvAdmin: true,
      });
      return res.json({ token, user: envAdmin });
    }

    // 2. Database staff accounts (scrypt + timingSafeEqual)
    const row = await findStaffRowByUsername(username);
    if (!row || !verifyPassword(password, row.passwordHash)) {
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    }

    if (!row.active) {
      return res.status(403).json({ error: 'تم تعطيل هذا الحساب. يرجى مراجعة المدير العام.' });
    }

    const safeUser = toSafeStaffAccount(row);
    const token = signStaffToken({
      sub: safeUser.id,
      username: safeUser.username,
    });

    return res.json({ token, user: safeUser });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'تعذر إتمام تسجيل الدخول حالياً.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.staffUser });
});

app.post('/api/auth/me/avatar', requireAuth, (req: AuthRequest, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'فشل رفع الصورة الشخصية' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم اختيار ملف صورة' });
    }
    res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
  });
});

app.patch('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2, 'الاسم يجب أن يكون حرفين على الأقل').max(80),
      avatarUrl: safeImageUrlSchema.or(z.literal('')).optional(),
      currentPassword: z.string().max(128).optional().or(z.literal('')),
      newPassword: z.string().max(128).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'البيانات المدخلة غير صالحة.',
      });
    }

    const currentUser = req.staffUser;
    if (!currentUser) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
    }

    if (currentUser.id === 0) {
      if (parsed.data.newPassword && parsed.data.newPassword.trim().length > 0) {
        return res.status(400).json({
          error: 'كلمة مرور حساب النظام الافتراضي تُدار من إعدادات الخادم، يمكنك تعديل الاسم والصورة فقط.',
        });
      }
      const display = await updateEnvAdminDisplay({
        fullName: parsed.data.fullName,
        avatarUrl: parsed.data.avatarUrl,
      });
      return res.json({ user: buildEnvAdminAccount(display) });
    }

    const updated = await updateStaffSelfProfile(currentUser.id, {
      fullName: parsed.data.fullName,
      avatarUrl: parsed.data.avatarUrl,
      currentPassword: parsed.data.currentPassword || undefined,
      newPassword: parsed.data.newPassword || undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: 'الحساب غير موجود.' });
    }
    return res.json({ user: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذر تحديث البيانات الشخصية.';
    return res.status(400).json({ error: message });
  }
});

// =========================================================================
// Public Storefront API Routes
// =========================================================================
app.get('/api/store/bootstrap', async (_req, res) => {
  try {
    await ensureSeededOnce();
    const [productsList, settings, zonesList, seo, sizeGroupsList, productColorsList, adsList] =
      await Promise.all([
        listProducts(),
        getStoreSettings(),
        listDeliveryZones(),
        getSeoSettings(),
        listSizeGroups(),
        listProductColors(),
        listStoreAds(true),
      ]);
    res.json({
      products: productsList,
      settings,
      deliveryZones: zonesList.filter((z) => z.active),
      seo,
      sizeGroups: sizeGroupsList,
      productColors: productColorsList,
      storeAds: adsList,
    });
  } catch (error: unknown) {
    console.error('Store bootstrap error:', error);
    res.status(500).json({ error: 'تعذر تحميل بيانات المتجر حالياً.' });
  }
});

app.post('/api/store/analytics/track', optionalCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      eventType: z.enum(['view', 'search']),
      productId: z.coerce.number().int().positive().optional(),
      searchQuery: z.string().trim().min(2).max(120).optional(),
      category: z.string().trim().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false });
    }
    await recordProductAnalyticsEvent({
      ...parsed.data,
      customerId: req.customerUser?.id ?? null,
    });
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

// =========================================================================
// Customer Accounts (Sign-Up, Sign-In, Visit Duration, Wishlist, Shipping, Recommendations)
// =========================================================================
app.post('/api/customer/register', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح').max(120),
      password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(128),
      fullName: z.string().trim().min(2, 'يرجى إدخال الاسم الكامل').max(100),
      phone: z.string().trim().max(30).optional().default(''),
      shippingAddress: z.string().trim().max(240).optional().default(''),
      shippingZoneId: z.coerce.number().int().positive().nullable().optional(),
      emailSubscribed: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'يرجى التحقق من بيانات إنشاء الحساب.',
      });
    }

    const account = await createCustomerAccount(parsed.data);
    const token = signCustomerToken({ sub: account.id, email: account.email });
    const profile = await getCustomerProfileData(account.id);
    res.status(201).json({ token, profile });
  } catch (error) {
    console.error('Customer register error:', error);
    const message = error instanceof Error ? error.message : 'تعذر إنشاء حساب العميل.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/customer/login', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح').max(120),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    }

    const row = await findCustomerRowByEmail(parsed.data.email);
    if (!row || !verifyPassword(parsed.data.password, row.passwordHash)) {
      return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
    }

    await recordCustomerLoginVisit(row.id);
    const token = signCustomerToken({ sub: row.id, email: row.email });
    const profile = await getCustomerProfileData(row.id);
    res.json({ token, profile });
  } catch (error) {
    console.error('Customer login error:', error);
    res.status(500).json({ error: 'تعذر تسجيل الدخول حالياً.' });
  }
});

app.get('/api/customer/me', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const profile = await getCustomerProfileData(req.customerUser!.id);
    if (!profile) {
      return res.status(404).json({ error: 'حساب العميل غير موجود.' });
    }
    res.json({ profile });
  } catch (error) {
    console.error('Customer profile fetch error:', error);
    res.status(500).json({ error: 'تعذر تحميل بيانات حسابك.' });
  }
});

app.put('/api/customer/profile', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().max(30).default(''),
      shippingAddress: z.string().trim().max(240).default(''),
      shippingZoneId: z.coerce.number().int().positive().nullable().optional(),
      emailSubscribed: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات تحديث الحساب غير صالحة.' });
    }
    const updated = await updateCustomerProfile(req.customerUser!.id, parsed.data);
    if (!updated) {
      return res.status(404).json({ error: 'حساب العميل غير موجود.' });
    }
    const profile = await getCustomerProfileData(req.customerUser!.id);
    res.json({ profile });
  } catch (error) {
    console.error('Customer profile update error:', error);
    res.status(500).json({ error: 'تعذر تحديث بيانات الشحن والحساب.' });
  }
});

app.post('/api/customer/wishlist/toggle', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      productId: z.coerce.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
    }
    const result = await toggleCustomerWishlistItem(req.customerUser!.id, parsed.data.productId);
    const profile = await getCustomerProfileData(req.customerUser!.id);
    res.json({ added: result.added, wishlistIds: result.wishlistIds, profile });
  } catch (error) {
    console.error('Customer wishlist toggle error:', error);
    res.status(500).json({ error: 'تعذر تحديث قائمة المفضلة.' });
  }
});

app.post('/api/customer/visit-heartbeat', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    const schema = z.object({
      seconds: z.coerce.number().int().min(1).max(120),
      sectionPath: z.string().trim().max(120).optional().default('/'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false });
    }
    const totalVisitSeconds = await recordCustomerVisitHeartbeat(
      req.customerUser!.id,
      parsed.data.seconds,
      parsed.data.sectionPath
    );
    res.json({ ok: true, totalVisitSeconds });
  } catch {
    res.json({ ok: false });
  }
});

// =========================================================================
// Product Ratings & Reviews + Signed-In Customer Order Tracking
// =========================================================================
app.get('/api/store/products/:id/reviews', async (req, res) => {
  try {
    await ensureSeededOnce();
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
    }
    const data = await listProductReviews(productId);
    res.json(data);
  } catch (error) {
    console.error('Product reviews fetch error:', error);
    res.status(500).json({ error: 'تعذر تحميل تقييمات المنتج.' });
  }
});

app.post(
  '/api/customer/products/:id/reviews',
  requireCustomerAuth,
  async (req: CustomerAuthRequest, res) => {
    try {
      await ensureSeededOnce();
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
      }
      const schema = z.object({
        rating: z.coerce.number().int().min(1, 'التقييم من 1 إلى 5 نجوم').max(5),
        comment: z.string().trim().max(600).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'بيانات التقييم غير صالحة.',
        });
      }

      const result = await upsertCustomerProductReview({
        productId,
        customerId: req.customerUser!.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      });

      const profile = await getCustomerProfileData(req.customerUser!.id);
      res.status(201).json({ ...result, profile });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'تعذر حفظ التقييم.';
      if (msg.includes('شراء')) {
        return res.status(403).json({ error: msg });
      }
      res.status(400).json({ error: msg });
    }
  }
);

app.get(
  '/api/customer/orders/track/:orderNumber',
  requireCustomerAuth,
  async (req: CustomerAuthRequest, res) => {
    try {
      await ensureSeededOnce();
      const orderNumber = String(req.params.orderNumber || '').trim();
      if (!orderNumber || orderNumber.length > 40) {
        return res.status(400).json({ error: 'يرجى إدخال رقم طلب صحيح.' });
      }
      const outcome = await trackCustomerOrder(req.customerUser!.id, orderNumber);
      if (outcome.status === 'not_found') {
        return res.status(404).json({ error: `لم يتم العثور على طلب بالرقم ${orderNumber.toUpperCase()}.` });
      }
      if (outcome.status === 'forbidden') {
        return res.status(403).json({
          error: 'هذا الطلب غير مرتبط بحسابك الحالي. تأكد من رقم الطلب أو رقم الهاتف المسجل في حسابك.',
        });
      }
      res.json({ tracking: outcome.tracking });
    } catch (error) {
      console.error('Track order error:', error);
      res.status(500).json({ error: 'تعذر تتبع الطلب حالياً.' });
    }
  }
);

app.post('/api/store/orders/track-guest', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      orderNumber: z.string().trim().min(2).max(40),
      phone: z.string().trim().min(6).max(30),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى إدخال رقم الطلب ورقم الهاتف بشكل صحيح.' });
    }
    const outcome = await trackGuestOrder(parsed.data.orderNumber, parsed.data.phone);
    if (outcome.status === 'not_found') {
      return res.status(404).json({ error: `لم يتم العثور على طلب بالرقم ${parsed.data.orderNumber.toUpperCase()}.` });
    }
    if (outcome.status === 'forbidden') {
      return res.status(403).json({
        error: 'رقم الهاتف المدخل لا يطابق رقم الهاتف المسجل في هذا الطلب.',
      });
    }
    res.json({ tracking: outcome.tracking });
  } catch (error) {
    console.error('Guest track order error:', error);
    res.status(500).json({ error: 'تعذر تتبع الطلب حالياً.' });
  }
});

app.post('/api/store/coupons/validate', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      code: z.string().trim().min(1).max(40),
      subtotal: z.coerce.number().min(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ valid: false, error: 'يرجى إدخال رمز كوبون صالح.' });
    }
    const result = await validateCouponForSubtotal(parsed.data.code, parsed.data.subtotal);
    if (!result.valid) {
      return res.status(400).json({ valid: false, error: result.message });
    }
    res.json({
      valid: true,
      coupon: {
        id: result.coupon.id,
        code: result.coupon.code,
        type: result.coupon.type,
        value: result.coupon.value,
        minOrderAmount: result.coupon.minOrderAmount,
      },
      discountAmount: result.discountAmount,
      message: result.message,
    });
  } catch (error: unknown) {
    console.error('Coupon validate error:', error);
    res.status(500).json({ valid: false, error: 'تعذر التحقق من الكوبون حالياً.' });
  }
});

app.post('/api/store/loyalty/lookup', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({ phone: z.string().trim().min(6).max(30) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى إدخال رقم هاتف صالح.' });
    }
    const [customer, settings] = await Promise.all([
      findLoyaltyCustomerByPhone(parsed.data.phone),
      getStoreSettings(),
    ]);
    if (!customer) {
      return res.json({ found: false, points: 0, tier: 'برونزي' });
    }
    res.json({
      found: true,
      customer: {
        fullName: customer.fullName,
        points: customer.points,
        tier: customer.tier,
        redeemableValue: Number((customer.points * settings.loyaltyPointValue).toFixed(2)),
        minRedeem: settings.loyaltyMinRedeem,
        pointValue: settings.loyaltyPointValue,
      },
    });
  } catch (error: unknown) {
    console.error('Loyalty lookup error:', error);
    res.status(500).json({ error: 'تعذر الاستعلام عن نقاط الولاء.' });
  }
});

app.post('/api/store/orders', optionalCustomerAuth, async (req: CustomerAuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const parsed = onlineOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات الطلب غير مكتملة أو غير صالحة.' });
    }
    const order = await createOnlineOrder({
      ...parsed.data,
      customerId: req.customerUser?.id ?? null,
    });
    res.status(201).json({ order });
  } catch (error: unknown) {
    console.error('Create online order error:', error);
    const message = error instanceof Error ? error.message : 'تعذر إرسال الطلب.';
    res.status(400).json({ error: message });
  }
});

// =========================================================================
// Public Storefront Support Chat Routes
// =========================================================================
app.post('/api/support/sessions', async (req, res) => {
  try {
    await ensureSeededOnce();
    const schema = z.object({
      sessionKey: z.string().trim().max(64).optional(),
      customerName: z.string().trim().max(80).optional(),
      customerPhone: z.string().trim().max(30).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات المحادثة غير صالحة.' });
    }
    const session = await getOrCreateSupportSession(parsed.data);
    res.json({ session });
  } catch (error) {
    console.error('Create support session error:', error);
    res.status(500).json({ error: 'تعذر بدء محادثة الدعم.' });
  }
});

app.get('/api/support/sessions/:sessionKey', async (req, res) => {
  try {
    await ensureSeededOnce();
    const key = String(req.params.sessionKey || '').trim();
    if (!key) return res.status(400).json({ error: 'معرّف المحادثة غير صالح.' });
    const session = await getSupportSessionByKey(key);
    if (!session) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    res.json({ session });
  } catch (error) {
    console.error('Get support session error:', error);
    res.status(500).json({ error: 'تعذر تحميل سجل المحادثة.' });
  }
});

app.post('/api/support/sessions/:sessionKey/messages', async (req, res) => {
  try {
    await ensureSeededOnce();
    const key = String(req.params.sessionKey || '').trim();
    const schema = z.object({
      content: z.string().trim().min(1).max(1000),
      customerName: z.string().trim().max(80).optional(),
      customerPhone: z.string().trim().max(30).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى كتابة رسالة صالحة.' });
    }
    const session = await addCustomerSupportMessage(
      key,
      parsed.data.content,
      parsed.data.customerName,
      parsed.data.customerPhone
    );
    if (!session) {
      return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    }
    res.status(201).json({ session });
  } catch (error) {
    console.error('Send customer support message error:', error);
    res.status(500).json({ error: 'تعذر إرسال الرسالة.' });
  }
});

app.patch('/api/support/sessions/:sessionKey/mode', async (req, res) => {
  try {
    await ensureSeededOnce();
    const key = String(req.params.sessionKey || '').trim();
    const schema = z.object({ mode: z.enum(['bot', 'human']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'وضع الدردشة غير صالح.' });
    }
    const session = await setSupportSessionModeByKey(key, parsed.data.mode);
    if (!session) {
      return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    }
    res.json({ session });
  } catch (error) {
    console.error('Switch support mode error:', error);
    res.status(500).json({ error: 'تعذر تحويل وضع المحادثة.' });
  }
});

// =========================================================================
// Protected Admin & POS API Routes (Custom Auth + Granular RBAC)
// =========================================================================
app.get('/api/admin/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const perms = req.permissions!;
    const currentUser = req.staffUser!;

    const [branchesList, posTerminalsList] = await Promise.all([
      listBranches(),
      listPosTerminals(),
    ]);

    const allowedBranchIds = getStaffAllowedBranchIds(currentUser, posTerminalsList);
    const allowedTerminalIds = getStaffAllowedTerminalIds(currentUser);
    const scopedBranches = filterBranchesForStaff(currentUser, branchesList, posTerminalsList);
    const scopedTerminals = filterTerminalsForStaff(currentUser, posTerminalsList);

    const [
      productsList,
      invoicesList,
      invoiceReturnsList,
      ordersList,
      transactionsList,
      settings,
      analyticsRaw,
      staffList,
      couponsList,
      loyaltyList,
      driversList,
      zonesList,
      supportList,
      seo,
      customerAccountsList,
      emailCampaignsList,
      smartRulesList,
      sizeGroupsList,
      productColorsList,
      adsList,
    ] = await Promise.all([
      listProducts(),
      perms.viewInvoices || perms.usePos ? listInvoices() : Promise.resolve([]),
      perms.viewInvoices || perms.usePos || perms.viewFinancials
        ? listInvoiceReturns()
        : Promise.resolve([]),
      perms.manageDelivery || perms.viewAnalytics ? listOnlineOrders() : Promise.resolve([]),
      perms.viewFinancials ? listTransactions() : Promise.resolve([]),
      getStoreSettings(),
      perms.viewAnalytics
        ? getSalesAnalytics(
            allowedBranchIds.length > 0 ? allowedBranchIds : null,
            allowedTerminalIds.length > 0 ? allowedTerminalIds : null
          )
        : Promise.resolve(null),
      perms.manageStaff ? listStaffAccounts() : Promise.resolve([]),
      perms.manageLoyalty || perms.usePos ? listCoupons() : Promise.resolve([]),
      perms.manageLoyalty || perms.usePos ? listLoyaltyCustomers() : Promise.resolve([]),
      perms.manageDelivery ? listDeliveryDrivers() : Promise.resolve([]),
      perms.manageDelivery || perms.manageLoyalty ? listDeliveryZones() : Promise.resolve([]),
      perms.manageSupport ? listSupportSessions() : Promise.resolve([]),
      getSeoSettings(),
      perms.manageLoyalty ? listAdminCustomerSummaries() : Promise.resolve([]),
      perms.manageLoyalty ? listCustomerEmailCampaigns() : Promise.resolve([]),
      perms.manageLoyalty ? listEmailSmartRules() : Promise.resolve([]),
      listSizeGroups(),
      listProductColors(),
      listStoreAds(false),
    ]);

    const scopedInvoices = invoicesList.filter((inv) => {
      if (allowedBranchIds.length > 0 && (!inv.branchId || !allowedBranchIds.includes(inv.branchId))) {
        return false;
      }
      if (
        allowedTerminalIds.length > 0 &&
        (!inv.posTerminalId || !allowedTerminalIds.includes(inv.posTerminalId))
      ) {
        return false;
      }
      return true;
    });

    const scopedReturns = invoiceReturnsList.filter((ret) => {
      if (allowedBranchIds.length > 0 && (!ret.branchId || !allowedBranchIds.includes(ret.branchId))) {
        return false;
      }
      if (
        allowedTerminalIds.length > 0 &&
        (!ret.posTerminalId || !allowedTerminalIds.includes(ret.posTerminalId))
      ) {
        return false;
      }
      return true;
    });

    const scopedTransactions = transactionsList.filter((t) => {
      if (allowedBranchIds.length > 0 && (!t.branchId || !allowedBranchIds.includes(t.branchId))) {
        return false;
      }
      if (
        allowedTerminalIds.length > 0 &&
        (!t.posTerminalId || !allowedTerminalIds.includes(t.posTerminalId))
      ) {
        return false;
      }
      return true;
    });

    const scopedOrders =
      allowedBranchIds.length > 0
        ? ordersList.filter((o) => o.branchId && allowedBranchIds.includes(o.branchId))
        : ordersList;

    const branchMap = new Map(branchesList.map((b) => [b.id, b.name]));
    const terminalMap = new Map(posTerminalsList.map((t) => [t.id, t]));
    const enrichedUser = {
      ...currentUser,
      allowedBranchIds,
      allowedTerminalIds,
      branchName:
        allowedBranchIds.length > 0
          ? allowedBranchIds.map((id) => branchMap.get(id) || '').filter(Boolean).join('، ')
          : undefined,
      allowedBranchNames: allowedBranchIds
        .map((id) => branchMap.get(id) || '')
        .filter(Boolean),
      allowedTerminalNames: allowedTerminalIds
        .map((id) => {
          const t = terminalMap.get(id);
          if (!t) return '';
          const bName = branchMap.get(t.branchId);
          return bName ? `${t.name} (${bName})` : t.name;
        })
        .filter(Boolean),
    };

    // If user can view product analytics but NOT financials, scrub financial cash totals
    const analytics =
      analyticsRaw && !perms.viewFinancials
        ? {
            ...analyticsRaw,
            summary: {
              ...analyticsRaw.summary,
              totalIncome: 0,
              totalExpense: 0,
              netBalance: 0,
            },
            monthly: analyticsRaw.monthly.map((m) => ({
              ...m,
              expenses: 0,
              profit: 0,
            })),
          }
        : analyticsRaw;

    res.json({
      currentUser: enrichedUser,
      products: productsList,
      invoices: scopedInvoices,
      invoiceReturns: scopedReturns,
      onlineOrders: scopedOrders,
      transactions: scopedTransactions,
      settings,
      analytics,
      staffAccounts: staffList,
      coupons: couponsList,
      loyaltyCustomers: loyaltyList,
      drivers: driversList,
      deliveryZones: zonesList,
      supportSessions: supportList,
      seo,
      customerAccounts: customerAccountsList,
      emailCampaigns: emailCampaignsList,
      emailSmartRules: smartRulesList,
      sizeGroups: sizeGroupsList,
      productColors: productColorsList,
      storeAds: adsList,
      branches: scopedBranches,
      posTerminals: scopedTerminals,
    });
  } catch (error: unknown) {
    console.error('Admin bootstrap error:', error);
    res.status(500).json({ error: 'تعذر تحميل بيانات لوحة التحكم.' });
  }
});

app.post(
  '/api/admin/uploads/product-image',
  requireAuth,
  (req: AuthRequest, res, next) => {
    if (!req.permissions?.manageInventory && !req.permissions?.manageSeo) {
      return res.status(403).json({ error: 'ليس لديك صلاحية رفع الصور.' });
    }
    next();
  },
  (req, res) => {
    upload.single('image')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'فشل رفع الصورة' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'لم يتم اختيار ملف صورة' });
      }
      res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
    });
  }
);

app.get(
  '/api/admin/pos/barcode/:code',
  requireAuth,
  requirePermission('usePos'),
  async (req, res) => {
    try {
      await ensureSeededOnce();
      const code = String(req.params.code || '').trim();
      if (!code) {
        return res.status(400).json({ error: 'يرجى إدخال رمز الباركود.' });
      }
      const product = await findProductByBarcodeOrCode(code);
      if (!product) {
        return res.status(404).json({ error: 'لم يتم العثور على منتج بهذا الباركود.' });
      }
      res.json({ product });
    } catch (error: unknown) {
      console.error('Barcode lookup error:', error);
      res.status(500).json({ error: 'تعذر البحث عن الباركود.' });
    }
  }
);

app.post(
  '/api/admin/pos/checkout',
  requireAuth,
  requirePermission('usePos'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnce();
      const parsed = posCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات الفاتورة غير صالحة.' });
      }
      const allTerminals = await listPosTerminals();
      const allowedBranchIds = getStaffAllowedBranchIds(req.staffUser, allTerminals);
      const allowedTerminalIds = getStaffAllowedTerminalIds(req.staffUser);

      if (parsed.data.branchId && !isBranchAllowedForStaff(req.staffUser, parsed.data.branchId, allTerminals)) {
        return res.status(403).json({
          error: 'غير مصرح لك بإتمام البيع عبر فرع آخر غير الفروع المصرح لك بها.',
        });
      }

      let effectiveBranchId = parsed.data.branchId;
      if (!effectiveBranchId && allowedBranchIds.length > 0) {
        if (allowedBranchIds.length === 1) {
          effectiveBranchId = allowedBranchIds[0];
        } else {
          return res.status(400).json({
            error: 'يرجى تحديد الفرع المصرح لك به لإتمام عملية البيع.',
          });
        }
      }

      let effectiveTerminalId = parsed.data.posTerminalId;
      if (effectiveTerminalId) {
        const chosenTerminal = allTerminals.find((t) => t.id === effectiveTerminalId);
        if (
          !chosenTerminal ||
          !isTerminalAllowedForStaff(req.staffUser, chosenTerminal.id, chosenTerminal.branchId, allTerminals)
        ) {
          return res.status(403).json({
            error: 'غير مصرح لك باستخدام نقطة البيع (POS) المحددة.',
          });
        }
        if (!effectiveBranchId) {
          effectiveBranchId = chosenTerminal.branchId;
        }
      } else if (allowedTerminalIds.length > 0) {
        const matchingActiveTerminals = allTerminals.filter(
          (t) =>
            t.active &&
            allowedTerminalIds.includes(t.id) &&
            (!effectiveBranchId || t.branchId === effectiveBranchId)
        );
        if (matchingActiveTerminals.length === 1) {
          effectiveTerminalId = matchingActiveTerminals[0].id;
          effectiveBranchId = effectiveBranchId || matchingActiveTerminals[0].branchId;
        } else if (matchingActiveTerminals.length === 0) {
          return res.status(403).json({
            error: 'لا توجد نقطة بيع نشطة مصرح لك بها داخل هذا الفرع.',
          });
        } else {
          return res.status(400).json({
            error: 'يرجى تحديد نقطة البيع (POS) المصرح لك بها لإصدار الفاتورة.',
          });
        }
      }

      const invoice = await createPosCheckout({
        ...parsed.data,
        branchId: effectiveBranchId,
        posTerminalId: effectiveTerminalId,
        cashierUid: req.staffUser?.username,
      });
      res.status(201).json({ invoice });
    } catch (error: unknown) {
      console.error('POS checkout error:', error);
      const message = error instanceof Error ? error.message : 'تعذر إتمام البيع.';
      res.status(400).json({ error: message });
    }
  }
);

app.get('/api/admin/invoices/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const perms = req.permissions;
    if (!perms || (!perms.viewInvoices && !perms.usePos && !perms.viewFinancials)) {
      return res.status(403).json({ error: 'ليس لديك صلاحية استعراض مرتجعات الفواتير.' });
    }
    await ensureSeededOnce();
    const [returns, allTerminals] = await Promise.all([listInvoiceReturns(), listPosTerminals()]);
    const allowedBranches = getStaffAllowedBranchIds(req.staffUser, allTerminals);
    const allowedTerminals = getStaffAllowedTerminalIds(req.staffUser);
    const scopedReturns = returns.filter((ret) => {
      if (allowedBranches.length > 0 && (!ret.branchId || !allowedBranches.includes(ret.branchId))) {
        return false;
      }
      if (
        allowedTerminals.length > 0 &&
        (!ret.posTerminalId || !allowedTerminals.includes(ret.posTerminalId))
      ) {
        return false;
      }
      return true;
    });
    res.json({ invoiceReturns: scopedReturns });
  } catch (error: unknown) {
    console.error('List invoice returns error:', error);
    res.status(500).json({ error: 'تعذر تحميل سجل المرتجعات.' });
  }
});

app.post('/api/admin/invoices/:id/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const perms = req.permissions;
    if (!perms || (!perms.viewInvoices && !perms.usePos && !perms.viewFinancials)) {
      return res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ عمليات الإرجاع المحاسبي.' });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف الفاتورة غير صالح.' });
    }
    const parsed = invoiceReturnPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات الإرجاع غير مكتملة أو غير صالحة.',
      });
    }
    await ensureSeededOnce();
    const [invScope, allTerminals] = await Promise.all([
      getInvoiceScopeById(id),
      listPosTerminals(),
    ]);
    if (!invScope) {
      return res.status(404).json({ error: 'الفاتورة المطلوبة غير موجودة.' });
    }
    const allowedTerminals = getStaffAllowedTerminalIds(req.staffUser);
    if (
      !isBranchAllowedForStaff(req.staffUser, invScope.branchId, allTerminals) ||
      (allowedTerminals.length > 0 &&
        !isTerminalAllowedForStaff(req.staffUser, invScope.posTerminalId, invScope.branchId, allTerminals))
    ) {
      return res.status(403).json({
        error: 'غير مصرح لك بتنفيذ مرتجع على فاتورة تابعة لفرع أو نقطة بيع أخرى.',
      });
    }

    const result = await createInvoiceReturn(id, {
      ...parsed.data,
      processedBy: req.staffUser?.fullName || req.staffUser?.username || '',
    });
    res.status(201).json(result);
  } catch (error: unknown) {
    console.error('Create invoice return error:', error);
    const message = error instanceof Error ? error.message : 'تعذر تنفيذ عملية الإرجاع على الفاتورة.';
    res.status(400).json({ error: message });
  }
});

app.delete(
  '/api/admin/invoices/:id',
  requireAuth,
  requirePermission('deleteInvoices'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الفاتورة غير صالح.' });
      }
      const [invScope, allTerminals] = await Promise.all([
        getInvoiceScopeById(id),
        listPosTerminals(),
      ]);
      if (!invScope) {
        return res.status(404).json({ error: 'الفاتورة غير موجودة.' });
      }
      const allowedTerminals = getStaffAllowedTerminalIds(req.staffUser);
      if (
        !isBranchAllowedForStaff(req.staffUser, invScope.branchId, allTerminals) ||
        (allowedTerminals.length > 0 &&
          !isTerminalAllowedForStaff(req.staffUser, invScope.posTerminalId, invScope.branchId, allTerminals))
      ) {
        return res.status(403).json({
          error: 'غير مصرح لك بحذف فاتورة تابعة لفرع أو نقطة بيع غير مصرح لك بها.',
        });
      }
      const deleted = await deleteInvoiceById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'الفاتورة غير موجودة.' });
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete invoice error:', error);
      res.status(500).json({ error: 'تعذر حذف الفاتورة.' });
    }
  }
);

app.post(
  '/api/admin/products',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      await ensureSeededOnce();
      const parsed = productPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات المنتج غير مكتملة أو غير صالحة.' });
      }
      const product = await createProduct(parsed.data);
      res.status(201).json({ product });
    } catch (error: unknown) {
      console.error('Create product error:', error);
      const message = error instanceof Error ? error.message : 'تعذر إضافة المنتج.';
      res.status(400).json({ error: message });
    }
  }
);

app.put(
  '/api/admin/products/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
      }
      const parsed = productPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات المنتج غير مكتملة أو غير صالحة.' });
      }
      const product = await updateProduct(id, parsed.data);
      if (!product) {
        return res.status(404).json({ error: 'المنتج غير موجود.' });
      }
      res.json({ product });
    } catch (error: unknown) {
      console.error('Update product error:', error);
      const message = error instanceof Error ? error.message : 'تعذر تحديث المنتج.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/admin/products/:id/quick-restock',
  requireAuth,
  requirePermission('manageInventory'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
      }
      const schema = z.object({
        branchId: z.coerce.number().int().positive().optional(),
        amount: z.coerce.number().int().min(1).max(10000).optional(),
      });
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'كمية أو فرع التزويد غير صالح.' });
      }
      const allTerminals = await listPosTerminals();
      let effectiveBranchId = parsed.data.branchId;
      if (effectiveBranchId !== undefined) {
        if (!isBranchAllowedForStaff(req.staffUser, effectiveBranchId, allTerminals)) {
          return res.status(403).json({ error: 'غير مصرح لك بتعديل مخزون هذا الفرع.' });
        }
      } else {
        const allowed = getStaffAllowedBranchIds(req.staffUser, allTerminals);
        if (allowed.length === 1) {
          effectiveBranchId = allowed[0];
        } else if (allowed.length > 1) {
          effectiveBranchId = allowed[0];
        }
      }

      const result = await quickRestockProduct(id, {
        branchId: effectiveBranchId,
        amount: parsed.data.amount,
      });
      if (!result) {
        return res.status(404).json({ error: 'المنتج غير موجود.' });
      }
      res.json({ result });
    } catch (error: unknown) {
      console.error('Quick restock error:', error);
      const message = error instanceof Error ? error.message : 'تعذر تزويد المخزون السريع.';
      res.status(400).json({ error: message });
    }
  }
);

app.delete(
  '/api/admin/products/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المنتج غير صالح.' });
      }
      const deleted = await deleteProductById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'المنتج غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete product error:', error);
      res.status(500).json({ error: 'تعذر حذف المنتج.' });
    }
  }
);

// Size Groups CRUD (Clothing, Pants, Kids Shoes 24-36, Women Shoes 37-40, Men Shoes 40-44, Custom)
app.post(
  '/api/admin/size-groups',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(2).max(80),
        categoryHint: z.string().trim().min(1).max(60).default('عام'),
        sizes: z.array(z.string().trim().min(1).max(30)).min(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'يرجى إدخال اسم مجموعة المقاسات ومقاس واحد على الأقل.' });
      }
      const group = await createSizeGroup(parsed.data);
      res.status(201).json({ sizeGroup: group });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إضافة قائمة المقاسات.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/size-groups/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف مجموعة المقاسات غير صالح.' });
      }
      const schema = z.object({
        name: z.string().trim().min(2).max(80).optional(),
        categoryHint: z.string().trim().min(1).max(60).optional(),
        sizes: z.array(z.string().trim().min(1).max(30)).min(1).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث قائمة المقاسات غير صالحة.' });
      }
      const group = await updateSizeGroup(id, parsed.data);
      if (!group) {
        return res.status(404).json({ error: 'مجموعة المقاسات غير موجودة.' });
      }
      res.json({ sizeGroup: group });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر تحديث قائمة المقاسات.';
      res.status(400).json({ error: message });
    }
  }
);

app.delete(
  '/api/admin/size-groups/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف مجموعة المقاسات غير صالح.' });
      }
      const deleted = await deleteSizeGroupById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'مجموعة المقاسات غير موجودة.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete size group error:', error);
      res.status(500).json({ error: 'تعذر حذف مجموعة المقاسات.' });
    }
  }
);

// Product Colors Master List CRUD
app.post(
  '/api/admin/colors',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(1).max(50),
        hexCode: z.string().trim().min(4).max(20).default('#1E293B'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'يرجى إدخال اسم اللون ودرجته اللونية.' });
      }
      const color = await createProductColor(parsed.data);
      res.status(201).json({ color });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إضافة اللون (قد يكون مكرراً).';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/colors/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف اللون غير صالح.' });
      }
      const schema = z.object({
        name: z.string().trim().min(1).max(50).optional(),
        hexCode: z.string().trim().min(4).max(20).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث اللون غير صالحة.' });
      }
      const color = await updateProductColor(id, parsed.data);
      if (!color) {
        return res.status(404).json({ error: 'اللون غير موجود.' });
      }
      res.json({ color });
    } catch (error: unknown) {
      console.error('Update color error:', error);
      res.status(500).json({ error: 'تعذر تحديث اللون.' });
    }
  }
);

app.delete(
  '/api/admin/colors/:id',
  requireAuth,
  requirePermission('manageInventory'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف اللون غير صالح.' });
      }
      const deleted = await deleteProductColorById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'اللون غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete color error:', error);
      res.status(500).json({ error: 'تعذر حذف اللون.' });
    }
  }
);

// Storefront Promotional Ad Zones CRUD (Fixed 3 slots: hero_slider, home_top, home_bottom)
const storeAdPayloadSchema = z.object({
  slot: z.enum(['hero_slider', 'home_top', 'home_bottom']),
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(260).optional().default(''),
  badgeText: z.string().trim().max(40).optional().default(''),
  imageUrl: safeImageUrlSchema,
  ctaText: z.string().trim().max(50).optional().default('تسوق الآن'),
  linkType: z.enum(['product', 'section', 'none']).default('section'),
  targetProductId: z.coerce.number().int().positive().nullable().optional(),
  targetSection: z.string().trim().max(40).optional().default('offers'),
  active: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

app.post('/api/admin/ads', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageInventory && !req.permissions?.manageSeo) {
    return res.status(403).json({ error: 'ليس لديك صلاحية إدارة المناطق الإعلانية.' });
  }
  try {
    const parsed = storeAdPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات الإعلان غير صالحة. تأكد من العنوان والصورة.' });
    }
    const ad = await createStoreAd(parsed.data);
    res.status(201).json({ ad });
  } catch (error: unknown) {
    console.error('Create store ad error:', error);
    res.status(500).json({ error: 'تعذر إنشاء الإعلان.' });
  }
});

app.patch('/api/admin/ads/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageInventory && !req.permissions?.manageSeo) {
    return res.status(403).json({ error: 'ليس لديك صلاحية إدارة المناطق الإعلانية.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف الإعلان غير صالح.' });
    }
    const parsed = storeAdPayloadSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات تحديث الإعلان غير صالحة.' });
    }
    const ad = await updateStoreAd(id, parsed.data);
    if (!ad) {
      return res.status(404).json({ error: 'الإعلان غير موجود.' });
    }
    res.json({ ad });
  } catch (error: unknown) {
    console.error('Update store ad error:', error);
    res.status(500).json({ error: 'تعذر تحديث الإعلان.' });
  }
});

app.delete('/api/admin/ads/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageInventory && !req.permissions?.manageSeo) {
    return res.status(403).json({ error: 'ليس لديك صلاحية حذف الإعلانات.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف الإعلان غير صالح.' });
    }
    const deleted = await deleteStoreAdById(id);
    if (!deleted) {
      return res.status(404).json({ error: 'الإعلان غير موجود.' });
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    console.error('Delete store ad error:', error);
    res.status(500).json({ error: 'تعذر حذف الإعلان.' });
  }
});

app.patch('/api/admin/hero-content', requireAuth, async (req: AuthRequest, res) => {
  if (
    !req.permissions?.manageInventory &&
    !req.permissions?.manageSeo &&
    !req.permissions?.manageSettings
  ) {
    return res.status(403).json({ error: 'ليس لديك صلاحية تعديل واجهة الترحيب الرئيسية.' });
  }
  try {
    const currentSettings = await getStoreSettings();
    const resolvedRoutes = getResolvedSectionRoutes(currentSettings);
    const allowedTargets = new Set(resolvedRoutes.map((r) => r.slug));
    const schema = z.object({
      heroKicker: z.string().trim().max(120),
      heroTitle: z.string().trim().min(2).max(160),
      heroSubtitle: z.string().trim().max(400),
      heroPrimaryText: z.string().trim().max(60),
      heroPrimaryTarget: z.string().trim().refine((v) => allowedTargets.has(v), 'قسم غير صالح'),
      heroSecondaryText: z.string().trim().max(60),
      heroSecondaryTarget: z.string().trim().refine((v) => allowedTargets.has(v), 'قسم غير صالح'),
      heroTertiaryText: z.string().trim().max(60),
      heroTertiaryTarget: z.string().trim().refine((v) => allowedTargets.has(v), 'قسم غير صالح'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'يرجى التحقق من صحة النصوص والروابط المختارة.' });
    }
    const settings = await updateHeroContent(parsed.data);
    res.json({ settings });
  } catch (error: unknown) {
    console.error('Update hero content error:', error);
    res.status(500).json({ error: 'تعذر حفظ محتوى منطقة الترحيب الرئيسية.' });
  }
});

// Coupons CRUD
app.post(
  '/api/admin/coupons',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const parsed = couponCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات كوبون الخصم غير صالحة.' });
      }
      if (parsed.data.type === 'percent' && parsed.data.value > 100) {
        return res.status(400).json({ error: 'نسبة الخصم لا يمكن أن تتجاوز 100%.' });
      }
      const coupon = await createCoupon(parsed.data);
      res.status(201).json({ coupon });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إنشاء الكوبون.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/coupons/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الكوبون غير صالح.' });
      }
      const schema = z.object({
        active: z.boolean().optional(),
        value: z.coerce.number().positive().max(100000).optional(),
        minOrderAmount: z.coerce.number().min(0).max(100000).optional(),
        maxUses: z.coerce.number().int().min(1).max(100000).optional(),
        expiresAt: z.string().trim().max(20).nullable().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث الكوبون غير صالحة.' });
      }
      const coupon = await updateCoupon(id, parsed.data);
      if (!coupon) {
        return res.status(404).json({ error: 'الكوبون غير موجود.' });
      }
      res.json({ coupon });
    } catch (error: unknown) {
      console.error('Update coupon error:', error);
      res.status(500).json({ error: 'تعذر تحديث الكوبون.' });
    }
  }
);

app.delete(
  '/api/admin/coupons/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الكوبون غير صالح.' });
      }
      const deleted = await deleteCouponById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'الكوبون غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete coupon error:', error);
      res.status(500).json({ error: 'تعذر حذف الكوبون.' });
    }
  }
);

// Loyalty Customers CRUD
app.post(
  '/api/admin/loyalty',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const schema = z.object({
        fullName: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(6).max(30),
        points: z.coerce.number().int().min(0).max(1000000).optional().default(0),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات عميل الولاء غير صالحة.' });
      }
      const customer = await createLoyaltyCustomer(parsed.data);
      res.status(201).json({ customer });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر تسجيل عميل الولاء.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/loyalty/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف العميل غير صالح.' });
      }
      const schema = z.object({
        pointsDelta: z.coerce.number().int().min(-100000).max(100000).optional(),
        fullName: z.string().trim().min(2).max(100).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تعديل النقاط غير صالحة.' });
      }
      const customer = await adjustLoyaltyCustomer(id, parsed.data);
      if (!customer) {
        return res.status(404).json({ error: 'العميل غير موجود.' });
      }
      res.json({ customer });
    } catch (error: unknown) {
      console.error('Adjust loyalty error:', error);
      res.status(500).json({ error: 'تعذر تحديث نقاط العميل.' });
    }
  }
);

app.delete(
  '/api/admin/loyalty/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف العميل غير صالح.' });
      }
      const deleted = await deleteLoyaltyCustomerById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'العميل غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete loyalty error:', error);
      res.status(500).json({ error: 'تعذر حذف العميل.' });
    }
  }
);

// Personalized Recommendation Email Campaigns & Smart Rules
const campaignOptionsSchema = z.object({
  customerId: z.coerce.number().int().positive().optional(),
  customerIds: z.array(z.coerce.number().int().positive()).max(500).optional(),
  campaignName: z.string().trim().max(120).optional(),
  subject: z.string().trim().max(220).optional(),
  bodyNote: z.string().trim().max(1200).optional(),
  segment: z
    .enum([
      'all_subscribed',
      'vip_gold_silver',
      'with_wishlist',
      'high_engagement',
      'recent_buyers',
      'no_orders_yet',
    ])
    .optional(),
  zoneId: z.coerce.number().int().positive().nullable().optional(),
  tier: z.string().trim().max(40).optional(),
  purchasedCategory: z.string().trim().max(60).optional(),
  lookbackDays: z.coerce.number().int().min(1).max(365).optional(),
  productSelectionMode: z
    .enum(['smart_personalized', 'category_collection', 'discounted_only', 'manual_pick'])
    .optional(),
  productCategoryFilter: z.string().trim().max(60).optional(),
  minDiscountPercent: z.coerce.number().min(0).max(95).optional(),
  manualProductIds: z.array(z.coerce.number().int().positive()).max(12).optional(),
  couponId: z.coerce.number().int().positive().nullable().optional(),
  couponCode: z.string().trim().max(40).optional(),
  includeUnsubscribed: z.boolean().optional(),
});

const smartRulePayloadSchema = z.object({
  name: z.string().trim().min(2, 'يرجى إدخال اسم واضح للقاعدة الذكية').max(140),
  active: z.boolean().optional().default(true),
  triggerType: z.enum([
    'purchased_category',
    'abandoned_wishlist',
    'high_engagement_browse',
    'dormant_vip',
    'loyalty_tier_reward',
  ]),
  targetCategory: z.string().trim().max(60).optional().default('الكل'),
  lookbackDays: z.coerce.number().int().min(1).max(365).optional().default(30),
  targetZoneId: z.coerce.number().int().positive().nullable().optional(),
  targetTier: z.string().trim().max(40).optional().default('الكل'),
  productSelectionMode: z
    .enum(['smart_personalized', 'category_collection', 'discounted_only', 'manual_pick'])
    .optional()
    .default('smart_personalized'),
  productCategoryFilter: z.string().trim().max(60).optional().default('الكل'),
  minDiscountPercent: z.coerce.number().min(0).max(95).optional().default(0),
  manualProductIds: z.array(z.coerce.number().int().positive()).max(12).optional().default([]),
  couponId: z.coerce.number().int().positive().nullable().optional(),
  couponCode: z.string().trim().max(40).optional(),
  autoCreateCoupon: z.boolean().optional().default(false),
  discountPercent: z.coerce.number().min(1).max(95).optional().default(10),
  couponMinOrder: z.coerce.number().min(0).max(100000).optional().default(0),
  emailSubject: z.string().trim().max(220).optional().default(''),
  emailBody: z.string().trim().max(1500).optional().default(''),
});

app.post(
  '/api/admin/customers/email-campaign/preview',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const parsed = campaignOptionsSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات معاينة الحملة غير صالحة.' });
      }
      const preview = await previewTargetedEmailCampaign(parsed.data);
      res.json(preview);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر معاينة الحملة.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/admin/customers/email-campaign',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const parsed = campaignOptionsSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات حملة البريد غير صالحة.' });
      }
      const result = await sendPersonalizedEmailCampaign(parsed.data);
      res.status(201).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إرسال حملة الاقتراحات.';
      res.status(400).json({ error: message });
    }
  }
);

app.post(
  '/api/admin/customers/smart-rules',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const parsed = smartRulePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'بيانات القاعدة الذكية غير مكتملة أو غير صالحة.',
        });
      }
      const rule = await createEmailSmartRule(parsed.data);
      res.status(201).json({ rule });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إنشاء القاعدة الذكية.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/customers/smart-rules/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف القاعدة الذكية غير صالح.' });
      }
      const parsed = smartRulePayloadSchema.partial().safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'بيانات تحديث القاعدة الذكية غير صالحة.',
        });
      }
      const rule = await updateEmailSmartRule(id, parsed.data);
      if (!rule) {
        return res.status(404).json({ error: 'القاعدة الذكية غير موجودة.' });
      }
      res.json({ rule });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر تحديث القاعدة الذكية.';
      res.status(400).json({ error: message });
    }
  }
);

app.delete(
  '/api/admin/customers/smart-rules/:id',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف القاعدة الذكية غير صالح.' });
      }
      const deleted = await deleteEmailSmartRuleById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'القاعدة الذكية غير موجودة.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete smart rule error:', error);
      res.status(500).json({ error: 'تعذر حذف القاعدة الذكية.' });
    }
  }
);

app.post(
  '/api/admin/customers/smart-rules/:id/run',
  requireAuth,
  requirePermission('manageLoyalty'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف القاعدة الذكية غير صالح.' });
      }
      const result = await executeEmailSmartRule(id);
      res.status(201).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر تنفيذ القاعدة الذكية.';
      res.status(400).json({ error: message });
    }
  }
);

// Delivery Drivers CRUD (Car / Bike)
app.post(
  '/api/admin/drivers',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const parsed = driverCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات سائق التوصيل غير مكتملة أو غير صالحة.' });
      }
      const driver = await createDeliveryDriver(parsed.data);
      res.status(201).json({ driver });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إضافة السائق.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/drivers/:id',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف السائق غير صالح.' });
      }
      const schema = z.object({
        name: z.string().trim().min(2).max(100).optional(),
        phone: z.string().trim().min(6).max(30).optional(),
        vehicleType: z.enum(['سيارة', 'دراجة']).optional(),
        vehicleDetails: z.string().trim().max(120).optional(),
        status: z.enum(['متاح', 'في مهمة', 'غير متاح']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث السائق غير صالحة.' });
      }
      const driver = await updateDeliveryDriver(id, parsed.data);
      if (!driver) {
        return res.status(404).json({ error: 'السائق غير موجود.' });
      }
      res.json({ driver });
    } catch (error: unknown) {
      console.error('Update driver error:', error);
      res.status(500).json({ error: 'تعذر تحديث بيانات السائق.' });
    }
  }
);

app.delete(
  '/api/admin/drivers/:id',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف السائق غير صالح.' });
      }
      const deleted = await deleteDeliveryDriverById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'السائق غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete driver error:', error);
      res.status(500).json({ error: 'تعذر حذف السائق.' });
    }
  }
);

// Delivery Zones & Fees CRUD
app.post(
  '/api/admin/delivery-zones',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const parsed = deliveryZoneCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات منطقة وتكلفة التوصيل غير صالحة.' });
      }
      const zone = await createDeliveryZone(parsed.data);
      res.status(201).json({ zone });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'تعذر إضافة منطقة التوصيل.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/delivery-zones/:id',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المنطقة غير صالح.' });
      }
      const schema = z.object({
        name: z.string().trim().min(2).max(80).optional(),
        fee: z.coerce.number().min(0).max(5000).optional(),
        estimatedTime: z.string().trim().min(2).max(60).optional(),
        vehiclePreference: z.enum(['دراجة', 'سيارة', 'الكل']).optional(),
        active: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث منطقة التوصيل غير صالحة.' });
      }
      const zone = await updateDeliveryZone(id, parsed.data);
      if (!zone) {
        return res.status(404).json({ error: 'منطقة التوصيل غير موجودة.' });
      }
      res.json({ zone });
    } catch (error: unknown) {
      console.error('Update delivery zone error:', error);
      res.status(500).json({ error: 'تعذر تحديث منطقة التوصيل.' });
    }
  }
);

app.delete(
  '/api/admin/delivery-zones/:id',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المنطقة غير صالح.' });
      }
      const deleted = await deleteDeliveryZoneById(id);
      if (!deleted) {
        return res.status(404).json({ error: 'منطقة التوصيل غير موجودة.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete delivery zone error:', error);
      res.status(500).json({ error: 'تعذر حذف منطقة التوصيل.' });
    }
  }
);

// Online Orders Management
app.patch(
  '/api/admin/orders/:id',
  requireAuth,
  requirePermission('manageDelivery'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الطلب غير صالح.' });
      }
      const schema = z.object({
        driverId: z.coerce.number().int().positive().nullable().optional(),
        driver: z.string().trim().min(1).max(120).optional(),
        deliveryZoneName: z.string().trim().min(1).max(80).optional(),
        deliveryFee: z.coerce.number().min(0).max(5000).optional(),
        status: z.enum(['قيد الانتظار', 'جاري التوصيل', 'تم التسليم', 'ملغي']).optional(),
        currentLocation: z.string().trim().min(2).max(180).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث الطلب غير صالحة.' });
      }
      const order = await updateOnlineOrder(id, parsed.data);
      if (!order) {
        return res.status(404).json({ error: 'الطلب غير موجود.' });
      }
      res.json({ order });
    } catch (error: unknown) {
      console.error('Update order error:', error);
      res.status(500).json({ error: 'تعذر تحديث الطلب.' });
    }
  }
);

app.post(
  '/api/admin/transactions',
  requireAuth,
  requirePermission('viewFinancials'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = transactionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات القيد المالي غير صالحة.' });
      }
      const allTerminals = await listPosTerminals();
      const allowedBranches = getStaffAllowedBranchIds(req.staffUser, allTerminals);
      const allowedTerminals = getStaffAllowedTerminalIds(req.staffUser);

      if (
        parsed.data.branchId &&
        !isBranchAllowedForStaff(req.staffUser, parsed.data.branchId, allTerminals)
      ) {
        return res.status(403).json({
          error: 'غير مصرح لك بتسجيل قيد مالي على فرع غير مصرح لك به.',
        });
      }

      let effectiveBranchId = parsed.data.branchId ?? null;
      if (!effectiveBranchId && allowedBranches.length > 0) {
        if (allowedBranches.length === 1) {
          effectiveBranchId = allowedBranches[0];
        } else {
          return res.status(400).json({
            error: 'يرجى تحديد الفرع المصرح به لتسجيل القيد المالي.',
          });
        }
      }

      let effectiveTerminalId = parsed.data.posTerminalId ?? null;
      if (effectiveTerminalId) {
        const chosenTerminal = allTerminals.find((t) => t.id === effectiveTerminalId);
        if (
          !chosenTerminal ||
          !isTerminalAllowedForStaff(req.staffUser, chosenTerminal.id, chosenTerminal.branchId, allTerminals)
        ) {
          return res.status(403).json({
            error: 'غير مصرح لك بتسجيل قيد مالي على نقطة البيع المحددة.',
          });
        }
        if (!effectiveBranchId) {
          effectiveBranchId = chosenTerminal.branchId;
        }
      } else if (allowedTerminals.length > 0) {
        const matching = allTerminals.filter(
          (t) =>
            allowedTerminals.includes(t.id) &&
            (!effectiveBranchId || t.branchId === effectiveBranchId)
        );
        if (matching.length === 1) {
          effectiveTerminalId = matching[0].id;
        }
      }

      const transaction = await createTransaction({
        ...parsed.data,
        branchId: effectiveBranchId,
        posTerminalId: effectiveTerminalId,
      });
      res.status(201).json({ transaction });
    } catch (error: unknown) {
      console.error('Create transaction error:', error);
      res.status(500).json({ error: 'تعذر تسجيل القيد المالي.' });
    }
  }
);

app.put(
  '/api/admin/settings',
  requireAuth,
  requirePermission('manageSettings'),
  async (req, res) => {
    try {
      const parsed = settingsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات الإعدادات غير صالحة.' });
      }
      const settings = await updateStoreSettings(parsed.data);
      res.json({ settings });
    } catch (error: unknown) {
      console.error('Update settings error:', error);
      res.status(500).json({ error: 'تعذر حفظ الإعدادات.' });
    }
  }
);

app.put('/api/admin/navigation', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageSettings && !req.permissions?.manageSeo) {
    return res.status(403).json({ error: 'ليس لديك صلاحية تعديل الأقسام والناف بار.' });
  }
  try {
    const categorySchema = z.object({
      id: z.string().trim().min(1).max(60),
      name: z.string().trim().min(1).max(60),
      slug: z
        .string()
        .trim()
        .min(1)
        .max(60)
        .regex(/^[a-zA-Z0-9_-]+$/, 'الرابط اللطيف يقبل أحرف إنجليزية وأرقام وشرطة فقط'),
      parentGroup: z.string().trim().min(1).max(50).default('ملابس'),
      subTypes: z.array(z.string().trim().min(1).max(60)).max(60),
      active: z.boolean().default(true),
      sortOrder: z.coerce.number().int().min(0).max(500).optional().default(0),
    });
    const navbarItemSchema = z.object({
      id: z.string().trim().min(1).max(60),
      label: z.string().trim().min(1).max(60),
      slug: z
        .string()
        .trim()
        .min(1)
        .max(60)
        .regex(/^[a-zA-Z0-9_-]+$/, 'الرابط اللطيف يقبل أحرف إنجليزية وأرقام وشرطة فقط'),
      path: z.string().trim().max(120).optional().default('/'),
      mainSection: z.string().trim().min(1).max(60).default('الكل'),
      subCategory: z.string().trim().min(1).max(60).default('الكل'),
      visible: z.boolean().default(true),
      sortOrder: z.coerce.number().int().min(0).max(500).optional().default(0),
    });
    const schema = z.object({
      storeCategories: z.array(categorySchema).min(1).max(60),
      navbarItems: z.array(navbarItemSchema).min(1).max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات الأقسام أو الناف بار غير صالحة.',
      });
    }
    const settings = await updateStoreNavigation(parsed.data);
    res.json({ settings });
  } catch (error: unknown) {
    console.error('Update navigation error:', error);
    res.status(500).json({ error: 'تعذر حفظ أقسام المنتجات وروابط الناف بار.' });
  }
});

// =========================================================================
// Staff Sub-Accounts & Granular Permissions Management (RBAC)
// =========================================================================
app.get(
  '/api/admin/staff',
  requireAuth,
  requirePermission('manageStaff'),
  async (_req, res) => {
    try {
      const staff = await listStaffAccounts();
      res.json({ staffAccounts: staff });
    } catch (error) {
      console.error('List staff error:', error);
      res.status(500).json({ error: 'تعذر تحميل حسابات الموظفين.' });
    }
  }
);

app.post(
  '/api/admin/staff',
  requireAuth,
  requirePermission('manageStaff'),
  async (req, res) => {
    try {
      const schema = z.object({
        username: z
          .string()
          .trim()
          .min(3, 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل')
          .max(32)
          .regex(/^[a-zA-Z0-9._-]+$/, 'اسم المستخدم يقبل أحرف إنجليزية وأرقام فقط'),
        password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(128),
        fullName: z.string().trim().min(2).max(80),
        role: z.string().trim().min(2).max(60),
        avatarUrl: safeImageUrlSchema.or(z.literal('')).optional(),
        branchId: z.coerce.number().int().positive().nullable().optional(),
        allowedBranchIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
        allowedTerminalIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
        permissions: permissionsSchema,
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'بيانات حساب الموظف غير صالحة.',
        });
      }
      const account = await createStaffAccount({
        ...parsed.data,
        isOwner: false,
      });
      res.status(201).json({ account });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر إنشاء حساب الموظف.';
      res.status(400).json({ error: message });
    }
  }
);

app.patch(
  '/api/admin/staff/:id',
  requireAuth,
  requirePermission('manageStaff'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الموظف غير صالح.' });
      }
      const schema = z.object({
        fullName: z.string().trim().min(2).max(80).optional(),
        role: z.string().trim().min(2).max(60).optional(),
        avatarUrl: safeImageUrlSchema.or(z.literal('')).optional(),
        branchId: z.coerce.number().int().positive().nullable().optional(),
        allowedBranchIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
        allowedTerminalIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
        permissions: permissionsSchema.optional(),
        active: z.boolean().optional(),
        password: z.string().min(6).max(128).optional().or(z.literal('')),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث الموظف غير صالحة.' });
      }
      if (parsed.data.active === false && req.staffUser?.id === id) {
        return res.status(400).json({ error: 'لا يمكنك تعطيل حسابك الحالي.' });
      }
      const account = await updateStaffAccount(id, {
        ...parsed.data,
        password: parsed.data.password || undefined,
      });
      if (!account) {
        return res.status(404).json({ error: 'حساب الموظف غير موجود.' });
      }
      res.json({ account });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر تحديث حساب الموظف.';
      res.status(400).json({ error: message });
    }
  }
);

app.delete(
  '/api/admin/staff/:id',
  requireAuth,
  requirePermission('manageStaff'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف الموظف غير صالح.' });
      }
      if (req.staffUser?.id === id) {
        return res.status(400).json({ error: 'لا يمكنك حذف حسابك الحالي.' });
      }
      const ok = await deleteStaffAccountById(id);
      if (!ok) {
        return res.status(404).json({ error: 'حساب الموظف غير موجود.' });
      }
      res.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر حذف حساب الموظف.';
      res.status(400).json({ error: message });
    }
  }
);

// =========================================================================
// Admin Support Chat Inbox Routes
// =========================================================================
app.get(
  '/api/admin/support/sessions',
  requireAuth,
  requirePermission('manageSupport'),
  async (_req, res) => {
    try {
      const sessions = await listSupportSessions();
      res.json({ sessions });
    } catch (error) {
      console.error('Admin support list error:', error);
      res.status(500).json({ error: 'تعذر تحميل محادثات الدعم.' });
    }
  }
);

app.post(
  '/api/admin/support/sessions/:id/messages',
  requireAuth,
  requirePermission('manageSupport'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المحادثة غير صالح.' });
      }
      const schema = z.object({ content: z.string().trim().min(1).max(1500) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'يرجى كتابة نص الرد.' });
      }
      const agentName = req.staffUser?.fullName || 'فريق الدعم';
      const session = await addAgentSupportMessage(id, parsed.data.content, agentName);
      if (!session) {
        return res.status(404).json({ error: 'المحادثة غير موجودة.' });
      }
      res.status(201).json({ session });
    } catch (error) {
      console.error('Admin support reply error:', error);
      res.status(500).json({ error: 'تعذر إرسال الرد.' });
    }
  }
);

app.patch(
  '/api/admin/support/sessions/:id',
  requireAuth,
  requirePermission('manageSupport'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرّف المحادثة غير صالح.' });
      }
      const schema = z.object({
        mode: z.enum(['bot', 'human']).optional(),
        status: z.enum(['open', 'closed']).optional(),
        markRead: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات تحديث المحادثة غير صالحة.' });
      }
      const session = await updateSupportSessionAdmin(id, parsed.data);
      if (!session) {
        return res.status(404).json({ error: 'المحادثة غير موجودة.' });
      }
      res.json({ session });
    } catch (error) {
      console.error('Admin support update error:', error);
      res.status(500).json({ error: 'تعذر تحديث المحادثة.' });
    }
  }
);

// =========================================================================
// Admin SEO Management Route
// =========================================================================
app.put(
  '/api/admin/seo',
  requireAuth,
  requirePermission('manageSeo'),
  async (req, res) => {
    try {
      const sectionMetaSchema = z.object({
        title: z.string().trim().min(2).max(160),
        description: z.string().trim().min(5).max(320),
        keywords: z.string().trim().max(320),
        h1: z.string().trim().min(2).max(160),
        kicker: z.string().trim().max(120).optional().default(''),
        subtitle: z.string().trim().max(400).optional().default(''),
        ogImage: safeImageUrlSchema.or(z.literal('')).optional().default(''),
        robots: z
          .enum([
            '',
            'index, follow',
            'noindex, follow',
            'index, nofollow',
            'noindex, nofollow',
          ])
          .optional()
          .default(''),
        ctaText: z.string().trim().max(60).optional().default(''),
        ctaTarget: z.string().trim().max(60).optional().default(''),
      });
      const schema = z.object({
        siteTitle: z.string().trim().min(2).max(160),
        metaDescription: z.string().trim().min(5).max(320),
        metaKeywords: z.string().trim().max(400),
        ogImage: safeImageUrlSchema,
        robotsDirective: z.enum([
          'index, follow',
          'noindex, follow',
          'index, nofollow',
          'noindex, nofollow',
        ]),
        googleVerification: z.string().trim().max(120).optional().default(''),
        sectionMeta: z.record(z.string(), sectionMetaSchema),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'بيانات إعدادات SEO غير مكتملة أو غير صالحة.' });
      }
      const seo = await updateSeoSettings(parsed.data);
      res.json({ seo });
    } catch (error) {
      console.error('Update SEO error:', error);
      res.status(500).json({ error: 'تعذر حفظ إعدادات SEO.' });
    }
  }
);

// =========================================================================
// Multi-Branch, POS Terminals & Inter-Branch Stock Transfer Routes
// =========================================================================
app.get('/api/admin/branches', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const [branchesList, terminalsList] = await Promise.all([
      listBranches(),
      listPosTerminals(),
    ]);
    res.json({
      branches: filterBranchesForStaff(req.staffUser, branchesList, terminalsList),
      posTerminals: filterTerminalsForStaff(req.staffUser, terminalsList),
    });
  } catch (error: unknown) {
    console.error('List branches error:', error);
    res.status(500).json({ error: 'تعذر تحميل الفروع ونقاط البيع.' });
  }
});

app.post('/api/admin/branches', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية إدارة الفروع.' });
  }
  try {
    await ensureSeededOnce();
    const schema = z.object({
      code: z.string().trim().min(2).max(24).optional(),
      name: z.string().trim().min(2, 'اسم الفرع يجب أن يكون حرفين على الأقل').max(120),
      city: z.string().trim().max(80).optional().default(''),
      address: z.string().trim().max(240).optional().default(''),
      phone: z.string().trim().max(40).optional().default(''),
      managerName: z.string().trim().max(100).optional().default(''),
      isMain: z.boolean().optional().default(false),
      active: z.boolean().optional().default(true),
      createDefaultTerminal: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات الفرع غير صالحة.',
      });
    }
    const branch = await createBranch(parsed.data);
    res.status(201).json({ branch });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر إنشاء الفرع.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/admin/branches/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية تعديل الفروع.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف الفرع غير صالح.' });
    }
    const schema = z.object({
      code: z.string().trim().min(2).max(24).optional(),
      name: z.string().trim().min(2).max(120).optional(),
      city: z.string().trim().max(80).optional(),
      address: z.string().trim().max(240).optional(),
      phone: z.string().trim().max(40).optional(),
      managerName: z.string().trim().max(100).optional(),
      isMain: z.boolean().optional(),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات تحديث الفرع غير صالحة.' });
    }
    const branch = await updateBranch(id, parsed.data);
    if (!branch) {
      return res.status(404).json({ error: 'الفرع غير موجود.' });
    }
    res.json({ branch });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر تحديث بيانات الفرع.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/admin/branches/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية حذف الفروع.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف الفرع غير صالح.' });
    }
    const deleted = await deleteBranchById(id);
    if (!deleted) {
      return res.status(404).json({ error: 'الفرع غير موجود.' });
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر حذف الفرع.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/admin/pos-terminals', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية إدارة نقاط البيع.' });
  }
  try {
    await ensureSeededOnce();
    const schema = z.object({
      branchId: z.coerce.number().int().positive(),
      code: z.string().trim().min(2).max(24).optional(),
      name: z.string().trim().min(2, 'اسم نقطة البيع يجب أن يكون حرفين على الأقل').max(120),
      active: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات نقطة البيع غير صالحة.',
      });
    }
    const terminal = await createPosTerminal(parsed.data);
    res.status(201).json({ terminal });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر إضافة نقطة البيع.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/admin/pos-terminals/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية تعديل نقاط البيع.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف نقطة البيع غير صالح.' });
    }
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      code: z.string().trim().min(2).max(24).optional(),
      name: z.string().trim().min(2).max(120).optional(),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات تحديث نقطة البيع غير صالحة.' });
    }
    const terminal = await updatePosTerminal(id, parsed.data);
    if (!terminal) {
      return res.status(404).json({ error: 'نقطة البيع غير موجودة.' });
    }
    res.json({ terminal });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر تحديث نقطة البيع.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/admin/pos-terminals/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!req.permissions?.manageBranches && !req.permissions?.manageSettings) {
    return res.status(403).json({ error: 'ليس لديك صلاحية حذف نقاط البيع.' });
  }
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرّف نقطة البيع غير صالح.' });
    }
    const deleted = await deletePosTerminalById(id);
    if (!deleted) {
      return res.status(404).json({ error: 'نقطة البيع غير موجودة.' });
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر حذف نقطة البيع.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/admin/branches/transfer-stock', requireAuth, async (req: AuthRequest, res) => {
  if (
    !req.permissions?.manageBranches &&
    !req.permissions?.manageInventory &&
    !req.permissions?.manageSettings
  ) {
    return res.status(403).json({ error: 'ليس لديك صلاحية تحويل المخزون بين الفروع.' });
  }
  try {
    await ensureSeededOnce();
    const schema = z.object({
      fromBranchId: z.coerce.number().int().positive(),
      toBranchId: z.coerce.number().int().positive(),
      productId: z.coerce.number().int().positive(),
      variantId: z.coerce.number().int().min(0).optional(),
      qty: z.coerce.number().int().positive(),
      note: z.string().trim().max(240).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'بيانات تحويل المخزون غير صالحة.' });
    }
    const allTerminals = await listPosTerminals();
    if (
      !isBranchAllowedForStaff(req.staffUser, parsed.data.fromBranchId, allTerminals) ||
      !isBranchAllowedForStaff(req.staffUser, parsed.data.toBranchId, allTerminals)
    ) {
      return res.status(403).json({
        error: 'غير مصرح لك بتحويل المخزون من أو إلى فرع غير مصرح لك بالعمل به.',
      });
    }
    const transfer = await transferBranchStock(parsed.data);
    res.status(201).json({ transfer });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'تعذر تحويل المخزون بين الفروع.';
    res.status(400).json({ error: message });
  }
});

app.get(
  '/api/admin/analytics',
  requireAuth,
  requirePermission('viewAnalytics'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnce();
      const rawBranchId = req.query.branchId ? Number(req.query.branchId) : null;
      if (req.query.branchId && (!Number.isInteger(rawBranchId) || (rawBranchId as number) <= 0)) {
        return res.status(400).json({ error: 'معرّف الفرع غير صالح.' });
      }
      const allTerminals = await listPosTerminals();
      const allowedBranchIds = getStaffAllowedBranchIds(req.staffUser, allTerminals);
      const allowedTerminalIds = getStaffAllowedTerminalIds(req.staffUser);

      if (rawBranchId && !isBranchAllowedForStaff(req.staffUser, rawBranchId, allTerminals)) {
        return res.status(403).json({ error: 'غير مصرح لك بعرض تحليلات فرع غير مصرح لك به.' });
      }
      const effectiveBranchFilter = rawBranchId
        ? [rawBranchId]
        : allowedBranchIds.length > 0
          ? allowedBranchIds
          : null;
      const effectiveTerminalFilter =
        allowedTerminalIds.length > 0 ? allowedTerminalIds : null;

      const analyticsRaw = await getSalesAnalytics(
        effectiveBranchFilter,
        effectiveTerminalFilter
      );
      const analytics = !req.permissions?.viewFinancials
        ? {
            ...analyticsRaw,
            summary: {
              ...analyticsRaw.summary,
              totalIncome: 0,
              totalExpense: 0,
              netBalance: 0,
            },
            monthly: analyticsRaw.monthly.map((m) => ({
              ...m,
              expenses: 0,
              profit: 0,
            })),
          }
        : analyticsRaw;
      res.json({ analytics });
    } catch (error: unknown) {
      console.error('Analytics fetch error:', error);
      res.status(500).json({ error: 'تعذر تحميل التحليلات.' });
    }
  }
);

app.get('/api/admin/reports/daily-sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const perms = req.permissions;
    if (!perms || (!perms.viewAnalytics && !perms.viewInvoices && !perms.usePos)) {
      return res.status(403).json({
        error: 'ليس لديك صلاحية عرض تقارير المبيعات اليومية.',
      });
    }

    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return res.status(400).json({
        error: 'صيغة التاريخ غير صالحة. يرجى استخدام YYYY-MM-DD.',
      });
    }

    const rawBranchId = req.query.branchId ? Number(req.query.branchId) : null;
    if (req.query.branchId && (!Number.isInteger(rawBranchId) || (rawBranchId as number) <= 0)) {
      return res.status(400).json({ error: 'معرّف الفرع غير صالح.' });
    }
    const rawTerminalId = req.query.posTerminalId ? Number(req.query.posTerminalId) : null;
    if (req.query.posTerminalId && (!Number.isInteger(rawTerminalId) || (rawTerminalId as number) <= 0)) {
      return res.status(400).json({ error: 'معرّف نقطة البيع غير صالح.' });
    }

    await ensureSeededOnce();
    const allTerminals = await listPosTerminals();
    const allowedBranchIds = getStaffAllowedBranchIds(req.staffUser, allTerminals);
    const allowedTerminalIds = getStaffAllowedTerminalIds(req.staffUser);

    if (rawBranchId && !isBranchAllowedForStaff(req.staffUser, rawBranchId, allTerminals)) {
      return res.status(403).json({ error: 'غير مصرح لك بعرض تقارير فرع غير مصرح لك به.' });
    }

    if (rawTerminalId) {
      const targetTerm = allTerminals.find((t) => t.id === rawTerminalId);
      if (
        !targetTerm ||
        !isTerminalAllowedForStaff(req.staffUser, targetTerm.id, targetTerm.branchId, allTerminals)
      ) {
        return res.status(403).json({
          error: 'غير مصرح لك بعرض تقارير نقطة بيع غير مصرح لك بها.',
        });
      }
      if (rawBranchId && targetTerm.branchId !== rawBranchId) {
        return res.status(400).json({ error: 'نقطة البيع المحددة لا تتبع للفرع المحدد.' });
      }
    }

    const effectiveBranchFilter = rawBranchId
      ? [rawBranchId]
      : allowedBranchIds.length > 0
        ? allowedBranchIds
        : null;
    const effectiveTerminalFilter = rawTerminalId
      ? [rawTerminalId]
      : allowedTerminalIds.length > 0
        ? allowedTerminalIds
        : null;

    const report = await getDailySalesReport(
      rawDate || undefined,
      effectiveBranchFilter,
      effectiveTerminalFilter
    );
    res.json({ report });
  } catch (error: unknown) {
    console.error('Daily sales report error:', error);
    res.status(500).json({ error: 'تعذر توليد التقرير اليومي للمبيعات.' });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Modana server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
