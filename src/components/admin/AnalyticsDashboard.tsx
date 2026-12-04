import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  Eye,
  FileText,
  MonitorSmartphone,
  Package,
  Receipt,
  Search,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Branch,
  Invoice,
  PosTerminal,
  Product,
  SalesAnalytics,
  StaffAccount,
  StoreSettings,
  filterBranchesForStaff,
  getStaffAllowedBranchIds,
} from '../../types';
import { ProductImage } from '../ProductImage';
import { DailySalesReportPanel } from './DailySalesReportPanel';
import { apiRequest } from '../../lib/api';

interface AnalyticsDashboardProps {
  analytics: SalesAnalytics | null;
  products: Product[];
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser?: StaffAccount | null;
  settings: StoreSettings;
  canViewFinancials: boolean;
  getToken: () => Promise<string>;
  onSelectInvoice?: (inv: Invoice) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const CHART_COLORS = ['#BE185D', '#0F172A', '#0284C7', '#D97706', '#059669'];

export function AnalyticsDashboard({
  analytics,
  products,
  branches = [],
  posTerminals = [],
  currentUser = null,
  settings,
  canViewFinancials,
  getToken,
  onSelectInvoice,
  onNotify,
}: AnalyticsDashboardProps) {
  const allowedBranchIds = useMemo(
    () => getStaffAllowedBranchIds(currentUser, posTerminals),
    [currentUser, posTerminals]
  );
  const permittedBranches = useMemo(
    () => filterBranchesForStaff(currentUser, branches, posTerminals),
    [currentUser, branches, posTerminals]
  );
  const isBranchLocked = allowedBranchIds.length > 0 && permittedBranches.length <= 1;

  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [subTab, setSubTab] = useState<'sales' | 'daily' | 'interest'>('sales');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    allowedBranchIds.length === 1 ? String(allowedBranchIds[0]) : ''
  );
  const [branchAnalytics, setBranchAnalytics] = useState<SalesAnalytics | null>(null);
  const [loadingBranch, setLoadingBranch] = useState(false);

  useEffect(() => {
    if (allowedBranchIds.length === 1) {
      const target = String(allowedBranchIds[0]);
      if (selectedBranchId !== target) setSelectedBranchId(target);
      return;
    }
    if (
      selectedBranchId &&
      !permittedBranches.some((b) => String(b.id) === selectedBranchId)
    ) {
      setSelectedBranchId('');
    }
  }, [allowedBranchIds, permittedBranches, selectedBranchId]);

