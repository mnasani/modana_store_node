import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Building2,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  KeyRound,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Scale,
  Settings,
  Store,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_PERMISSIONS,
  AccountingTransaction,
  AdminCustomerSummary,
  BRAND_LOGO,
  Branch,
  Coupon,
  CustomerEmailCampaign,
  DEFAULT_STAFF_AVATAR,
  DeliveryDriver,
  DeliveryZone,
  EmailSmartRule,
  Invoice,
  InvoiceReturn,
  LoyaltyCustomer,
  OnlineOrder,
  PosTerminal,
  Product,
  ProductColorOption,
  STAFF_AVATAR_PRESETS,
  SalesAnalytics,
  SeoSettings,
  SizeGroup,
  StaffAccount,
  StoreAd,
  StoreSettings,
  SupportSession,
} from '../types';
import { apiRequest, uploadStaffAvatarFile } from '../lib/api';
import { ProductImage } from './ProductImage';
import { PosView } from './admin/PosView';
import { AnalyticsDashboard } from './admin/AnalyticsDashboard';
import { InventoryView } from './admin/InventoryView';
import { BranchesPosView } from './admin/BranchesPosView';
import { DeliveryOrdersView } from './admin/DeliveryOrdersView';
import { AccountingView } from './admin/AccountingView';
import { InvoicesView } from './admin/InvoicesView';
import { SettingsView } from './admin/SettingsView';
import { LoyaltyCouponsView } from './admin/LoyaltyCouponsView';
import { CustomersView } from './admin/CustomersView';
import { SupportChatView } from './admin/SupportChatView';
import { SeoSettingsView } from './admin/SeoSettingsView';
import { StoreAdsView } from './admin/StoreAdsView';

export type AdminTab =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'branches'
  | 'ads'
  | 'delivery'
  | 'customers'
  | 'loyalty'
  | 'support'
  | 'accounting'
  | 'invoices'
  | 'seo'
  | 'settings';

