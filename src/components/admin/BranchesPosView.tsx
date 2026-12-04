import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Edit3,
  MapPin,
  MonitorSmartphone,
  Package,
  Phone,
  Plus,
  Search,
  Star,
  Store,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { Branch, PosTerminal, Product, StoreSettings } from '../../types';
import { apiRequest } from '../../lib/api';
import { ProductImage } from '../ProductImage';

interface BranchesPosViewProps {
  branches: Branch[];
  posTerminals: PosTerminal[];
  products: Product[];
  settings: StoreSettings;
  canManageBranches: boolean;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

function getStockForBranch(
  product: Product,
  branchId: number,
  variantId?: number
): number {
  const stocks = product.branchStocks || [];
  if (stocks.length === 0) return 0;
  if (variantId && variantId > 0) {
    return stocks
      .filter((s) => s.branchId === branchId && s.variantId === variantId)
      .reduce((sum, s) => sum + s.stock, 0);
  }
  return stocks
    .filter((s) => s.branchId === branchId)
    .reduce((sum, s) => sum + s.stock, 0);
}

export function BranchesPosView({
  branches,
  posTerminals,
  products,
  settings,
  canManageBranches,
  getToken,
  onDataChanged,
  onNotify,
}: BranchesPosViewProps) {
  const [subTab, setSubTab] = useState<'branches' | 'transfers'>('branches');

  // Branch Modal State
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [bCode, setBCode] = useState('');
  const [bName, setBName] = useState('');
  const [bCity, setBCity] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bManager, setBManager] = useState('');
  const [bIsMain, setBIsMain] = useState(false);
  const [bActive, setBActive] = useState(true);
  const [bCreateDefaultPos, setBCreateDefaultPos] = useState(true);
  const [savingBranch, setSavingBranch] = useState(false);

  // POS Terminal Modal State
  const [terminalModalOpen, setTerminalModalOpen] = useState(false);
  const [editingTerminal, setEditingTerminal] = useState<PosTerminal | null>(null);
  const [tBranchId, setTBranchId] = useState<number>(() => branches[0]?.id || 0);
  const [tCode, setTCode] = useState('');
  const [tName, setTName] = useState('');
  const [tActive, setTActive] = useState(true);
  const [savingTerminal, setSavingTerminal] = useState(false);

  // Inter-Branch Transfer State
  const activeBranches = useMemo(() => branches.filter((b) => b.active), [branches]);
  const [fromBranchId, setFromBranchId] = useState<number>(() => branches[0]?.id || 0);
  const [toBranchId, setToBranchId] = useState<number>(() => branches[1]?.id || branches[0]?.id || 0);
  const [transferProductId, setTransferProductId] = useState<number>(() => products[0]?.id || 0);
  const [transferVariantId, setTransferVariantId] = useState<number>(() => products[0]?.variants?.[0]?.id || 0);
  const [transferQty, setTransferQty] = useState<number>(1);
  const [transferNote, setTransferNote] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Matrix search
  const [matrixSearch, setMatrixSearch] = useState('');

  const summary = useMemo(() => {
    const activeB = branches.filter((b) => b.active).length;
    const activeT = posTerminals.filter((t) => t.active).length;
    const totalStock = branches.reduce((s, b) => s + (b.totalUnitsInStock || 0), 0);
    const totalSales = branches.reduce((s, b) => s + (b.totalSales || 0), 0);
    return {
      branchesCount: branches.length,
      activeBranchesCount: activeB,
      terminalsCount: posTerminals.length,
      activeTerminalsCount: activeT,
      totalStock,
      totalSales,
    };
  }, [branches, posTerminals]);

  const selectedTransferProduct = useMemo(
    () => products.find((p) => p.id === transferProductId) || products[0] || null,
    [products, transferProductId]
  );

  const effectiveVariantId = useMemo(() => {
    if (!selectedTransferProduct) return 0;
    const vars = selectedTransferProduct.variants || [];
    if (vars.length === 0) return 0;
    if (vars.some((v) => v.id === transferVariantId)) return transferVariantId;
    return vars[0]?.id || 0;
  }, [selectedTransferProduct, transferVariantId]);

