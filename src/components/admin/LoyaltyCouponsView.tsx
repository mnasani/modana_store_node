import { useState } from 'react';
import {
  Award,
  Minus,
  Percent,
  Plus,
  Save,
  Search,
  Tag,
  Ticket,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { Coupon, LoyaltyCustomer, StoreSettings } from '../../types';
import { apiRequest } from '../../lib/api';

interface LoyaltyCouponsViewProps {
  coupons: Coupon[];
  loyaltyCustomers: LoyaltyCustomer[];
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function LoyaltyCouponsView({
  coupons,
  loyaltyCustomers,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: LoyaltyCouponsViewProps) {
  const [subTab, setSubTab] = useState<'loyalty' | 'coupons'>('loyalty');

  // Loyalty state
  const [memberSearch, setMemberSearch] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberPoints, setNewMemberPoints] = useState<number>(0);
  const [addingMember, setAddingMember] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<number | null>(null);

  // Loyalty settings state
  const [pointsPerCurrency, setPointsPerCurrency] = useState<number>(
    settings.loyaltyPointsPerCurrency
  );
  const [pointValue, setPointValue] = useState<number>(settings.loyaltyPointValue);
  const [minRedeem, setMinRedeem] = useState<number>(settings.loyaltyMinRedeem);
  const [savingRules, setSavingRules] = useState(false);

  // Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState<number>(10);
  const [couponMinOrder, setCouponMinOrder] = useState<number>(20);
  const [couponMaxUses, setCouponMaxUses] = useState<number>(100);
  const [couponExpiry, setCouponExpiry] = useState<string>('2026-12-31');
  const [addingCoupon, setAddingCoupon] = useState(false);
  const [busyCouponId, setBusyCouponId] = useState<number | null>(null);

  const totalActivePoints = loyaltyCustomers.reduce((s, c) => s + c.points, 0);
  const activeCouponsCount = coupons.filter((c) => c.active).length;
  const totalCouponUses = coupons.reduce((s, c) => s + c.usedCount, 0);

  const filteredMembers = loyaltyCustomers.filter((c) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingMember(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/loyalty', {
        method: 'POST',
        token,
        body: {
          fullName: newMemberName,
          phone: newMemberPhone,
          points: Number(newMemberPoints) || 0,
        },
      });
      setNewMemberName('');
      setNewMemberPhone('');
      setNewMemberPoints(0);
      onDataChanged();
      onNotify('تم تسجيل العميل في برنامج نقاط الولاء بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تسجيل العميل', 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const handleAdjustPoints = async (member: LoyaltyCustomer, delta: number) => {
    setBusyMemberId(member.id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/loyalty/${member.id}`, {
        method: 'PATCH',
        token,
        body: { pointsDelta: delta },
      });
      onDataChanged();
      onNotify(
        delta > 0
          ? `تمت إضافة ${delta} نقطة للعميل ${member.fullName}`
          : `تم خصم ${Math.abs(delta)} نقطة من العميل ${member.fullName}`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تعديل النقاط', 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleDeleteMember = async (id: number) => {
    setBusyMemberId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/loyalty/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف سجل العميل من برنامج الولاء', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف السجل', 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleSaveLoyaltyRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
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
          freeDeliveryThreshold: settings.freeDeliveryThreshold,
          loyaltyPointsPerCurrency: Number(pointsPerCurrency),
          loyaltyPointValue: Number(pointValue),
          loyaltyMinRedeem: Number(minRedeem),
        },
      });
      onDataChanged();
      onNotify('تم حفظ قواعد نقاط الولاء بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ القواعد', 'error');
    } finally {
      setSavingRules(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingCoupon(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        token,
        body: {
          code: couponCode.trim().toUpperCase(),
          type: couponType,
          value: Number(couponValue),
          minOrderAmount: Number(couponMinOrder) || 0,
          maxUses: Number(couponMaxUses) || 100,
          expiresAt: couponExpiry || null,
          active: true,
        },
      });
      setCouponCode('');
      onDataChanged();
      onNotify('تم إنشاء كوبون الخصم الجديد بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إنشاء الكوبون', 'error');
    } finally {
      setAddingCoupon(false);
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    setBusyCouponId(coupon.id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/coupons/${coupon.id}`, {
        method: 'PATCH',
        token,
        body: { active: !coupon.active },
      });
      onDataChanged();
      onNotify(
        coupon.active ? `تم إيقاف الكوبون ${coupon.code}` : `تم تفعيل الكوبون ${coupon.code}`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة الكوبون', 'error');
    } finally {
      setBusyCouponId(null);
    }
  };

  const handleDeleteCoupon = async (id: number) => {
    setBusyCouponId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف كوبون الخصم', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الكوبون', 'error');
    } finally {
      setBusyCouponId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">أعضاء برنامج الولاء</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {loyaltyCustomers.length}
            </p>
          </div>
          <Award className="w-6 h-6 text-amber-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي النقاط النشطة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
              {totalActivePoints}
            </p>
            <p className="text-[11px] text-slate-400 font-mono tabular-nums">
              ≈ {(totalActivePoints * settings.loyaltyPointValue).toFixed(2)} {settings.currency}
            </p>
          </div>
          <Tag className="w-6 h-6 text-rose-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">الكوبونات الفعالة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              {activeCouponsCount} / {coupons.length}
            </p>
          </div>
          <Ticket className="w-6 h-6 text-emerald-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">مرات استخدام الكوبونات</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {totalCouponUses}
            </p>
          </div>
          <Percent className="w-6 h-6 text-slate-600" />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('loyalty')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'loyalty'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award className="w-4 h-4 text-amber-600" />
          نظام نقاط الولاء ({loyaltyCustomers.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('coupons')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'coupons'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Ticket className="w-4 h-4 text-rose-700" />
          كوبونات الخصم ({coupons.length})
        </button>
      </div>

      {subTab === 'loyalty' ? (
        <div className="space-y-6">
          {/* Loyalty Rules + Register Member */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveLoyaltyRules}
              className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">إعدادات احتساب واستبدال النقاط</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تُطبق تلقائياً في نقطة البيع (POS) وطلبات المتجر الإلكتروني
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نقاط لكل 1 {settings.currency}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={pointsPerCurrency}
                    onChange={(e) => setPointsPerCurrency(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    قيمة النقطة ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={pointValue}
                    onChange={(e) => setPointValue(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    أدنى حد للاستبدال
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={minRedeem}
                    onChange={(e) => setMinRedeem(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500">
                  مثال: كل <strong className="font-mono">{minRedeem}</strong> نقطة تمنح خصماً بقيمة{' '}
                  <strong className="font-mono text-emerald-700">
                    {(minRedeem * pointValue).toFixed(2)} {settings.currency}
                  </strong>
                </p>
                <button
                  type="submit"
                  disabled={savingRules}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingRules ? 'جارٍ الحفظ...' : 'حفظ القواعد'}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleAddMember}
              className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-rose-700" />
                  تسجيل عميل جديد في برنامج الولاء
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  يُنشأ الحساب أيضاً تلقائياً عند إدخال رقم هاتف العميل في الكاشير أو المتجر
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم العميل</label>
                  <input
                    type="text"
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="مثال: سارة الأحمد"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="tel"
                    required
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    placeholder="09xxxxxxxx"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نقاط ترحيبية</label>
                  <input
                    type="number"
                    min={0}
                    value={newMemberPoints}
                    onChange={(e) => setNewMemberPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addingMember}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingMember ? 'جارٍ التسجيل...' : 'إضافة عضو ولاء'}
                </button>
              </div>
            </form>
          </div>

          {/* Loyalty Members Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-bold text-slate-900 text-sm">سجل عملاء نقاط الولاء</h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="بحث بالاسم أو رقم الهاتف..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">العميل</th>
                    <th className="py-3 px-4 font-semibold">الهاتف</th>
                    <th className="py-3 px-4 font-semibold">المستوى</th>
                    <th className="py-3 px-4 font-semibold">الطلبات</th>
                    <th className="py-3 px-4 font-semibold">إجمالي المشتريات</th>
                    <th className="py-3 px-4 font-semibold">رصيد النقاط</th>
                    <th className="py-3 px-4 font-semibold text-center">تعديل النقاط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        لا يوجد عملاء مطابقون للبحث
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((member) => (
                      <tr key={member.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">{member.fullName}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{member.phone}</td>
                        <td className="py-3 px-4 font-bold">
                          <span
                            className={
                              member.tier === 'ذهبي'
                                ? 'text-amber-700'
                                : member.tier === 'فضي'
                                  ? 'text-slate-700'
                                  : 'text-orange-800'
                            }
                          >
                            {member.tier}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                          {member.ordersCount}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900">
                          {member.totalSpent.toFixed(2)} {settings.currency}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono tabular-nums font-extrabold text-rose-700">
                            {member.points} نقطة
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-emerald-700">
                            قيمة {(member.points * settings.loyaltyPointValue).toFixed(2)}{' '}
                            {settings.currency}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyMemberId === member.id}
                              onClick={() => handleAdjustPoints(member, 25)}
                              className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-mono text-[11px] font-bold cursor-pointer"
                            >
                              +25
                            </button>
                            <button
                              type="button"
                              disabled={busyMemberId === member.id || member.points === 0}
                              onClick={() => handleAdjustPoints(member, -25)}
                              className="px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-800 font-mono text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                              25
                            </button>
                            <button
                              type="button"
                              disabled={busyMemberId === member.id}
                              onClick={() => handleDeleteMember(member.id)}
                              title="حذف العضو"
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
      ) : (
        <div className="space-y-6">
          {/* Create Coupon Form */}
          <form
            onSubmit={handleCreateCoupon}
            className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">إنشاء كوبون خصم جديد</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يمكن للعملاء والكاشير تطبيق الكوبون فوراً في المتجر الإلكتروني ونقطة البيع (POS)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رمز الكوبون</label>
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="مثال: EID15"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نوع الخصم</label>
                <select
                  value={couponType}
                  onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  <option value="percent">نسبة مئوية (%)</option>
                  <option value="fixed">قيمة ثابتة ({settings.currency})</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  قيمة الخصم ({couponType === 'percent' ? '%' : settings.currency})
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={couponType === 'percent' ? 100 : 10000}
                  step="0.5"
                  required
                  value={couponValue}
                  onChange={(e) => setCouponValue(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  أدنى طلب ({settings.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={couponMinOrder}
                  onChange={(e) => setCouponMinOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">أقصى استخدام</label>
                <input
                  type="number"
                  min={1}
                  value={couponMaxUses}
                  onChange={(e) => setCouponMaxUses(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الانتهاء</label>
                <input
                  type="date"
                  value={couponExpiry}
                  onChange={(e) => setCouponExpiry(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={addingCoupon}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {addingCoupon ? 'جارٍ الإنشاء...' : 'إضافة الكوبون'}
              </button>
            </div>
          </form>

          {/* Coupons Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">قائمة كوبونات الخصم</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">الرمز</th>
                    <th className="py-3 px-4 font-semibold">النوع والقيمة</th>
                    <th className="py-3 px-4 font-semibold">الحد الأدنى للطلب</th>
                    <th className="py-3 px-4 font-semibold">الاستخدام</th>
                    <th className="py-3 px-4 font-semibold">تاريخ الانتهاء</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                    <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {coupons.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        لا توجد كوبونات خصم مضافة حالياً
                      </td>
                    </tr>
                  ) : (
                    coupons.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-extrabold text-slate-950">
                          {c.code}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-rose-700">
                          {c.type === 'percent'
                            ? `نسبة ${c.value}%`
                            : `ثابت ${c.value.toFixed(2)} ${settings.currency}`}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {c.minOrderAmount.toFixed(2)} {settings.currency}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                          {c.usedCount} / {c.maxUses}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {c.expiresAt || 'غير محدد'}
                        </td>
                        <td className="py-3 px-4 font-bold">
                          <span className={c.active ? 'text-emerald-700' : 'text-slate-400'}>
                            {c.active ? 'مفعّل' : 'متوقف'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyCouponId === c.id}
                              onClick={() => handleToggleCoupon(c)}
                              className="px-3 py-1 rounded-md border border-slate-200 hover:border-slate-900 text-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              {c.active ? 'إيقاف' : 'تفعيل'}
                            </button>
                            <button
                              type="button"
                              disabled={busyCouponId === c.id}
                              onClick={() => handleDeleteCoupon(c.id)}
                              title="حذف الكوبون"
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
    </div>
  );
}
