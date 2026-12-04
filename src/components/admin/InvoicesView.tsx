import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileDown,
  FileText,
  Lock,
  Minus,
  PackageCheck,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Branch,
  Invoice,
  InvoiceReturn,
  PosTerminal,
  StaffAccount,
  StoreSettings,
  filterBranchesForStaff,
  filterTerminalsForStaff,
  getStaffAllowedBranchIds,
  getStaffAllowedTerminalIds,
} from '../../types';
import { exportInvoiceToPdf, exportInvoicesReportToPdf } from '../../lib/invoicePdf';
import { apiRequest } from '../../lib/api';
import { ProductImage } from '../ProductImage';
import { DailySalesReportPanel } from './DailySalesReportPanel';

interface InvoicesViewProps {
  invoices: Invoice[];
  invoiceReturns: InvoiceReturn[];
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser?: StaffAccount | null;
  settings: StoreSettings;
  canDeleteInvoices: boolean;
  canProcessReturns?: boolean;
  getToken: () => Promise<string>;
  onSelectInvoice: (inv: Invoice) => void;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const REFUND_METHODS = [
  'نقدي (كاش)',
  'تحويل بنكي',
  'بطاقة بنكية',
  'محفظة إلكترونية',
] as const;

const RETURN_REASON_PRESETS = [
  'مقاس غير مناسب',
  'تبديل موديل',
  'تغيير رأي العميل',
  'عيب مصنعي',
] as const;

function getReturnedQtyMap(invoice: Invoice): Map<number, number> {
  const map = new Map<number, number>();
  for (const ret of invoice.returns || []) {
    for (const item of ret.items || []) {
      if (typeof item.itemIndex === 'number' && item.itemIndex >= 0) {
        map.set(item.itemIndex, (map.get(item.itemIndex) || 0) + (item.returnedQty || 0));
      }
    }
  }
  return map;
}

export function InvoicesView({
  invoices,
  invoiceReturns,
  branches = [],
  posTerminals = [],
  currentUser = null,
  settings,
  canDeleteInvoices,
  canProcessReturns = true,
  getToken,
  onSelectInvoice,
  onDataChanged,
  onNotify,
}: InvoicesViewProps) {
  const allowedBranchIds = useMemo(
    () => getStaffAllowedBranchIds(currentUser, posTerminals),
    [currentUser, posTerminals]
  );
  const allowedTerminalIds = useMemo(
    () => getStaffAllowedTerminalIds(currentUser),
    [currentUser]
  );
  const permittedBranches = useMemo(
    () => filterBranchesForStaff(currentUser, branches, posTerminals),
    [currentUser, branches, posTerminals]
  );
  const permittedTerminals = useMemo(
    () => filterTerminalsForStaff(currentUser, posTerminals),
    [currentUser, posTerminals]
  );
  const isBranchLocked = allowedBranchIds.length > 0 && permittedBranches.length <= 1;

  const [subTab, setSubTab] = useState<'list' | 'returns' | 'daily_report'>('list');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>(() =>
    allowedBranchIds.length === 1 ? String(allowedBranchIds[0]) : ''
  );
  const [terminalFilter, setTerminalFilter] = useState<string>(() =>
    allowedTerminalIds.length === 1 ? String(allowedTerminalIds[0]) : ''
  );
  const [returnsSearch, setReturnsSearch] = useState('');
  const [returnsDateFilter, setReturnsDateFilter] = useState('');
  const [exportingId, setExportingId] = useState<number | null>(null);
  const [exportingReport, setExportingReport] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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

  // Partial Return Modal State
  const [returnTarget, setReturnTarget] = useState<Invoice | null>(null);
  const [selectedQtys, setSelectedQtys] = useState<Record<number, number>>({});
  const [refundMethod, setRefundMethod] = useState<string>('نقدي (كاش)');
  const [returnReason, setReturnReason] = useState('');
  const [restockInventory, setRestockInventory] = useState(true);
  const [refundAmountInput, setRefundAmountInput] = useState<string>('');
  const [manualRefundEdited, setManualRefundEdited] = useState(false);
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const filtered = invoices.filter((inv) => {
    const matchDate = !dateFilter || inv.saleDate === dateFilter;
    const matchBranch = !branchFilter || inv.branchId === Number(branchFilter);
    const matchTerminal = !terminalFilter || inv.posTerminalId === Number(terminalFilter);
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.customerName.toLowerCase().includes(q) ||
      (inv.branchName || '').toLowerCase().includes(q);
    return matchDate && matchBranch && matchTerminal && matchSearch;
  });

  const filteredReturns = useMemo(() => {
    const q = returnsSearch.trim().toLowerCase();
    return invoiceReturns.filter((ret) => {
      const matchDate = !returnsDateFilter || ret.returnDate === returnsDateFilter;
      const matchBranch = !branchFilter || ret.branchId === Number(branchFilter);
      const matchSearch =
        !q ||
        ret.returnNumber.toLowerCase().includes(q) ||
        ret.invoiceNumber.toLowerCase().includes(q) ||
        ret.accountingTrxNumber.toLowerCase().includes(q) ||
        ret.customerName.toLowerCase().includes(q) ||
        (ret.branchName || '').toLowerCase().includes(q);
      return matchDate && matchBranch && matchSearch;
    });
  }, [invoiceReturns, returnsSearch, returnsDateFilter, branchFilter]);

  const returnsTotals = useMemo(() => {
    const totalRefunded = invoiceReturns.reduce((s, r) => s + (r.refundAmount || 0), 0);
    const totalUnits = invoiceReturns.reduce(
      (s, r) => s + r.items.reduce((acc, it) => acc + (it.returnedQty || 0), 0),
      0
    );
    return {
      count: invoiceReturns.length,
      totalRefunded,
      totalUnits,
    };
  }, [invoiceReturns]);

  // Modal calculations for the selected invoice
  const modalCalculations = useMemo(() => {
    if (!returnTarget) {
      return {
        returnedMap: new Map<number, number>(),
        alreadyReturned: 0,
        remainingRefundable: 0,
        goodsShareRatio: 1,
        suggestedRefund: 0,
        totalSelectedQty: 0,
      };
    }

    const returnedMap = getReturnedQtyMap(returnTarget);
    const alreadyReturned = Number((returnTarget.returnedAmount || 0).toFixed(2));
    const remainingRefundable = Number(
      Math.max(0, returnTarget.total - alreadyReturned).toFixed(2)
    );
    const itemsGross = returnTarget.items.reduce((s, it) => s + it.price * it.qty, 0);
    const goodsShareRatio =
      itemsGross > 0 ? Math.min(1, Math.max(0, returnTarget.total / itemsGross)) : 1;

    let rawSuggested = 0;
    let totalSelectedQty = 0;

    returnTarget.items.forEach((item, idx) => {
      const qty = selectedQtys[idx] || 0;
      if (qty > 0) {
        totalSelectedQty += qty;
        const effectiveUnit = Number((item.price * goodsShareRatio).toFixed(2));
        rawSuggested = Number((rawSuggested + effectiveUnit * qty).toFixed(2));
      }
    });

    const allRemainingSelected =
      totalSelectedQty > 0 &&
      returnTarget.items.every((item, idx) => {
        const prevRet = returnedMap.get(idx) || 0;
        const reqRet = selectedQtys[idx] || 0;
        return prevRet + reqRet >= item.qty;
      });

    let suggestedRefund = rawSuggested;
    if (allRemainingSelected && Math.abs(suggestedRefund - remainingRefundable) <= 0.5) {
      suggestedRefund = remainingRefundable;
    }
    suggestedRefund = Number(Math.min(remainingRefundable, suggestedRefund).toFixed(2));

    return {
      returnedMap,
      alreadyReturned,
      remainingRefundable,
      goodsShareRatio,
      suggestedRefund,
      totalSelectedQty,
    };
  }, [returnTarget, selectedQtys]);

  useEffect(() => {
    if (!returnTarget || manualRefundEdited) return;
    setRefundAmountInput(
      modalCalculations.suggestedRefund > 0 ? modalCalculations.suggestedRefund.toFixed(2) : ''
    );
  }, [returnTarget, modalCalculations.suggestedRefund, manualRefundEdited]);

  const openReturnModal = (inv: Invoice) => {
    setReturnTarget(inv);
    setSelectedQtys({});
    setRefundMethod(
      REFUND_METHODS.includes(inv.paymentMethod as (typeof REFUND_METHODS)[number])
        ? inv.paymentMethod
        : 'نقدي (كاش)'
    );
    setReturnReason('');
    setRestockInventory(true);
    setRefundAmountInput('');
    setManualRefundEdited(false);
  };

  const closeReturnModal = () => {
    if (submittingReturn) return;
    setReturnTarget(null);
  };

  const updateItemReturnQty = (itemIndex: number, nextQty: number, maxQty: number) => {
    const clamped = Math.max(0, Math.min(maxQty, Math.trunc(nextQty)));
    setManualRefundEdited(false);
    setSelectedQtys((prev) => ({
      ...prev,
      [itemIndex]: clamped,
    }));
  };

  const selectAllRemainingItems = () => {
    if (!returnTarget) return;
    const next: Record<number, number> = {};
    returnTarget.items.forEach((item, idx) => {
      const prevRet = modalCalculations.returnedMap.get(idx) || 0;
      const remaining = Math.max(0, item.qty - prevRet);
      if (remaining > 0) next[idx] = remaining;
    });
    setManualRefundEdited(false);
    setSelectedQtys(next);
  };

  const clearSelectedItems = () => {
    setManualRefundEdited(false);
    setSelectedQtys({});
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;

    const itemsPayload = Object.entries(selectedQtys)
      .map(([idxStr, qty]) => ({ itemIndex: Number(idxStr), qty: Number(qty) }))
      .filter((entry) => Number.isInteger(entry.itemIndex) && entry.qty > 0);

    if (itemsPayload.length === 0) {
      onNotify('يرجى تحديد كمية منتج واحدة على الأقل للإرجاع', 'error');
      return;
    }

    const parsedRefund = Number(refundAmountInput);
    if (!Number.isFinite(parsedRefund) || parsedRefund <= 0) {
      onNotify('يرجى إدخال مبلغ استرداد محاسبي صحيح أكبر من صفر', 'error');
      return;
    }

    if (parsedRefund > modalCalculations.remainingRefundable + 0.01) {
      onNotify(
        `مبلغ الاسترداد يتجاوز الرصيد القابل للإرجاع (${modalCalculations.remainingRefundable.toFixed(2)} ${settings.currency})`,
        'error'
      );
      return;
    }

    setSubmittingReturn(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{
        invoiceReturn: InvoiceReturn;
      }>(`/api/admin/invoices/${returnTarget.id}/returns`, {
        method: 'POST',
        token,
        body: {
          items: itemsPayload,
          refundMethod,
          reason: returnReason.trim(),
          restockInventory,
          refundAmount: Number(parsedRefund.toFixed(2)),
        },
      });
      setReturnTarget(null);
      onDataChanged();
      onNotify(
        `تم تنفيذ المرتجع ${res.invoiceReturn.returnNumber} وتحويل ${res.invoiceReturn.refundAmount.toFixed(2)} ${settings.currency} محاسبياً (${res.invoiceReturn.accountingTrxNumber})`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر تنفيذ عملية الإرجاع على الفاتورة',
        'error'
      );
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleExportSinglePdf = async (inv: Invoice) => {
    setExportingId(inv.id);
    try {
      await exportInvoiceToPdf(inv, settings);
      onNotify(`تم تصدير الفاتورة ${inv.invoiceNumber} بصيغة PDF`, 'success');
    } catch {
      onNotify('تعذر تصدير الفاتورة إلى PDF', 'error');
    } finally {
      setExportingId(null);
    }
  };

  const handleExportReportPdf = async () => {
    if (filtered.length === 0) return;
    setExportingReport(true);
    try {
      await exportInvoicesReportToPdf(filtered, settings);
      onNotify(`تم تصدير تقرير (${filtered.length} فاتورة) بصيغة PDF`, 'success');
    } catch {
      onNotify('تعذر تصدير تقرير الفواتير', 'error');
    } finally {
      setExportingReport(false);
    }
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    if (!canDeleteInvoices) return;
    setDeletingId(inv.id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/invoices/${inv.id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify(`تم حذف الفاتورة ${inv.invoiceNumber}`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'ليس لديك صلاحية حذف الفواتير', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('list')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'list'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4 text-rose-700" />
          سجل الفواتير ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('returns')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'returns'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="w-4 h-4 text-rose-700" />
          سجل المرتجعات ({invoiceReturns.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('daily_report')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'daily_report'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-4 h-4 text-rose-700" />
          التقرير اليومي للمبيعات
        </button>
      </div>

      {subTab === 'daily_report' ? (
        <DailySalesReportPanel
          settings={settings}
          branches={branches}
          posTerminals={posTerminals}
          currentUser={currentUser}
          getToken={getToken}
          onSelectInvoice={onSelectInvoice}
          onNotify={onNotify}
        />
      ) : subTab === 'returns' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">إجمالي عمليات الإرجاع</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
                  {returnsTotals.count}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  مرتجعات جزئية وكاملة مسجلة
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">المبالغ المحولة محاسبياً</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
                  {returnsTotals.totalRefunded.toFixed(2)} {settings.currency}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  مقيدة كصادر في الخزينة (مرتجعات المبيعات)
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <Scale className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">إجمالي القطع المرتجعة</p>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
                  {returnsTotals.totalUnits} قطعة
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  موزعة على فواتير المحل والمتجر
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <PackageCheck className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={returnsSearch}
                onChange={(e) => setReturnsSearch(e.target.value)}
                placeholder="بحث برقم المرتجع، الفاتورة، القيد المحاسبي، أو العميل..."
                className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {permittedBranches.length > 0 && (
                <select
                  value={branchFilter}
                  disabled={isBranchLocked}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  aria-label="تصفية المرتجعات حسب الفرع"
                  className="px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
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
              <input
                type="date"
                value={returnsDateFilter}
                onChange={(e) => setReturnsDateFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
              {returnsDateFilter && (
                <button
                  type="button"
                  onClick={() => setReturnsDateFilter('')}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  مسح التاريخ
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">رقم المرتجع</th>
                    <th className="py-3 px-4 font-semibold">الفاتورة</th>
                    <th className="py-3 px-4 font-semibold">التاريخ</th>
                    <th className="py-3 px-4 font-semibold">العميل</th>
                    <th className="py-3 px-4 font-semibold">المنتجات المرتجعة</th>
                    <th className="py-3 px-4 font-semibold">المبلغ المحول</th>
                    <th className="py-3 px-4 font-semibold">القيد المحاسبي</th>
                    <th className="py-3 px-4 font-semibold">الاسترداد والمخزون</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredReturns.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {invoiceReturns.length === 0
                          ? 'لم يتم تسجيل أي مرتجعات بعد — استخدم زر "مرتجع" بجانب أي فاتورة لإرجاع منتجاتها.'
                          : 'لا توجد مرتجعات مطابقة لمعايير البحث'}
                      </td>
                    </tr>
                  ) : (
                    filteredReturns.map((ret) => {
                      const sourceInvoice = invoices.find((i) => i.id === ret.invoiceId);
                      return (
                        <tr key={ret.id} className="hover:bg-slate-50/70 transition align-top">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {ret.returnNumber}
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div>
                              {sourceInvoice ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectInvoice(sourceInvoice)}
                                  className="font-bold text-rose-700 hover:underline cursor-pointer"
                                >
                                  {ret.invoiceNumber}
                                </button>
                              ) : (
                                <span className="font-bold text-slate-700">{ret.invoiceNumber}</span>
                              )}
                            </div>
                            {ret.branchName && (
                              <div className="text-[11px] font-sans text-slate-500">
                                {ret.branchName}
                                {ret.posTerminalName ? ` · ${ret.posTerminalName}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {ret.returnDate}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{ret.customerName}</p>
                            {ret.reason && (
                              <p className="text-[11px] text-slate-500 mt-0.5">السبب: {ret.reason}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 space-y-0.5 min-w-[200px]">
                            {ret.items.map((it, idx) => (
                              <p key={`${ret.id}-${idx}`} className="text-slate-700">
                                <span className="font-semibold text-slate-900">{it.name}</span>{' '}
                                <span className="text-[11px] text-slate-500">
                                  ({it.size} · {it.color})
                                </span>{' '}
                                <span className="font-mono font-bold text-rose-700">
                                  ×{it.returnedQty}
                                </span>
                              </p>
                            ))}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums font-extrabold text-rose-700 whitespace-nowrap">
                            -{ret.refundAmount.toFixed(2)} {settings.currency}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                            <div>{ret.accountingTrxNumber}</div>
                            <div className="text-[11px] text-slate-500 font-sans">
                              قيد صادر · مرتجعات
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            <div className="font-semibold">{ret.refundMethod}</div>
                            <div
                              className={`text-[11px] mt-0.5 ${
                                ret.restockInventory ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {ret.restockInventory ? 'أُعيدت للمخزون' : 'دون إعادة للمخزون'}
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
        </div>
      ) : (
        <>
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث برقم الفاتورة أو اسم العميل..."
                className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {permittedBranches.length > 0 && (
                <select
                  value={branchFilter}
                  disabled={isBranchLocked}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  aria-label="تصفية الفواتير حسب الفرع"
                  className="px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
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
                  aria-label="تصفية الفواتير حسب نقطة البيع"
                  className="px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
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
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  مسح التاريخ
                </button>
              )}
              <button
                type="button"
                disabled={exportingReport || filtered.length === 0}
                onClick={handleExportReportPdf}
                className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                {exportingReport ? 'جارٍ التصدير...' : `تصدير سجل الفواتير PDF (${filtered.length})`}
              </button>
            </div>
          </div>

          {!canDeleteInvoices && (
            <div className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>حسابك مقيد بصلاحية العرض والتصدير فقط — حذف الفواتير غير مسموح لهذا الدور.</span>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-semibold">رقم الفاتورة</th>
                    <th className="py-3 px-4 font-semibold">الفرع / نقطة البيع</th>
                    <th className="py-3 px-4 font-semibold">التاريخ</th>
                    <th className="py-3 px-4 font-semibold">العميل</th>
                    <th className="py-3 px-4 font-semibold">القطع</th>
                    <th className="py-3 px-4 font-semibold">الدفع</th>
                    <th className="py-3 px-4 font-semibold">الإجمالي / المرتجعات</th>
                    <th className="py-3 px-4 font-semibold text-center">إجراءات الفاتورة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        لا توجد فواتير مطابقة للبحث
                      </td>
                    </tr>
                  ) : (
                    filtered.map((inv) => {
                      const totalItems = inv.items.reduce((s, i) => s + i.qty, 0);
                      const returnedAmount = Number((inv.returnedAmount || 0).toFixed(2));
                      const netTotal = Number(Math.max(0, inv.total - returnedAmount).toFixed(2));
                      const isFullReturn =
                        inv.returnStatus === 'full' ||
                        (returnedAmount > 0 && netTotal <= 0.01);
                      const isPartialReturn = returnedAmount > 0 && !isFullReturn;

                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            <div>{inv.invoiceNumber}</div>
                            {isFullReturn && (
                              <span className="text-[11px] font-sans font-bold text-rose-700">
                                مرتجع بالكامل
                              </span>
                            )}
                            {isPartialReturn && (
                              <span className="text-[11px] font-sans font-bold text-amber-700">
                                مرتجع جزئي
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800">
                              {inv.branchName || 'الفرع الرئيسي'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {inv.posTerminalName ||
                                (inv.source === 'online' ? 'المتجر الإلكتروني' : 'نقطة بيع')}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                            {inv.saleDate}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {inv.customerName}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                            {totalItems} قطعة
                          </td>
                          <td className="py-3 px-4 text-slate-600">{inv.paymentMethod}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">
                            {returnedAmount > 0 ? (
                              <div>
                                <div className="font-extrabold text-slate-900">
                                  الصافي: {netTotal.toFixed(2)} {settings.currency}
                                </div>
                                <div className="text-[11px] text-rose-700">
                                  الأصل {inv.total.toFixed(2)} · مرتجع -{returnedAmount.toFixed(2)}
                                </div>
                              </div>
                            ) : (
                              <span className="font-extrabold text-emerald-700">
                                {inv.total.toFixed(2)} {settings.currency}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectInvoice(inv)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-700 hover:text-slate-950 font-bold text-xs inline-flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                عرض
                              </button>
                              {canProcessReturns && (
                                <button
                                  type="button"
                                  disabled={isFullReturn}
                                  onClick={() => openReturnModal(inv)}
                                  title={
                                    isFullReturn
                                      ? 'تم إرجاع كامل الفاتورة مسبقاً'
                                      : 'إرجاع منتج محدد وتحويل المبلغ محاسبياً'
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed text-amber-900 font-bold text-xs inline-flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  مرتجع
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={exportingId === inv.id}
                                onClick={() => handleExportSinglePdf(inv)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold text-xs inline-flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
                              >
                                <FileDown className="w-3.5 h-3.5" />
                                {exportingId === inv.id ? '...' : 'PDF'}
                              </button>
                              {canDeleteInvoices && (
                                <button
                                  type="button"
                                  disabled={deletingId === inv.id}
                                  onClick={() => handleDeleteInvoice(inv)}
                                  aria-label="حذف الفاتورة"
                                  className="p-1.5 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-400 hover:text-rose-700 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
        </>
      )}

      {/* Partial Return & Accounting Transfer Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-4 h-4 text-rose-700 shrink-0" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    إرجاع جزئي وتحويل محاسبي — فاتورة{' '}
                    <span className="font-mono text-rose-700">{returnTarget.invoiceNumber}</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    حدد المنتجات والكميات المراد إرجاعها ليتم قيد المبلغ في الخزينة تلقائياً
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeReturnModal}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Invoice Metadata Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-slate-200">
                <div>
                  <span className="text-[11px] text-slate-500 block">العميل</span>
                  <strong className="text-slate-900">{returnTarget.customerName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">إجمالي الفاتورة</span>
                  <strong className="font-mono tabular-nums text-slate-900">
                    {returnTarget.total.toFixed(2)} {settings.currency}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">مرتجع سابق</span>
                  <strong className="font-mono tabular-nums text-rose-700">
                    {modalCalculations.alreadyReturned.toFixed(2)} {settings.currency}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">الرصيد المتاح للاسترداد</span>
                  <strong className="font-mono tabular-nums text-emerald-700">
                    {modalCalculations.remainingRefundable.toFixed(2)} {settings.currency}
                  </strong>
                </div>
              </div>

              {/* Product Selection */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900">
                    اختيار المنتجات والكميات المرتجعة
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllRemainingItems}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-700 font-bold text-[11px] whitespace-nowrap cursor-pointer"
                    >
                      إرجاع المتبقي بالكامل
                    </button>
                    {modalCalculations.totalSelectedQty > 0 && (
                      <button
                        type="button"
                        onClick={clearSelectedItems}
                        className="px-2.5 py-1 rounded-lg text-rose-700 hover:bg-rose-50 font-bold text-[11px] whitespace-nowrap cursor-pointer"
                      >
                        تصفير الاختيار
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {returnTarget.items.map((item, idx) => {
                    const prevReturned = modalCalculations.returnedMap.get(idx) || 0;
                    const remainingQty = Math.max(0, item.qty - prevReturned);
                    const selectedQty = selectedQtys[idx] || 0;
                    const effectiveUnit = Number(
                      (item.price * modalCalculations.goodsShareRatio).toFixed(2)
                    );
                    const lineRefund = Number((effectiveUnit * selectedQty).toFixed(2));

                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          selectedQty > 0 ? 'bg-rose-50/40' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                            <ProductImage src={item.imageUrl} alt={item.name} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{item.name}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {item.code} · {item.size} · {item.color}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                              سعر القطعة الصافي: {effectiveUnit.toFixed(2)} {settings.currency} ·
                              المشترى: {item.qty}
                              {prevReturned > 0 ? ` · المرتجع سابقاً: ${prevReturned}` : ''} · المتاح:{' '}
                              <strong className="text-slate-900">{remainingQty}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {remainingQty === 0 ? (
                            <span className="text-[11px] font-bold text-slate-400">
                              أُرجِع بالكامل
                            </span>
                          ) : (
                            <>
                              <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                                <button
                                  type="button"
                                  disabled={selectedQty <= 0}
                                  onClick={() =>
                                    updateItemReturnQty(idx, selectedQty - 1, remainingQty)
                                  }
                                  aria-label="تقليل الكمية المرتجعة"
                                  className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-9 text-center font-mono tabular-nums font-extrabold text-slate-900">
                                  {selectedQty}
                                </span>
                                <button
                                  type="button"
                                  disabled={selectedQty >= remainingQty}
                                  onClick={() =>
                                    updateItemReturnQty(idx, selectedQty + 1, remainingQty)
                                  }
                                  aria-label="زيادة الكمية المرتجعة"
                                  className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="w-24 text-left font-mono tabular-nums">
                                <span
                                  className={`font-extrabold ${
                                    selectedQty > 0 ? 'text-rose-700' : 'text-slate-400'
                                  }`}
                                >
                                  {lineRefund.toFixed(2)} {settings.currency}
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Accounting Refund Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    المبلغ المحول محاسبياً ({settings.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={modalCalculations.remainingRefundable}
                    required
                    dir="ltr"
                    value={refundAmountInput}
                    onChange={(e) => {
                      setManualRefundEdited(true);
                      setRefundAmountInput(e.target.value);
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums font-extrabold text-rose-700 text-left focus:outline-none focus:border-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    المقترح حسب نسبة الخصم: {modalCalculations.suggestedRefund.toFixed(2)}{' '}
                    {settings.currency}
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    طريقة رد المبلغ للعميل
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                  >
                    {REFUND_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-slate-700">سبب الإرجاع (اختياري)</label>
                <div className="flex flex-wrap gap-1.5">
                  {RETURN_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReturnReason(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                        returnReason === preset
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={300}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="أو اكتب ملاحظة تفصيلية لسبب الإرجاع..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={restockInventory}
                  onChange={(e) => setRestockInventory(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-rose-700 focus:ring-rose-600"
                />
                <span className="font-bold text-slate-800">
                  إعادة الكمية المرتجعة إلى مخزون المنتجات والمقاسات تلقائياً
                </span>
              </label>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2.5">
                <Scale className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-extrabold">التحويل المحاسبي التلقائي في الخزينة</p>
                  <p className="text-[11px] text-amber-900">
                    عند التأكيد، سيتم تسجيل قيد مالي <strong>صادر</strong> ضمن بند{' '}
                    <strong>مرتجعات المبيعات</strong> بالمبلغ المحدد، وخصمه من صافي الإيرادات
                    وتعديل نقاط الولاء المكتسبة إن وجدت.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={submittingReturn}
                  onClick={closeReturnModal}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold whitespace-nowrap cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={
                    submittingReturn ||
                    modalCalculations.totalSelectedQty === 0 ||
                    !refundAmountInput ||
                    Number(refundAmountInput) <= 0
                  }
                  className="px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submittingReturn
                    ? 'جارٍ تنفيذ الإرجاع والقيد...'
                    : 'تأكيد الإرجاع والتحويل المحاسبي'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