  const availableInSource = useMemo(() => {
    if (!selectedTransferProduct || !fromBranchId) return 0;
    return getStockForBranch(selectedTransferProduct, fromBranchId, effectiveVariantId);
  }, [selectedTransferProduct, fromBranchId, effectiveVariantId]);

  const availableInTarget = useMemo(() => {
    if (!selectedTransferProduct || !toBranchId) return 0;
    return getStockForBranch(selectedTransferProduct, toBranchId, effectiveVariantId);
  }, [selectedTransferProduct, toBranchId, effectiveVariantId]);

  const filteredProducts = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, matrixSearch]);

  // Branch Modal Handlers
  const openCreateBranchModal = () => {
    setEditingBranch(null);
    setBCode(`BR-${String(branches.length + 1).padStart(2, '0')}`);
    setBName('');
    setBCity('');
    setBAddress('');
    setBPhone('');
    setBManager('');
    setBIsMain(branches.length === 0);
    setBActive(true);
    setBCreateDefaultPos(true);
    setBranchModalOpen(true);
  };

  const openEditBranchModal = (b: Branch) => {
    setEditingBranch(b);
    setBCode(b.code);
    setBName(b.name);
    setBCity(b.city || '');
    setBAddress(b.address || '');
    setBPhone(b.phone || '');
    setBManager(b.managerName || '');
    setBIsMain(b.isMain);
    setBActive(b.active);
    setBCreateDefaultPos(false);
    setBranchModalOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBranch(true);
    try {
      const token = await getToken();
      if (editingBranch) {
        await apiRequest(`/api/admin/branches/${editingBranch.id}`, {
          method: 'PATCH',
          token,
          body: {
            code: bCode.trim(),
            name: bName.trim(),
            city: bCity.trim(),
            address: bAddress.trim(),
            phone: bPhone.trim(),
            managerName: bManager.trim(),
            isMain: bIsMain,
            active: bActive,
          },
        });
        onNotify(`تم تحديث بيانات الفرع "${bName.trim()}"`, 'success');
      } else {
        await apiRequest('/api/admin/branches', {
          method: 'POST',
          token,
          body: {
            code: bCode.trim() || undefined,
            name: bName.trim(),
            city: bCity.trim(),
            address: bAddress.trim(),
            phone: bPhone.trim(),
            managerName: bManager.trim(),
            isMain: bIsMain,
            active: bActive,
            createDefaultTerminal: bCreateDefaultPos,
          },
        });
        onNotify(`تمت إضافة الفرع "${bName.trim()}" بنجاح`, 'success');
      }
      setBranchModalOpen(false);
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ بيانات الفرع', 'error');
    } finally {
      setSavingBranch(false);
    }
  };

  const handleToggleBranchActive = async (b: Branch) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/branches/${b.id}`, {
        method: 'PATCH',
        token,
        body: { active: !b.active },
      });
      onDataChanged();
      onNotify(b.active ? `تم تعطيل ${b.name}` : `تم تفعيل ${b.name}`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تغيير حالة الفرع', 'error');
    }
  };

  const handleSetMainBranch = async (b: Branch) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/branches/${b.id}`, {
        method: 'PATCH',
        token,
        body: { isMain: true, active: true },
      });
      onDataChanged();
      onNotify(`تم تعيين "${b.name}" كفرع رئيسي`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تعيين الفرع الرئيسي', 'error');
    }
  };

  const handleDeleteBranch = async (b: Branch) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/branches/${b.id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify(`تم حذف الفرع "${b.name}"`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الفرع', 'error');
    }
  };

  // POS Terminal Modal Handlers
  const openCreateTerminalModal = (branchId?: number) => {
    setEditingTerminal(null);
    setTBranchId(branchId || branches[0]?.id || 0);
    setTCode(`POS-${String(posTerminals.length + 1).padStart(2, '0')}`);
    setTName('');
    setTActive(true);
    setTerminalModalOpen(true);
  };

  const openEditTerminalModal = (t: PosTerminal) => {
    setEditingTerminal(t);
    setTBranchId(t.branchId);
    setTCode(t.code);
    setTName(t.name);
    setTActive(t.active);
    setTerminalModalOpen(true);
  };

  const handleSaveTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTerminal(true);
    try {
      const token = await getToken();
      if (editingTerminal) {
        await apiRequest(`/api/admin/pos-terminals/${editingTerminal.id}`, {
          method: 'PATCH',
          token,
          body: {
            branchId: tBranchId,
            code: tCode.trim(),
            name: tName.trim(),
            active: tActive,
          },
        });
        onNotify(`تم تحديث نقطة البيع "${tName.trim()}"`, 'success');
      } else {
        await apiRequest('/api/admin/pos-terminals', {
          method: 'POST',
          token,
          body: {
            branchId: tBranchId,
            code: tCode.trim() || undefined,
            name: tName.trim(),
            active: tActive,
          },
        });
        onNotify(`تمت إضافة نقطة البيع "${tName.trim()}"`, 'success');
      }
      setTerminalModalOpen(false);
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ نقطة البيع', 'error');
    } finally {
      setSavingTerminal(false);
    }
  };

  const handleToggleTerminalActive = async (t: PosTerminal) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/pos-terminals/${t.id}`, {
        method: 'PATCH',
        token,
        body: { active: !t.active },
      });
      onDataChanged();
      onNotify(t.active ? `تم إيقاف ${t.name}` : `تم تشغيل ${t.name}`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث نقطة البيع', 'error');
    }
  };

  const handleDeleteTerminal = async (t: PosTerminal) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/pos-terminals/${t.id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify(`تم حذف نقطة البيع "${t.name}"`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف نقطة البيع', 'error');
    }
  };

  // Stock Transfer Handler
  const handleTransferStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTransferProduct) return;
    if (fromBranchId === toBranchId) {
      onNotify('يرجى اختيار فرع مستلم مختلف عن الفرع المرسل', 'error');
      return;
    }
    if (transferQty <= 0 || transferQty > availableInSource) {
      onNotify(`الكمية يجب أن تكون بين 1 و ${availableInSource}`, 'error');
      return;
    }
    setTransferring(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{
        transfer: {
          fromBranchName: string;
          toBranchName: string;
          productName: string;
          qty: number;
        };
      }>('/api/admin/branches/transfer-stock', {
        method: 'POST',
        token,
        body: {
          fromBranchId,
          toBranchId,
          productId: selectedTransferProduct.id,
          variantId: effectiveVariantId,
          qty: Number(transferQty),
          note: transferNote.trim(),
        },
      });
      onNotify(
        `تم تحويل ${res.transfer.qty} قطعة من "${res.transfer.productName}" من ${res.transfer.fromBranchName} إلى ${res.transfer.toBranchName}`,
        'success'
      );
      setTransferQty(1);
      setTransferNote('');
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحويل المخزون بين الفروع', 'error');
    } finally {
      setTransferring(false);
    }
  };

  const handleQuickPrefillTransfer = (product: Product, variantId: number, bestSourceBranchId: number) => {
    setTransferProductId(product.id);
    setTransferVariantId(variantId);
    setFromBranchId(bestSourceBranchId);
    const otherBranch = activeBranches.find((b) => b.id !== bestSourceBranchId);
    if (otherBranch) setToBranchId(otherBranch.id);
    setTransferQty(1);
    setSubTab('transfers');
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">الفروع المسجلة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
              {summary.branchesCount}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-0.5 tabular-nums">
              {summary.activeBranchesCount} فرع نشط حالياً
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">نقاط البيع (POS)</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-950 mt-1">
              {summary.terminalsCount}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {summary.activeTerminalsCount} جهاز كاشير مفعّل
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
            <MonitorSmartphone className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">المخزون الموزع بالفروع</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {summary.totalStock}{' '}
              <span className="text-xs font-bold text-slate-500">قطعة</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              عبر {products.length} منتج مسجل
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي مبيعات الفروع</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
              {summary.totalSales.toFixed(2)} {settings.currency}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">صافي الفواتير بعد المرتجعات</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Sub-Tabs & Primary Actions */}
      <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('branches')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'branches'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Store className="w-4 h-4" />
            الفروع ونقاط البيع ({branches.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('transfers')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'transfers'
                ? 'bg-rose-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            المخزون والتحويل بين الفروع
          </button>
        </div>

        {canManageBranches && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateTerminalModal()}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-slate-900 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MonitorSmartphone className="w-4 h-4 text-rose-700" />
              إضافة نقطة بيع (POS)
            </button>
            <button
              type="button"
              onClick={openCreateBranchModal}
              className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              إضافة فرع جديد
            </button>
          </div>
        )}
      </div>

      {/* Tab 1: Branches & Their POS Terminals */}
      {subTab === 'branches' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {branches.map((branch) => {
            const branchTerms = posTerminals.filter((t) => t.branchId === branch.id);
            return (
              <section
                key={branch.id}
                className={`bg-white rounded-xl border ${
                  branch.active ? 'border-slate-200' : 'border-slate-200 opacity-75'
                } overflow-hidden flex flex-col`}
              >
                {/* Branch Card Header */}
                <div className="p-5 border-b border-slate-100 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {branch.code}
                        </span>
                        {branch.isMain && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            الفرع الرئيسي
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                            branch.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {branch.active ? 'نشط' : 'معطّل'}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 truncate">
                        {branch.name}
                      </h3>
                    </div>

                    {canManageBranches && (
                      <div className="flex items-center gap-1 shrink-0">
                        {!branch.isMain && (
                          <button
                            type="button"
                            onClick={() => handleSetMainBranch(branch)}
                            title="تعيين كفرع رئيسي"
                            className="p-1.5 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50 text-slate-500 hover:text-amber-700 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBranchModal(branch)}
                          title="تعديل بيانات الفرع"
                          className="p-1.5 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-600 hover:text-slate-950 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!branch.isMain && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleBranchActive(branch)}
                              className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                            >
                              {branch.active ? 'تعطيل' : 'تفعيل'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBranch(branch)}
                              title="حذف الفرع"
                              className="p-1.5 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-400 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Branch Contact Info */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {(branch.city || branch.address) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {[branch.city, branch.address].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {branch.phone && (
                      <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {branch.phone}
                      </span>
                    )}
                    {branch.managerName && (
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        المسؤول: {branch.managerName}
                      </span>
                    )}
                  </div>

                  {/* Branch Stats Row */}
                  <div className="grid grid-cols-3 gap-2.5 pt-2">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="text-[11px] text-slate-500">المخزون بالفرع</p>
                      <p className="font-mono tabular-nums text-sm font-extrabold text-slate-900 mt-0.5">
                        {branch.totalUnitsInStock || 0} قطعة
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="text-[11px] text-slate-500">الفواتير</p>
                      <p className="font-mono tabular-nums text-sm font-extrabold text-slate-900 mt-0.5">
                        {branch.invoicesCount || 0} فاتورة
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="text-[11px] text-slate-500">صافي المبيعات</p>
                      <p className="font-mono tabular-nums text-sm font-extrabold text-emerald-700 mt-0.5">
                        {(branch.totalSales || 0).toFixed(2)} {settings.currency}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Nested POS Terminals */}
                <div className="p-4 bg-slate-50/60 flex-1 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <MonitorSmartphone className="w-3.5 h-3.5 text-rose-700" />
                      نقاط المبيعات المرتبطة ({branchTerms.length})
                    </h4>
                    {canManageBranches && (
                      <button
                        type="button"
                        onClick={() => openCreateTerminalModal(branch.id)}
                        className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-rose-700 hover:text-rose-700 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        إضافة نقطة بيع
                      </button>
                    )}
                  </div>

                  {branchTerms.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4 bg-white rounded-lg border border-dashed border-slate-200">
                      لا توجد نقاط بيع مسجلة لهذا الفرع بعد
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200/80 border border-slate-200 rounded-lg bg-white overflow-hidden">
                      {branchTerms.map((term) => (
                        <div
                          key={term.id}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                {term.code}
                              </span>
                              <span className="font-bold text-slate-900 truncate">{term.name}</span>
                              <span
                                className={`text-[10px] font-bold ${
                                  term.active ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                ({term.active ? 'مفعّلة' : 'متوقفة'})
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                              {term.invoicesCount || 0} فاتورة · {(term.totalSales || 0).toFixed(2)}{' '}
                              {settings.currency}
                            </p>
                          </div>

                          {canManageBranches && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditTerminalModal(term)}
                                className="px-2 py-1 rounded border border-slate-200 hover:border-slate-900 text-[11px] font-bold text-slate-700 cursor-pointer"
                              >
                                تعديل
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleTerminalActive(term)}
                                className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                              >
                                {term.active ? 'إيقاف' : 'تشغيل'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTerminal(term)}
                                title="حذف نقطة البيع"
                                className="p-1 rounded border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-400 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Tab 2: Inter-Branch Stock Transfer & Branch Matrix */
        <div className="space-y-5">
          {canManageBranches && (
            <form
              onSubmit={handleTransferStock}
              className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-rose-700" />
                    تحويل مخزون فوري بين الفروع
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    توريد أو نقل كميات محددة من فرع إلى آخر مع تحديث رصيد كل فرع لحظياً
                  </p>
                </div>
                {selectedTransferProduct && (
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                      المرسل: {availableInSource} قطعة
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                      المستلم: {availableInTarget} قطعة
                    </span>
                  </div>
                )}
              </div>

              {activeBranches.length < 2 ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  يلزم وجود فرعين مفعّلين على الأقل لإجراء عمليات نقل المخزون بين الفروع.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">من فرع (المرسل)</label>
                    <select
                      value={fromBranchId}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setFromBranchId(next);
                        if (next === toBranchId) {
                          const alt = activeBranches.find((b) => b.id !== next);
                          if (alt) setToBranchId(alt.id);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {activeBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">إلى فرع (المستلم)</label>
                    <select
                      value={toBranchId}
                      onChange={(e) => setToBranchId(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {activeBranches
                        .filter((b) => b.id !== fromBranchId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">المنتج</label>
                    <select
                      value={selectedTransferProduct?.id || 0}
                      onChange={(e) => {
                        const pid = Number(e.target.value);
                        setTransferProductId(pid);
                        const prod = products.find((p) => p.id === pid);
                        setTransferVariantId(prod?.variants?.[0]?.id || 0);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">المقاس / اللون</label>
                    {selectedTransferProduct && (selectedTransferProduct.variants || []).length > 0 ? (
                      <select
                        value={effectiveVariantId}
                        onChange={(e) => setTransferVariantId(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      >
                        {(selectedTransferProduct.variants || []).map((v) => {
                          const vId = v.id || 0;
                          const inSrc = getStockForBranch(selectedTransferProduct, fromBranchId, vId);
                          return (
                            <option key={vId} value={vId}>
                              {v.size} · {v.color} ({inSrc} متاح)
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-600">
                        {selectedTransferProduct?.size || 'قياسي'}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الكمية المحولة</label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, availableInSource)}
                      required
                      value={transferQty}
                      onChange={(e) => setTransferQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums font-bold"
                    />
                  </div>
                </div>
              )}

              {activeBranches.length >= 2 && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <input
                    type="text"
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="ملاحظة التوريد (اختياري، مثال: تغطية طلبات نهاية الأسبوع)..."
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={transferring || availableInSource < 1 || fromBranchId === toBranchId}
                    className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {transferring ? 'جارٍ التحويل...' : 'تنفيذ التحويل الفوري'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Branch Stock Distribution Matrix */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  توزيع المخزون الفعلي عبر الفروع
                </h3>
                <p className="text-xs text-slate-500">
                  مقارنة الكميات المتاحة لكل منتج في كل فرع مع إمكانية التحويل السريع
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={matrixSearch}
                  onChange={(e) => setMatrixSearch(e.target.value)}
                  placeholder="بحث باسم المنتج أو الكود..."
                  className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-3 px-4 font-semibold">المنتج</th>
                    <th className="py-3 px-4 font-semibold text-center">إجمالي الشبكة</th>
                    {branches.map((b) => (
                      <th key={b.id} className="py-3 px-4 font-semibold text-center whitespace-nowrap">
                        <div>{b.name}</div>
                        <div className="text-[10px] font-mono font-normal text-slate-400">
                          {b.code}
                        </div>
                      </th>
                    ))}
                    {canManageBranches && (
                      <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const bestBranch = [...branches].sort(
                      (a, b) => getStockForBranch(product, b.id) - getStockForBranch(product, a.id)
                    )[0];
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                              <ProductImage src={product.imageUrl} alt={product.name} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate max-w-[220px]">
                                {product.name}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">
                                {product.code} · {product.category}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono tabular-nums font-extrabold text-slate-900">
                          {product.stock}
                        </td>
                        {branches.map((b) => {
                          const qty = getStockForBranch(product, b.id);
                          return (
                            <td
                              key={b.id}
                              className="py-2.5 px-4 text-center font-mono tabular-nums"
                            >
                              <span
                                className={`font-extrabold ${
                                  qty === 0
                                    ? 'text-rose-700'
                                    : qty <= settings.lowStockThreshold
                                      ? 'text-amber-700'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {qty}
                              </span>
                            </td>
                          );
                        })}
                        {canManageBranches && (
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              disabled={!bestBranch || getStockForBranch(product, bestBranch.id) <= 0}
                              onClick={() =>
                                bestBranch &&
                                handleQuickPrefillTransfer(
                                  product,
                                  product.variants?.[0]?.id || 0,
                                  bestBranch.id
                                )
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-rose-700 hover:text-rose-700 disabled:opacity-40 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              تحويل
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Branch Create/Edit Modal */}
      {branchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-rose-700" />
                {editingBranch ? `تعديل فرع: ${editingBranch.name}` : 'إضافة فرع جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رمز الفرع</label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={bCode}
                    onChange={(e) => setBCode(e.target.value.toUpperCase())}
                    placeholder="BR-03"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">اسم الفرع</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={bName}
                    onChange={(e) => setBName(e.target.value)}
                    placeholder="مثال: فرع جدة - طريق الملك"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المدينة</label>
                  <input
                    type="text"
                    value={bCity}
                    onChange={(e) => setBCity(e.target.value)}
                    placeholder="الرياض / جدة"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={bPhone}
                    onChange={(e) => setBPhone(e.target.value)}
                    placeholder="011-000-0000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">العنوان التفصيلي</label>
                  <input
                    type="text"
                    value={bAddress}
                    onChange={(e) => setBAddress(e.target.value)}
                    placeholder="الحي، الشارع، رقم البوابة"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مسؤول الفرع</label>
                  <input
                    type="text"
                    value={bManager}
                    onChange={(e) => setBManager(e.target.value)}
                    placeholder="اسم مشرف الفرع"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bIsMain}
                    disabled={editingBranch?.isMain}
                    onChange={(e) => setBIsMain(e.target.checked)}
                    className="accent-rose-700"
                  />
                  <span className="font-bold text-slate-800">تعيين كفرع رئيسي للمتجر</span>
                </label>

                {!editingBranch && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bCreateDefaultPos}
                      onChange={(e) => setBCreateDefaultPos(e.target.checked)}
                      className="accent-rose-700"
                    />
                    <span className="font-bold text-slate-800">
                      إنشاء نقطة بيع افتراضية (كاشير 1) مرتبطة بهذا الفرع تلقائياً
                    </span>
                  </label>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bActive}
                    disabled={bIsMain}
                    onChange={(e) => setBActive(e.target.checked)}
                    className="accent-rose-700"
                  />
                  <span className="font-bold text-slate-800">الفرع نشط ومتاح للبيع</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingBranch}
                  className="px-5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  {savingBranch ? 'جارٍ الحفظ...' : editingBranch ? 'حفظ التعديلات' : 'إنشاء الفرع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POS Terminal Create/Edit Modal */}
      {terminalModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <MonitorSmartphone className="w-4 h-4 text-rose-700" />
                {editingTerminal ? `تعديل نقطة البيع: ${editingTerminal.name}` : 'إضافة نقطة بيع (POS)'}
              </h3>
              <button
                type="button"
                onClick={() => setTerminalModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTerminal} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">الفرع التابع</label>
                <select
                  required
                  value={tBranchId}
                  onChange={(e) => setTBranchId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رمز الجهاز</label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={tCode}
                    onChange={(e) => setTCode(e.target.value.toUpperCase())}
                    placeholder="POS-04"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">اسم نقطة البيع</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={tName}
                    onChange={(e) => setTName(e.target.value)}
                    placeholder="مثال: كاشير 2 - قسم الأحذية"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tActive}
                  onChange={(e) => setTActive(e.target.checked)}
                  className="accent-rose-700"
                />
                <span className="font-bold text-slate-800">نقطة البيع نشطة وجاهزة لإصدار الفواتير</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTerminalModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingTerminal}
                  className="px-5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  {savingTerminal ? 'جارٍ الحفظ...' : editingTerminal ? 'حفظ التعديلات' : 'إضافة نقطة البيع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
