import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Heart,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Navigation,
  Package,
  Phone,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CustomerProfileData,
  DeliveryZone,
  OrderTrackingResult,
  Product,
  StoreSettings,
  getEffectivePrice,
} from '../types';
import { apiRequest } from '../lib/api';
import { ProductImage } from './ProductImage';

export type AccountTab = 'overview' | 'track' | 'shipping' | 'wishlist' | 'orders' | 'loyalty';

interface CustomerAccountModalProps {
  open: boolean;
  initialTab?: AccountTab;
  initialTrackOrderNumber?: string;
  onClose: () => void;
  customerToken: string | null;
  profile: CustomerProfileData | null;
  products: Product[];
  deliveryZones: DeliveryZone[];
  settings: StoreSettings;
  onAuthSuccess: (token: string, profile: CustomerProfileData) => void;
  onProfileUpdated: (profile: CustomerProfileData) => void;
  onLogout: () => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenProduct?: (product: Product) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function formatVisitDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  if (sec < 60) return `${sec} ثانية`;
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const remSeconds = sec % 60;
  if (hours > 0) {
    return `${hours} ساعة و ${minutes} دقيقة`;
  }
  return remSeconds > 0 ? `${minutes} دقيقة و ${remSeconds} ثانية` : `${minutes} دقيقة`;
}

function resolveArabicPathLabel(path: string): string {
  if (!path || path === '/') return 'الصفحة الرئيسية';
  if (path.startsWith('/section/women')) return 'قسم الملابس النسائية';
  if (path.startsWith('/section/men')) return 'قسم الملابس الرجالية';
  if (path.startsWith('/section/kids')) return 'قسم ملابس الأطفال';
  if (path.startsWith('/section/clothing')) return 'قسم الملابس';
  if (path.startsWith('/section/shoes')) return 'قسم الأحذية';
  if (path.startsWith('/section/accessories')) return 'قسم الإكسسوارات';
  if (path.startsWith('/section/offers')) return 'قسم التخفيضات';
  if (path.startsWith('/product/')) return `معاينة منتج (${decodeURIComponent(path.replace('/product/', ''))})`;
  return path;
}

