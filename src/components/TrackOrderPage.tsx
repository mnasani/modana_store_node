import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import {
  BRAND_LOGO,
  CustomerProfileData,
  DeliveryZone,
  OrderTrackingResult,
  Product,
  StoreSettings,
} from '../types';
import { apiRequest } from '../lib/api';
import { CustomerAccountModal } from './CustomerAccountModal';
import { ProductImage } from './ProductImage';
import { SupportChatWidget } from './SupportChatWidget';
import { useSeoMeta } from '../lib/useSeoMeta';

interface TrackOrderPageProps {
  settings: StoreSettings;
  products: Product[];
  deliveryZones: DeliveryZone[];
  customerToken: string | null;
  customerProfile: CustomerProfileData | null;
  onCustomerAuthSuccess: (token: string, profile: CustomerProfileData) => void;
  onCustomerProfileUpdate: (profile: CustomerProfileData) => void;
  onCustomerLogout: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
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

export function TrackOrderPage({
  settings,
  products,
  deliveryZones,
  customerToken,
  customerProfile,
  onCustomerAuthSuccess,
  onCustomerProfileUpdate,
  onCustomerLogout,
  onNotify,
}: TrackOrderPageProps) {
  const [searchParams] = useSearchParams();
  const initialOrderParam = searchParams.get('order') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrderParam);
  const [phone, setPhone] = useState('');
  const [guestFormOpen, setGuestFormOpen] = useState(Boolean(initialOrderParam));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackingResult, setTrackingResult] = useState<OrderTrackingResult | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  useSeoMeta({
    title: `تتبع حالة الطلب | ${settings.storeName}`,
    description: `تتبع طلبك وموقعه الحالي في متجر ${settings.storeName} مباشرة باستخدام رقم الطلب.`,
    keywords: 'تتبع الطلب, شحن, توصيل, مودانا',
    canonicalPath: '/track-order',
  });

  const executeTracking = useCallback(
    async (targetOrderNo: string, targetPhone?: string) => {
      const cleanOrder = targetOrderNo.trim();
      if (!cleanOrder) {
        setError('يرجى إدخال رقم الطلب أولاً.');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        if (customerToken) {
          const res = await apiRequest<{ tracking: OrderTrackingResult }>(
            `/api/customer/orders/track/${encodeURIComponent(cleanOrder)}`,
            { token: customerToken }
          );
          setTrackingResult(res.tracking);
        } else {
          const cleanPhone = (targetPhone ?? phone).trim();
          if (cleanPhone.length < 6) {
            setError('يرجى إدخال رقم الهاتف المسجل في الطلب.');
            setLoading(false);
            return;
          }
          const res = await apiRequest<{ tracking: OrderTrackingResult }>(
            '/api/store/orders/track-guest',
            {
              method: 'POST',
              body: { orderNumber: cleanOrder, phone: cleanPhone },
            }
          );
          setTrackingResult(res.tracking);
        }
      } catch (err: unknown) {
        setTrackingResult(null);
        setError(err instanceof Error ? err.message : 'تعذر العثور على بيانات هذا الطلب.');
      } finally {
        setLoading(false);
      }
    },
    [customerToken, phone]
  );

  useEffect(() => {
    if (initialOrderParam && customerToken) {
      setOrderNumber(initialOrderParam);
      executeTracking(initialOrderParam);
    }
  }, [initialOrderParam, customerToken, executeTracking]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeTracking(orderNumber, phone);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F5] text-stone-900">
      {/* Top Bar with Back-to-Store Action */}
      <header className="bg-white/95 backdrop-blur-md border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            <img
              src={BRAND_LOGO}
              alt={`شعار ${settings.storeName}`}
              className="w-9 h-9 rounded-xl object-contain shrink-0"
            />
            <span>{settings.storeName}</span>
          </Link>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="py-1.5 text-xs sm:text-sm font-bold text-stone-800 hover:text-rose-700 transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <User className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {customerProfile ? customerProfile.customer.fullName.split(' ')[0] : 'حسابي'}
              </span>
            </button>

            <Link
              to="/"
              className="px-4 py-2 rounded-full bg-stone-950 hover:bg-rose-700 text-white text-xs font-bold transition inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة إلى المتجر</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Standalone Tracking Page Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 w-full space-y-6">
        {/* Clear Breadcrumb Indicator Back to Store */}
        <div className="flex items-center justify-between gap-3 text-xs">
          <nav aria-label="مسار التنقل" className="flex items-center gap-2 text-stone-500">
            <Link
              to="/"
              className="font-bold text-stone-700 hover:text-rose-700 transition inline-flex items-center gap-1"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              المتجر الرئيسي
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-rose-700">تتبع حالة الطلب</span>
          </nav>
        </div>

        {/* Tracking Card */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-950 flex items-center gap-2.5">
              <Navigation className="w-5 h-5 text-rose-600 shrink-0" />
              تتبع حالة الطلب وموقعه الحالي
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 leading-relaxed">
              سجّل الدخول إلى حسابك لتتبع طلباتك مباشرة برقم الطلب فقط، أو تحقق باستخدام رقم الطلب والهاتف.
            </p>
          </div>

          {!customerProfile ? (
            <>
              <div className="rounded-xl border border-stone-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-extrabold text-stone-950">
                      تتبع فوري للعملاء المسجلين
                    </h2>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      سجّل الدخول إلى حسابك لإدخال رقم طلبك مباشرة واستعراض قائمة طلباتك ومواقع التوصيل المحدّثة.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="px-5 py-2.5 rounded-full bg-stone-950 hover:bg-rose-700 text-white text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تسجيل الدخول لحسابي
                </button>
              </div>

              <div className="border-t border-stone-100 pt-4 space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setGuestFormOpen((prev) => !prev);
                    setError(null);
                  }}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  هل طلبت كزائر؟ تتبع طلبك برقم الطلب ورقم الهاتف
                </button>

                {guestFormOpen && (
                  <form
                    onSubmit={handleSubmit}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1"
                  >
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        رقم الطلب
                      </label>
                      <input
                        type="text"
                        required
                        value={orderNumber}
                        onChange={(e) => setOrderNumber(e.target.value)}
                        placeholder="مثال: ORD-1001"
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono focus:outline-none focus:border-stone-900"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        رقم الهاتف المسجل بالطلب
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09xxxxxxxx"
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono focus:outline-none focus:border-stone-900"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 rounded-xl bg-stone-950 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
                      >
                        {loading ? 'جارٍ البحث...' : 'تتبع الآن'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="أدخل رقم الطلب للتتبع المباشر (مثال: ORD-1001)"
                  className="flex-1 px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono focus:outline-none focus:border-stone-900"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 rounded-full bg-stone-950 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {loading ? 'جارٍ البحث...' : 'تتبع الطلب'}
                </button>
              </form>

              {customerProfile.orders.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-stone-500 font-semibold">طلباتك المسجلة:</span>
                  {customerProfile.orders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => {
                        setOrderNumber(ord.orderNumber);
                        executeTracking(ord.orderNumber);
                      }}
                      className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold transition cursor-pointer ${
                        trackingResult?.orderNumber === ord.orderNumber
                          ? 'bg-rose-700 text-white'
                          : 'bg-stone-100 hover:bg-rose-50 hover:text-rose-700 text-stone-800'
                      }`}
                    >
                      {ord.orderNumber}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          {trackingResult && (
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
                <div className="space-y-1">
                  <p className="text-[11px] text-stone-500">رقم الطلب</p>
                  <p className="font-mono text-lg font-extrabold text-stone-950">
                    {trackingResult.orderNumber}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      trackingResult.status === 'تم التسليم'
                        ? 'bg-emerald-100 text-emerald-800'
                        : trackingResult.status === 'جاري التوصيل'
                          ? 'bg-amber-100 text-amber-800'
                          : trackingResult.status === 'ملغي'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-stone-200 text-stone-800'
                    }`}
                  >
                    {trackingResult.status}
                  </span>
                </div>
              </div>

              {/* Current Location Highlight */}
              <div className="rounded-xl bg-white border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-bold text-stone-400">الموقع الحالي للشحنة</p>
                    <p className="text-sm font-extrabold text-stone-950">
                      {trackingResult.currentLocation}
                    </p>
                    <p className="text-xs text-stone-500">
                      آخر تحديث: {formatDateTimeAr(trackingResult.trackingUpdatedAt)} · الوجهة:{' '}
                      {trackingResult.deliveryZoneName} ({trackingResult.estimatedTime})
                    </p>
                  </div>
                </div>

                {trackingResult.driver.name && (
                  <div className="flex items-center gap-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5 shrink-0">
                    {trackingResult.driver.vehicleType === 'سيارة' ? (
                      <Car className="w-4 h-4 text-stone-700" />
                    ) : trackingResult.driver.vehicleType === 'دراجة' ? (
                      <Bike className="w-4 h-4 text-stone-700" />
                    ) : (
                      <Truck className="w-4 h-4 text-stone-700" />
                    )}
                    <div>
                      <p className="font-bold text-stone-900">{trackingResult.driver.name}</p>
                      {trackingResult.driver.phone && (
                        <p className="text-[11px] text-stone-500 font-mono flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {trackingResult.driver.phone}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Delivery Timeline Steps */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {trackingResult.steps.map((step) => (
                  <div
                    key={step.key}
                    className={`p-3.5 rounded-xl border space-y-1 ${
                      step.active
                        ? 'bg-white border-rose-300 text-stone-950 shadow-2xs'
                        : step.completed
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : 'bg-white/60 border-stone-200 text-stone-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      {step.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 shrink-0" />
                      )}
                      <span>{step.label}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-85">{step.description}</p>
                  </div>
                ))}
              </div>

              {/* Order Items & Address Summary */}
              <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                  <span className="font-bold text-stone-700 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-rose-600" />
                    عنوان التوصيل: {trackingResult.address}
                  </span>
                  <span className="font-mono tabular-nums font-extrabold text-stone-950">
                    الإجمالي: {trackingResult.total.toFixed(2)} {settings.currency}
                  </span>
                </div>
                <div className="divide-y divide-stone-100">
                  {trackingResult.items.map((item, idx) => (
                    <div key={`${item.id}-${idx}`} className="py-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                          <ProductImage src={item.imageUrl} alt={item.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 truncate">{item.name}</p>
                          <p className="text-[11px] text-stone-500">
                            مقاس {item.size} · {item.color} · الكمية: {item.qty}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-stone-900 shrink-0">
                        {(item.price * item.qty).toFixed(2)} {settings.currency}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Bottom Back-to-Store CTA Strip */}
        <div className="flex justify-center pt-2">
          <Link
            to="/"
            className="px-6 py-2.5 rounded-full border border-stone-300 bg-white hover:border-stone-950 text-stone-900 text-xs font-bold transition inline-flex items-center gap-2"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة لتصفح منتجات المتجر</span>
          </Link>
        </div>
      </main>

      {/* Clean 3-Column Trust Highlights Strip Above Footer */}
      <section className="bg-white border-t border-stone-200 py-8 mt-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex items-start gap-3.5">
            <RefreshCw className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">استبدال واسترجاع مرن</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                إمكانية استبدال المقاس أو الموديل خلال 7 أيام من تاريخ الاستلام بكل سهولة.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Truck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">توصيل سريع وتتبع فوري</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                الدفع عند الاستلام مع إمكانية متابعة حالة الشحنة عبر رقم الطلب.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <ShieldCheck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">خامات مختارة بعناية</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                فحص جودة لكل قطعة قبل التغليف لضمان مطابقة المقاس واللون.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Charcoal Editorial Footer */}
      <footer className="bg-[#111119] text-stone-300 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs">
            <span className="font-extrabold text-white">أقسام المتجر:</span>
            <Link to="/" className="hover:text-white transition whitespace-nowrap">
              الصفحة الرئيسية للمتجر
            </Link>
            <Link to="/section/clothing" className="hover:text-white transition whitespace-nowrap">
              قسم الملابس (نسائي، رجالي، أطفال)
            </Link>
            <Link to="/section/women" className="hover:text-white transition whitespace-nowrap">
              ملابس نسائية
            </Link>
            <Link to="/section/men" className="hover:text-white transition whitespace-nowrap">
              ملابس رجالية
            </Link>
            <Link to="/section/kids" className="hover:text-white transition whitespace-nowrap">
              ملابس أطفال
            </Link>
            <Link to="/section/shoes" className="hover:text-white transition whitespace-nowrap">
              قسم الأحذية
            </Link>
            <Link to="/section/accessories" className="hover:text-white transition whitespace-nowrap">
              قسم الإكسسوارات
            </Link>
            <Link to="/section/offers" className="hover:text-white transition whitespace-nowrap">
              التخفيضات والعروض
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10 text-xs text-stone-400">
            <p>© 2026 {settings.storeName} للأزياء · جميع الحقوق محفوظة</p>
          </div>
        </div>
      </footer>

      <CustomerAccountModal
        open={accountModalOpen}
        initialTab="track"
        onClose={() => setAccountModalOpen(false)}
        customerToken={customerToken}
        profile={customerProfile}
        products={products}
        deliveryZones={deliveryZones}
        settings={settings}
        onAuthSuccess={onCustomerAuthSuccess}
        onProfileUpdated={onCustomerProfileUpdate}
        onLogout={onCustomerLogout}
        onAddToCart={() => {}}
        onToggleWishlist={() => {}}
        onNotify={onNotify}
      />

      <SupportChatWidget storeName={settings.storeName} />
    </div>
  );
}