  useEffect(() => {
    if (
      !selectedBranchId ||
      (allowedBranchIds.length === 1 && Number(selectedBranchId) === allowedBranchIds[0])
    ) {
      setBranchAnalytics(null);
      return;
    }
    let cancelled = false;
    setLoadingBranch(true);
    getToken()
      .then((token) =>
        apiRequest<{ analytics: SalesAnalytics }>(
          `/api/admin/analytics?branchId=${encodeURIComponent(selectedBranchId)}`,
          { token }
        )
      )
      .then((data) => {
        if (!cancelled) setBranchAnalytics(data.analytics);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          onNotify(
            err instanceof Error ? err.message : 'تعذر تحميل تحليلات الفرع',
            'error'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingBranch(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBranchId, allowedBranchIds, getToken, onNotify]);

  const activeAnalytics = branchAnalytics || analytics;

  if (!activeAnalytics) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        جارٍ تحميل التقارير والرسوم البيانية...
      </div>
    );
  }

  const lowStockProducts = products.filter((p) => {
    if (!selectedBranchId || !p.branchStocks || p.branchStocks.length === 0) {
      return p.stock <= settings.lowStockThreshold;
    }
    const bId = Number(selectedBranchId);
    const branchStock = p.branchStocks
      .filter((bs) => bs.branchId === bId)
      .reduce((sum, bs) => sum + Math.max(0, bs.stock || 0), 0);
    return branchStock <= settings.lowStockThreshold;
  });
  const interest = activeAnalytics.productInterest;
  const selectedBranchObj = branches.find((b) => String(b.id) === selectedBranchId) || null;

  return (
    <div className="space-y-6">
      {/* Branch Scope Filter Bar */}
      {permittedBranches.length > 0 && (
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-rose-700 shrink-0" />
            <span className="text-xs font-extrabold text-slate-900">نطاق التحليلات:</span>
            <select
              value={selectedBranchId}
              disabled={isBranchLocked || loadingBranch}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              aria-label="تصفية التحليلات حسب الفرع"
              className="px-3 py-1.5 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
            >
              <option value="">
                {allowedBranchIds.length > 1
                  ? 'جميع الفروع المصرح بها'
                  : 'جميع الفروع والمتجر الإلكتروني'}
              </option>
              {permittedBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            {loadingBranch && (
              <span className="text-[11px] text-slate-500">جارٍ التحديث...</span>
            )}
          </div>
          {selectedBranchObj && (
            <span className="text-[11px] text-slate-500">
              عرض تقارير: <strong className="text-slate-900">{selectedBranchObj.name}</strong>
            </span>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي المبيعات</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
              {activeAnalytics.summary.totalRevenue.toFixed(2)} {settings.currency}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {canViewFinancials ? 'صافي رصيد الخزينة' : 'مشاهدات وبحث المتجر'}
            </p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              {canViewFinancials
                ? `${activeAnalytics.summary.netBalance.toFixed(2)} ${settings.currency}`
                : `${(interest?.totalViews || 0) + (interest?.totalSearches || 0)}`}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            {canViewFinancials ? <Wallet className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">الفواتير / القطع المباعة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
              {activeAnalytics.summary.totalOrders}{' '}
              <span className="text-sm font-semibold text-slate-400">
                / {activeAnalytics.summary.totalItemsSold} قطعة
              </span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">تنبيهات انخفاض المخزون</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-amber-600 mt-1">
              {lowStockProducts.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Horizontal Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('sales')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'sales'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-rose-700" />
          تحليل المبيعات والإيرادات
        </button>
        <button
          type="button"
          onClick={() => setSubTab('daily')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'daily'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-4 h-4 text-rose-700" />
          التقرير اليومي للمبيعات
        </button>
        <button
          type="button"
          onClick={() => setSubTab('interest')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'interest'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Eye className="w-4 h-4 text-rose-700" />
          المشاهدات والبحث وتنبيهات المخزون
        </button>
      </div>

      {subTab === 'daily' && (
        <DailySalesReportPanel
          settings={settings}
          branches={branches}
          posTerminals={posTerminals}
          currentUser={currentUser}
          initialBranchId={selectedBranchId ? Number(selectedBranchId) : null}
          getToken={getToken}
          onSelectInvoice={onSelectInvoice}
          onNotify={onNotify}
        />
      )}

      {/* Product Interest & Restock Tab */}
      {subTab === 'interest' && (
        <div className="space-y-6">
          {interest && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Eye className="w-4.5 h-4.5 text-rose-700" />
                تقرير أكثر المنتجات مشاهدةً وبحثاً في المتجر (إدارة المخزون)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                رصد تفاعل العملاء الفعلي في المتجر الإلكتروني لمساعدتك في تحديد الأصناف المطلوبة وإعادة توريد المخزون قبل نفاده
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200/80 font-bold text-rose-800 tabular-nums">
                إجمالي المشاهدات: <span className="font-mono">{interest.totalViews}</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 font-bold text-slate-800 tabular-nums">
                عمليات البحث: <span className="font-mono">{interest.totalSearches}</span>
              </div>
            </div>
          </div>

          {/* Chart: Views & Search Hits vs Current Stock */}
          {interest.topViewed.length > 0 && (
            <div className="h-[270px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={interest.topViewed.map((item) => ({
                    name: item.code,
                    fullName: item.name,
                    views: item.views,
                    searches: item.searches,
                    stock: item.stock,
                  }))}
                  margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      String(value),
                      name === 'views'
                        ? 'عدد المشاهدات'
                        : name === 'searches'
                          ? 'مرات الظهور بالبحث'
                          : 'المخزون الحالي',
                    ]}
                    labelFormatter={(_label, payload) =>
                      payload?.[0]?.payload?.fullName || String(_label)
                    }
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                      direction: 'rtl',
                    }}
                  />
                  <Legend
                    formatter={(v) =>
                      v === 'views'
                        ? 'عدد المشاهدات'
                        : v === 'searches'
                          ? 'الطلب في البحث'
                          : 'المخزون الحالي'
                    }
                  />
                  <Bar dataKey="views" fill="#BE185D" radius={[5, 5, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="searches" fill="#0284C7" radius={[5, 5, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="stock" fill="#059669" radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            {/* Top Viewed Products Table */}
            <div className="lg:col-span-7 space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-900">
                المنتجات الأعلى اهتماماً وتوصيات التوريد
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 px-3 font-semibold">المنتج</th>
                        <th className="py-2.5 px-3 font-semibold text-center">المشاهدات</th>
                        <th className="py-2.5 px-3 font-semibold text-center">البحث</th>
                        <th className="py-2.5 px-3 font-semibold text-center">المخزون</th>
                        <th className="py-2.5 px-3 font-semibold">التوصية</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {interest.topViewed.map((item) => {
                        const urgentRestock =
                          item.stock <= settings.lowStockThreshold &&
                          (item.views >= 10 || item.searches >= 5);
                        return (
                          <tr key={item.productId} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                                  <ProductImage src={item.imageUrl} alt={item.name} />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate max-w-[180px]">
                                    {item.name}
                                  </p>
                                  <p className="text-[10px] text-slate-500 font-mono">
                                    {item.code} · {item.category}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-rose-700">
                              {item.views}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-sky-700">
                              {item.searches}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-slate-900">
                              {item.stock}
                            </td>
                            <td className="py-2.5 px-3">
                              {urgentRestock ? (
                                <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold whitespace-nowrap">
                                  توريد عاجل (طلب مرتفع)
                                </span>
                              ) : item.stock <= settings.lowStockThreshold ? (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold whitespace-nowrap">
                                  تعزيز المخزون
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold whitespace-nowrap">
                                  مخزون مستقر
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Top Searched Terms */}
            <div className="lg:col-span-5 space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-slate-600" />
                أكثر الكلمات بحثاً من قبل العملاء
              </h4>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {interest.topSearches.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    لا توجد عمليات بحث مسجلة بعد
                  </p>
                ) : (
                  interest.topSearches.map((term) => (
                    <div
                      key={term.query}
                      className="p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">"{term.query}"</p>
                        <p className="text-[11px] text-slate-500">
                          {term.matchingProducts === 0
                            ? 'لا توجد منتجات مطابقة — فرصة لإضافة صنف جديد'
                            : `يطابق ${term.matchingProducts} منتج (متوسط المخزون: ${term.avgStock})`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {term.matchingProducts === 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                            غير متوفر
                          </span>
                        )}
                        <span className="font-mono tabular-nums font-extrabold text-slate-900 bg-slate-100 px-2 py-1 rounded-md">
                          {term.count} بحث
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
            </div>
          )}

          {lowStockProducts.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-amber-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  أصناف تحتاج إعادة توريد ({settings.lowStockThreshold} قطع فأقل)
                </h4>
                <span className="font-mono tabular-nums text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                  {lowStockProducts.length} صنف
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-md overflow-hidden border border-amber-200 shrink-0">
                        <ProductImage src={p.imageUrl} alt={p.name} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{p.code}</p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-extrabold text-rose-700 shrink-0">
                      متبقي {p.stock}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sales Analysis Tab */}
      {subTab === 'sales' && (
        <div className="space-y-6">
          {/* Main Recharts Panel: Weekly & Monthly Sales */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {period === 'weekly'
                ? 'مبيعات المتجر الأسبوعية (آخر 7 أيام)'
                : canViewFinancials
                  ? 'مبيعات ومصروفات المتجر الشهرية (آخر 6 أشهر)'
                  : 'مبيعات المتجر الشهرية (آخر 6 أشهر)'}
            </h3>
            <p className="text-xs text-slate-500">
              تحليل فوري لحجم الإيرادات وعدد الفواتير المسجلة في قاعدة البيانات
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setPeriod('weekly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                period === 'weekly'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المبيعات الأسبوعية
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                period === 'monthly'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المبيعات الشهرية
            </button>
          </div>
        </div>

        <div className="h-[320px] w-full" dir="ltr">
          {period === 'weekly' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activeAnalytics.weekly}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="weeklySalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#BE185D" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#BE185D" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}${settings.currency}`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    name === 'sales'
                      ? `${Number(value).toFixed(2)} ${settings.currency}`
                      : `${value}`,
                    name === 'sales' ? 'المبيعات' : 'الطلبات',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    direction: 'rtl',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#BE185D"
                  strokeWidth={2.5}
                  fill="url(#weeklySalesFill)"
                  activeDot={{ r: 5, fill: '#BE185D' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeAnalytics.monthly}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}${settings.currency}`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value).toFixed(2)} ${settings.currency}`,
                    name === 'sales'
                      ? 'المبيعات'
                      : name === 'expenses'
                        ? 'المصروفات'
                        : 'صافي الربح',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    direction: 'rtl',
                  }}
                />
                <Legend
                  formatter={(val) =>
                    val === 'sales'
                      ? 'المبيعات'
                      : val === 'expenses'
                        ? 'المصروفات'
                        : 'صافي الربح'
                  }
                />
                <Bar dataKey="sales" fill="#BE185D" radius={[6, 6, 0, 0]} maxBarSize={36} />
                {canViewFinancials && (
                  <>
                    <Bar dataKey="expenses" fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="profit" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Category Distribution & Top Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">توزيع المبيعات حسب القسم</h3>
            <p className="text-xs text-slate-500">حصة كل فئة من إجمالي الإيرادات</p>
          </div>
          {activeAnalytics.byCategory.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">لا توجد مبيعات مسجلة بعد.</p>
          ) : (
            <>
              <div className="h-[220px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeAnalytics.byCategory}
                      dataKey="revenue"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {activeAnalytics.byCategory.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => [
                        `${Number(val).toFixed(2)} ${settings.currency}`,
                        'الإيرادات',
                      ]}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                        direction: 'rtl',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {activeAnalytics.byCategory.map((row, idx) => (
                  <div key={row.category} className="py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="font-bold text-slate-800">{row.category}</span>
                      <span className="text-slate-400 tabular-nums">({row.units} قطعة)</span>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {row.revenue.toFixed(2)} {settings.currency}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">الأصناف الأكثر مبيعاً</h3>
              <p className="text-xs text-slate-500">أفضل المنتجات أداءً حسب قيمة المبيعات</p>
            </div>
            <Package className="w-4 h-4 text-slate-400" />
          </div>

          {activeAnalytics.topProducts.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">لا توجد بيانات مبيعات بعد.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeAnalytics.topProducts.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                      <ProductImage src={item.imageUrl} alt={item.name} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {item.code} · {item.units} قطعة مباعة
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-extrabold text-rose-700 shrink-0">
                    {item.revenue.toFixed(2)} {settings.currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Branch & Multi-POS Performance Section */}
      {((activeAnalytics.byBranch && activeAnalytics.byBranch.length > 0) ||
        (activeAnalytics.byTerminal && activeAnalytics.byTerminal.length > 0)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activeAnalytics.byBranch && activeAnalytics.byBranch.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">أداء الفروع ومقارنة المبيعات</h3>
                  <p className="text-xs text-slate-500">إجمالي الإيرادات والفواتير والقطع لكل فرع</p>
                </div>
                <Building2 className="w-4 h-4 text-rose-700" />
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {activeAnalytics.byBranch.map((b) => (
                  <div key={b.branchId} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {b.branchName}{' '}
                        <span className="font-mono text-[11px] text-slate-400">({b.branchCode})</span>
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {b.orders} فاتورة · {b.items} قطعة مباعة
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-extrabold text-emerald-700 shrink-0">
                      {b.revenue.toFixed(2)} {settings.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeAnalytics.byTerminal && activeAnalytics.byTerminal.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">أداء أجهزة نقاط البيع (POS)</h3>
                  <p className="text-xs text-slate-500">المبيعات المحققة عبر كل نقطة كاشير</p>
                </div>
                <MonitorSmartphone className="w-4 h-4 text-slate-700" />
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {activeAnalytics.byTerminal.map((t) => (
                  <div key={t.posTerminalId} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{t.posTerminalName}</p>
                      <p className="text-[11px] text-slate-500 truncate tabular-nums">
                        {t.branchName} · {t.orders} فاتورة
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-extrabold text-rose-700 shrink-0">
                      {t.revenue.toFixed(2)} {settings.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </div>
  );
}