function formatDateTimeAr(value?: string | Date | null): string {
  if (!value) return 'الآن';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'الآن';
  return d.toLocaleString('ar-EG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CustomerAccountModal({
  open,
  initialTab = 'overview',
  initialTrackOrderNumber = '',
  onClose,
  customerToken,
  profile,
  products,
  deliveryZones,
  settings,
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
  onAddToCart,
  onToggleWishlist,
  onOpenProduct,
  onNotify,
}: CustomerAccountModalProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  // Auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingZoneId, setShippingZoneId] = useState<number>(0);
  const [emailSubscribed, setEmailSubscribed] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Edit shipping/profile fields
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editZoneId, setEditZoneId] = useState<number>(0);
  const [editSubscribed, setEditSubscribed] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  // Track Order state
  const [trackOrderInput, setTrackOrderInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingResult, setTrackingResult] = useState<OrderTrackingResult | null>(null);

  const runOrderTracking = useCallback(
    async (orderNo: string) => {
      const clean = orderNo.trim();
      if (!customerToken || !clean) return;
      setTrackingLoading(true);
      setTrackingError(null);
      try {
        const res = await apiRequest<{ tracking: OrderTrackingResult }>(
          `/api/customer/orders/track/${encodeURIComponent(clean)}`,
          { token: customerToken }
        );
        setTrackingResult(res.tracking);
      } catch (err: unknown) {
        setTrackingResult(null);
        setTrackingError(err instanceof Error ? err.message : 'تعذر تتبع الطلب حالياً.');
      } finally {
        setTrackingLoading(false);
      }
    },
    [customerToken]
  );

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      if (initialTrackOrderNumber) {
        setTrackOrderInput(initialTrackOrderNumber);
        if (customerToken) {
          runOrderTracking(initialTrackOrderNumber);
        }
      }
    }
  }, [open, initialTab, initialTrackOrderNumber, customerToken, runOrderTracking]);

  useEffect(() => {
    if (profile?.customer) {
      setEditFullName(profile.customer.fullName);
      setEditPhone(profile.customer.phone || '');
      setEditAddress(profile.customer.shippingAddress || '');
      setEditZoneId(profile.customer.shippingZoneId || deliveryZones[0]?.id || 0);
      setEditSubscribed(profile.customer.emailSubscribed);
    }
  }, [profile, deliveryZones]);

  useEffect(() => {
    if (deliveryZones.length > 0 && shippingZoneId === 0) {
      setShippingZoneId(deliveryZones[0].id);
    }
  }, [deliveryZones, shippingZoneId]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await apiRequest<{ token: string; profile: CustomerProfileData }>(
          '/api/customer/login',
          {
            method: 'POST',
            body: { email: email.trim(), password },
          }
        );
        onAuthSuccess(res.token, res.profile);
        setPassword('');
        setActiveTab(initialTab || 'overview');
        onNotify(`أهلاً بعودتك يا ${res.profile.customer.fullName}`, 'success');
      } else {
        const res = await apiRequest<{ token: string; profile: CustomerProfileData }>(
          '/api/customer/register',
          {
            method: 'POST',
            body: {
              email: email.trim(),
              password,
              fullName: fullName.trim(),
              phone: phone.trim(),
              shippingAddress: shippingAddress.trim(),
              shippingZoneId: shippingZoneId || null,
              emailSubscribed,
            },
          }
        );
        onAuthSuccess(res.token, res.profile);
        setPassword('');
        setActiveTab(initialTab || 'overview');
        onNotify('تم إنشاء حسابك بنجاح وحصلت على 20 نقطة ولاء ترحيبية!', 'success');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'تعذر إتمام العملية حالياً.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerToken) return;
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ profile: CustomerProfileData }>('/api/customer/profile', {
        method: 'PUT',
        token: customerToken,
        body: {
          fullName: editFullName.trim(),
          phone: editPhone.trim(),
          shippingAddress: editAddress.trim(),
          shippingZoneId: editZoneId || null,
          emailSubscribed: editSubscribed,
        },
      });
      onProfileUpdated(res.profile);
      onNotify('تم حفظ بيانات الشحن والاشتراك بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ التعديلات', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackOrderInput.trim()) {
      setTrackingError('يرجى إدخال رقم الطلب مثل ORD-5010');
      return;
    }
    runOrderTracking(trackOrderInput);
  };

  const wishlistProducts = profile
    ? products.filter((p) => profile.wishlistIds.includes(p.id))
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl border border-stone-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-stone-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-700/90 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                {profile ? `حسابي — ${profile.customer.fullName}` : `حساب العملاء — ${settings.storeName}`}
              </h3>
              <p className="text-[11px] text-stone-300 truncate">
                {profile
                  ? `${profile.customer.email} · المستوى: ${profile.loyalty.tier} (${profile.loyalty.points} نقطة)`
                  : 'سجّل الدخول لتتبع طلباتك، الحصول على توصيات مخصصة، وتقييم مشترياتك'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!customerToken || !profile ? (
          <div className="p-6 overflow-y-auto space-y-5">
            {initialTab === 'track' && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  لتتبع حالة طلبك وموقعه الحالي، يرجى تسجيل الدخول أو إنشاء حساب باستخدام نفس رقم الهاتف المستخدم في الطلب.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`py-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`py-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                إنشاء حساب عميل جديد
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      الاسم الكامل
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثال: سارة العلي"
                      className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      رقم الهاتف (لربط نقاط الولاء والطلبات)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09xxxxxxxx"
                      className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    البريد الإلكتروني
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      dir="ltr"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-left focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      dir="ltr"
                      required
                      minLength={authMode === 'register' ? 6 : 1}
                      autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-left focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>
              </div>

              {authMode === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        عنوان الشحن الافتراضي (اختياري)
                      </label>
                      <input
                        type="text"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="المدينة، الحي، الشارع، رقم البناء..."
                        className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-stone-900"
                      />
                    </div>
                    {deliveryZones.length > 0 && (
                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1">
                          منطقة التوصيل المفضلة
                        </label>
                        <select
                          value={shippingZoneId}
                          onChange={(e) => setShippingZoneId(Number(e.target.value))}
                          className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold"
                        >
                          {deliveryZones.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.name} ({z.fee.toFixed(2)} {settings.currency})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50/70 border border-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailSubscribed}
                      onChange={(e) => setEmailSubscribed(e.target.checked)}
                      className="mt-0.5 accent-rose-700"
                    />
                    <span className="text-xs text-stone-800 leading-relaxed">
                      <strong>الاشتراك في إيميلات المقترحات المخصصة:</strong> استلم اقتراحات منتجات
                      تناسب ذوقك ومفضلتك وتنبيهات العروض ورصيد نقاط الولاء على بريدك الإلكتروني.
                    </span>
                  </label>
                </>
              )}

              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-stone-900 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {authMode === 'login' ? (
                  <>
                    <User className="w-4 h-4" />
                    {authSubmitting ? 'جارٍ الدخول...' : 'تسجيل الدخول إلى حسابي'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {authSubmitting ? 'جارٍ إنشاء الحساب...' : 'إنشاء حساب العميل (+20 نقطة ولاء)'}
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Account Tabs */}
            <div className="px-4 pt-3 pb-2 bg-stone-50 border-b border-stone-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {(
                [
                  ['overview', 'ملخصي والزيارات', Clock],
                  ['track', 'تتبع الطلب', Navigation],
                  ['loyalty', 'توصيات لك ونقاطي', Sparkles],
                  ['orders', `مشترياتي (${profile.orders.length})`, Package],
                  ['wishlist', `المفضلة (${wishlistProducts.length})`, Heart],
                  ['shipping', 'معلومات الشحن', MapPin],
                ] as Array<[AccountTab, string, typeof Clock]>
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === key
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:bg-stone-200/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* Active Tab Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/70">
                      <p className="text-[11px] font-semibold text-stone-500">إجمالي مدة الزيارة</p>
                      <p className="text-sm font-extrabold text-stone-900 mt-1">
                        {formatVisitDuration(profile.customer.totalVisitSeconds)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/70">
                      <p className="text-[11px] font-semibold text-stone-500">عدد الزيارات</p>
                      <p className="text-lg font-extrabold font-mono tabular-nums text-stone-900 mt-1">
                        {profile.customer.visitCount}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/60">
                      <p className="text-[11px] font-semibold text-rose-700">نقاط الولاء</p>
                      <p className="text-lg font-extrabold font-mono tabular-nums text-rose-700 mt-1">
                        {profile.loyalty.points} نقطة
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/70">
                      <p className="text-[11px] font-semibold text-stone-500">المفضلة / الطلبات</p>
                      <p className="text-lg font-extrabold font-mono tabular-nums text-stone-900 mt-1">
                        {wishlistProducts.length} / {profile.orders.length}
                      </p>
                    </div>
                  </div>

                  {/* Quick Personalized Recommendations Preview in Overview */}
                  {profile.recommendations.length > 0 && (
                    <div className="p-4 rounded-xl border border-rose-200/80 bg-rose-50/30 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-extrabold text-stone-950 flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-rose-700" />
                            محرك الاقتراحات المخصصة بناءً على تصفحك وتفضيلاتك
                          </h4>
                          {profile.preferredCategories && profile.preferredCategories.length > 0 && (
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              الأقسام الأكثر اهتماماً لديك:{' '}
                              <span className="font-bold text-rose-700">
                                {profile.preferredCategories.map((c) => c.category).join(' · ')}
                              </span>
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('loyalty')}
                          className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          عرض جميع التوصيات ({profile.recommendations.length}) ←
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {profile.recommendations.slice(0, 2).map((rec) => (
                          <div
                            key={`ov-rec-${rec.id}`}
                            className="p-3 rounded-xl border border-stone-200 bg-white flex items-center gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (onOpenProduct) {
                                  onOpenProduct(rec);
                                  onClose();
                                }
                              }}
                              className="w-14 h-14 rounded-lg overflow-hidden bg-stone-100 shrink-0 cursor-pointer"
                            >
                              <ProductImage src={rec.imageUrl} alt={rec.name} />
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] font-bold text-rose-700 truncate">
                                {rec.matchReason}
                              </p>
                              <h5 className="text-xs font-bold text-stone-900 truncate">{rec.name}</h5>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="font-mono tabular-nums text-xs font-extrabold text-stone-900">
                                  {getEffectivePrice(rec).toFixed(2)} {settings.currency}
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                  {rec.ratingCount > 0
                                    ? `${rec.avgRating.toFixed(1)} (${rec.ratingCount})`
                                    : 'جديد'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={rec.stock <= 0}
                              onClick={() => onAddToCart(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              أضف
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Email Subscription Status */}
                  <div className="p-4 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-white">
                    <div className="flex items-center gap-3">
                      <Mail className="w-5 h-5 text-rose-700 shrink-0" />
                      <div>
                        <p className="text-xs font-extrabold text-stone-900">
                          إيميلات العروض والاقتراحات المخصصة
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {profile.customer.emailSubscribed
                            ? 'أنت مشترك حالياً — ستصلك اقتراحات منتجات تناسب ذوقك ومفضلتك على بريدك.'
                            : 'الاشتراك البريدي متوقف — يمكنك تفعيله من تبويب معلومات الشحن.'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                        profile.customer.emailSubscribed
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {profile.customer.emailSubscribed ? 'مشترك بالإيميل' : 'غير مشترك'}
                    </span>
                  </div>

                  {/* Recent Visit Logs */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-rose-700" />
                      سجل مدة زياراتك لأقسام المتجر
                    </h4>
                    {profile.recentVisits.length === 0 ? (
                      <p className="text-xs text-stone-400 bg-stone-50 rounded-xl p-4 border border-stone-200 text-center">
                        يتم احتساب مدة زيارتك تلقائياً أثناء تصفحك لأقسام ومنتجات المتجر...
                      </p>
                    ) : (
                      <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                        {profile.recentVisits.slice(0, 6).map((v) => (
                          <div
                            key={v.id}
                            className="px-4 py-2.5 flex items-center justify-between text-xs bg-white"
                          >
                            <span className="font-bold text-stone-800">
                              {resolveArabicPathLabel(v.sectionPath)}
                            </span>
                            <span className="font-mono tabular-nums text-rose-700 font-bold">
                              {formatVisitDuration(v.durationSeconds)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'track' && (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-stone-950 flex items-center gap-1.5">
                        <Navigation className="w-4 h-4 text-rose-700" />
                        تتبع حالة الطلب وموقعه الحالي
                      </h4>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        أدخل رقم طلبك (مثال: ORD-5010) لعرض حالة التجهيز والتوصيل والموقع الحالي المسجل
                      </p>
                    </div>

                    <form onSubmit={handleTrackSubmit} className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          dir="ltr"
                          value={trackOrderInput}
                          onChange={(e) => setTrackOrderInput(e.target.value.toUpperCase())}
                          placeholder="ORD-5010"
                          className="w-full pr-9 pl-3 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-mono font-bold text-left uppercase focus:outline-none focus:border-stone-900"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={trackingLoading}
                        className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition shrink-0 cursor-pointer"
                      >
                        {trackingLoading ? 'جارٍ البحث...' : 'تتبع الطلب'}
                      </button>
                    </form>

                    {profile.orders.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-stone-500 font-semibold">طلباتك السريعة:</span>
                        {profile.orders.slice(0, 5).map((ord) => (
                          <button
                            key={`quick-track-${ord.id}`}
                            type="button"
                            onClick={() => {
                              setTrackOrderInput(ord.orderNumber);
                              runOrderTracking(ord.orderNumber);
                            }}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold transition cursor-pointer ${
                              trackingResult?.orderNumber === ord.orderNumber
                                ? 'bg-stone-900 text-white border-stone-900'
                                : 'bg-white border-stone-200 text-stone-700 hover:border-stone-900'
                            }`}
                          >
                            {ord.orderNumber}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {trackingError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{trackingError}</span>
                    </div>
                  )}

                  {trackingResult && (
                    <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden space-y-0">
                      {/* Order Header */}
                      <div className="px-5 py-4 bg-stone-900 text-white flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] text-stone-300">رقم الطلب</p>
                          <p className="font-mono text-base font-extrabold">{trackingResult.orderNumber}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-lg text-xs font-extrabold ${
                              trackingResult.status === 'تم التسليم'
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                                : trackingResult.status === 'جاري التوصيل'
                                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                                  : trackingResult.status === 'ملغي'
                                    ? 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                            }`}
                          >
                            {trackingResult.status}
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-5">
                        {/* Stored Current Location Highlight */}
                        <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-rose-700 text-white flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-bold text-rose-700">الموقع الحالي للطلب</p>
                            <p className="text-sm font-extrabold text-stone-950 mt-0.5">
                              {trackingResult.currentLocation}
                            </p>
                            <p className="text-[11px] text-stone-500 mt-1">
                              آخر تحديث: {formatDateTimeAr(trackingResult.trackingUpdatedAt)} · الوجهة:{' '}
                              {trackingResult.deliveryZoneName} ({trackingResult.estimatedTime})
                            </p>
                          </div>
                        </div>

                        {/* Timeline Steps */}
                        <div className="space-y-3">
                          <h5 className="text-xs font-extrabold text-stone-900">مراحل التوصيل</h5>
                          <div className="space-y-2.5">
                            {trackingResult.steps.map((step, idx) => (
                              <div
                                key={step.key}
                                className={`p-3 rounded-xl border flex items-start gap-3 ${
                                  step.active
                                    ? 'border-stone-900 bg-stone-50'
                                    : step.completed
                                      ? 'border-emerald-200 bg-emerald-50/40'
                                      : 'border-stone-200 bg-white opacity-60'
                                }`}
                              >
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 mt-0.5 ${
                                    step.key === 'cancelled'
                                      ? 'bg-rose-700 text-white'
                                      : step.completed
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-stone-200 text-stone-600'
                                  }`}
                                >
                                  {step.completed ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <div>
                                  <p className="text-xs font-extrabold text-stone-900">{step.label}</p>
                                  <p className="text-[11px] text-stone-600 mt-0.5">{step.description}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Driver & Delivery Info */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                            <p className="text-[11px] font-bold text-stone-500">سائق التوصيل والمركبة</p>
                            <p className="font-extrabold text-stone-900 flex items-center gap-1.5">
                              {trackingResult.driver.vehicleType === 'سيارة' ? (
                                <Car className="w-4 h-4 text-sky-700" />
                              ) : trackingResult.driver.vehicleType === 'دراجة' ? (
                                <Bike className="w-4 h-4 text-rose-700" />
                              ) : (
                                <Truck className="w-4 h-4 text-stone-500" />
                              )}
                              {trackingResult.driver.name}
                            </p>
                            {trackingResult.driver.vehicleDetails && (
                              <p className="text-[11px] text-stone-600">
                                {trackingResult.driver.vehicleType} · {trackingResult.driver.vehicleDetails}
                              </p>
                            )}
                            {trackingResult.driver.phone && (
                              <p className="text-[11px] font-mono text-stone-600">
                                هاتف السائق: {trackingResult.driver.phone}
                              </p>
                            )}
                          </div>

                          <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                            <p className="text-[11px] font-bold text-stone-500">عنوان التسليم والفاتورة</p>
                            <p className="font-bold text-stone-900">{trackingResult.address}</p>
                            <p className="text-[11px] text-stone-600">
                              أجور التوصيل:{' '}
                              <span className="font-mono font-bold">
                                {trackingResult.deliveryFee.toFixed(2)} {settings.currency}
                              </span>
                            </p>
                            <p className="text-xs font-extrabold text-rose-700 font-mono tabular-nums">
                              الإجمالي: {trackingResult.total.toFixed(2)} {settings.currency}
                            </p>
                          </div>
                        </div>

                        {/* Items */}
                        <div className="border-t border-stone-100 pt-3 space-y-1.5">
                          <p className="text-[11px] font-bold text-stone-500">محتويات الشحنة</p>
                          {trackingResult.items.map((it, idx) => (
                            <div
                              key={`${it.id}-${idx}`}
                              className="flex items-center justify-between text-xs text-stone-700"
                            >
                              <span>
                                {it.name} ({it.size}) × <strong className="font-mono">{it.qty}</strong>
                              </span>
                              <span className="font-mono font-bold">
                                {(it.price * it.qty).toFixed(2)} {settings.currency}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'shipping' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        الاسم الكامل
                      </label>
                      <input
                        type="text"
                        required
                        value={editFullName}
                        onChange={(e) => setEditFullName(e.target.value)}
                        className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        رقم الهاتف للتوصيل والولاء
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          placeholder="09xxxxxxxx"
                          className="w-full pr-9 pl-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      عنوان الشحن التفصيلي (يُعبّأ تلقائياً في سلة الشراء)
                    </label>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="المدينة، الحي، الشارع، رقم البناء والطابق..."
                      className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs"
                    />
                  </div>

                  {deliveryZones.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        منطقة التوصيل الافتراضية
                      </label>
                      <select
                        value={editZoneId}
                        onChange={(e) => setEditZoneId(Number(e.target.value))}
                        className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold"
                      >
                        {deliveryZones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name} — {z.fee.toFixed(2)} {settings.currency} ({z.estimatedTime})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editSubscribed}
                      onChange={(e) => setEditSubscribed(e.target.checked)}
                      className="mt-0.5 accent-rose-700"
                    />
                    <span className="text-xs text-stone-800 leading-relaxed">
                      <strong>استلام إيميلات اقتراحات المنتجات المخصصة:</strong> اقترح لي منتجات
                      تناسب اهتماماتي ومفضلتى وأبلغني برصيد نقاط الولاء والعروض.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingProfile ? 'جارٍ الحفظ...' : 'حفظ معلومات الشحن'}
                  </button>
                </form>
              )}

              {activeTab === 'wishlist' && (
                <div className="space-y-3">
                  {wishlistProducts.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200">
                      قائمة المفضلة المحفوظة في حسابك فارغة حالياً. اضغط على أيقونة القلب بجانب أي منتج لحفظه هنا.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {wishlistProducts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-3 p-3 rounded-xl border border-stone-200 bg-white"
                        >
                          <div className="w-16 h-16 rounded-lg overflow-hidden bg-stone-100 shrink-0">
                            <ProductImage src={p.imageUrl} alt={p.name} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs font-bold text-stone-900 truncate">{p.name}</h4>
                            <p className="text-[11px] text-stone-500">
                              {p.category} · {p.size}
                            </p>
                            <p className="font-mono tabular-nums text-xs font-extrabold text-rose-700 mt-0.5">
                              {getEffectivePrice(p).toFixed(2)} {settings.currency}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={p.stock <= 0}
                              onClick={() => onAddToCart(p)}
                              className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-rose-700 disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              للسلة
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleWishlist(p.id)}
                              className="px-2.5 py-1 rounded-lg border border-stone-200 hover:border-rose-300 text-stone-500 hover:text-rose-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              إزالة
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'orders' && (
                <div className="space-y-3">
                  {profile.orders.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                      <p>لا توجد طلبات مسجلة مرتبطة بحسابك أو رقم هاتفك بعد.</p>
                      {!profile.customer.phone && (
                        <p className="text-rose-700 font-bold">
                          أضف رقم هاتفك في تبويب "معلومات الشحن" لربط مشترياتك تلقائياً.
                        </p>
                      )}
                    </div>
                  ) : (
                    profile.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-4 rounded-xl border border-stone-200 bg-white space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
                          <div>
                            <span className="font-mono font-extrabold text-xs text-stone-950">
                              {ord.orderNumber}
                            </span>
                            <span className="text-[11px] text-stone-500 mr-2">
                              {ord.deliveryZoneName || 'توصيل'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                                ord.status === 'تم التسليم'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : ord.status === 'جاري التوصيل'
                                    ? 'bg-blue-50 text-blue-700'
                                    : ord.status === 'ملغي'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {ord.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setTrackOrderInput(ord.orderNumber);
                                setActiveTab('track');
                                runOrderTracking(ord.orderNumber);
                              }}
                              className="px-2.5 py-1 rounded-md border border-stone-300 hover:border-stone-900 text-stone-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Navigation className="w-3 h-3" />
                              تتبع
                            </button>
                          </div>
                        </div>

                        {ord.currentLocation && (
                          <p className="text-[11px] text-stone-600 flex items-center gap-1.5 bg-stone-50 px-2.5 py-1.5 rounded-lg">
                            <MapPin className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                            <span>{ord.currentLocation}</span>
                          </p>
                        )}

                        <div className="space-y-1 text-xs text-stone-700">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="flex items-center justify-between">
                              <span>
                                {it.name} × <strong className="font-mono">{it.qty}</strong>
                              </span>
                              <span className="font-mono tabular-nums font-bold">
                                {(it.price * it.qty).toFixed(2)} {settings.currency}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between text-xs">
                          <span className="text-stone-500">
                            الشحن: {ord.deliveryFee.toFixed(2)} {settings.currency}
                            {ord.loyaltyPointsEarned ? ` · +${ord.loyaltyPointsEarned} نقطة ولاء` : ''}
                          </span>
                          <strong className="font-mono tabular-nums text-rose-700">
                            الإجمالي: {ord.total.toFixed(2)} {settings.currency}
                          </strong>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'loyalty' && (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-gradient-to-l from-stone-900 to-stone-800 text-white flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Award className="w-8 h-8 text-amber-400 shrink-0" />
                      <div>
                        <p className="text-xs text-stone-300">رصيد نقاط الولاء الخاص بك</p>
                        <p className="text-2xl font-extrabold font-mono tabular-nums">
                          {profile.loyalty.points} نقطة
                        </p>
                        <p className="text-[11px] text-amber-300 font-bold">
                          المستوى: {profile.loyalty.tier} · القيمة القابلة للاستبدال:{' '}
                          {profile.loyalty.redeemableValue.toFixed(2)} {settings.currency}
                        </p>
                      </div>
                    </div>
                    <div className="text-xs text-stone-300 text-left">
                      <p>إجمالي المشتريات:</p>
                      <p className="font-mono tabular-nums font-extrabold text-white text-sm">
                        {profile.loyalty.totalSpent.toFixed(2)} {settings.currency}
                      </p>
                    </div>
                  </div>

                  {/* Preferred Categories based on DB browsing history */}
                  {profile.preferredCategories && profile.preferredCategories.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-stone-600">
                        تفضيلاتك حسب تاريخ التصفح والاهتمامات:
                      </span>
                      {profile.preferredCategories.map((cat) => (
                        <span
                          key={cat.category}
                          className="px-2.5 py-1 rounded-md bg-white border border-stone-200 text-[11px] font-bold text-stone-800"
                        >
                          {cat.category}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-rose-700" />
                      منتجات مقترحة خصيصاً لك مع متوسط تقييمات العملاء
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {profile.recommendations.map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 rounded-xl border border-stone-200 bg-white flex items-center gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenProduct) {
                                onOpenProduct(rec);
                                onClose();
                              }
                            }}
                            className="w-16 h-16 rounded-lg overflow-hidden bg-stone-100 shrink-0 cursor-pointer"
                          >
                            <ProductImage src={rec.imageUrl} alt={rec.name} />
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] font-bold text-rose-700 truncate">
                              {rec.matchReason}
                            </p>
                            <h5 className="text-xs font-bold text-stone-900 truncate">{rec.name}</h5>
                            <div className="flex items-center gap-2 mt-0.5">
                              <p className="font-mono tabular-nums text-xs font-extrabold text-stone-900">
                                {getEffectivePrice(rec).toFixed(2)} {settings.currency}
                              </p>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                {rec.ratingCount > 0
                                  ? `${rec.avgRating.toFixed(1)} (${rec.ratingCount} تقييم)`
                                  : 'بدون تقييمات'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={rec.stock <= 0}
                            onClick={() => onAddToCart(rec)}
                            className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            أضف
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-stone-500">
                آخر تحديث للجلسة: نشط الآن
              </span>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="px-3.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                تسجيل الخروج
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
