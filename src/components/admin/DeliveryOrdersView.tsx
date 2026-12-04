import { useState } from 'react';
import {
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Coins,
  Edit3,
  MapPin,
  Plus,
  Save,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  DeliveryDriver,
  DeliveryZone,
  DriverVehicleType,
  OnlineOrder,
  StoreSettings,
} from '../../types';
import { ProductImage } from '../ProductImage';
import { apiRequest } from '../../lib/api';

interface DeliveryOrdersViewProps {
  orders: OnlineOrder[];
  drivers: DeliveryDriver[];
  deliveryZones: DeliveryZone[];
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function DeliveryOrdersView({
  orders,
  drivers,
  deliveryZones,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: DeliveryOrdersViewProps) {
  const [section, setSection] = useState<'orders' | 'drivers' | 'zones'>('orders');
  const [filter, setFilter] = useState('الكل');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [locationDrafts, setLocationDrafts] = useState<Record<number, string>>({});
  const [editingLocationId, setEditingLocationId] = useState<number | null>(null);

  // Add Driver Form State
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<DriverVehicleType>('دراجة');
  const [vehicleDetails, setVehicleDetails] = useState('');
  const [addingDriver, setAddingDriver] = useState(false);

  // Add Delivery Zone Form State
  const [zoneName, setZoneName] = useState('');
  const [zoneFee, setZoneFee] = useState<number>(4);
  const [zoneEstTime, setZoneEstTime] = useState('30 - 45 دقيقة');
  const [zoneVehiclePref, setZoneVehiclePref] = useState<'دراجة' | 'سيارة' | 'الكل'>('الكل');
  const [addingZone, setAddingZone] = useState(false);

  // Free Delivery Threshold State
  const [freeThreshold, setFreeThreshold] = useState<number>(settings.freeDeliveryThreshold);
  const [savingThreshold, setSavingThreshold] = useState(false);

  const pendingCount = orders.filter((o) => o.status === 'قيد الانتظار').length;
  const shippingCount = orders.filter((o) => o.status === 'جاري التوصيل').length;
  const deliveredCount = orders.filter((o) => o.status === 'تم التسليم').length;
  const totalDeliveryFees = Number(
    orders
      .filter((o) => o.status !== 'ملغي')
      .reduce((sum, o) => sum + (o.deliveryFee || 0), 0)
      .toFixed(2)
  );

  const filtered = orders.filter((o) => filter === 'الكل' || o.status === filter);

  const updateOrder = async (
    orderId: number,
    updates: {
      driverId?: number | null;
      driver?: string;
      deliveryZoneName?: string;
      deliveryFee?: number;
      status?: string;
      currentLocation?: string;
    },
    successMsg: string
  ) => {
    setBusyId(orderId);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        token,
        body: updates,
      });
      onDataChanged();
      onNotify(successMsg, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث الطلب', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingDriver(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/drivers', {
        method: 'POST',
        token,
        body: {
          name: driverName,
          phone: driverPhone,
          vehicleType,
          vehicleDetails,
          status: 'متاح',
        },
      });
      setDriverName('');
      setDriverPhone('');
      setVehicleDetails('');
      onDataChanged();
      onNotify(`تمت إضافة السائق ${driverName} (${vehicleType}) بنجاح`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة السائق', 'error');
    } finally {
      setAddingDriver(false);
    }
  };