interface AdminLayoutProps {
  currentUser: StaffAccount | null;
  products: Product[];
  sizeGroups: SizeGroup[];
  productColors: ProductColorOption[];
  storeAds: StoreAd[];
  invoices: Invoice[];
  invoiceReturns: InvoiceReturn[];
  onlineOrders: OnlineOrder[];
  transactions: AccountingTransaction[];
  coupons: Coupon[];
  loyaltyCustomers: LoyaltyCustomer[];
  customerAccounts: AdminCustomerSummary[];
  emailCampaigns: CustomerEmailCampaign[];
  emailSmartRules: EmailSmartRule[];
  drivers: DeliveryDriver[];
  deliveryZones: DeliveryZone[];
  supportSessions: SupportSession[];
  seo: SeoSettings | null;
  settings: StoreSettings;
  analytics: SalesAnalytics | null;
  staffAccounts: StaffAccount[];
  branches: Branch[];
  posTerminals: PosTerminal[];
  loading: boolean;
  getToken: () => Promise<string>;
  onRefresh: () => void;
  onProfileUpdated: (user: StaffAccount) => void;
  onSelectReceipt: (inv: Invoice) => void;
  onOpenStorefront: () => void;
  onLogout: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const TAB_META: Record<AdminTab, { label: string; subtitle: string }> = {
  dashboard: {
    label: 'لوحة التحكم والتقارير التحليلية',
    subtitle: 'تحليلات المبيعات وأكثر المنتجات بحثاً ومشاهدةً في المتجر',
  },
  pos: {
    label: 'نقطة المبيعات (POS)',
    subtitle: 'بيع سريع، خصم السلة، تطبيق الكوبونات، وطرق الدفع المتعددة وإصدار الفواتير',
  },
  inventory: {
    label: 'إدارة المخزون والمنتجات',
    subtitle: 'رفع صور المنتجات، توليد الباركود، ومتابعة الكميات',
  },
  branches: {
    label: 'الفروع ونقاط البيع والمخزون الموزع',
    subtitle: 'إدارة الفروع، ربط أجهزة الكاشير (POS)، وتحويل المخزون بين الفروع لحظياً',
  },
  ads: {
    label: 'واجهة الهيد والمناطق الإعلانية',
    subtitle: 'تحرير نصوص وأزرار منطقة الترحيب الرئيسية (Hero) وإدارة سلايدر والمواضع الإعلانية',
  },
  delivery: {
    label: 'طلبات الموقع، السائقين وتكلفة التوصيل',
    subtitle: 'إدارة الطلبات، إضافة السائقين (سيارة / دراجة)، وتحديد أسعار ومناطق التوصيل',
  },
  customers: {
    label: 'إدارة العملاء، حملات الإيميل والقواعد الذكية',
    subtitle: 'تقسيم العملاء حسب الشريحة والموقع، إرسال الكولكشن والعروض المخصصة، وأتمتة القواعد الذكية بالكوبونات',
  },
  loyalty: {
    label: 'برنامج نقاط الولاء وكوبونات الخصم',
    subtitle: 'إدارة قواعد احتساب واستبدال نقاط الولاء، سجل الأعضاء، وإنشاء كوبونات الخصم',
  },
  support: {
    label: 'دردشة الدعم والردود الآلية',
    subtitle: 'سجل محادثات العملاء والتحويل الفوري بين الرد الآلي والدردشة المباشرة',
  },
  accounting: {
    label: 'الإدارة المحاسبية والخزينة',
    subtitle: 'سجل المقبوضات والمصروفات وصافي الرصيد',
  },
  invoices: {
    label: 'سجل الفواتير والمرتجعات',
    subtitle: 'استعراض وطباعة الفواتير، معالجة الإرجاع الجزئي والتحويل المحاسبي التلقائي',
  },
  seo: {
    label: 'تحسين محركات البحث (SEO والأرشفة)',
    subtitle: 'تعديل عناوين ووصف الأقسام، خريطة الموقع Sitemap، وبيانات جوجل',
  },
  settings: {
    label: 'الإعدادات وصلاحيات الموظفين',
    subtitle: 'إدارة الحسابات الفرعية والصلاحيات والإعدادات العامة للمتجر',
  },
};

export function AdminLayout({
  currentUser,
  products,
  sizeGroups,
  productColors,
  storeAds,
  invoices,
  invoiceReturns,
  onlineOrders,
  transactions,
  coupons,
  loyaltyCustomers,
  customerAccounts,
  emailCampaigns,
  emailSmartRules,
  drivers,
  deliveryZones,
  supportSessions,
  seo,
  settings,
  analytics,
  staffAccounts,
  branches,
  posTerminals,
  loading,
  getToken,
  onRefresh,
  onProfileUpdated,
  onSelectReceipt,
  onOpenStorefront,
  onLogout,
  onNotify,
}: AdminLayoutProps) {
  const permissions = currentUser?.permissions || ALL_PERMISSIONS;

  const pendingOrdersCount = onlineOrders.filter((o) => o.status === 'قيد الانتظار').length;
  const lowStockProducts = products.filter((p) => p.stock <= settings.lowStockThreshold);
  const unreadSupportCount = supportSessions.reduce(
    (sum, s) => sum + (s.unreadAdminCount || 0),
    0
  );

  const navItems = useMemo(() => {
    const all: Array<{
      id: AdminTab;
      label: string;
      icon: typeof BarChart3;
      count?: number;
      allowed: boolean;
    }> = [
      {
        id: 'dashboard',
        label: 'التحليلات والأكثر بحثاً',
        icon: BarChart3,
        allowed: permissions.viewAnalytics,
      },
      {
        id: 'pos',
        label: 'نقطة المبيعات (POS)',
        icon: Calculator,
        allowed: permissions.usePos,
      },
      {
        id: 'inventory',
        label: 'المخزون والصور',
        icon: Package,
        count: lowStockProducts.length,
        allowed: permissions.manageInventory,
      },
      {
        id: 'branches',
        label: 'الفروع ونقاط البيع',
        icon: Building2,
        count: branches.filter((b) => b.active).length,
        allowed: permissions.manageBranches || permissions.manageSettings || permissions.manageInventory,
      },
      {
        id: 'ads',
        label: 'واجهة الهيد والإعلانات',
        icon: LayoutTemplate,
        count: storeAds.filter((a) => a.active).length,
        allowed: permissions.manageInventory || permissions.manageSeo || permissions.manageSettings,
      },
      {
        id: 'delivery',
        label: 'طلبات التوصيل والسائقين',
        icon: Truck,
        count: pendingOrdersCount,
        allowed: permissions.manageDelivery,
      },
      {
        id: 'customers',
        label: 'العملاء وحملات الإيميل',
        icon: Users,
        count: customerAccounts.length,
        allowed: permissions.manageLoyalty,
      },
      {
        id: 'loyalty',
        label: 'نقاط الولاء والكوبونات',
        icon: Award,
        allowed: permissions.manageLoyalty,
      },
      {
        id: 'support',
        label: 'دردشة الدعم',
        icon: MessageSquare,
        count: unreadSupportCount,
        allowed: permissions.manageSupport,
      },
      {
        id: 'accounting',
        label: 'المحاسبة والخزينة',
        icon: Scale,
        allowed: permissions.viewFinancials,
      },
      {
        id: 'invoices',
        label: 'سجل الفواتير',
        icon: FileText,
        allowed: permissions.viewInvoices,
      },
      {
        id: 'seo',
        label: 'تحسين محركات البحث SEO',
        icon: Globe,
        allowed: permissions.manageSeo,
      },
      {
        id: 'settings',
        label: 'الصلاحيات والإعدادات',
        icon: Settings,
        allowed: permissions.manageSettings || permissions.manageStaff,
      },
    ];
    return all.filter((item) => item.allowed);
  }, [
    permissions,
    lowStockProducts.length,
    branches,
    pendingOrdersCount,
    unreadSupportCount,
    storeAds,
    customerAccounts.length,
  ]);

  const [activeTab, setActiveTab] = useState<AdminTab>(() => navItems[0]?.id || 'dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState(currentUser?.fullName || '');
  const [editAvatarUrl, setEditAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [alertBarDismissed, setAlertBarDismissed] = useState(false);
  const [alertBarExpanded, setAlertBarExpanded] = useState(false);
  const [inventoryLowStockOnly, setInventoryLowStockOnly] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((item) => item.id === activeTab)) {
      setActiveTab(navItems[0].id);
    }
  }, [navItems, activeTab]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [profileMenuOpen]);

