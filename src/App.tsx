import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from './lib/api';
import {
  AccountingTransaction,
  AdminCustomerSummary,
  Branch,
  Coupon,
  CustomerEmailCampaign,
  CustomerProfileData,
  DEFAULT_STORE_CATEGORIES,
  DEFAULT_STORE_NAVBAR_ITEMS,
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
  SalesAnalytics,
  SeoSettings,
  SizeGroup,
  StaffAccount,
  StoreAd,
  StoreSettings,
  SupportSession,
} from './types';
import { StorefrontView } from './components/StorefrontView';
import { TrackOrderPage } from './components/TrackOrderPage';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminLayout } from './components/AdminLayout';
import { ReceiptModal } from './components/ReceiptModal';

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  storeName: 'مودانا',
  currency: '$',
  lowStockThreshold: 4,
  quickRestockAmount: 10,
  receiptFooter: 'الاستبدال والاسترجاع خلال 7 أيام من تاريخ الشراء مع إحضار الفاتورة.',
  freeDeliveryThreshold: 150,
  loyaltyPointsPerCurrency: 1,
  loyaltyPointValue: 0.1,
  loyaltyMinRedeem: 20,
  storeCategories: DEFAULT_STORE_CATEGORIES,
  navbarItems: DEFAULT_STORE_NAVBAR_ITEMS,
};

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  // Bearer token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentStaff, setCurrentStaff] = useState<StaffAccount | null>(null);
  const [hasAdminAccount, setHasAdminAccount] = useState(true);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [checkingAuthStatus, setCheckingAuthStatus] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [storeProducts, setStoreProducts] = useState<Product[]>([]);
  const [sizeGroups, setSizeGroups] = useState<SizeGroup[]>([]);
  const [productColors, setProductColors] = useState<ProductColorOption[]>([]);
  const [storeAds, setStoreAds] = useState<StoreAd[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [seo, setSeo] = useState<SeoSettings | null>(null);
  const [storeLoading, setStoreLoading] = useState(true);

  // Customer auth token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfileData | null>(null);

  const [adminLoading, setAdminLoading] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceReturns, setInvoiceReturns] = useState<InvoiceReturn[]>([]);
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>([]);
  const [transactions, setTransactions] = useState<AccountingTransaction[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loyaltyCustomers, setLoyaltyCustomers] = useState<LoyaltyCustomer[]>([]);
  const [customerAccounts, setCustomerAccounts] = useState<AdminCustomerSummary[]>([]);
  const [emailCampaigns, setEmailCampaigns] = useState<CustomerEmailCampaign[]>([]);
  const [emailSmartRules, setEmailSmartRules] = useState<EmailSmartRule[]>([]);
  const [drivers, setDrivers] = useState<DeliveryDriver[]>([]);
  const [supportSessions, setSupportSessions] = useState<SupportSession[]>([]);
  const [analytics, setAnalytics] = useState<SalesAnalytics | null>(null);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [posTerminals, setPosTerminals] = useState<PosTerminal[]>([]);

  const [selectedReceipt, setSelectedReceipt] = useState<Invoice | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  const fetchStoreBootstrap = useCallback(async () => {
    setStoreLoading(true);
    try {
      const data = await apiRequest<{
        products: Product[];
        settings: StoreSettings;
        deliveryZones: DeliveryZone[];
        seo: SeoSettings;
        sizeGroups?: SizeGroup[];
        productColors?: ProductColorOption[];
        storeAds?: StoreAd[];
      }>('/api/store/bootstrap');
      setStoreProducts(data.products);
      setSettings(data.settings);
      setDeliveryZones(data.deliveryZones || []);
      setSeo(data.seo || null);
      setSizeGroups(data.sizeGroups || []);
      setProductColors(data.productColors || []);
      setStoreAds(data.storeAds || []);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'تعذر تحميل بيانات المتجر', 'error');
    } finally {
      setStoreLoading(false);
    }
  }, [showToast]);

  const fetchAuthStatus = useCallback(async () => {
    setCheckingAuthStatus(true);
    try {
      const status = await apiRequest<{
        hasAdminAccount: boolean;
        envAdminConfigured: boolean;
      }>('/api/auth/status');
      setHasAdminAccount(status.hasAdminAccount);
      setEnvAdminConfigured(status.envAdminConfigured);
    } catch {
      // ignore transient error
    } finally {
      setCheckingAuthStatus(false);
    }
  }, []);

  const getToken = useCallback(async (): Promise<string> => {
    if (!authToken) {
      throw new Error('يرجى تسجيل الدخول للمتابعة');
    }
    return authToken;
  }, [authToken]);

  const fetchAdminBootstrap = useCallback(
    async (overrideToken?: string) => {
      const activeToken = overrideToken || authToken;
      if (!activeToken) return;
      setAdminLoading(true);
      try {
        const data = await apiRequest<{
          currentUser: StaffAccount;
          products: Product[];
          invoices: Invoice[];
          invoiceReturns?: InvoiceReturn[];
          onlineOrders: OnlineOrder[];
          transactions: AccountingTransaction[];
          coupons: Coupon[];
          loyaltyCustomers: LoyaltyCustomer[];
          customerAccounts: AdminCustomerSummary[];
          emailCampaigns: CustomerEmailCampaign[];
          emailSmartRules?: EmailSmartRule[];
          drivers: DeliveryDriver[];
          deliveryZones: DeliveryZone[];
          supportSessions: SupportSession[];
          seo: SeoSettings;
          settings: StoreSettings;
          analytics: SalesAnalytics | null;
          staffAccounts: StaffAccount[];
          sizeGroups?: SizeGroup[];
          productColors?: ProductColorOption[];
          storeAds?: StoreAd[];
          branches?: Branch[];
          posTerminals?: PosTerminal[];
        }>('/api/admin/bootstrap', { token: activeToken });

        setCurrentStaff(data.currentUser);
        setStoreProducts(data.products);
        setInvoices(data.invoices || []);
        setInvoiceReturns(data.invoiceReturns || []);
        setOnlineOrders(data.onlineOrders || []);
        setTransactions(data.transactions || []);
        setCoupons(data.coupons || []);
        setLoyaltyCustomers(data.loyaltyCustomers || []);
        setCustomerAccounts(data.customerAccounts || []);
        setEmailCampaigns(data.emailCampaigns || []);
        setEmailSmartRules(data.emailSmartRules || []);
        setDrivers(data.drivers || []);
        setDeliveryZones(data.deliveryZones || []);
        setSupportSessions(data.supportSessions || []);
        setSeo(data.seo || null);
        setSettings(data.settings);
        setAnalytics(data.analytics || null);
        setStaffAccounts(data.staffAccounts || []);
        setSizeGroups(data.sizeGroups || []);
        setProductColors(data.productColors || []);
        setStoreAds(data.storeAds || []);
        setBranches(data.branches || []);
        setPosTerminals(data.posTerminals || []);
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'تعذر تحميل بيانات لوحة التحكم', 'error');
      } finally {
        setAdminLoading(false);
      }
    },
    [authToken, showToast]
  );

  useEffect(() => {
    fetchStoreBootstrap();
    fetchAuthStatus();
  }, [fetchStoreBootstrap, fetchAuthStatus]);

  useEffect(() => {
    if (location.pathname.startsWith('/admin') && authToken) {
      fetchAdminBootstrap();
    }
  }, [location.pathname, authToken, fetchAdminBootstrap]);

  const handleLogin = async (username: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; user: StaffAccount }>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      setAuthToken(res.token);
      setCurrentStaff(res.user);
      navigate('/admin');
      showToast(`مرحباً ${res.user.fullName} — تم تسجيل الدخول بنجاح`, 'success');
      fetchAdminBootstrap(res.token);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'اسم المستخدم أو كلمة المرور غير صحيحة.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSetupAdmin = async (payload: {
    username: string;
    password: string;
    fullName: string;
  }) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; user: StaffAccount }>('/api/auth/setup-admin', {
        method: 'POST',
        body: payload,
      });
      setHasAdminAccount(true);
      setAuthToken(res.token);
      setCurrentStaff(res.user);
      navigate('/admin');
      showToast('تم إنشاء حساب المدير العام وتسجيل الدخول بنجاح', 'success');
      fetchAdminBootstrap(res.token);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'تعذر إنشاء حساب المدير العام.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentStaff(null);
    navigate('/');
    showToast('تم تسجيل الخروج بنجاح', 'success');
  };

  const refreshCustomerProfile = useCallback(async () => {
    if (!customerToken) return;
    try {
      const res = await apiRequest<{ profile: CustomerProfileData }>('/api/customer/me', {
        token: customerToken,
      });
      setCustomerProfile(res.profile);
    } catch {
      // ignore transient error
    }
  }, [customerToken]);

  const handleCustomerAuthSuccess = (token: string, profile: CustomerProfileData) => {
    setCustomerToken(token);
    setCustomerProfile(profile);
  };

  const handleCustomerLogout = () => {
    setCustomerToken(null);
    setCustomerProfile(null);
    showToast('تم تسجيل الخروج من حساب العميل', 'success');
  };

  const storefrontElement = (
    <StorefrontView
      products={storeProducts}
      sizeGroups={sizeGroups}
      productColors={productColors}
      storeAds={storeAds}
      deliveryZones={deliveryZones}
      settings={settings}
      seo={seo}
      loading={storeLoading}
      customerToken={customerToken}
      customerProfile={customerProfile}
      onCustomerAuthSuccess={handleCustomerAuthSuccess}
      onCustomerProfileUpdate={setCustomerProfile}
      onCustomerRefresh={refreshCustomerProfile}
      onCustomerLogout={handleCustomerLogout}
      onOrderCreated={() => {
        fetchStoreBootstrap();
        refreshCustomerProfile();
      }}
      onNotify={showToast}
    />
  );

  return (
    <>
      <Routes>
        <Route path="/" element={storefrontElement} />
        <Route path="/section/:slug" element={storefrontElement} />
        <Route path="/product/:code" element={storefrontElement} />
        <Route
          path="/track-order"
          element={
            <TrackOrderPage
              settings={settings}
              products={storeProducts}
              deliveryZones={deliveryZones}
              customerToken={customerToken}
              customerProfile={customerProfile}
              onCustomerAuthSuccess={handleCustomerAuthSuccess}
              onCustomerProfileUpdate={setCustomerProfile}
              onCustomerLogout={handleCustomerLogout}
              onNotify={showToast}
            />
          }
        />

        <Route
          path="/admin/login"
          element={
            authToken && currentStaff ? (
              <Navigate to="/admin" replace />
            ) : (
              <AdminLoginView
                storeName={settings.storeName}
                hasAdminAccount={hasAdminAccount}
                envAdminConfigured={envAdminConfigured}
                checkingStatus={checkingAuthStatus}
                loading={authLoading}
                error={authError}
                onLogin={handleLogin}
                onSetupAdmin={handleSetupAdmin}
                onBackToStore={() => navigate('/')}
              />
            )
          }
        />

        <Route
          path="/admin"
          element={
            authToken && currentStaff ? (
              <AdminLayout
                currentUser={currentStaff}
                products={storeProducts}
                sizeGroups={sizeGroups}
                productColors={productColors}
                storeAds={storeAds}
                invoices={invoices}
                invoiceReturns={invoiceReturns}
                onlineOrders={onlineOrders}
                transactions={transactions}
                coupons={coupons}
                loyaltyCustomers={loyaltyCustomers}
                customerAccounts={customerAccounts}
                emailCampaigns={emailCampaigns}
                emailSmartRules={emailSmartRules}
                drivers={drivers}
                deliveryZones={deliveryZones}
                supportSessions={supportSessions}
                seo={seo}
                settings={settings}
                analytics={analytics}
                staffAccounts={staffAccounts}
                branches={branches}
                posTerminals={posTerminals}
                loading={adminLoading}
                getToken={getToken}
                onRefresh={() => fetchAdminBootstrap()}
                onSelectReceipt={setSelectedReceipt}
                onProfileUpdated={(updatedUser) => {
                  setCurrentStaff(updatedUser);
                  setStaffAccounts((prev) =>
                    prev.map((acc) => (acc.id === updatedUser.id ? updatedUser : acc))
                  );
                }}
                onOpenStorefront={() => {
                  navigate('/');
                  fetchStoreBootstrap();
                }}
                onLogout={handleLogout}
                onNotify={showToast}
              />
            ) : (
              <Navigate to="/admin/login" replace />
            )
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ReceiptModal
        invoice={
          selectedReceipt
            ? invoices.find((inv) => inv.id === selectedReceipt.id) || selectedReceipt
            : null
        }
        settings={settings}
        onClose={() => setSelectedReceipt(null)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-2.5 text-xs font-bold max-w-sm"
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
