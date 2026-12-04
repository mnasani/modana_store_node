import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Scale, X } from 'lucide-react';
import {
  AccountingTransaction,
  Branch,
  PosTerminal,
  StaffAccount,
  StoreSettings,
  filterBranchesForStaff,
  getStaffAllowedBranchIds,
} from '../../types';
import { apiRequest } from '../../lib/api';

interface AccountingViewProps {
  transactions: AccountingTransaction[];
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser?: StaffAccount | null;
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AccountingView({
  transactions,
  branches = [],
  posTerminals = [],
  currentUser = null,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: AccountingViewProps) {
  const allowedBranchIds = useMemo(
    () => getStaffAllowedBranchIds(currentUser, posTerminals),
    [currentUser, posTerminals]
  );
  const permittedBranches = useMemo(
    () => filterBranchesForStaff(currentUser, branches, posTerminals),
    [currentUser, branches, posTerminals]
  );
  const isBranchLocked = allowedBranchIds.length > 0 && permittedBranches.length <= 1;

  const [filter, setFilter] = useState<'الكل' | 'وارد' | 'صادر'>('الكل');
  const [branchFilter, setBranchFilter] = useState<string>(() =>
    allowedBranchIds.length === 1 ? String(allowedBranchIds[0]) : ''
  );
  const [modalOpen, setModalOpen] = useState(false);

  const [type, setType] = useState<'وارد' | 'صادر'>('صادر');
  const [category, setCategory] = useState('بضائع ومشتريات');
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    allowedBranchIds.length > 0 ? String(permittedBranches[0]?.id || allowedBranchIds[0] || '') : ''
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (allowedBranchIds.length === 1) {
      const target = String(allowedBranchIds[0]);
      if (branchFilter !== target) setBranchFilter(target);
      if (selectedBranchId !== target) setSelectedBranchId(target);
      return;
    }
    if (branchFilter && !permittedBranches.some((b) => String(b.id) === branchFilter)) {
      setBranchFilter('');
    }
    if (allowedBranchIds.length > 0) {
      if (!selectedBranchId || !permittedBranches.some((b) => String(b.id) === selectedBranchId)) {
        setSelectedBranchId(permittedBranches[0] ? String(permittedBranches[0].id) : '');
      }
    }
  }, [allowedBranchIds, permittedBranches, branchFilter, selectedBranchId]);

  const branchScopedTransactions = useMemo(() => {
    if (!branchFilter) return transactions;
    const targetId = Number(branchFilter);
    return transactions.filter((t) => t.branchId === targetId);
  }, [transactions, branchFilter]);

  const totalIn = branchScopedTransactions
    .filter((t) => t.type === 'وارد')
    .reduce((s, t) => s + t.amount, 0);
  const totalOut = branchScopedTransactions
    .filter((t) => t.type === 'صادر')
    .reduce((s, t) => s + t.amount, 0);
  const netBalance = totalIn - totalOut;

  const filtered = branchScopedTransactions.filter(
    (t) => filter === 'الكل' || t.type === filter
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (allowedBranchIds.length > 0 && !selectedBranchId) {
      onNotify('يرجى اختيار الفرع المصرح به لتسجيل القيد المالي', 'error');
      return;
    }
    setSaving(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/transactions', {
        method: 'POST',
        token,
        body: {
          type,
          category,
          amount: Number(amount),
          description,
          branchId: selectedBranchId ? Number(selectedBranchId) : undefined,
        },
      });
      setModalOpen(false);
      setAmount(0);
      setDescription('');
      setSelectedBranchId(
        allowedBranchIds.length > 0 ? String(permittedBranches[0]?.id || allowedBranchIds[0] || '') : ''
      );
      onDataChanged();
      onNotify('تم تسجيل القيد المالي بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تسجيل القيد المالي', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي المقبوضات (وارد)</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              {totalIn.toFixed(2)} {settings.currency}
            </p>
          </div>
          <ArrowDownLeft className="w-6 h-6 text-emerald-600" />
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي المصروفات (صادر)</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
              {totalOut.toFixed(2)} {settings.currency}
            </p>
          </div>
          <ArrowUpRight className="w-6 h-6 text-rose-600" />
        </div>

        <div className="bg-slate-900 text-white p-5 rounded-xl border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-300">صافي رصيد الخزينة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold mt-1">
              {netBalance.toFixed(2)} {settings.currency}
            </p>
          </div>
          <Scale className="w-6 h-6 text-rose-400" />
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['الكل', 'وارد', 'صادر'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                  filter === t ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t === 'الكل' ? 'جميع القيود' : t === 'وارد' ? 'الوارد (+)' : 'الصادر (-)'}
              </button>
            ))}
          </div>

          {permittedBranches.length > 0 && (
            <select
              value={branchFilter}
              disabled={isBranchLocked}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="تصفية القيود حسب الفرع"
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
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          تسجيل حركة مالية
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="py-3 px-4 font-semibold">رقم القيد</th>
                <th className="py-3 px-4 font-semibold">التاريخ</th>
                <th className="py-3 px-4 font-semibold">النوع</th>
                <th className="py-3 px-4 font-semibold">الفرع / نقطة البيع</th>
                <th className="py-3 px-4 font-semibold">التصنيف</th>
                <th className="py-3 px-4 font-semibold">البيان</th>
                <th className="py-3 px-4 font-semibold">المبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    لا توجد قيود مالية مطابقة للفلتر المحدد
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const isIn = t.type === 'وارد';
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">{t.trxNumber}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500">{t.trxDate}</td>
                      <td className="py-3 px-4 font-bold">
                        <span className={isIn ? 'text-emerald-700' : 'text-rose-700'}>
                          {isIn ? 'وارد (+)' : 'صادر (-)'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">
                          {t.branchName || 'الإدارة العامة'}
                        </p>
                        {t.posTerminalName && (
                          <p className="text-[11px] text-slate-500">{t.posTerminalName}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{t.category}</td>
                      <td className="py-3 px-4 text-slate-600">{t.description}</td>
                      <td
                        className={`py-3 px-4 font-mono tabular-nums font-extrabold ${
                          isIn ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {t.amount.toFixed(2)} {settings.currency}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">تسجيل قيد مالي جديد</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع الحركة</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'وارد' | 'صادر')}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold"
                  >
                    <option value="صادر">مصروف صادر (-)</option>
                    <option value="وارد">إيراد وارد (+)</option>
                  </select>
                </div>
                {permittedBranches.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {allowedBranchIds.length > 0 ? 'الفرع المصرح به' : 'الفرع (اختياري)'}
                    </label>
                    <select
                      value={selectedBranchId}
                      disabled={isBranchLocked}
                      required={allowedBranchIds.length > 0}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {allowedBranchIds.length === 0 && (
                        <option value="">عام / الفرع الرئيسي</option>
                      )}
                      {permittedBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التصنيف</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="بضائع ومشتريات">بضائع ومشتريات</option>
                    <option value="إيجار وفواتير">إيجار وفواتير</option>
                    <option value="رواتب وأجور">رواتب وأجور</option>
                    <option value="تغليف وشحن">تغليف وشحن</option>
                    <option value="إيرادات أخرى">إيرادات أخرى</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    المبلغ ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    step="0.01"
                    required
                    value={amount || ''}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">البيان / التفاصيل</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="مثال: فاتورة شراء تشكيلة موسمية"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  {saving ? 'جارٍ الحفظ...' : 'حفظ القيد'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