  const handleUpdateDriver = async (
    id: number,
    updates: { status?: string; vehicleType?: DriverVehicleType }
  ) => {
    setBusyId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/drivers/${id}`, {
        method: 'PATCH',
        token,
        body: updates,
      });
      onDataChanged();
      onNotify('تم تحديث بيانات السائق', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث بيانات السائق', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDriver = async (id: number) => {
    setBusyId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/drivers/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف السائق من القائمة', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف السائق', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingZone(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/delivery-zones', {
        method: 'POST',
        token,
        body: {
          name: zoneName,
          fee: Number(zoneFee),
          estimatedTime: zoneEstTime,
          vehiclePreference: zoneVehiclePref,
          active: true,
        },
      });
      setZoneName('');
      setZoneFee(4);
      onDataChanged();
      onNotify('تمت إضافة منطقة وتكلفة التوصيل بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إضافة المنطقة', 'error');
    } finally {
      setAddingZone(false);
    }
  };

  const handleUpdateZone = async (
    id: number,
    updates: { fee?: number; active?: boolean; vehiclePreference?: string }
  ) => {
    setBusyId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/delivery-zones/${id}`, {
        method: 'PATCH',
        token,
        body: updates,
      });
      onDataChanged();
      onNotify('تم تحديث إعدادات منطقة التوصيل', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث المنطقة', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteZone = async (id: number) => {
    setBusyId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/delivery-zones/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف منطقة التوصيل', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف المنطقة', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveFreeThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingThreshold(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token,
        body: {
          storeName: settings.storeName,
          currency: settings.currency,
          lowStockThreshold: settings.lowStockThreshold,
          receiptFooter: settings.receiptFooter,
          freeDeliveryThreshold: Number(freeThreshold) || 0,
          loyaltyPointsPerCurrency: settings.loyaltyPointsPerCurrency,
          loyaltyPointValue: settings.loyaltyPointValue,
          loyaltyMinRedeem: settings.loyaltyMinRedeem,
        },
      });
      onDataChanged();
      onNotify('تم تحديث حد التوصيل المجاني بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ حد التوصيل المجاني', 'error');
    } finally {
      setSavingThreshold(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">بانتظار التجهيز</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-amber-600 mt-1">
              {pendingCount}
            </p>
          </div>
          <Clock className="w-6 h-6 text-amber-500" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">قيد التوصيل</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-sky-700 mt-1">
              {shippingCount}
            </p>
          </div>
          <Truck className="w-6 h-6 text-sky-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">تم التسليم والتحصيل</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              {deliveredCount}
            </p>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي تكاليف التوصيل</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
              {totalDeliveryFees.toFixed(2)} {settings.currency}
            </p>
          </div>
          <Coins className="w-6 h-6 text-rose-600" />
        </div>
      </div>

      {/* Section Switcher: Orders / Drivers / Delivery Costs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSection('orders')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            section === 'orders'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Truck className="w-4 h-4 text-rose-700" />
          طلبات الموقع والتوصيل ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('drivers')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            section === 'drivers'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-sky-700" />
          السائقون (سيارة / دراجة) ({drivers.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('zones')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            section === 'zones'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-4 h-4 text-emerald-700" />
          تكاليف ومناطق التوصيل ({deliveryZones.length})
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ONLINE ORDERS & DELIVERY WORKFLOW                          */}
      {/* ================================================================= */}
      {section === 'orders' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                سجل طلبات الموقع الإلكتروني والتوصيل
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                عيّن سائق التوصيل (سيارة أو دراجة) وتابع تكلفة التوصيل لكل طلب
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['الكل', 'قيد الانتظار', 'جاري التوصيل', 'تم التسليم'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilter(st)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    filter === st
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-semibold">رقم الطلب</th>
                  <th className="py-3 px-4 font-semibold">العميل والعنوان</th>
                  <th className="py-3 px-4 font-semibold">القطع</th>
                  <th className="py-3 px-4 font-semibold">المنطقة وتكلفة التوصيل</th>
                  <th className="py-3 px-4 font-semibold">الإجمالي</th>
                  <th className="py-3 px-4 font-semibold">السائق (المركبة)</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      لا توجد طلبات توصيل ضمن هذا التصنيف
                    </td>
                  </tr>
                ) : (
                  filtered.map((ord) => {
                    const locked = ord.status === 'تم التسليم' || ord.status === 'ملغي';
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">
                            {ord.customerName} · <span className="font-mono">{ord.phone}</span>
                          </p>
                          <p className="text-[11px] text-slate-500">{ord.address}</p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-1.5">
                            {ord.items.map((it, idx) => (
                              <div key={`${it.id}-${idx}`} className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-md overflow-hidden border border-slate-200 shrink-0">
                                  <ProductImage src={it.imageUrl} alt={it.name} />
                                </div>
                                <span className="text-slate-700">
                                  {it.name} ({it.size}) ×{it.qty}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {locked ? (
                            <div>
                              <p className="font-semibold text-slate-800">
                                {ord.deliveryZoneName || 'وسط المدينة'}
                              </p>
                              <p className="font-mono tabular-nums text-[11px] text-slate-500">
                                {ord.deliveryFee === 0
                                  ? 'توصيل مجاني'
                                  : `${ord.deliveryFee.toFixed(2)} ${settings.currency}`}
                              </p>
                            </div>
                          ) : (
                            <select
                              value={`${ord.deliveryZoneName || 'وسط المدينة'}::${ord.deliveryFee}`}
                              disabled={busyId === ord.id}
                              onChange={(e) => {
                                const [zName, zFee] = e.target.value.split('::');
                                updateOrder(
                                  ord.id,
                                  { deliveryZoneName: zName, deliveryFee: Number(zFee) },
                                  'تم تحديث منطقة وتكلفة التوصيل للطلب'
                                );
                              }}
                              className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                            >
                              {!deliveryZones.some(
                                (z) =>
                                  z.name === (ord.deliveryZoneName || 'وسط المدينة') &&
                                  z.fee === ord.deliveryFee
                              ) && (
                                <option
                                  value={`${ord.deliveryZoneName || 'وسط المدينة'}::${ord.deliveryFee}`}
                                >
                                  {ord.deliveryZoneName || 'وسط المدينة'} (
                                  {ord.deliveryFee === 0
                                    ? 'مجاني'
                                    : `${ord.deliveryFee} ${settings.currency}`}
                                  )
                                </option>
                              )}
                              {deliveryZones.map((z) => (
                                <option key={z.id} value={`${z.name}::${z.fee}`}>
                                  {z.name} ({z.fee} {settings.currency})
                                </option>
                              ))}
                              <option value={`${ord.deliveryZoneName || 'وسط المدينة'}::0`}>
                                توصيل مجاني (0 {settings.currency})
                              </option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums">
                          <p className="font-extrabold text-rose-700">
                            {ord.total.toFixed(2)} {settings.currency}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            بضاعة {ord.subtotal.toFixed(2)} + شحن {ord.deliveryFee.toFixed(2)}
                          </p>
                          {(ord.couponDiscount || 0) > 0 && (
                            <p className="text-[10px] text-emerald-700 font-semibold">
                              كوبون {ord.couponCode}: -{ord.couponDiscount?.toFixed(2)}
                            </p>
                          )}
                          {(ord.loyaltyDiscount || 0) > 0 && (
                            <p className="text-[10px] text-amber-700 font-semibold">
                              ولاء ({ord.loyaltyPointsUsed} ن): -{ord.loyaltyDiscount?.toFixed(2)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={ord.driverId ? String(ord.driverId) : ''}
                            disabled={busyId === ord.id || locked}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateOrder(
                                ord.id,
                                { driverId: val ? Number(val) : null },
                                'تم تعيين سائق التوصيل للطلب'
                              );
                            }}
                            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                          >
                            <option value="">
                              {ord.driver && ord.driver !== 'غير معين' && !ord.driverId
                                ? ord.driver
                                : 'غير معين'}
                            </option>
                            {drivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.vehicleType}) · {d.status}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 space-y-1.5 min-w-[220px]">
                          <span
                            className={`font-bold block ${
                              ord.status === 'تم التسليم'
                                ? 'text-emerald-700'
                                : ord.status === 'جاري التوصيل'
                                  ? 'text-sky-700'
                                  : ord.status === 'ملغي'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                            }`}
                          >
                            {ord.status}
                          </span>
                          {locked ? (
                            <p className="text-[11px] text-slate-500 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{ord.currentLocation || 'تمت الأرشفة'}</span>
                            </p>
                          ) : editingLocationId === ord.id ? (
                            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-rose-700 shrink-0" />
                                  موقع التتبع الظاهر للعميل
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingLocationId(null)}
                                  aria-label="إلغاء تعديل الموقع"
                                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={
                                  locationDrafts[ord.id] !== undefined
                                    ? locationDrafts[ord.id]
                                    : ord.currentLocation || ''
                                }
                                onChange={(e) =>
                                  setLocationDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: e.target.value,
                                  }))
                                }
                                placeholder="مثال: خرج مع السائق نحو وسط المدينة"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-[11px] font-medium focus:outline-none focus:border-slate-900"
                              />
                              <div className="flex flex-wrap gap-1">
                                {[
                                  'مستودع مودانا - قيد التجهيز',
                                  'تم التغليف وجاهز للشحن',
                                  'في الطريق إلى عنوان العميل',
                                ].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setLocationDrafts((prev) => ({
                                        ...prev,
                                        [ord.id]: preset,
                                      }))
                                    }
                                    className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:border-slate-400 text-[10px] text-slate-600 cursor-pointer"
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingLocationId(null)}
                                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-600 text-[11px] font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === ord.id}
                                  onClick={async () => {
                                    const nextLoc = (
                                      locationDrafts[ord.id] ?? ord.currentLocation ?? ''
                                    ).trim();
                                    if (nextLoc.length < 2) {
                                      onNotify('يرجى كتابة موقع تتبع واضح للعميل', 'error');
                                      return;
                                    }
                                    await updateOrder(
                                      ord.id,
                                      { currentLocation: nextLoc },
                                      'تم تحديث موقع التتبع الظاهر للعميل'
                                    );
                                    setEditingLocationId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Save className="w-3 h-3" />
                                  حفظ
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span
                                className="inline-flex items-center gap-1 min-w-0"
                                title="موقع التتبع الظاهر للعميل في صفحة تتبع الطلب"
                              >
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {ord.currentLocation || 'مستودع مودانا - قيد التجهيز'}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setLocationDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: prev[ord.id] ?? ord.currentLocation ?? '',
                                  }));
                                  setEditingLocationId(ord.id);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-rose-700 shrink-0 cursor-pointer whitespace-nowrap"
                              >
                                <Edit3 className="w-3 h-3" />
                                تحديث
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {ord.status === 'قيد الانتظار' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === ord.id}
                                  onClick={() =>
                                    updateOrder(
                                      ord.id,
                                      { status: 'جاري التوصيل' },
                                      'تم تحويل الطلب إلى جاري التوصيل'
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                                >
                                  إرسال للتوصيل
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === ord.id}
                                  onClick={() =>
                                    updateOrder(
                                      ord.id,
                                      { status: 'ملغي' },
                                      'تم إلغاء الطلب وإعادة القطع للمخزون'
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            )}
                            {ord.status === 'جاري التوصيل' && (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() =>
                                  updateOrder(
                                    ord.id,
                                    { status: 'تم التسليم' },
                                    'تم تأكيد التسليم وترحيل المبلغ ومنح نقاط الولاء'
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                              >
                                تأكيد التسليم والتحصيل
                              </button>
                            )}
                            {ord.status === 'تم التسليم' && (
                              <span className="text-emerald-700 font-semibold">مُرحّل للمحاسبة</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: DELIVERY DRIVERS MANAGEMENT (CAR / BIKE)                   */}
      {/* ================================================================= */}
      {section === 'drivers' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddDriver}
            className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">إضافة سائق توصيل جديد</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                اختر وسيلة النقل (سيارة أو دراجة) ليظهر السائق مباشرة في قائمة تعيين طلبات التوصيل
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم السائق</label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="مثال: محمود السيد"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  required
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">وسيلة التوصيل</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVehicleType('دراجة')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      vehicleType === 'دراجة'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Bike className="w-4 h-4" />
                    دراجة
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehicleType('سيارة')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      vehicleType === 'سيارة'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Car className="w-4 h-4" />
                    سيارة
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  تفاصيل المركبة (اختياري)
                </label>
                <input
                  type="text"
                  value={vehicleDetails}
                  onChange={(e) => setVehicleDetails(e.target.value)}
                  placeholder={vehicleType === 'سيارة' ? 'مثال: فان أبيض #4' : 'مثال: دراجة نارية #3'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={addingDriver}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {addingDriver ? 'جارٍ الإضافة...' : 'إضافة السائق'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">فريق سائقين التوصيل</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                سيارات: {drivers.filter((d) => d.vehicleType === 'سيارة').length} · دراجات:{' '}
                {drivers.filter((d) => d.vehicleType === 'دراجة').length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">السائق</th>
                    <th className="py-3 px-4 font-semibold">رقم الهاتف</th>
                    <th className="py-3 px-4 font-semibold">المركبة</th>
                    <th className="py-3 px-4 font-semibold">التوصيلات المنجزة</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                    <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {drivers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        لم يتم إضافة سائقين بعد
                      </td>
                    </tr>
                  ) : (
                    drivers.map((drv) => (
                      <tr key={drv.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">{drv.name}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{drv.phone}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                drv.vehicleType === 'سيارة' ? 'text-sky-700' : 'text-rose-700'
                              }`}
                            >
                              {drv.vehicleType === 'سيارة' ? (
                                <Car className="w-4 h-4" />
                              ) : (
                                <Bike className="w-4 h-4" />
                              )}
                              {drv.vehicleType}
                            </span>
                            {drv.vehicleDetails && (
                              <span className="text-slate-500">· {drv.vehicleDetails}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900">
                          {drv.deliveriesCount} طلب
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={drv.status}
                            disabled={busyId === drv.id}
                            onChange={(e) =>
                              handleUpdateDriver(drv.id, { status: e.target.value })
                            }
                            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                          >
                            <option value="متاح">متاح</option>
                            <option value="في مهمة">في مهمة</option>
                            <option value="غير متاح">غير متاح</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === drv.id}
                              onClick={() =>
                                handleUpdateDriver(drv.id, {
                                  vehicleType: drv.vehicleType === 'سيارة' ? 'دراجة' : 'سيارة',
                                })
                              }
                              className="px-2.5 py-1 rounded-md border border-slate-200 hover:border-slate-900 text-[11px] font-bold text-slate-700 cursor-pointer"
                            >
                              تبديل لـ {drv.vehicleType === 'سيارة' ? 'دراجة' : 'سيارة'}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === drv.id}
                              onClick={() => handleDeleteDriver(drv.id)}
                              title="حذف السائق"
                              className="p-1.5 rounded-md border border-slate-200 hover:border-rose-600 text-slate-500 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: DELIVERY ZONES & COST SYSTEM                               */}
      {/* ================================================================= */}
      {section === 'zones' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Free Delivery Threshold */}
            <form
              onSubmit={handleSaveFreeThreshold}
              className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">التوصيل المجاني التلقائي</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تُعفى الطلبات من رسوم التوصيل تلقائياً عند تجاوز هذا المبلغ (أدخل 0 للإلغاء)
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  حد التوصيل المجاني ({settings.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={freeThreshold}
                  onChange={(e) => setFreeThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={savingThreshold}
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingThreshold ? 'جارٍ الحفظ...' : 'حفظ حد التوصيل المجاني'}
              </button>
            </form>

            {/* Add Zone Form */}
            <form
              onSubmit={handleAddZone}
              className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">إضافة منطقة وتكلفة توصيل</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تظهر المناطق المفعّلة مباشرة للعملاء عند إتمام الطلب في المتجر الإلكتروني
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم المنطقة</label>
                  <input
                    type="text"
                    required
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    placeholder="مثال: الشمال السكني"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    تكلفة التوصيل ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={zoneFee}
                    onChange={(e) => setZoneFee(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المدة المتوقعة</label>
                  <input
                    type="text"
                    required
                    value={zoneEstTime}
                    onChange={(e) => setZoneEstTime(e.target.value)}
                    placeholder="30 - 45 دقيقة"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المركبة المناسبة</label>
                  <select
                    value={zoneVehiclePref}
                    onChange={(e) =>
                      setZoneVehiclePref(e.target.value as 'دراجة' | 'سيارة' | 'الكل')
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value="الكل">الكل (سيارة / دراجة)</option>
                    <option value="دراجة">دراجة سريعة</option>
                    <option value="سيارة">سيارة توصيل</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addingZone}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {addingZone ? 'جارٍ الإضافة...' : 'إضافة المنطقة والتكلفة'}
                </button>
              </div>
            </form>
          </div>

          {/* Delivery Zones Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">جدول مناطق وأسعار التوصيل</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">المنطقة</th>
                    <th className="py-3 px-4 font-semibold">تكلفة التوصيل</th>
                    <th className="py-3 px-4 font-semibold">الوقت المتوقع</th>
                    <th className="py-3 px-4 font-semibold">المركبة المفضلة</th>
                    <th className="py-3 px-4 font-semibold">الحالة في المتجر</th>
                    <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {deliveryZones.map((zone) => (
                    <tr key={zone.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-bold text-slate-900">{zone.name}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            defaultValue={zone.fee}
                            onBlur={(e) => {
                              const nextFee = Number(e.target.value);
                              if (!Number.isNaN(nextFee) && nextFee >= 0 && nextFee !== zone.fee) {
                                handleUpdateZone(zone.id, { fee: nextFee });
                              }
                            }}
                            className="w-20 px-2 py-1 text-left font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-xs font-bold text-rose-700"
                          />
                          <span className="font-mono text-slate-500">{settings.currency}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{zone.estimatedTime}</td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {zone.vehiclePreference}
                      </td>
                      <td className="py-3 px-4 font-bold">
                        <span className={zone.active ? 'text-emerald-700' : 'text-slate-400'}>
                          {zone.active ? 'مفعّلة' : 'مخفية'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === zone.id}
                            onClick={() => handleUpdateZone(zone.id, { active: !zone.active })}
                            className="px-2.5 py-1 rounded-md border border-slate-200 hover:border-slate-900 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            {zone.active ? 'إخفاء' : 'تفعيل'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === zone.id}
                            onClick={() => handleDeleteZone(zone.id)}
                            title="حذف المنطقة"
                            className="p-1.5 rounded-md border border-slate-200 hover:border-rose-600 text-slate-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