  const openProfileModal = () => {
    setProfileMenuOpen(false);
    setEditFullName(currentUser?.fullName || '');
    setEditAvatarUrl(currentUser?.avatarUrl || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setProfileModalOpen(true);
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP)', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('حجم الصورة يجب ألا يتجاوز 5 ميغابايت', 'error');
      return;
    }
    setUploadingAvatar(true);
    try {
      const token = await getToken();
      const res = await uploadStaffAvatarFile(file, token);
      setEditAvatarUrl(res.imageUrl);
      onNotify('تم رفع الصورة الشخصية بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر رفع الصورة', 'error');
    } finally {
      setUploadingAvatar(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFullName.trim() || editFullName.trim().length < 2) {
      onNotify('يرجى إدخال الاسم الكامل للموظف', 'error');
      return;
    }
    if (newPassword.trim()) {
      if (newPassword.length < 6) {
        onNotify('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل', 'error');
        return;
      }
      if (newPassword !== confirmPassword) {
        onNotify('كلمتا المرور غير متطابقتين', 'error');
        return;
      }
    }
    setSavingProfile(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{ user: StaffAccount }>('/api/auth/me', {
        method: 'PATCH',
        token,
        body: {
          fullName: editFullName.trim(),
          avatarUrl: editAvatarUrl.trim(),
          currentPassword: currentPassword || undefined,
          newPassword: newPassword.trim() || undefined,
        },
      });
      onProfileUpdated(res.user);
      setProfileModalOpen(false);
      onNotify('تم تحديث بيانات الموظف والصورة بنجاح', 'success');
      onRefresh();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ بيانات الموظف', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const alertsCount =
    (permissions.manageDelivery ? pendingOrdersCount : 0) +
    (permissions.manageInventory ? lowStockProducts.length : 0) +
    (permissions.manageSupport ? unreadSupportCount : 0);

  const handleTabSelect = (tab: AdminTab) => {
    setActiveTab(tab);
    if (tab !== 'inventory') {
      setInventoryLowStockOnly(false);
    }
    setMobileNavOpen(false);
  };

  const openLowStockInventory = () => {
    if (!permissions.manageInventory) return;
    setInventoryLowStockOnly(true);
    setActiveTab('inventory');
    setMobileNavOpen(false);
  };

  const resolvedUserAvatar = currentUser?.avatarUrl || DEFAULT_STAFF_AVATAR;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row">
      {/* Fixed Sticky Sidebar */}
      <aside className="bg-[#141418] text-white w-full lg:w-64 shrink-0 flex flex-col border-l border-slate-800 sticky top-0 z-30 lg:h-screen lg:self-start">
        <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_LOGO}
              alt={`شعار ${settings.storeName}`}
              className="w-9 h-9 rounded-xl object-contain shrink-0"
            />
            <span className="text-lg font-extrabold tracking-tight whitespace-nowrap truncate">
              {settings.storeName}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
            aria-label="القائمة"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <nav
          className={`${
            mobileNavOpen ? 'flex' : 'hidden'
          } lg:flex flex-col flex-1 overflow-y-auto p-3 space-y-1`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabSelect(item.id)}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-rose-700 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-extrabold text-amber-300">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } lg:block p-3 border-t border-slate-800 shrink-0`}
        >
          <button
            type="button"
            onClick={onOpenStorefront}
            className="w-full py-2.5 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Store className="w-4 h-4" />
            معاينة المتجر الإلكتروني
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-16 bg-white border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 truncate">
              {TAB_META[activeTab]?.label}
            </h1>
            <p className="text-xs text-slate-500 truncate hidden sm:block">
              {TAB_META[activeTab]?.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {analytics && permissions.viewFinancials && (
              <div className="hidden md:block text-xs text-slate-600 tabular-nums">
                رصيد الخزينة:{' '}
                <strong className="font-mono text-emerald-700">
                  {analytics.summary.netBalance.toFixed(2)} {settings.currency}
                </strong>
              </div>
            )}

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="التنبيهات"
                className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alertsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-4 h-4 px-1 rounded-full bg-rose-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {alertsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute left-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      تنبيهات المخزون والطلبات والدعم
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {alertsCount === 0 ? (
                      <p className="p-5 text-center text-xs text-slate-400">
                        لا توجد تنبيهات نشطة حالياً
                      </p>
                    ) : (
                      <>
                        {permissions.manageSupport &&
                          supportSessions
                            .filter((s) => s.unreadAdminCount > 0)
                            .map((s) => (
                              <button
                                key={`sup-${s.id}`}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  setActiveTab('support');
                                }}
                                className="w-full text-right p-3 hover:bg-slate-50 transition cursor-pointer"
                              >
                                <p className="text-xs font-bold text-emerald-700">
                                  رسالة دعم من: {s.customerName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {s.unreadAdminCount} رسالة غير مقروءة
                                </p>
                              </button>
                            ))}
                        {permissions.manageDelivery &&
                          onlineOrders
                            .filter((o) => o.status === 'قيد الانتظار')
                            .map((o) => (
                              <button
                                key={`ord-${o.id}`}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  setActiveTab('delivery');
                                }}
                                className="w-full text-right p-3 hover:bg-slate-50 transition cursor-pointer"
                              >
                                <p className="text-xs font-bold text-slate-900">
                                  طلب موقع جديد ({o.orderNumber})
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {o.customerName} · {o.total.toFixed(2)} {settings.currency}
                                </p>
                              </button>
                            ))}
                        {permissions.manageInventory &&
                          lowStockProducts.map((p) => (
                            <button
                              key={`low-${p.id}`}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                openLowStockInventory();
                              }}
                              className="w-full text-right p-3 hover:bg-slate-50 transition cursor-pointer"
                            >
                              <p className="text-xs font-bold text-rose-700">
                                انخفاض مخزون: {p.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                المتبقي {p.stock} قطعة (الكود {p.code})
                              </p>
                            </button>
                          ))}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {currentUser && (
              <div ref={profileMenuRef} className="relative border-r border-slate-200 pr-3">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setProfileMenuOpen((v) => !v);
                  }}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2.5 py-1 px-1.5 rounded-xl hover:bg-slate-50 transition cursor-pointer"
                >
                  <img
                    src={resolvedUserAvatar}
                    alt={currentUser.fullName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-xs font-extrabold text-slate-900 leading-tight">
                      {currentUser.fullName}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      @{currentUser.username} · {currentUser.role}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      profileMenuOpen ? 'rotate-180 text-slate-700' : ''
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 mt-2 w-64 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-3">
                      <img
                        src={resolvedUserAvatar}
                        alt={currentUser.fullName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 bg-white shrink-0"
                      />
                      <div className="min-w-0 text-right">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {currentUser.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          @{currentUser.username} · {currentUser.role}
                        </p>
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5 text-xs">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={openProfileModal}
                        className="w-full text-right px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-bold flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <UserCog className="w-4 h-4 text-slate-500 shrink-0" />
                        <span>تعديل بيانات الموظف</span>
                      </button>

                      {(permissions.manageSettings || permissions.manageStaff) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            handleTabSelect('settings');
                          }}
                          className="w-full text-right px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-bold flex items-center gap-2.5 transition cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                          <span>الإعدادات</span>
                        </button>
                      )}
                    </div>

                    <div className="p-1.5 border-t border-slate-100 text-xs">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full text-right px-3 py-2.5 rounded-lg text-rose-700 hover:bg-rose-50 font-bold flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>تسجيل الخروج</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Low Stock Alert Bar */}
        {lowStockProducts.length > 0 &&
          !alertBarDismissed &&
          (permissions.manageInventory || permissions.viewAnalytics) && (
            <div
              role="region"
              aria-label="تنبيه انخفاض المخزون"
              className="bg-amber-50 border-b border-amber-200 px-5 lg:px-8 py-3 shrink-0"
            >
              <div className="max-w-[1600px] mx-auto space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <p className="text-xs font-extrabold text-amber-950">
                      تنبيه انخفاض المخزون:{' '}
                      <span className="font-mono tabular-nums text-rose-700">
                        {lowStockProducts.length}
                      </span>{' '}
                      منتج وصل للحد الأدنى المحدد ({settings.lowStockThreshold} قطع فأقل)
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {lowStockProducts.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setAlertBarExpanded((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/60 text-amber-900 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        {alertBarExpanded ? (
                          <>
                            إخفاء القائمة
                            <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            عرض الكل ({lowStockProducts.length})
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    )}

                    {permissions.manageInventory && (
                      <button
                        type="button"
                        onClick={openLowStockInventory}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>الذهاب إلى المخزون</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setAlertBarDismissed(true)}
                      aria-label="إخفاء شريط التنبيه"
                      className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-200/60 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {(alertBarExpanded ? lowStockProducts : lowStockProducts.slice(0, 4)).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={openLowStockInventory}
                      className="flex items-center justify-between gap-2.5 bg-white hover:border-amber-400 border border-amber-200/90 rounded-lg px-2.5 py-2 text-right transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-md overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <ProductImage src={p.imageUrl} alt={p.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono truncate">
                            {p.code} · {p.size}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-xs font-extrabold shrink-0 ${
                          p.stock === 0 ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        {p.stock === 0 ? 'نفد (0)' : `متبقي ${p.stock}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

        <main className="flex-1 p-5 lg:p-8 max-w-[1600px] w-full mx-auto">
          {loading && products.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
              جارٍ تحميل بيانات النظام...
            </div>
          ) : navItems.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-600">
              لم يتم تعيين صلاحيات عرض لهذا الحساب بعد. يرجى مراجعة المدير العام.
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && permissions.viewAnalytics && (
                <AnalyticsDashboard
                  analytics={analytics}
                  products={products}
                  branches={branches}
                  posTerminals={posTerminals}
                  currentUser={currentUser}
                  settings={settings}
                  canViewFinancials={permissions.viewFinancials}
                  getToken={getToken}
                  onSelectInvoice={onSelectReceipt}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'pos' && permissions.usePos && (
                <PosView
                  products={products}
                  loyaltyCustomers={loyaltyCustomers}
                  branches={branches}
                  posTerminals={posTerminals}
                  currentUser={currentUser}
                  settings={settings}
                  getToken={getToken}
                  onCheckoutSuccess={(inv) => {
                    onRefresh();
                    onSelectReceipt(inv);
                  }}
                  onSelectInvoice={onSelectReceipt}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'inventory' && permissions.manageInventory && (
                <InventoryView
                  products={products}
                  sizeGroups={sizeGroups}
                  productColors={productColors}
                  branches={branches}
                  settings={settings}
                  getToken={getToken}
                  lowStockOnly={inventoryLowStockOnly}
                  onLowStockOnlyChange={setInventoryLowStockOnly}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'branches' &&
                (permissions.manageBranches || permissions.manageSettings || permissions.manageInventory) && (
                  <BranchesPosView
                    branches={branches}
                    posTerminals={posTerminals}
                    products={products}
                    settings={settings}
                    canManageBranches={permissions.manageBranches || permissions.manageSettings}
                    getToken={getToken}
                    onDataChanged={onRefresh}
                    onNotify={onNotify}
                  />
                )}
              {activeTab === 'ads' &&
                (permissions.manageInventory || permissions.manageSeo || permissions.manageSettings) && (
                <StoreAdsView
                  storeAds={storeAds}
                  products={products}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'delivery' && permissions.manageDelivery && (
                <DeliveryOrdersView
                  orders={onlineOrders}
                  drivers={drivers}
                  deliveryZones={deliveryZones}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'customers' && permissions.manageLoyalty && (
                <CustomersView
                  customerAccounts={customerAccounts}
                  emailCampaigns={emailCampaigns}
                  emailSmartRules={emailSmartRules}
                  products={products}
                  coupons={coupons}
                  deliveryZones={deliveryZones}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'loyalty' && permissions.manageLoyalty && (
                <LoyaltyCouponsView
                  coupons={coupons}
                  loyaltyCustomers={loyaltyCustomers}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'support' && permissions.manageSupport && (
                <SupportChatView
                  sessions={supportSessions}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'accounting' && permissions.viewFinancials && (
                <AccountingView
                  transactions={transactions}
                  branches={branches}
                  posTerminals={posTerminals}
                  currentUser={currentUser}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'invoices' && permissions.viewInvoices && (
                <InvoicesView
                  invoices={invoices}
                  invoiceReturns={invoiceReturns}
                  branches={branches}
                  posTerminals={posTerminals}
                  currentUser={currentUser}
                  settings={settings}
                  canDeleteInvoices={permissions.deleteInvoices}
                  canProcessReturns={
                    permissions.viewInvoices || permissions.usePos || permissions.viewFinancials
                  }
                  getToken={getToken}
                  onSelectInvoice={onSelectReceipt}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'seo' && permissions.manageSeo && (
                <SeoSettingsView
                  seo={seo}
                  settings={settings}
                  getToken={getToken}
                  onDataChanged={onRefresh}
                  onNotify={onNotify}
                />
              )}
              {activeTab === 'settings' &&
                (permissions.manageSettings || permissions.manageStaff) && (
                  <SettingsView
                    settings={settings}
                    staffAccounts={staffAccounts}
                    branches={branches}
                    posTerminals={posTerminals}
                    currentUser={currentUser}
                    canManageSettings={permissions.manageSettings}
                    canManageStaff={permissions.manageStaff}
                    getToken={getToken}
                    onDataChanged={onRefresh}
                    onNotify={onNotify}
                  />
                )}
            </>
          )}
        </main>
      </div>

      {/* Staff Self-Profile Edit Modal */}
      {profileModalOpen && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-rose-700" />
                <h3 className="text-sm font-extrabold text-slate-900">تعديل بيانات الموظف</h3>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="إغلاق"
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Avatar Upload & Presets */}
              <div className="flex flex-col items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="relative">
                  <img
                    src={editAvatarUrl || DEFAULT_STAFF_AVATAR}
                    alt={editFullName || currentUser.fullName}
                    className="w-20 h-20 rounded-full object-cover border-2 border-white shadow-md bg-white"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarFileInputRef.current?.click()}
                    aria-label="رفع صورة جديدة"
                    className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-slate-900 hover:bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                  >
                    {uploadingAvatar ? 'جارٍ الرفع...' : 'رفع صورة من الجهاز'}
                  </button>
                  {STAFF_AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setEditAvatarUrl(preset.url)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        (editAvatarUrl || DEFAULT_STAFF_AVATAR) === preset.url
                          ? 'border-rose-700 bg-rose-50 text-rose-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                <div>
                  <span className="text-slate-500 block">اسم المستخدم</span>
                  <strong className="font-mono text-slate-900">@{currentUser.username}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">الدور الوظيفي</span>
                  <strong className="text-slate-900">{currentUser.role}</strong>
                </div>
                {!currentUser.isOwner &&
                  ((currentUser.allowedBranchNames && currentUser.allowedBranchNames.length > 0) ||
                    (currentUser.allowedTerminalNames &&
                      currentUser.allowedTerminalNames.length > 0)) && (
                    <div className="col-span-2 pt-2 border-t border-slate-200 space-y-1">
                      {currentUser.allowedBranchNames &&
                        currentUser.allowedBranchNames.length > 0 && (
                          <div>
                            <span className="text-slate-500">الفروع المصرح بها: </span>
                            <strong className="text-slate-900">
                              {currentUser.allowedBranchNames.join('، ')}
                            </strong>
                          </div>
                        )}
                      {currentUser.allowedTerminalNames &&
                        currentUser.allowedTerminalNames.length > 0 && (
                          <div>
                            <span className="text-slate-500">نقاط البيع المصرح بها: </span>
                            <strong className="text-rose-700">
                              {currentUser.allowedTerminalNames.join('، ')}
                            </strong>
                          </div>
                        )}
                    </div>
                  )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              {currentUser.id > 0 ? (
                <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-rose-700" />
                    تغيير كلمة المرور (اختياري)
                  </p>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      كلمة المرور الحالية
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="اتركه فارغاً للإبقاء على كلمة المرور"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        كلمة المرور الجديدة
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="6 أحرف فأكثر"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        تأكيد كلمة المرور
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="أعد إدخال الجديدة"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-left"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  حساب مدير النظام الرئيسي يستخدم كلمة المرور المُعرفة في إعدادات البيئة؛ يمكنك تعديل الاسم والصورة الشخصية هنا بحرية.
                </p>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingProfile || uploadingAvatar}
                  className="px-5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{savingProfile ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
