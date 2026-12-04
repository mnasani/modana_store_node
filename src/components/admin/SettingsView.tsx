import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CheckSquare,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  KeyRound,
  MonitorSmartphone,
  Navigation,
  Plus,
  Save,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Branch,
  DEFAULT_STAFF_AVATAR,
  DEFAULT_STORE_CATEGORIES,
  DEFAULT_STORE_NAVBAR_ITEMS,
  PermissionKey,
  PosTerminal,
  ROLE_PERMISSION_PRESETS,
  StaffAccount,
  StaffPermissions,
  StoreCategoryConfig,
  StoreNavbarItem,
  StoreSettings,
  sanitizeSectionSlug,
} from '../../types';
import { apiRequest } from '../../lib/api';
import { HeroContentEditor } from './HeroContentEditor';

interface SettingsViewProps {
  settings: StoreSettings;
  staffAccounts: StaffAccount[];
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser: StaffAccount | null;
  canManageSettings: boolean;
  canManageStaff: boolean;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const PERMISSION_LABELS: Array<{ key: PermissionKey; label: string; hint: string }> = [
  { key: 'viewAnalytics', label: 'عرض التحليلات وتقارير المخزون', hint: 'الرسوم البيانية والأكثر بحثاً' },
  { key: 'usePos', label: 'استخدام نقطة المبيعات (POS)', hint: 'إصدار الفواتير ومسح الباركود' },
  { key: 'manageInventory', label: 'إدارة المخزون والمنتجات', hint: 'إضافة وتعديل وحذف القطع' },
  { key: 'manageBranches', label: 'إدارة الفروع ونقاط البيع وتحويل المخزون', hint: 'إنشاء الفروع وأجهزة الكاشير وتوزيع المخزون' },
  { key: 'manageDelivery', label: 'إدارة طلبات الموقع والتوصيل', hint: 'الطلبات والسائقين وتكلفة التوصيل' },
  { key: 'manageLoyalty', label: 'إدارة الولاء وكوبونات الخصم', hint: 'النقاط والأكواد الترويجية' },
  { key: 'manageSupport', label: 'الرد على محادثات الدعم', hint: 'التحويل للدردشة المباشرة والرد' },
  { key: 'viewFinancials', label: 'الوصول للتقارير المالية والخزينة', hint: 'إلغاء التحديد يقيد المحاسبة والأرباح' },
  { key: 'viewInvoices', label: 'استعراض وتصدير الفواتير PDF', hint: 'عرض وطباعة سجل الفواتير' },
  { key: 'deleteInvoices', label: 'حذف الفواتير الصادرة', hint: 'إلغاء التحديد يمنع الموظف من حذف الفواتير' },
  { key: 'manageSeo', label: 'إدارة تحسين محركات البحث SEO', hint: 'تعديل العناوين والوصف للأقسام' },
  { key: 'manageStaff', label: 'إدارة حسابات وصلاحيات الموظفين', hint: 'إنشاء وتعديل الحسابات الفرعية' },
  { key: 'manageSettings', label: 'تعديل الإعدادات العامة للمتجر', hint: 'العملة والاسم وحد المخزون' },
];

export function SettingsView({
  settings,
  staffAccounts,
  branches = [],
  posTerminals = [],
  currentUser,
  canManageSettings,
  canManageStaff,
  getToken,
  onDataChanged,
  onNotify,
}: SettingsViewProps) {
  const [subTab, setSubTab] = useState<'general' | 'navigation' | 'staff' | 'hero'>(() =>
    canManageSettings ? 'general' : 'staff'
  );
  const [storeName, setStoreName] = useState(settings.storeName);
  const [currency, setCurrency] = useState(settings.currency);
  const [lowStockThreshold, setLowStockThreshold] = useState(settings.lowStockThreshold);
  const [quickRestockAmount, setQuickRestockAmount] = useState(settings.quickRestockAmount || 10);
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(
    settings.freeDeliveryThreshold
  );
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [savingSettings, setSavingSettings] = useState(false);

  // Store Categories & Navbar Items Editor State
  const [draftCategories, setDraftCategories] = useState<StoreCategoryConfig[]>(() =>
    settings.storeCategories && settings.storeCategories.length > 0
      ? settings.storeCategories
      : DEFAULT_STORE_CATEGORIES
  );
  const [draftNavbarItems, setDraftNavbarItems] = useState<StoreNavbarItem[]>(() =>
    settings.navbarItems && settings.navbarItems.length > 0
      ? settings.navbarItems
      : DEFAULT_STORE_NAVBAR_ITEMS
  );
  const [newSubTypeInputs, setNewSubTypeInputs] = useState<Record<string, string>>({});
  const [savingNavigation, setSavingNavigation] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName);
    setCurrency(settings.currency);
    setLowStockThreshold(settings.lowStockThreshold);
    setQuickRestockAmount(settings.quickRestockAmount || 10);
    setFreeDeliveryThreshold(settings.freeDeliveryThreshold);
    setReceiptFooter(settings.receiptFooter);
    if (settings.storeCategories && settings.storeCategories.length > 0) {
      setDraftCategories(settings.storeCategories);
    }
    if (settings.navbarItems && settings.navbarItems.length > 0) {
      setDraftNavbarItems(settings.navbarItems);
    }
  }, [settings]);

  // Staff RBAC form state
  const [editingStaffId, setEditingStaffId] = useState<number | null>(null);
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffFullName, setStaffFullName] = useState('');
  const [staffRole, setStaffRole] = useState('كاشير ومبيعات');
  const [branchAccessMode, setBranchAccessMode] = useState<'all' | 'custom'>('all');
  const [selectedBranchIds, setSelectedBranchIds] = useState<number[]>([]);
  const [terminalAccessMode, setTerminalAccessMode] = useState<'all' | 'specific'>('all');
  const [selectedTerminalIds, setSelectedTerminalIds] = useState<number[]>([]);
  const [staffPerms, setStaffPerms] = useState<StaffPermissions>({
    ...ROLE_PERMISSION_PRESETS['كاشير ومبيعات'],
  });
  const [savingStaff, setSavingStaff] = useState(false);

  const terminalsByBranch = useMemo(() => {
    const map = new Map<number, PosTerminal[]>();
    for (const t of posTerminals) {
      const list = map.get(t.branchId) || [];
      list.push(t);
      map.set(t.branchId, list);
    }
    return map;
  }, [posTerminals]);

  const branchNameById = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const terminalLabelById = useMemo(
    () =>
      new Map(
        posTerminals.map((t) => {
          const bName = branchNameById.get(t.branchId);
          return [t.id, bName ? `${t.name} (${bName})` : t.name];
        })
      ),
    [posTerminals, branchNameById]
  );

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffUsername('');
    setStaffPassword('');
    setStaffFullName('');
    setStaffRole('كاشير ومبيعات');
    setBranchAccessMode('all');
    setSelectedBranchIds([]);
    setTerminalAccessMode('all');
    setSelectedTerminalIds([]);
    setStaffPerms({ ...ROLE_PERMISSION_PRESETS['كاشير ومبيعات'] });
  };

  const applyRolePreset = (roleName: string) => {
    setStaffRole(roleName);
    if (ROLE_PERMISSION_PRESETS[roleName]) {
      setStaffPerms({ ...ROLE_PERMISSION_PRESETS[roleName] });
    }
  };

  const startEditStaff = (acc: StaffAccount) => {
    setEditingStaffId(acc.id);
    setStaffUsername(acc.username);
    setStaffPassword('');
    setStaffFullName(acc.fullName);
    setStaffRole(acc.role);

    const accBranches =
      acc.allowedBranchIds && acc.allowedBranchIds.length > 0
        ? acc.allowedBranchIds
        : acc.branchId
          ? [acc.branchId]
          : [];
    const accTerminals = acc.allowedTerminalIds || [];

    if (accBranches.length > 0 || accTerminals.length > 0) {
      setBranchAccessMode('custom');
      setSelectedBranchIds(accBranches);
      if (accTerminals.length > 0) {
        setTerminalAccessMode('specific');
        setSelectedTerminalIds(accTerminals);
      } else {
        setTerminalAccessMode('all');
        setSelectedTerminalIds([]);
      }
    } else {
      setBranchAccessMode('all');
      setSelectedBranchIds([]);
      setTerminalAccessMode('all');
      setSelectedTerminalIds([]);
    }

    setStaffPerms({ ...acc.permissions });
  };

  const toggleAllowedBranch = (branchId: number) => {
    setSelectedBranchIds((prev) => {
      const exists = prev.includes(branchId);
      const next = exists ? prev.filter((id) => id !== branchId) : [...prev, branchId];
      if (exists) {
        const removedTerminalIds = new Set(
          (terminalsByBranch.get(branchId) || []).map((t) => t.id)
        );
        setSelectedTerminalIds((tPrev) => tPrev.filter((id) => !removedTerminalIds.has(id)));
      }
      return next;
    });
  };

  const toggleAllowedTerminal = (terminalId: number, branchId: number) => {
    setSelectedTerminalIds((prev) => {
      const exists = prev.includes(terminalId);
      if (!exists && !selectedBranchIds.includes(branchId)) {
        setSelectedBranchIds((bPrev) => [...bPrev, branchId]);
      }
      return exists ? prev.filter((id) => id !== terminalId) : [...prev, terminalId];
    });
  };

  const toggleAllTerminalsForBranch = (branchId: number, branchTerminals: PosTerminal[]) => {
    const ids = branchTerminals.map((t) => t.id);
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => selectedTerminalIds.includes(id));
    if (allSelected) {
      const idSet = new Set(ids);
      setSelectedTerminalIds((prev) => prev.filter((id) => !idSet.has(id)));
    } else {
      if (!selectedBranchIds.includes(branchId)) {
        setSelectedBranchIds((prev) => [...prev, branchId]);
      }
      setSelectedTerminalIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveBranchIds = branchAccessMode === 'custom' ? selectedBranchIds : [];
    const effectiveTerminalIds =
      branchAccessMode === 'custom' && terminalAccessMode === 'specific'
        ? selectedTerminalIds
        : [];

    if (branchAccessMode === 'custom') {
      if (effectiveBranchIds.length === 0 && effectiveTerminalIds.length === 0) {
        onNotify('يرجى اختيار فرع واحد على الأقل أو اختيار صلاحية جميع الفروع.', 'error');
        return;
      }
      if (terminalAccessMode === 'specific' && effectiveTerminalIds.length === 0) {
        onNotify(
          'يرجى تحديد نقطة بيع (POS) واحدة على الأقل أو اختيار جميع نقاط البيع داخل الفروع المحددة.',
          'error'
        );
        return;
      }
    }

    setSavingStaff(true);
    try {
      const token = await getToken();
      if (editingStaffId) {
        await apiRequest(`/api/admin/staff/${editingStaffId}`, {
          method: 'PATCH',
          token,
          body: {
            fullName: staffFullName,
            role: staffRole,
            branchId: effectiveBranchIds.length === 1 ? effectiveBranchIds[0] : null,
            allowedBranchIds: effectiveBranchIds,
            allowedTerminalIds: effectiveTerminalIds,
            permissions: staffPerms,
            password: staffPassword.trim() || undefined,
          },
        });
        onNotify(`تم تحديث صلاحيات الحساب (${staffFullName})`, 'success');
      } else {
        await apiRequest('/api/admin/staff', {
          method: 'POST',
          token,
          body: {
            username: staffUsername,
            password: staffPassword,
            fullName: staffFullName,
            role: staffRole,
            branchId: effectiveBranchIds.length === 1 ? effectiveBranchIds[0] : null,
            allowedBranchIds: effectiveBranchIds,
            allowedTerminalIds: effectiveTerminalIds,
            permissions: staffPerms,
          },
        });
        onNotify(`تم إنشاء حساب الموظف "${staffFullName}" بنجاح`, 'success');
      }
      resetStaffForm();
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ حساب الموظف', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (acc: StaffAccount) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/staff/${acc.id}`, {
        method: 'PATCH',
        token,
        body: { active: !acc.active },
      });
      onDataChanged();
      onNotify(acc.active ? `تم تعطيل حساب ${acc.fullName}` : `تم تفعيل حساب ${acc.fullName}`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة الحساب', 'error');
    }
  };

  const handleDeleteStaff = async (acc: StaffAccount) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/staff/${acc.id}`, {
        method: 'DELETE',
        token,
      });
      if (editingStaffId === acc.id) resetStaffForm();
      onDataChanged();
      onNotify(`تم حذف حساب الموظف ${acc.fullName}`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الحساب', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token,
        body: {
          storeName,
          currency,
          lowStockThreshold: Number(lowStockThreshold),
          quickRestockAmount: Math.max(1, Number(quickRestockAmount) || 10),
          freeDeliveryThreshold: Number(freeDeliveryThreshold),
          loyaltyPointsPerCurrency: settings.loyaltyPointsPerCurrency,
          loyaltyPointValue: settings.loyaltyPointValue,
          loyaltyMinRedeem: settings.loyaltyMinRedeem,
          receiptFooter,
        },
      });
      onDataChanged();
      onNotify('تم حفظ الإعدادات العامة بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveNavigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftCategories.some((c) => !c.name.trim() || !c.slug.trim())) {
      onNotify('يرجى التأكد من إدخال اسم ورابط (Slug) صحيح لكل قسم منتجات.', 'error');
      return;
    }
    if (draftNavbarItems.some((n) => !n.label.trim() || !n.slug.trim())) {
      onNotify('يرجى التأكد من إدخال تسمية ورابط صحيح لكل زر في الناف بار.', 'error');
      return;
    }
    setSavingNavigation(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/navigation', {
        method: 'PUT',
        token,
        body: {
          storeCategories: draftCategories.map((c, idx) => ({
            ...c,
            slug: sanitizeSectionSlug(c.slug),
            sortOrder: idx,
          })),
          navbarItems: draftNavbarItems.map((n, idx) => ({
            ...n,
            slug: n.slug === 'home' ? 'home' : sanitizeSectionSlug(n.slug),
            path: n.slug === 'home' ? '/' : `/section/${sanitizeSectionSlug(n.slug)}`,
            sortOrder: idx,
          })),
        },
      });
      onDataChanged();
      onNotify('تم حفظ أقسام المنتجات والأقسام الفرعية وأزرار الناف بار بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الأقسام والناف بار', 'error');
    } finally {
      setSavingNavigation(false);
    }
  };

  const moveCategory = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftCategories.length) return;
    setDraftCategories((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((c, i) => ({ ...c, sortOrder: i }));
    });
  };

  const moveNavbarItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftNavbarItems.length) return;
    setDraftNavbarItems((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((n, i) => ({ ...n, sortOrder: i }));
    });
  };

  const handleAddCategory = () => {
    const nextIdx = draftCategories.length + 1;
    const slug = `category-${nextIdx}`;
    setDraftCategories((prev) => [
      ...prev,
      {
        id: `cat-${Date.now().toString().slice(-5)}`,
        name: `قسم جديد ${nextIdx}`,
        slug,
        parentGroup: 'عام',
        subTypes: ['عام'],
        active: true,
        sortOrder: prev.length,
      },
    ]);
  };

  const handleAddNavbarItem = () => {
    const nextIdx = draftNavbarItems.length + 1;
    const slug = `section-${nextIdx}`;
    setDraftNavbarItems((prev) => [
      ...prev,
      {
        id: `nav-${Date.now().toString().slice(-5)}`,
        label: `قسم ${nextIdx}`,
        slug,
        path: `/section/${slug}`,
        mainSection: 'الكل',
        subCategory: 'الكل',
        visible: true,
        sortOrder: prev.length,
      },
    ]);
  };

  const handleAddSubTypeToCategory = (catId: string) => {
    const val = (newSubTypeInputs[catId] || '').trim();
    if (!val) return;
    setDraftCategories((prev) =>
      prev.map((c) =>
        c.id === catId
          ? {
              ...c,
              subTypes: c.subTypes.includes(val) ? c.subTypes : [...c.subTypes, val],
            }
          : c
      )
    );
    setNewSubTypeInputs((prev) => ({ ...prev, [catId]: '' }));
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        {canManageSettings && (
          <button
            type="button"
            onClick={() => setSubTab('general')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              subTab === 'general'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4 text-rose-700" />
            الإعدادات العامة للمتجر
          </button>
        )}
        {canManageSettings && (
          <button
            type="button"
            onClick={() => setSubTab('navigation')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              subTab === 'navigation'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderTree className="w-4 h-4 text-rose-700" />
            الأقسام والناف بار
          </button>
        )}
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setSubTab('staff')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              subTab === 'staff'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-4 h-4 text-slate-800" />
            الموظفون والصلاحيات ({staffAccounts.length})
          </button>
        )}
        {canManageSettings && (
          <button
            type="button"
            onClick={() => setSubTab('hero')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              subTab === 'hero'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-rose-700" />
            واجهة الترحيب (Hero)
          </button>
        )}
      </div>

      {/* Staff Sub-Accounts & Granular Permissions (RBAC) */}
      {canManageStaff && subTab === 'staff' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-5">
          <div className="border-b border-slate-100 pb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-rose-700" />
                نظام إدارة الصلاحيات والحسابات الفرعية للموظفين
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يتولى المدير إنشاء حسابات المسؤولين والموظفين (كاشير، سائق توصيل، مسؤول مخزن، دعم عملاء، ومسؤول محتوى و SEO) وتخصيص صلاحيات كل حساب بدقة
              </p>
            </div>
            {editingStaffId && (
              <button
                type="button"
                onClick={resetStaffForm}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                إلغاء التعديل
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Create / Edit Sub-Account Form */}
            <form
              onSubmit={handleSaveStaff}
              className="xl:col-span-7 bg-slate-50/70 p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-rose-700" />
                {editingStaffId ? 'تعديل صلاحيات حساب الموظف' : 'إنشاء حساب موظف فرعي جديد'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم الموظف</label>
                  <input
                    type="text"
                    required
                    value={staffFullName}
                    onChange={(e) => setStaffFullName(e.target.value)}
                    placeholder="مثال: سارة (كاشير الفترة الصباحية)"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    قالب الدور الوظيفي
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) => applyRolePreset(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value="كاشير ومبيعات">كاشير ومبيعات (بدون حذف فواتير أو مالية)</option>
                    <option value="سائق توصيل">سائق توصيل (طلبات التوصيل فقط)</option>
                    <option value="مسؤول مخزن وتوصيل">مسؤول مخزن وتوصيل (بدون كاشير أو مالية)</option>
                    <option value="دعم العملاء">دعم العملاء والطلبات</option>
                    <option value="مسؤول محتوى و SEO">مسؤول محتوى و SEO</option>
                    <option value="مدير النظام">مدير النظام (صلاحيات كاملة)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم المستخدم (Username)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    disabled={Boolean(editingStaffId)}
                    value={staffUsername}
                    onChange={(e) => setStaffUsername(e.target.value)}
                    placeholder="cashier1"
                    className="w-full px-3 py-2 bg-white disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editingStaffId ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور (6 أحرف على الأقل)'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      dir="ltr"
                      required={!editingStaffId}
                      minLength={editingStaffId ? 0 : 6}
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder={editingStaffId ? 'اتركها فارغة للإبقاء على الحالية' : '••••••••'}
                      className="w-full pr-8 pl-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-left"
                    />
                  </div>
                </div>

                {branches.length > 0 && (
                  <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-rose-700" />
                          صلاحية العمل داخل الفروع ونقاط المبيعات (POS)
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          حدّد ما إذا كان الموظف يعمل على جميع الفروع أو داخل فروع ونقاط بيع محددة فقط
                        </p>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setBranchAccessMode('all')}
                          className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                            branchAccessMode === 'all'
                              ? 'bg-white text-slate-950 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          جميع الفروع ونقاط البيع
                        </button>
                        <button
                          type="button"
                          onClick={() => setBranchAccessMode('custom')}
                          className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                            branchAccessMode === 'custom'
                              ? 'bg-white text-rose-700 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          تحديد فروع ونقاط بيع
                        </button>
                      </div>
                    </div>

                    {branchAccessMode === 'custom' && (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-700">
                              1. الفروع المصرح العمل داخلها ({selectedBranchIds.length} / {branches.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedBranchIds.length === branches.length) {
                                  setSelectedBranchIds([]);
                                  setSelectedTerminalIds([]);
                                } else {
                                  setSelectedBranchIds(branches.map((b) => b.id));
                                }
                              }}
                              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              {selectedBranchIds.length === branches.length
                                ? 'إلغاء تحديد الفروع'
                                : 'تحديد جميع الفروع'}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {branches.map((b) => {
                              const checked = selectedBranchIds.includes(b.id);
                              const bTerminals = terminalsByBranch.get(b.id) || [];
                              return (
                                <label
                                  key={b.id}
                                  className={`p-2.5 rounded-lg border flex items-start gap-2.5 cursor-pointer transition ${
                                    checked
                                      ? 'bg-rose-50/40 border-rose-300'
                                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleAllowedBranch(b.id)}
                                    className="mt-0.5 accent-rose-700"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-extrabold text-slate-900 truncate">
                                        {b.name}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                        {b.code}
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 mt-0.5">
                                      {b.city ? `${b.city} · ` : ''}
                                      {bTerminals.length} نقطة بيع (POS)
                                      {!b.active ? ' · غير نشط' : ''}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {posTerminals.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-slate-100">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                                <MonitorSmartphone className="w-3.5 h-3.5 text-slate-700" />
                                2. نقاط البيع (POS) المصرح بها
                              </span>

                              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTerminalAccessMode('all');
                                    setSelectedTerminalIds([]);
                                  }}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                    terminalAccessMode === 'all'
                                      ? 'bg-white text-slate-950 shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  كل نقاط البيع بالفروع المختارة
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTerminalAccessMode('specific')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                    terminalAccessMode === 'specific'
                                      ? 'bg-white text-rose-700 shadow-2xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  نقاط بيع محددة فقط
                                </button>
                              </div>
                            </div>

                            {terminalAccessMode === 'specific' && (
                              <div className="space-y-2">
                                {(selectedBranchIds.length > 0
                                  ? branches.filter((b) => selectedBranchIds.includes(b.id))
                                  : branches
                                ).map((b) => {
                                  const bTerminals = terminalsByBranch.get(b.id) || [];
                                  if (bTerminals.length === 0) return null;
                                  const allChecked = bTerminals.every((t) =>
                                    selectedTerminalIds.includes(t.id)
                                  );
                                  return (
                                    <div
                                      key={`term-group-${b.id}`}
                                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-extrabold text-slate-800">
                                          {b.name}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => toggleAllTerminalsForBranch(b.id, bTerminals)}
                                          className="text-[10px] font-bold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <CheckSquare className="w-3 h-3" />
                                          {allChecked ? 'إلغاء الكل' : 'تحديد كل أجهزة الفرع'}
                                        </button>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                        {bTerminals.map((t) => {
                                          const tChecked = selectedTerminalIds.includes(t.id);
                                          return (
                                            <label
                                              key={t.id}
                                              className={`px-2.5 py-1.5 rounded-md border flex items-center gap-2 cursor-pointer text-[11px] transition ${
                                                tChecked
                                                  ? 'bg-white border-rose-400 text-slate-950 font-bold'
                                                  : 'bg-white/60 border-slate-200 text-slate-600'
                                              }`}
                                            >
                                              <input
                                                type="checkbox"
                                                checked={tChecked}
                                                onChange={() => toggleAllowedTerminal(t.id, b.id)}
                                                className="accent-rose-700"
                                              />
                                              <span className="truncate">{t.name}</span>
                                              <span className="font-mono text-[10px] text-slate-400 mr-auto">
                                                {t.code}
                                              </span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-extrabold text-slate-800">
                  تخصيص الصلاحيات الدقيقة لهذا الحساب:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_LABELS.map((perm) => (
                    <label
                      key={perm.key}
                      className={`p-2.5 rounded-lg border flex items-start gap-2.5 cursor-pointer transition ${
                        staffPerms[perm.key]
                          ? 'bg-white border-rose-300'
                          : 'bg-slate-100/60 border-slate-200 opacity-80'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={staffPerms[perm.key]}
                        onChange={(e) =>
                          setStaffPerms((prev) => ({
                            ...prev,
                            [perm.key]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 accent-rose-700"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 leading-tight">
                          {perm.label}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{perm.hint}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingStaff}
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingStaff
                  ? 'جارٍ الحفظ...'
                  : editingStaffId
                    ? 'حفظ تعديلات الصلاحيات'
                    : 'إنشاء حساب الموظف'}
              </button>
            </form>

            {/* Existing Accounts List */}
            <div className="xl:col-span-5 space-y-3">
              <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-slate-600" />
                الحسابات المسجلة ({staffAccounts.length})
              </h4>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {staffAccounts.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    لا توجد حسابات فرعية بعد. يمكنك إنشاء حساب كاشير أو مخازن من النموذج المجاور.
                  </p>
                ) : (
                  staffAccounts.map((acc) => {
                    const isMe = currentUser?.id === acc.id;
                    const enabledCount = Object.values(acc.permissions).filter(Boolean).length;
                    return (
                      <div key={acc.id} className="p-3.5 bg-white space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={acc.avatarUrl || DEFAULT_STAFF_AVATAR}
                              alt={acc.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-slate-900 truncate">
                                {acc.fullName}{' '}
                                {acc.isOwner && (
                                  <span className="text-rose-700 font-bold">(المدير العام)</span>
                                )}
                                {isMe && !acc.isOwner && (
                                  <span className="text-emerald-700 font-bold">(أنت)</span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                @{acc.username} · {acc.role}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                              acc.active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {acc.active ? 'نشط' : 'معطّل'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {enabledCount} / {PERMISSION_LABELS.length} صلاحية
                          </span>
                          {!acc.isOwner && acc.allowedBranchIds && acc.allowedBranchIds.length > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-bold inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3 shrink-0" />
                              {(acc.allowedBranchNames && acc.allowedBranchNames.length > 0
                                ? acc.allowedBranchNames
                                : acc.allowedBranchIds.map(
                                    (id) => branchNameById.get(id) || `فرع #${id}`
                                  )
                              ).join('، ')}
                            </span>
                          ) : (
                            branches.length > 0 && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold inline-flex items-center gap-1">
                                <Building2 className="w-3 h-3 shrink-0" />
                                جميع الفروع
                              </span>
                            )
                          )}
                          {!acc.isOwner &&
                            acc.allowedTerminalIds &&
                            acc.allowedTerminalIds.length > 0 && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold inline-flex items-center gap-1">
                                <MonitorSmartphone className="w-3 h-3 shrink-0" />
                                {(acc.allowedTerminalNames && acc.allowedTerminalNames.length > 0
                                  ? acc.allowedTerminalNames
                                  : acc.allowedTerminalIds.map(
                                      (id) => terminalLabelById.get(id) || `POS #${id}`
                                    )
                                ).join('، ')}
                              </span>
                            )}
                          {!acc.permissions.deleteInvoices && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold">
                              منع حذف الفواتير
                            </span>
                          )}
                          {!acc.permissions.viewFinancials && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold">
                              تقييد التقارير المالية
                            </span>
                          )}
                        </div>

                        {!acc.isOwner && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => startEditStaff(acc)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 hover:border-slate-900 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              تعديل الصلاحيات
                            </button>
                            {!isMe && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaffActive(acc)}
                                  className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                                >
                                  {acc.active ? 'تعطيل' : 'تفعيل'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(acc)}
                                  aria-label="حذف الحساب"
                                  className="p-1 rounded-md border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-400 hover:text-rose-700 cursor-pointer mr-auto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* General Store Settings */}
      {canManageSettings && subTab === 'general' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-extrabold text-slate-900">الإعدادات العامة للمتجر</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تخصيص اسم المتجر، العملة، حد تنبيه المخزون، وتذييل الفواتير المطبوعة
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتجر</label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رمز العملة</label>
                  <input
                    type="text"
                    required
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    حد المخزون المنخفض
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    كمية التزويد السريع (+)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={quickRestockAmount}
                    onChange={(e) => setQuickRestockAmount(Math.max(1, Number(e.target.value) || 1))}
                    title="العدد المضاف بضغطة واحدة عند نقص المخزون في جدول المخزن"
                    className="w-full px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs font-mono font-bold text-amber-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    التوصيل المجاني
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={freeDeliveryThreshold}
                    onChange={(e) => setFreeDeliveryThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              ملاحظة: عند انخفاض مخزون أي منتج إلى {lowStockThreshold} قطعة أو أقل، يظهر زر إضافة سريعة بمقدار{' '}
              <strong className="text-amber-800">+{quickRestockAmount} قطعة</strong> مباشرة في جدول المخزن.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                تذييل الفاتورة المطبوعة وسياسة الاسترجاع
              </label>
              <input
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'جارٍ الحفظ...' : 'حفظ الإعدادات العامة'}
            </button>
          </form>
        </div>
      )}

      {/* Store Categories, Subcategories & Navbar Access Buttons Editor */}
      {canManageSettings && subTab === 'navigation' && (
        <form onSubmit={handleSaveNavigation} className="space-y-6">
          {/* Navbar Access Buttons */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-rose-700" />
                  تعديل أزرار الوصول للأقسام في الناف بار (Navbar)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تحكم في أزرار الشريط العلوي بالموقع: الأسماء، الترتيب، الظهور أو الإخفاء، والقسم المستهدف لكل زر
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddNavbarItem}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                إضافة زر في الناف بار
              </button>
            </div>

            <div className="space-y-2.5">
              {draftNavbarItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border transition grid grid-cols-1 lg:grid-cols-12 gap-3 items-center ${
                    item.visible ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-100/80 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="lg:col-span-3">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      نص الزر الظاهر
                    </label>
                    <input
                      type="text"
                      required
                      value={item.label}
                      onChange={(e) =>
                        setDraftNavbarItems((prev) =>
                          prev.map((n, i) => (i === idx ? { ...n, label: e.target.value } : n))
                        )
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      المعرف / الرابط (Slug)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      disabled={item.slug === 'home'}
                      value={item.slug}
                      onChange={(e) => {
                        const slugVal = e.target.value.replace(/[^a-zA-Z0-9_-]/g, '');
                        setDraftNavbarItems((prev) =>
                          prev.map((n, i) =>
                            i === idx
                              ? {
                                  ...n,
                                  slug: slugVal,
                                  path: slugVal === 'home' ? '/' : `/section/${slugVal}`,
                                }
                              : n
                          )
                        );
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-left disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      مجموعة التصفية الرئيسية
                    </label>
                    <select
                      value={item.mainSection}
                      onChange={(e) =>
                        setDraftNavbarItems((prev) =>
                          prev.map((n, i) => (i === idx ? { ...n, mainSection: e.target.value } : n))
                        )
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      <option value="الكل">الكل (جميع المنتجات)</option>
                      <option value="ملابس">الملابس</option>
                      <option value="أحذية">الأحذية</option>
                      <option value="إكسسوارات">الإكسسوارات</option>
                      <option value="تخفيضات">التخفيضات</option>
                      {draftCategories.map((c) => (
                        <option key={`nav-m-${c.id}`} value={c.name}>
                          قسم: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      القسم المرتبط
                    </label>
                    <select
                      value={item.subCategory}
                      onChange={(e) =>
                        setDraftNavbarItems((prev) =>
                          prev.map((n, i) => (i === idx ? { ...n, subCategory: e.target.value } : n))
                        )
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      <option value="الكل">كل الأقسام</option>
                      {draftCategories.map((c) => (
                        <option key={`nav-c-${c.id}`} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftNavbarItems((prev) =>
                          prev.map((n, i) => (i === idx ? { ...n, visible: !n.visible } : n))
                        )
                      }
                      title={item.visible ? 'إخفاء الزر' : 'إظهار الزر'}
                      className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                        item.visible
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-200 border-slate-300 text-slate-600'
                      }`}
                    >
                      {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveNavbarItem(idx, -1)}
                      title="تحريك للأعلى"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftNavbarItems.length - 1}
                      onClick={() => moveNavbarItem(idx, 1)}
                      title="تحريك للأسفل"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {item.slug !== 'home' && draftNavbarItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftNavbarItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="حذف الزر"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-700 hover:border-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Product Categories & Subcategories */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <FolderTree className="w-4 h-4 text-rose-700" />
                  تعديل أقسام المنتجات والأقسام الفرعية التابعة لها
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  أضف أو عدّل أقسام المنتجات والتصنيفات الفرعية؛ ستنعكس فوراً في بطاقة إضافة المنتج وفي شريط تصفية المتجر
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCategory}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                إضافة قسم منتجات جديد
              </button>
            </div>

            <div className="space-y-3">
              {draftCategories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className={`p-4 rounded-xl border space-y-3 ${
                    cat.active ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-100/80 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        اسم القسم الرئيسي
                      </label>
                      <input
                        type="text"
                        required
                        value={cat.name}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c))
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        الرابط اللطيف (Slug)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required
                        value={cat.slug}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((c, i) =>
                              i === idx
                                ? { ...c, slug: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') }
                                : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-left"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        يندرج تحت المجموعة
                      </label>
                      <select
                        value={cat.parentGroup}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, parentGroup: e.target.value } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                      >
                        <option value="ملابس">الملابس</option>
                        <option value="أحذية">الأحذية</option>
                        <option value="إكسسوارات">الإكسسوارات</option>
                        <option value="عام">قسم مستقل (عام)</option>
                      </select>
                    </div>
                    <div className="md:col-span-3 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCategories((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, active: !c.active } : c))
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          cat.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-200 border-slate-300 text-slate-700'
                        }`}
                      >
                        {cat.active ? 'مفعّل' : 'مخفي'}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCategory(idx, -1)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftCategories.length - 1}
                        onClick={() => moveCategory(idx, 1)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {draftCategories.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftCategories((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-700 hover:border-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Subtypes Chips & Add Inline */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <p className="text-[11px] font-bold text-slate-700">
                      الأقسام الفرعية التابعة ({cat.subTypes.length}):
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cat.subTypes.map((st) => (
                        <span
                          key={`${cat.id}-${st}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                        >
                          {st}
                          {cat.subTypes.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftCategories((prev) =>
                                  prev.map((c) =>
                                    c.id === cat.id
                                      ? { ...c, subTypes: c.subTypes.filter((x) => x !== st) }
                                      : c
                                  )
                                )
                              }
                              aria-label={`إزالة ${st}`}
                              className="text-slate-400 hover:text-rose-700 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                      <div className="inline-flex items-center gap-1">
                        <input
                          type="text"
                          value={newSubTypeInputs[cat.id] || ''}
                          onChange={(e) =>
                            setNewSubTypeInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddSubTypeToCategory(cat.id);
                            }
                          }}
                          placeholder="أضف تصنيفاً فرعياً..."
                          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs w-40"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSubTypeToCategory(cat.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          + إضافة
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
              لتخصيص العنوان الظاهر والوصف والوسوم وصورة الغلاف وهيد الصفحة (&lt;head&gt; & Header) لأي قسم أو زر جديد، انتقل إلى تبويب{' '}
              <strong>تحسين البحث SEO وهيد الأقسام</strong> من القائمة الجانبية.
            </div>

            <button
              type="submit"
              disabled={savingNavigation}
              className="px-6 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingNavigation ? 'جارٍ الحفظ...' : 'حفظ الأقسام والناف بار'}
            </button>
          </div>
        </form>
      )}

      {/* Storefront Hero Text & CTA Editor */}
      {canManageSettings && subTab === 'hero' && (
        <HeroContentEditor
          settings={settings}
          getToken={getToken}
          onDataChanged={onDataChanged}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
