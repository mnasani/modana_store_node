import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CreditCard,
  Download,
  Eye,
  FileDown,
  FileText,
  MonitorSmartphone,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Branch,
  DailySalesReport,
  Invoice,
  PosTerminal,
  StaffAccount,
  StoreSettings,
  filterBranchesForStaff,
  filterTerminalsForStaff,
  getStaffAllowedBranchIds,
  getStaffAllowedTerminalIds,
} from '../../types';
import { apiRequest } from '../../lib/api';
import { exportDailySalesReportToPdf } from '../../lib/invoicePdf';

interface DailySalesReportPanelProps {
  settings: StoreSettings;
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser?: StaffAccount | null;
  initialBranchId?: number | null;
  initialTerminalId?: number | null;
  lockedBranchId?: number | null;
  getToken: () => Promise<string>;
  onSelectInvoice?: (inv: Invoice) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  defaultSourceFilter?: 'all' | 'pos' | 'online';
}

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

function getOffsetIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

export function DailySalesReportPanel({
  settings,
  branches = [],
  posTerminals = [],
  currentUser = null,
  initialBranchId = null,
  initialTerminalId = null,
  lockedBranchId = null,
  getToken,
  onSelectInvoice,
  onNotify,
  defaultSourceFilter = 'all',
}: DailySalesReportPanelProps) {
  const allowedBranchIds = useMemo(() => {
    const fromUser = getStaffAllowedBranchIds(currentUser, posTerminals);
    if (fromUser.length > 0) return fromUser;
    return !currentUser && lockedBranchId ? [lockedBranchId] : [];
  }, [currentUser, posTerminals, lockedBranchId]);

  const allowedTerminalIds = useMemo(
    () => getStaffAllowedTerminalIds(currentUser),
    [currentUser]
  );

  const permittedBranches = useMemo(() => {
    if (currentUser) return filterBranchesForStaff(currentUser, branches, posTerminals);
    if (lockedBranchId) return branches.filter((b) => b.id === lockedBranchId);
    return branches;
  }, [currentUser, branches, posTerminals, lockedBranchId]);

  const permittedTerminals = useMemo(
    () => filterTerminalsForStaff(currentUser, posTerminals),
    [currentUser, posTerminals]
  );

  const isBranchLocked = allowedBranchIds.length > 0 && permittedBranches.length <= 1;

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [branchFilter, setBranchFilter] = useState<string>(() => {
    if (allowedBranchIds.length === 1) return String(allowedBranchIds[0]);
    if (
      initialBranchId &&
      (allowedBranchIds.length === 0 || allowedBranchIds.includes(initialBranchId))
    ) {
      return String(initialBranchId);
    }
    return '';
  });
  const [terminalFilter, setTerminalFilter] = useState<string>(() => {
    if (allowedTerminalIds.length === 1) return String(allowedTerminalIds[0]);
    if (
      initialTerminalId &&
      (allowedTerminalIds.length === 0 || allowedTerminalIds.includes(initialTerminalId))
    ) {
      return String(initialTerminalId);
    }
    return '';
  });
  const [sourceFilter, setSourceFilter] = useState<'all' | 'pos' | 'online'>(defaultSourceFilter);
  const [report, setReport] = useState<DailySalesReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (allowedBranchIds.length === 1) {
      const target = String(allowedBranchIds[0]);
      if (branchFilter !== target) setBranchFilter(target);
      return;
    }
    if (branchFilter && !permittedBranches.some((b) => String(b.id) === branchFilter)) {
      setBranchFilter('');
    }
  }, [allowedBranchIds, permittedBranches, branchFilter]);

  const availableTerminals = useMemo(() => {
    const bId = branchFilter ? Number(branchFilter) : 0;
    return permittedTerminals.filter((t) => !bId || t.branchId === bId);
  }, [permittedTerminals, branchFilter]);

  const isTerminalLocked = allowedTerminalIds.length > 0 && availableTerminals.length <= 1;

  useEffect(() => {
    if (allowedTerminalIds.length === 1 && availableTerminals.length === 1) {
      const target = String(availableTerminals[0].id);
      if (terminalFilter !== target) setTerminalFilter(target);
      return;
    }
    if (terminalFilter && !availableTerminals.some((t) => String(t.id) === terminalFilter)) {
      setTerminalFilter('');
    }
  }, [allowedTerminalIds, availableTerminals, terminalFilter]);

  const fetchReport = useCallback(
    async (dateStr: string, branchVal: string, terminalVal: string, showSuccessToast = false) => {
      setLoading(true);
      try {
        const token = await getToken();
        const params = new URLSearchParams({ date: dateStr });
        if (branchVal) params.set('branchId', branchVal);
        if (terminalVal) params.set('posTerminalId', terminalVal);
        const res = await apiRequest<{ report: DailySalesReport }>(
          `/api/admin/reports/daily-sales?${params.toString()}`,
          { token }
        );
        setReport(res.report);
        if (showSuccessToast) {
          onNotify(`تم توليد التقرير اليومي للمبيعات ليوم ${res.report.date}`, 'success');
        }
      } catch (err: unknown) {
        onNotify(
          err instanceof Error ? err.message : 'تعذر توليد التقرير اليومي للمبيعات',
          'error'
        );
      } finally {
        setLoading(false);
      }
    },
    [getToken, onNotify]
  );

  useEffect(() => {
    fetchReport(selectedDate, branchFilter, terminalFilter, false);
  }, [selectedDate, branchFilter, terminalFilter, fetchReport]);

  const displayedInvoices = useMemo(() => {
    if (!report) return [];
    if (sourceFilter === 'pos') return report.posInvoices;
    if (sourceFilter === 'online') {
      return report.allInvoices.filter((inv) => inv.source === 'online');
    }
    return report.allInvoices;
  }, [report, sourceFilter]);

  const handleExportPdf = async () => {
    if (!report) return;
    setExportingPdf(true);
    try {
      await exportDailySalesReportToPdf(report, settings, sourceFilter);
      onNotify(`تم تصدير التقرير اليومي (${report.date}) بصيغة PDF`, 'success');
    } catch {
      onNotify('تعذر تصدير التقرير اليومي إلى PDF', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    const header = [
      'رقم الفاتورة',
      'التاريخ',
      'الفرع',
      'نقطة البيع',
      'القناة',
      'العميل',
      'طريقة الدفع',
      'المجموع الفرعي',
      'الخصم',
      'الإجمالي',
    ];
    const rows = displayedInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.saleDate,
      inv.branchName || 'الفرع الرئيسي',
      inv.posTerminalName || (inv.source === 'online' ? 'المتجر الإلكتروني' : 'نقطة بيع'),
      inv.source === 'online' ? 'المتجر الإلكتروني' : 'نقطة المبيعات (POS)',
      inv.customerName,
      inv.paymentMethod,
      inv.subtotal.toFixed(2),
      (inv.discount || 0).toFixed(2),
      inv.total.toFixed(2),
    ]);

    const summaryRows = [
      [],
      ['ملخص التقرير اليومي', report.date],
      ['إجمالي الإيرادات', `${report.totalRevenue.toFixed(2)} ${settings.currency}`],
      ['إجمالي الفواتير', String(report.totalInvoicesCount)],
      ['فواتير نقطة المبيعات (POS)', String(report.posInvoicesCount)],
      ['إيرادات نقطة المبيعات (POS)', `${report.posRevenue.toFixed(2)} ${settings.currency}`],
      ['فواتير المتجر الإلكتروني', String(report.onlineInvoicesCount)],
      ['إيرادات المتجر الإلكتروني', `${report.onlineRevenue.toFixed(2)} ${settings.currency}`],
      ['مرتجعات اليوم', `${report.returnsCount || 0} (-${(report.totalReturnsAmount || 0).toFixed(2)} ${settings.currency})`],
    ];

    const csvLines = [header, ...rows, ...summaryRows]
      .map((cols) =>
        cols
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `modana-daily-sales-${report.date}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(`تم تصدير تقرير مبيعات ${report.date} بصيغة CSV`, 'success');
  };

  const todayIso = getTodayIso();
  const yesterdayIso = getOffsetIso(-1);

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Receipt className="w-4.5 h-4.5 text-rose-700" />
            تقرير المبيعات اليومي وإيرادات نقطة البيع (POS)
          </h3>
          <p className="text-xs text-slate-500">
            توليد تقرير تفصيلي لإجمالي الإيرادات وعدد الفواتير المنشأة عبر نقطة المبيعات وطلبات المتجر لأي يوم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedDate(todayIso)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                selectedDate === todayIso
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayIso)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                selectedDate === yesterdayIso
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              أمس
            </button>
          </div>

          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              max={todayIso}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="تاريخ التقرير اليومي"
              className="pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-slate-900"
            />
          </div>

          {permittedBranches.length > 0 && (
            <select
              value={branchFilter}
              disabled={isBranchLocked}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="تصفية حسب الفرع"
              className="px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-slate-900"
            >
              <option value="">
                {allowedBranchIds.length > 1 ? 'جميع الفروع المصرح بها' : 'جميع الفروع'}
              </option>
              {permittedBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          {availableTerminals.length > 0 && (
            <select
              value={terminalFilter}
              disabled={isTerminalLocked}
              onChange={(e) => setTerminalFilter(e.target.value)}
              aria-label="تصفية حسب نقطة البيع"
              className="px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-slate-900"
            >
              <option value="">
                {allowedTerminalIds.length > 1 ? 'جميع نقاط البيع المصرح بها' : 'جميع نقاط البيع'}
              </option>
              {availableTerminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => fetchReport(selectedDate, branchFilter, terminalFilter, true)}
            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'جارٍ التوليد...' : 'توليد التقرير'}
          </button>

          <button
            type="button"
            disabled={!report || exportingPdf}
            onClick={handleExportPdf}
            className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            {exportingPdf ? 'جارٍ التصدير...' : 'تصدير PDF'}
          </button>

          <button
            type="button"
            disabled={!report}
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-slate-900 disabled:opacity-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {loading && !report ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          جارٍ حساب إيرادات وفواتير يوم {selectedDate}...
        </div>
      ) : report ? (
        <>
          {/* Core KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">إجمالي الإيرادات اليومية</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
                  {report.totalRevenue.toFixed(2)} {settings.currency}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {report.totalInvoicesCount} فاتورة إجمالاً · {report.totalItemsSold} قطعة
                  {(report.returnsCount || 0) > 0 && (
                    <span className="text-rose-700 font-bold">
                      {' '}
                      · مرتجعات: {report.returnsCount} (-{(report.totalReturnsAmount || 0).toFixed(2)}{' '}
                      {settings.currency})
                    </span>
                  )}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">فواتير نقطة المبيعات (POS)</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
                  {report.posInvoicesCount}{' '}
                  <span className="text-xs font-bold text-slate-500">فاتورة</span>
                </p>
                <p className="text-[11px] font-mono tabular-nums font-bold text-emerald-700 mt-1">
                  إيرادات POS: {report.posRevenue.toFixed(2)} {settings.currency}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">متوسط فاتورة نقطة البيع</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
                  {report.averagePosInvoiceValue.toFixed(2)} {settings.currency}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {report.posItemsSold} قطعة مباعة عبر الكاشير
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">المتجر الإلكتروني والخصومات</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
                  {report.onlineRevenue.toFixed(2)} {settings.currency}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {report.onlineInvoicesCount} طلب مسلّم · خصومات:{' '}
                  <span className="font-mono text-rose-700">
                    {report.totalDiscounts.toFixed(2)} {settings.currency}
                  </span>
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Payment Breakdown + Top Products for the Day */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">توزيع طرق الدفع</h4>
                  <p className="text-xs text-slate-500">تفصيل إيرادات يوم {report.date}</p>
                </div>
                <CreditCard className="w-4 h-4 text-slate-400" />
              </div>
              {report.paymentBreakdown.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  لا توجد عمليات بيع مسجلة في هذا التاريخ
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {report.paymentBreakdown.map((item) => {
                    const pct =
                      report.totalRevenue > 0
                        ? Math.round((item.revenue / report.totalRevenue) * 100)
                        : 0;
                    return (
                      <div key={item.method} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">{item.method}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {item.count} فاتورة · {pct}% من الإيرادات
                          </p>
                        </div>
                        <span className="font-mono tabular-nums font-extrabold text-emerald-700 shrink-0">
                          {item.revenue.toFixed(2)} {settings.currency}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">الأصناف المباعة في هذا اليوم</h4>
                  <p className="text-xs text-slate-500">أعلى المنتجات مساهمة في مبيعات {report.date}</p>
                </div>
                <Package className="w-4 h-4 text-slate-400" />
              </div>
              {report.topProducts.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  لم يتم تسجيل مبيعات أصناف في هذا التاريخ
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {report.topProducts.map((prod) => (
                    <div key={prod.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{prod.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {prod.code} · {prod.units} قطعة مباعة
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-extrabold text-rose-700 shrink-0">
                        {prod.revenue.toFixed(2)} {settings.currency}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Branch & POS Terminal Breakdowns */}
          {((report.branchBreakdown && report.branchBreakdown.length > 0) ||
            (report.terminalBreakdown && report.terminalBreakdown.length > 0)) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {report.branchBreakdown && report.branchBreakdown.length > 0 && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">توزيع المبيعات حسب الفرع</h4>
                      <p className="text-xs text-slate-500">إيرادات وفواتير كل فرع ليوم {report.date}</p>
                    </div>
                    <Building2 className="w-4 h-4 text-rose-700" />
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {report.branchBreakdown.map((b) => (
                      <div key={b.branchId} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{b.branchName}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {b.invoicesCount} فاتورة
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

              {report.terminalBreakdown && report.terminalBreakdown.length > 0 && (
                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">توزيع المبيعات حسب نقاط البيع (POS)</h4>
                      <p className="text-xs text-slate-500">أداء أجهزة الكاشير ليوم {report.date}</p>
                    </div>
                    <MonitorSmartphone className="w-4 h-4 text-slate-700" />
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {report.terminalBreakdown.map((t) => (
                      <div key={t.posTerminalId} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{t.posTerminalName}</p>
                          <p className="text-[11px] text-slate-500 truncate tabular-nums">
                            {t.branchName} · {t.invoicesCount} فاتورة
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

          {/* Daily Invoices Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  فواتير اليوم ({displayedInvoices.length})
                </h4>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  POS: {report.posInvoicesCount} فاتورة ({report.posRevenue.toFixed(2)}{' '}
                  {settings.currency}) · المتجر: {report.onlineInvoicesCount} فاتورة (
                  {report.onlineRevenue.toFixed(2)} {settings.currency})
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setSourceFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    sourceFilter === 'all'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الكل ({report.totalInvoicesCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSourceFilter('pos')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    sourceFilter === 'pos'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  نقطة المبيعات POS ({report.posInvoicesCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSourceFilter('online')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    sourceFilter === 'online'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  المتجر ({report.onlineInvoicesCount})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">رقم الفاتورة</th>
                    <th className="py-3 px-4 font-semibold">الفرع / نقطة البيع</th>
                    <th className="py-3 px-4 font-semibold">القناة</th>
                    <th className="py-3 px-4 font-semibold">العميل</th>
                    <th className="py-3 px-4 font-semibold">طريقة الدفع</th>
                    <th className="py-3 px-4 font-semibold">القطع</th>
                    <th className="py-3 px-4 font-semibold">الخصم</th>
                    <th className="py-3 px-4 font-semibold">الإجمالي</th>
                    {onSelectInvoice && (
                      <th className="py-3 px-4 font-semibold text-center">معاينة</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {displayedInvoices.length === 0 ? (
                    <tr>
                      <td
                        colSpan={onSelectInvoice ? 9 : 8}
                        className="py-10 text-center text-slate-400"
                      >
                        لا توجد فواتير مسجلة لهذا التاريخ في الفلتر المحدد
                      </td>
                    </tr>
                  ) : (
                    displayedInvoices.map((inv) => {
                      const itemsCount = inv.items.reduce((s, it) => s + it.qty, 0);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800">
                              {inv.branchName || 'الفرع الرئيسي'}
                            </p>
                            {inv.posTerminalName && (
                              <p className="text-[11px] text-slate-500">{inv.posTerminalName}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 font-bold">
                            <span
                              className={
                                inv.source === 'online' ? 'text-sky-700' : 'text-rose-700'
                              }
                            >
                              {inv.source === 'online' ? 'المتجر الإلكتروني' : 'نقطة المبيعات (POS)'}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {inv.customerName}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{inv.paymentMethod}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                            {itemsCount} قطعة
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-rose-700">
                            {(inv.discount || 0).toFixed(2)} {settings.currency}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums font-extrabold text-emerald-700">
                            {inv.total.toFixed(2)} {settings.currency}
                          </td>
                          {onSelectInvoice && (
                            <td className="py-3 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => onSelectInvoice(inv)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-700 hover:text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                عرض
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
