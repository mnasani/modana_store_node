import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  Mail,
  MapPin,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  AdminCustomerSummary,
  CampaignRecommendedProductItem,
  Coupon,
  CustomerEmailCampaign,
  CustomerSegmentFilter,
  DeliveryZone,
  EmailSmartRule,
  Product,
  ProductSelectionMode,
  SmartRuleTriggerType,
  StoreSettings,
  getEffectivePrice,
} from '../../types';
import { apiRequest } from '../../lib/api';
import { formatVisitDuration } from '../CustomerAccountModal';
import { ProductImage } from '../ProductImage';

interface CustomersViewProps {
  customerAccounts: AdminCustomerSummary[];
  emailCampaigns: CustomerEmailCampaign[];
  emailSmartRules: EmailSmartRule[];
  products: Product[];
  coupons: Coupon[];
  deliveryZones: DeliveryZone[];
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type CustomersSubTab = 'directory' | 'builder' | 'rules' | 'history';

const SEGMENT_LABELS: Record<CustomerSegmentFilter, string> = {
  all_subscribed: 'جميع المشتركين بالإيميل',
  vip_gold_silver: 'شريحة VIP (ذهبي / فضي)',
  with_wishlist: 'أصحاب قائمة المفضلة',
  high_engagement: 'تصفح وتفاعل مرتفع',
  recent_buyers: 'المشترون خلال الفترة الأخيرة',
  no_orders_yet: 'عملاء مسجلون بدون طلبات',
};

const TRIGGER_LABELS: Record<SmartRuleTriggerType, string> = {
  purchased_category: 'اشترى منتجاً من قسم محدد خلال فترة',
  abandoned_wishlist: 'لديه منتجات بالمفضلة ولم يشترِ مؤخراً',
  high_engagement_browse: 'تصفح قسماً باهتمام دون إتمام شراء',
  dormant_vip: 'عميل سابق غائب عن الزيارة والشراء',
  loyalty_tier_reward: 'مكافأة مخصصة لمستوى ولاء محدد',
};

const PRODUCT_MODE_LABELS: Record<ProductSelectionMode, string> = {
  smart_personalized: 'اقتراحات ذكية مخصصة لكل عميل',
  category_collection: 'كولكشن / قسم محدد من المتجر',
  discounted_only: 'منتجات بخصومات وعروض محددة',
  manual_pick: 'اختيار منتجات محددة يدوياً',
};

const PRODUCT_CATEGORIES = ['الكل', 'نسائي', 'رجالي', 'أطفال', 'أحذية', 'إكسسوارات'];
const LOYALTY_TIERS = ['الكل', 'برونزي', 'فضي', 'ذهبي'];

interface CampaignPreviewState {
  matchedCount: number;
  sampleCustomers: Array<{
    id: number;
    fullName: string;
    email: string;
    loyaltyTier: string;
    loyaltyPoints: number;
    shippingZoneId: number | null;
  }>;
  sampleProducts: CampaignRecommendedProductItem[];
  couponCode: string | null;
  couponSummary: string;
  targetingSummary: string;
}

function formatDateAr(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function CustomersView({
  customerAccounts,
  emailCampaigns,
  emailSmartRules,
  products,
  coupons,
  deliveryZones,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: CustomersViewProps) {
  const [subTab, setSubTab] = useState<CustomersSubTab>('directory');

  // Directory filters
  const [dirSearch, setDirSearch] = useState('');
  const [dirSegment, setDirSegment] = useState<'all' | 'subscribed' | 'vip' | 'wishlist' | 'no_orders'>('all');
  const [dirZoneId, setDirZoneId] = useState<number>(0);
  const [dirTier, setDirTier] = useState<string>('الكل');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);

  // Single customer preview modal
  const [previewCustomer, setPreviewCustomer] = useState<AdminCustomerSummary | null>(null);
  const [singleModalCouponId, setSingleModalCouponId] = useState<number>(0);
  const [singleModalSubject, setSingleModalSubject] = useState('');
  const [singleModalNote, setSingleModalNote] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Campaign Builder state
  const [campaignName, setCampaignName] = useState('حملة مختارات مودانا');
  const [audienceMode, setAudienceMode] = useState<'segment' | 'manual'>('segment');
  const [segment, setSegment] = useState<CustomerSegmentFilter>('all_subscribed');
  const [zoneId, setZoneId] = useState<number>(0);
  const [tier, setTier] = useState<string>('الكل');
  const [purchasedCategory, setPurchasedCategory] = useState<string>('الكل');
  const [lookbackDays, setLookbackDays] = useState<number>(30);
  const [includeUnsubscribed, setIncludeUnsubscribed] = useState<boolean>(false);

  const [productMode, setProductMode] = useState<ProductSelectionMode>('smart_personalized');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('الكل');
  const [minDiscountPercent, setMinDiscountPercent] = useState<number>(10);
  const [manualProductIds, setManualProductIds] = useState<number[]>([]);
  const [productSearch, setProductSearch] = useState('');

  const [selectedCouponId, setSelectedCouponId] = useState<number>(0);
  const [subject, setSubject] = useState('');
  const [bodyNote, setBodyNote] = useState('');
  const [sendingCampaign, setSendingCampaign] = useState(false);

  const [livePreview, setLivePreview] = useState<CampaignPreviewState | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Smart Rules state
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleTrigger, setRuleTrigger] = useState<SmartRuleTriggerType>('purchased_category');
  const [ruleTargetCategory, setRuleTargetCategory] = useState<string>('نسائي');
  const [ruleLookbackDays, setRuleLookbackDays] = useState<number>(30);
  const [ruleTargetZoneId, setRuleTargetZoneId] = useState<number>(0);
  const [ruleTargetTier, setRuleTargetTier] = useState<string>('الكل');
  const [ruleProductMode, setRuleProductMode] = useState<ProductSelectionMode>('category_collection');
  const [ruleProductCategory, setRuleProductCategory] = useState<string>('نسائي');
  const [ruleMinDiscount, setRuleMinDiscount] = useState<number>(10);
  const [ruleManualProductIds, setRuleManualProductIds] = useState<number[]>([]);
  const [ruleCouponLinkMode, setRuleCouponLinkMode] = useState<'existing' | 'auto_create'>('auto_create');
  const [ruleCouponId, setRuleCouponId] = useState<number>(0);
  const [ruleDiscountPercent, setRuleDiscountPercent] = useState<number>(10);
  const [ruleCouponCode, setRuleCouponCode] = useState<string>('');
  const [ruleCouponMinOrder, setRuleCouponMinOrder] = useState<number>(0);
  const [ruleEmailSubject, setRuleEmailSubject] = useState<string>(
    'خصم {نسبة_الخصم}% خاص لك يا {اسم_العميل} على تشكيلة {القسم}'
  );
  const [ruleEmailBody, setRuleEmailBody] = useState<string>(
    'مرحباً {اسم_العميل}، لأنك من عملائنا المميزين في قسم {القسم} خلال الفترة الماضية، نهديك خصم {نسبة_الخصم}% عبر الكود {كود_الخصم} على طلبك القادم من {اسم_المتجر}.'
  );
  const [savingRule, setSavingRule] = useState(false);
  const [busyRuleId, setBusyRuleId] = useState<number | null>(null);

  // History state
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'with_coupon' | 'smart_rule'>('all');
  const [viewedCampaign, setViewedCampaign] = useState<CustomerEmailCampaign | null>(null);

  const zoneMap = useMemo(() => new Map(deliveryZones.map((z) => [z.id, z.name])), [deliveryZones]);
  const activeCoupons = useMemo(() => coupons.filter((c) => c.active), [coupons]);

  const subscribedCount = useMemo(
    () => customerAccounts.filter((c) => c.emailSubscribed).length,
    [customerAccounts]
  );
  const activeRulesCount = useMemo(
    () => emailSmartRules.filter((r) => r.active).length,
    [emailSmartRules]
  );

  // Directory filtering
  const filteredCustomers = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return customerAccounts.filter((c) => {
      if (dirZoneId > 0 && c.shippingZoneId !== dirZoneId) return false;
      if (dirTier !== 'الكل' && c.loyaltyTier !== dirTier) return false;
      if (dirSegment === 'subscribed' && !c.emailSubscribed) return false;
      if (dirSegment === 'vip' && c.loyaltyTier !== 'ذهبي' && c.loyaltyTier !== 'فضي') return false;
      if (dirSegment === 'wishlist' && c.wishlistCount === 0) return false;
      if (dirSegment === 'no_orders' && c.ordersCount > 0) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.shippingAddress.toLowerCase().includes(q)
      );
    });
  }, [customerAccounts, dirSearch, dirSegment, dirZoneId, dirTier]);

  const toggleSelectCustomer = (id: number) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredCustomers.map((c) => c.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedCustomerIds.includes(id));
    if (allSelected) {
      setSelectedCustomerIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedCustomerIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const openBuilderForSelectedCustomers = () => {
    if (selectedCustomerIds.length === 0) {
      onNotify('اختر عميلاً واحداً على الأقل أولاً', 'error');
      return;
    }
    setAudienceMode('manual');
    setSubTab('builder');
  };

  const handleExportCsv = () => {
    if (filteredCustomers.length === 0) {
      onNotify('لا يوجد عملاء في التصفية الحالية للتصدير', 'error');
      return;
    }
    const headers = [
      'الاسم الكامل',
      'البريد الإلكتروني',
      'الهاتف',
      'المنطقة',
      'العنوان',
      'نقاط الولاء',
      'المستوى',
      'الطلبات',
      'إجمالي الإنفاق',
      'الاشتراك البريدي',
    ];
    const rows = filteredCustomers.map((c) => [
      c.fullName,
      c.email,
      c.phone || '',
      (c.shippingZoneId && zoneMap.get(c.shippingZoneId)) || '',
      c.shippingAddress || '',
      String(c.loyaltyPoints),
      c.loyaltyTier,
      String(c.ordersCount),
      c.totalSpent.toFixed(2),
      c.emailSubscribed ? 'مشترك' : 'غير مشترك',
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customers_segment_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(`تم تصدير ${filteredCustomers.length} عميل إلى ملف CSV`, 'success');
  };

  // Live preview effect for Campaign Builder
  useEffect(() => {
    if (subTab !== 'builder') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const token = await getToken();
        const res = await apiRequest<CampaignPreviewState>(
          '/api/admin/customers/email-campaign/preview',
          {
            method: 'POST',
            token,
            body: {
              customerIds: audienceMode === 'manual' ? selectedCustomerIds : undefined,
              segment: audienceMode === 'segment' ? segment : undefined,
              zoneId: zoneId > 0 ? zoneId : null,
              tier,
              purchasedCategory,
              lookbackDays,
              productSelectionMode: productMode,
              productCategoryFilter,
              minDiscountPercent,
              manualProductIds: productMode === 'manual_pick' ? manualProductIds : [],
              couponId: selectedCouponId > 0 ? selectedCouponId : null,
              includeUnsubscribed: audienceMode === 'manual' ? includeUnsubscribed : false,
            },
          }
        );
        if (!cancelled) setLivePreview(res);
      } catch {
        // Keep previous preview on transient error
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    subTab,
    audienceMode,
    selectedCustomerIds,
    segment,
    zoneId,
    tier,
    purchasedCategory,
    lookbackDays,
    productMode,
    productCategoryFilter,
    minDiscountPercent,
    manualProductIds,
    selectedCouponId,
    includeUnsubscribed,
    getToken,
  ]);

  const filteredCatalogProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCategoryFilter !== 'الكل' && p.category !== productCategoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.subType.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCategoryFilter]);

  const toggleManualProduct = (id: number, target: 'builder' | 'rule') => {
    const setter = target === 'builder' ? setManualProductIds : setRuleManualProductIds;
    setter((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 6) {
        onNotify('يمكن اختيار حتى 6 منتجات كحد أقصى في الإيميل الواحد', 'error');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleLaunchCampaign = async () => {
    if (audienceMode === 'manual' && selectedCustomerIds.length === 0) {
      onNotify('يرجى تحديد عميل واحد على الأقل من دليل العملاء أو اختيار شريحة تلقائية', 'error');
      return;
    }
    if (productMode === 'manual_pick' && manualProductIds.length === 0) {
      onNotify('يرجى اختيار منتج واحد على الأقل عند تفعيل الاختيار اليدوي للمنتجات', 'error');
      return;
    }
    setSendingCampaign(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{ sentCount: number }>('/api/admin/customers/email-campaign', {
        method: 'POST',
        token,
        body: {
          customerIds: audienceMode === 'manual' ? selectedCustomerIds : undefined,
          campaignName: campaignName.trim() || 'حملة مقترحات مخصصة',
          subject: subject.trim() || undefined,
          bodyNote: bodyNote.trim() || undefined,
          segment: audienceMode === 'segment' ? segment : undefined,
          zoneId: zoneId > 0 ? zoneId : null,
          tier,
          purchasedCategory,
          lookbackDays,
          productSelectionMode: productMode,
          productCategoryFilter,
          minDiscountPercent,
          manualProductIds: productMode === 'manual_pick' ? manualProductIds : [],
          couponId: selectedCouponId > 0 ? selectedCouponId : null,
          includeUnsubscribed: audienceMode === 'manual' ? includeUnsubscribed : false,
        },
      });
      onDataChanged();
      onNotify(`تم إرسال الحملة المخصصة بنجاح إلى ${res.sentCount} عميل`, 'success');
      setSubTab('history');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إرسال حملة الإيميل', 'error');
    } finally {
      setSendingCampaign(false);
    }
  };

  const handleSendSingleCustomer = async (customer: AdminCustomerSummary) => {
    setSendingCampaign(true);
    try {
      const token = await getToken();
      await apiRequest<{ sentCount: number }>('/api/admin/customers/email-campaign', {
        method: 'POST',
        token,
        body: {
          customerId: customer.id,
          campaignName: 'مقترحات فردية للعميل',
          subject: singleModalSubject.trim() || undefined,
          bodyNote: singleModalNote.trim() || undefined,
          couponId: singleModalCouponId > 0 ? singleModalCouponId : null,
          includeUnsubscribed: true,
        },
      });
      setPreviewCustomer(null);
      setSingleModalSubject('');
      setSingleModalNote('');
      setSingleModalCouponId(0);
      onDataChanged();
      onNotify(`تم إرسال إيميل المنتجات المقترحة إلى ${customer.fullName} بنجاح`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إرسال الإيميل للعميل', 'error');
    } finally {
      setSendingCampaign(false);
    }
  };

  const buildPlainEmailText = (cust: AdminCustomerSummary) => {
    const attachedCoupon = singleModalCouponId
      ? coupons.find((c) => c.id === singleModalCouponId)
      : null;
    const lines = [
      `مرحباً ${cust.fullName}،`,
      `نشكرك على زيارتك لمتجر ${settings.storeName}!`,
      `رصيدك الحالي من نقاط الولاء: ${cust.loyaltyPoints} نقطة (المستوى: ${cust.loyaltyTier}).`,
      ...(attachedCoupon
        ? [
            `كود الخصم المخصص لك: ${attachedCoupon.code} (${
              attachedCoupon.type === 'percent'
                ? `خصم ${attachedCoupon.value}%`
                : `خصم ${attachedCoupon.value} ${settings.currency}`
            })`,
          ]
        : []),
      '',
      'اخترنا لك خصيصاً هذه المنتجات:',
      ...cust.recommendedProducts.map(
        (p, i) => `${i + 1}. ${p.name} — ${p.price.toFixed(2)} ${settings.currency} (${p.reason})`
      ),
      '',
      `تسوق الآن واستفد من نقاطك في ${settings.storeName}!`,
    ];
    return lines.join('\n');
  };

  const handleCopyPreviewEmail = async (cust: AdminCustomerSummary) => {
    try {
      await navigator.clipboard.writeText(buildPlainEmailText(cust));
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
      onNotify('تم نسخ نص الإيميل المخصص', 'success');
    } catch {
      onNotify('تعذر النسخ التلقائي', 'error');
    }
  };

  const insertToken = (tokenStr: string, target: 'builder_subject' | 'builder_body' | 'rule_subject' | 'rule_body') => {
    if (target === 'builder_subject') setSubject((v) => `${v ? `${v} ` : ''}${tokenStr}`);
    if (target === 'builder_body') setBodyNote((v) => `${v ? `${v} ` : ''}${tokenStr}`);
    if (target === 'rule_subject') setRuleEmailSubject((v) => `${v ? `${v} ` : ''}${tokenStr}`);
    if (target === 'rule_body') setRuleEmailBody((v) => `${v ? `${v} ` : ''}${tokenStr}`);
  };

  // Smart Rules handlers
  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleName('');
    setRuleTrigger('purchased_category');
    setRuleTargetCategory('نسائي');
    setRuleLookbackDays(30);
    setRuleTargetZoneId(0);
    setRuleTargetTier('الكل');
    setRuleProductMode('category_collection');
    setRuleProductCategory('نسائي');
    setRuleMinDiscount(10);
    setRuleManualProductIds([]);
    setRuleCouponLinkMode('auto_create');
    setRuleCouponId(0);
    setRuleDiscountPercent(10);
    setRuleCouponCode('');
    setRuleCouponMinOrder(0);
    setRuleEmailSubject('خصم {نسبة_الخصم}% خاص لك يا {اسم_العميل} على تشكيلة {القسم}');
    setRuleEmailBody(
      'مرحباً {اسم_العميل}، لأنك من عملائنا المميزين في قسم {القسم} خلال الفترة الماضية، نهديك خصم {نسبة_الخصم}% عبر الكود {كود_الخصم} على طلبك القادم من {اسم_المتجر}.'
    );
  };

  const applyRulePreset = (presetKey: 'purchased_10' | 'wishlist_15' | 'browse_10' | 'dormant_20') => {
    setEditingRuleId(null);
    if (presetKey === 'purchased_10') {
      setRuleName('خصم 10% لمشتري قسم النسائي خلال الشهر الماضي');
      setRuleTrigger('purchased_category');
      setRuleTargetCategory('نسائي');
      setRuleLookbackDays(30);
      setRuleProductMode('category_collection');
      setRuleProductCategory('نسائي');
      setRuleCouponLinkMode('auto_create');
      setRuleDiscountPercent(10);
      setRuleCouponCode('WOMEN10');
      setRuleEmailSubject('هدية {اسم_العميل}: خصم 10% على أحدث تشكيلة {القسم}');
      setRuleEmailBody(
        'مرحباً {اسم_العميل}، شكراً لتسوقك من قسم {القسم} مؤخراً! استخدم الكود {كود_الخصم} للحصول على خصم {نسبة_الخصم}% على طلبك التالي في {اسم_المتجر}.'
      );
    } else if (presetKey === 'wishlist_15') {
      setRuleName('استعادة أصحاب المفضلة بخصم 15%');
      setRuleTrigger('abandoned_wishlist');
      setRuleTargetCategory('الكل');
      setRuleLookbackDays(14);
      setRuleProductMode('smart_personalized');
      setRuleProductCategory('الكل');
      setRuleCouponLinkMode('auto_create');
      setRuleDiscountPercent(15);
      setRuleCouponCode('WISH15');
      setRuleEmailSubject('القطع التي أحببتها بانتظارك يا {اسم_العميل} مع خصم 15%');
      setRuleEmailBody(
        'مرحباً {اسم_العميل}، المنتجات الموجودة في مفضلتك ما زالت متوفرة! أدخل كود الخصم {كود_الخصم} واحصل على خصم {نسبة_الخصم}% فوراً.'
      );
    } else if (presetKey === 'browse_10') {
      setRuleName('تشجيع المتصفحين بدون شراء بخصم 10%');
      setRuleTrigger('high_engagement_browse');
      setRuleTargetCategory('أحذية');
      setRuleLookbackDays(21);
      setRuleProductMode('discounted_only');
      setRuleProductCategory('أحذية');
      setRuleMinDiscount(10);
      setRuleCouponLinkMode('auto_create');
      setRuleDiscountPercent(10);
      setRuleCouponCode('LOOK10');
      setRuleEmailSubject('عروض {القسم} التي تصفحتها + كود خصم إضافي 10%');
      setRuleEmailBody(
        'مرحباً {اسم_العميل}، لاحظنا اهتمامك بتشكيلة {القسم}. أضفنا لك كود خصم إضافي {كود_الخصم} بقيمة {نسبة_الخصم}% صالح الآن.'
      );
    } else {
      setRuleName('استرجاع عملاء VIP الغائبين بخصم 20%');
      setRuleTrigger('dormant_vip');
      setRuleTargetCategory('الكل');
      setRuleLookbackDays(45);
      setRuleTargetTier('ذهبي');
      setRuleProductMode('smart_personalized');
      setRuleProductCategory('الكل');
      setRuleCouponLinkMode('auto_create');
      setRuleDiscountPercent(20);
      setRuleCouponCode('VIPBACK20');
      setRuleEmailSubject('اشتقنا لك يا {اسم_العميل}! إليك خصم VIP بقيمة 20%');
      setRuleEmailBody(
        'عميلنا المميز {اسم_العميل} (رصيدك {نقاط_الولاء} نقطة)، نهديك كود {كود_الخصم} لخصم {نسبة_الخصم}% على مختاراتنا الجديدة.'
      );
    }
  };

  const startEditRule = (rule: EmailSmartRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleTrigger(rule.triggerType as SmartRuleTriggerType);
    setRuleTargetCategory(rule.targetCategory);
    setRuleLookbackDays(rule.lookbackDays);
    setRuleTargetZoneId(rule.targetZoneId ?? 0);
    setRuleTargetTier(rule.targetTier || 'الكل');
    setRuleProductMode(rule.productSelectionMode as ProductSelectionMode);
    setRuleProductCategory(rule.productCategoryFilter || 'الكل');
    setRuleMinDiscount(rule.minDiscountPercent || 0);
    setRuleManualProductIds(rule.manualProductIds || []);
    if (rule.couponId) {
      setRuleCouponLinkMode('existing');
      setRuleCouponId(rule.couponId);
    } else {
      setRuleCouponLinkMode('auto_create');
      setRuleCouponId(0);
    }
    setRuleDiscountPercent(rule.discountPercent || 10);
    setRuleCouponCode(rule.couponCode || '');
    setRuleEmailSubject(rule.emailSubject || '');
    setRuleEmailBody(rule.emailBody || '');
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) {
      onNotify('يرجى إدخال اسم واضح للقاعدة الذكية', 'error');
      return;
    }
    if (ruleCouponLinkMode === 'existing' && ruleCouponId <= 0) {
      onNotify('يرجى اختيار كوبون من القائمة أو اختيار التوليد التلقائي للكوبون', 'error');
      return;
    }

    setSavingRule(true);
    try {
      const token = await getToken();
      const payload = {
        name: ruleName.trim(),
        active: true,
        triggerType: ruleTrigger,
        targetCategory: ruleTargetCategory,
        lookbackDays: Number(ruleLookbackDays) || 30,
        targetZoneId: ruleTargetZoneId > 0 ? ruleTargetZoneId : null,
        targetTier: ruleTargetTier,
        productSelectionMode: ruleProductMode,
        productCategoryFilter: ruleProductCategory,
        minDiscountPercent: Number(ruleMinDiscount) || 0,
        manualProductIds: ruleProductMode === 'manual_pick' ? ruleManualProductIds : [],
        couponId: ruleCouponLinkMode === 'existing' ? ruleCouponId : null,
        couponCode: ruleCouponLinkMode === 'auto_create' ? ruleCouponCode.trim().toUpperCase() : undefined,
        autoCreateCoupon: ruleCouponLinkMode === 'auto_create',
        discountPercent: Number(ruleDiscountPercent) || 10,
        couponMinOrder: Number(ruleCouponMinOrder) || 0,
        emailSubject: ruleEmailSubject.trim(),
        emailBody: ruleEmailBody.trim(),
      };

      if (editingRuleId) {
        await apiRequest(`/api/admin/customers/smart-rules/${editingRuleId}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        onNotify('تم تحديث القاعدة الذكية بنجاح', 'success');
      } else {
        await apiRequest('/api/admin/customers/smart-rules', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('تم إنشاء القاعدة الذكية وربطها بنظام الكوبونات بنجاح', 'success');
      }
      resetRuleForm();
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ القاعدة الذكية', 'error');
    } finally {
      setSavingRule(false);
    }
  };

  const handleToggleRuleActive = async (rule: EmailSmartRule) => {
    setBusyRuleId(rule.id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/customers/smart-rules/${rule.id}`, {
        method: 'PATCH',
        token,
        body: { active: !rule.active },
      });
      onDataChanged();
      onNotify(rule.active ? 'تم إيقاف القاعدة الذكية مؤقتاً' : 'تم تفعيل القاعدة الذكية', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحديث حالة القاعدة', 'error');
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleRunRuleNow = async (rule: EmailSmartRule) => {
    setBusyRuleId(rule.id);
    try {
      const token = await getToken();
      const res = await apiRequest<{ sentCount: number }>(
        `/api/admin/customers/smart-rules/${rule.id}/run`,
        {
          method: 'POST',
          token,
        }
      );
      onDataChanged();
      onNotify(
        `تم تشغيل القاعدة "${rule.name}" وإرسال ${res.sentCount} إيميل بالكوبون ${rule.couponCode || 'المرفق'}`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تنفيذ القاعدة الذكية', 'error');
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleDeleteRule = async (id: number) => {
    setBusyRuleId(id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/customers/smart-rules/${id}`, {
        method: 'DELETE',
        token,
      });
      onDataChanged();
      onNotify('تم حذف القاعدة الذكية', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف القاعدة', 'error');
    } finally {
      setBusyRuleId(null);
    }
  };

  // Campaign History filtering
  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return emailCampaigns.filter((camp) => {
      if (historyFilter === 'with_coupon' && !camp.couponCode) return false;
      if (historyFilter === 'smart_rule' && !camp.ruleId) return false;
      if (!q) return true;
      return (
        camp.customerName.toLowerCase().includes(q) ||
        camp.customerEmail.toLowerCase().includes(q) ||
        camp.subject.toLowerCase().includes(q) ||
        (camp.campaignName || '').toLowerCase().includes(q) ||
        (camp.couponCode || '').toLowerCase().includes(q)
      );
    });
  }, [emailCampaigns, historySearch, historyFilter]);

  const selectedCouponObj = useMemo(
    () => coupons.find((c) => c.id === selectedCouponId) || null,
    [coupons, selectedCouponId]
  );

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إجمالي العملاء المسجلين</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {customerAccounts.length}
            </p>
          </div>
          <Users className="w-6 h-6 text-slate-700" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">المشتركون في الإيميلات</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              {subscribedCount}
            </p>
          </div>
          <Mail className="w-6 h-6 text-emerald-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">القواعد الذكية النشطة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-rose-700 mt-1">
              {activeRulesCount} / {emailSmartRules.length}
            </p>
          </div>
          <Wand2 className="w-6 h-6 text-rose-700" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">إيميلات المقترحات المرسلة</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {emailCampaigns.length}
            </p>
          </div>
          <Send className="w-6 h-6 text-amber-600" />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('directory')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'directory'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-rose-700" />
          دليل العملاء ({customerAccounts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('builder')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'builder'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4 text-rose-700" />
          استوديو حملات المقترحات
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rules')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'rules'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wand2 className="w-4 h-4 text-rose-700" />
          القواعد الذكية ({emailSmartRules.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'history'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Mail className="w-4 h-4 text-slate-700" />
          سجل الحملات المرسلة ({emailCampaigns.length})
        </button>
      </div>

      {/* TAB 1: Customer Directory */}
      {subTab === 'directory' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  دليل حسابات العملاء والشرائح ({filteredCustomers.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تصفية حسب الموقع الجغرافي، شريحة الشراء، مستوى الولاء، أو تحديد عملاء لإرسال حملة مخصصة
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedCustomerIds.length > 0 && (
                  <button
                    type="button"
                    onClick={openBuilderForSelectedCustomers}
                    className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    إرسال حملة للمحددين ({selectedCustomerIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-slate-900 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  تصدير CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="بحث بالاسم أو الإيميل أو الهاتف..."
                  className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <select
                value={dirSegment}
                onChange={(e) =>
                  setDirSegment(
                    e.target.value as 'all' | 'subscribed' | 'vip' | 'wishlist' | 'no_orders'
                  )
                }
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                <option value="all">كل الشرائح</option>
                <option value="subscribed">المشتركون بالإيميل فقط</option>
                <option value="vip">عملاء VIP (ذهبي / فضي)</option>
                <option value="wishlist">لديهم منتجات بالمفضلة</option>
                <option value="no_orders">مسجلون بدون طلبات</option>
              </select>
              <select
                value={dirZoneId}
                onChange={(e) => setDirZoneId(Number(e.target.value))}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                <option value={0}>كل المناطق / مواقع التوصيل</option>
                {deliveryZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
              <select
                value={dirTier}
                onChange={(e) => setDirTier(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
              >
                {LOYALTY_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t === 'الكل' ? 'كل مستويات الولاء' : `المستوى: ${t}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="تحديد الكل"
                      checked={
                        filteredCustomers.length > 0 &&
                        filteredCustomers.every((c) => selectedCustomerIds.includes(c.id))
                      }
                      onChange={toggleSelectAllFiltered}
                      className="rounded border-slate-300 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4 font-semibold">العميل والبريد</th>
                  <th className="py-3 px-4 font-semibold">الهاتف والموقع</th>
                  <th className="py-3 px-4 font-semibold">التفاعل والزيارات</th>
                  <th className="py-3 px-4 font-semibold">المشتريات والمفضلة</th>
                  <th className="py-3 px-4 font-semibold">الولاء</th>
                  <th className="py-3 px-4 font-semibold">الإيميل</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراء سريع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      لا يوجد عملاء مطابقون لمعايير البحث والتصفية الحالية.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => {
                    const zoneName = cust.shippingZoneId ? zoneMap.get(cust.shippingZoneId) : null;
                    const isChecked = selectedCustomerIds.includes(cust.id);
                    return (
                      <tr key={cust.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`تحديد ${cust.fullName}`}
                            checked={isChecked}
                            onChange={() => toggleSelectCustomer(cust.id)}
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{cust.fullName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{cust.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono text-slate-700">{cust.phone || '—'}</p>
                          <p className="text-[11px] text-slate-500 max-w-[190px] truncate">
                            {zoneName ? `${zoneName} · ` : ''}
                            {cust.shippingAddress || 'لم يحدد العنوان'}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-rose-700" />
                            {formatVisitDuration(cust.totalVisitSeconds)}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {cust.visitCount} زيارة
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono tabular-nums font-bold text-slate-900">
                            {cust.ordersCount} طلب · {cust.totalSpent.toFixed(2)} {settings.currency}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            مفضلة: {cust.wishlistCount}
                            {cust.purchasedCategories && cust.purchasedCategories.length > 0
                              ? ` · أقسام: ${cust.purchasedCategories.slice(0, 2).join('، ')}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono tabular-nums font-extrabold text-rose-700">
                            {cust.loyaltyPoints} نقطة
                          </p>
                          <p className="text-[11px] text-slate-500">{cust.loyaltyTier}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold ${
                              cust.emailSubscribed ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {cust.emailSubscribed ? 'مشترك' : 'غير مشترك'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewCustomer(cust);
                              setSingleModalCouponId(0);
                              setSingleModalSubject('');
                              setSingleModalNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            معاينة وإرسال
                          </button>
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

      {/* TAB 2: Smart Email Campaign Builder */}
      {subTab === 'builder' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Configuration Column */}
          <div className="xl:col-span-7 space-y-5">
            {/* Step 1: Audience & Location */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    1. استهداف الشريحة والموقع الجغرافي
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    حدد شريحة العملاء المستهدفة أو عملاء محددين حسب المنطقة والمشتريات السابقة
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setAudienceMode('segment')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                      audienceMode === 'segment'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    حسب الشريحة
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudienceMode('manual')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                      audienceMode === 'manual'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    عملاء محددون ({selectedCustomerIds.length})
                  </button>
                </div>
              </div>

              {audienceMode === 'manual' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">
                      العملاء المحددون يدوياً: {selectedCustomerIds.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSubTab('directory')}
                        className="text-rose-700 font-bold hover:underline cursor-pointer"
                      >
                        اختيار من دليل العملاء
                      </button>
                      {selectedCustomerIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerIds([])}
                          className="text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          مسح التحديد
                        </button>
                      )}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeUnsubscribed}
                      onChange={(e) => setIncludeUnsubscribed(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    تضمين العملاء غير المشتركين عند الإرسال اليدوي المحدد
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      شريحة العملاء
                    </label>
                    <select
                      value={segment}
                      onChange={(e) => setSegment(e.target.value as CustomerSegmentFilter)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {Object.entries(SEGMENT_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      منطقة التوصيل / الموقع
                    </label>
                    <select
                      value={zoneId}
                      onChange={(e) => setZoneId(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      <option value={0}>جميع مناطق التوصيل</option>
                      {deliveryZones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      مستوى الولاء
                    </label>
                    <select
                      value={tier}
                      onChange={(e) => setTier(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {LOYALTY_TIERS.map((t) => (
                        <option key={t} value={t}>
                          {t === 'الكل' ? 'جميع المستويات' : t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        اشترى من قسم
                      </label>
                      <select
                        value={purchasedCategory}
                        onChange={(e) => setPurchasedCategory(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      >
                        {PRODUCT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        خلال (أيام)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={lookbackDays}
                        onChange={(e) => setLookbackDays(Number(e.target.value) || 30)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Product Selection Strategy */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  2. اختيار المنتجات المقترحة للإرسال
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  اختر بين التوصية الذكية، كولكشن قسم محدد، المنتجات ذات الخصومات، أو التحديد اليدوي
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.entries(PRODUCT_MODE_LABELS) as Array<[ProductSelectionMode, string]>).map(
                  ([modeKey, modeLabel]) => (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => setProductMode(modeKey)}
                      className={`p-3 rounded-xl border text-right text-xs font-bold transition cursor-pointer ${
                        productMode === modeKey
                          ? 'border-rose-700 bg-rose-50/70 text-rose-900'
                          : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {modeLabel}
                    </button>
                  )
                )}
              </div>

              {productMode !== 'manual_pick' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      تصفية حسب الكولكشن / القسم
                    </label>
                    <select
                      value={productCategoryFilter}
                      onChange={(e) => setProductCategoryFilter(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'الكل' ? 'كل الأقسام' : `كولكشن ${cat}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(productMode === 'discounted_only' || productMode === 'smart_personalized') && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        الحد الأدنى لنسبة الخصم (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={minDiscountPercent}
                        onChange={(e) => setMinDiscountPercent(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                      />
                    </div>
                  )}
                </div>
              )}

              {productMode === 'manual_pick' && (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="ابحث عن منتج بالاسم أو الكود لإدراجه..."
                        className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <select
                      value={productCategoryFilter}
                      onChange={(e) => setProductCategoryFilter(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 border border-slate-200 rounded-xl p-2 bg-slate-50">
                    {filteredCatalogProducts.slice(0, 30).map((p) => {
                      const picked = manualProductIds.includes(p.id);
                      const effPrice = getEffectivePrice(p);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleManualProduct(p.id, 'builder')}
                          className={`p-2 rounded-lg border text-right flex items-center gap-2.5 transition cursor-pointer ${
                            picked
                              ? 'border-rose-700 bg-rose-50'
                              : 'border-slate-200 bg-white hover:border-slate-400'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-slate-100 shrink-0">
                            <ProductImage src={p.imageUrl} alt={p.name} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500">
                              {effPrice.toFixed(2)} {settings.currency}
                              {p.badge === 'عرض' && p.discountPercent > 0
                                ? ` · خصم ${p.discountPercent}%`
                                : ''}
                            </p>
                          </div>
                          {picked && <CheckCircle2 className="w-4 h-4 text-rose-700 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Coupon & Message Content */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  3. ربط كوبون الخصم وتخصيص نص الرسالة
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم الحملة الداخلي
                  </label>
                  <input
                    type="text"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="مثال: حملة تخفيضات نهاية الأسبوع"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    إرفاق كوبون خصم تلقائياً
                  </label>
                  <select
                    value={selectedCouponId}
                    onChange={(e) => setSelectedCouponId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value={0}>بدون كوبون مرفق</option>
                    {activeCoupons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} —{' '}
                        {c.type === 'percent' ? `خصم ${c.value}%` : `خصم ${c.value} ${settings.currency}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-700">عنوان الإيميل</label>
                  <div className="flex flex-wrap gap-1">
                    {['{اسم_العميل}', '{كود_الخصم}', '{القسم}'].map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok, 'builder_subject')}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:border-slate-400 text-[10px] font-mono text-slate-700 cursor-pointer"
                      >
                        + {tok}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="يُنشأ تلقائياً باسم العميل والكوبون إن تُرك فارغاً"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-700">نص الرسالة المخصص</label>
                  <div className="flex flex-wrap gap-1">
                    {['{اسم_العميل}', '{كود_الخصم}', '{نسبة_الخصم}', '{نقاط_الولاء}'].map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok, 'builder_body')}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:border-slate-400 text-[10px] font-mono text-slate-700 cursor-pointer"
                      >
                        + {tok}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={bodyNote}
                  onChange={(e) => setBodyNote(e.target.value)}
                  placeholder="اكتب رسالة ترحيبية مخصصة... عند إرفاق كوبون سيتم إدراج الكود تلقائياً."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Live Preview Column */}
          <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden sticky top-6">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold">المعاينة الحية للحملة</h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {loadingPreview
                    ? 'جارٍ تحديث الحسابات...'
                    : livePreview?.targetingSummary || 'تحديث مباشر للجمهور والمنتجات'}
                </p>
              </div>
              <div className="text-left">
                <span className="text-[11px] text-slate-300 block">المستلمون المطابقون</span>
                <strong className="font-mono tabular-nums text-xl font-extrabold text-amber-300">
                  {livePreview?.matchedCount ?? 0}
                </strong>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {selectedCouponObj && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-emerald-700" />
                    كوبون مرفق تلقائياً:
                  </span>
                  <span className="font-mono font-extrabold text-emerald-800">
                    {selectedCouponObj.code} (
                    {selectedCouponObj.type === 'percent'
                      ? `${selectedCouponObj.value}%`
                      : `${selectedCouponObj.value} ${settings.currency}`}
                    )
                  </span>
                </div>
              )}

              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  عينة العملاء المستهدفين ({livePreview?.sampleCustomers.length || 0} من{' '}
                  {livePreview?.matchedCount || 0})
                </p>
                {livePreview && livePreview.sampleCustomers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                    {livePreview.sampleCustomers.slice(0, 6).map((sc, i) => (
                      <span key={sc.id}>
                        <strong className="text-slate-900">{sc.fullName}</strong> ({sc.loyaltyTier})
                        {i < Math.min(5, livePreview.sampleCustomers.length - 1) ? ' · ' : ''}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">
                    لا يوجد عملاء مطابقون لهذه الفلاتر حالياً — جرّب توسيع الشريحة أو الموقع.
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-700 mb-2">
                  المنتجات التي ستظهر في الإيميل
                </p>
                <div className="space-y-2">
                  {(livePreview?.sampleProducts || []).map((rp) => (
                    <div
                      key={rp.id}
                      className="p-2.5 rounded-xl border border-slate-200 flex items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                        <ProductImage src={rp.imageUrl} alt={rp.name} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-rose-700 font-bold truncate">{rp.reason}</p>
                        <p className="text-xs font-bold text-slate-900 truncate">{rp.name}</p>
                        <p className="font-mono tabular-nums text-xs font-extrabold text-slate-800">
                          {rp.price.toFixed(2)} {settings.currency}
                        </p>
                      </div>
                    </div>
                  ))}
                  {(!livePreview || livePreview.sampleProducts.length === 0) && (
                    <p className="text-xs text-slate-400">لم تُحدد منتجات مطابقة بعد.</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={sendingCampaign || !livePreview || livePreview.matchedCount === 0}
                onClick={handleLaunchCampaign}
                className="w-full py-3 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {sendingCampaign
                  ? 'جارٍ إرسال الحملة...'
                  : `إطلاق وإرسال الحملة للمطابقين (${livePreview?.matchedCount ?? 0})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Smart Rules Engine */}
      {subTab === 'rules' && (
        <div className="space-y-6">
          {/* Quick Presets */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-rose-700" />
                  قوالب القواعد الذكية الجاهزة (بنقرة واحدة)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  اختر قالباً جاهزاً لتعبئة الشروط وربطه تلقائياً بنظام الكوبونات أو أنشئ قاعدتك الخاصة
                </p>
              </div>
              {editingRuleId && (
                <button
                  type="button"
                  onClick={resetRuleForm}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  إلغاء التعديل والبدء بقاعدة جديدة
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => applyRulePreset('purchased_10')}
                className="p-3 rounded-xl border border-slate-200 hover:border-rose-600 bg-slate-50/70 text-right transition cursor-pointer"
              >
                <p className="text-xs font-extrabold text-slate-900">خصم 10% لمشتري قسم</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  لكل عميل اشترى من قسم معين خلال الشهر الماضي
                </p>
              </button>
              <button
                type="button"
                onClick={() => applyRulePreset('wishlist_15')}
                className="p-3 rounded-xl border border-slate-200 hover:border-rose-600 bg-slate-50/70 text-right transition cursor-pointer"
              >
                <p className="text-xs font-extrabold text-slate-900">استعادة المفضلة 15%</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  لمن أضاف منتجات للمفضلة ولم يكمل الشراء
                </p>
              </button>
              <button
                type="button"
                onClick={() => applyRulePreset('browse_10')}
                className="p-3 rounded-xl border border-slate-200 hover:border-rose-600 bg-slate-50/70 text-right transition cursor-pointer"
              >
                <p className="text-xs font-extrabold text-slate-900">تحفيز المتصفحين 10%</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  لمن تصفح قسماً باهتمام مع إرسال عروض مخفضة
                </p>
              </button>
              <button
                type="button"
                onClick={() => applyRulePreset('dormant_20')}
                className="p-3 rounded-xl border border-slate-200 hover:border-rose-600 bg-slate-50/70 text-right transition cursor-pointer"
              >
                <p className="text-xs font-extrabold text-slate-900">استرجاع VIP بخصم 20%</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  لعملاء المستوى الذهبي الغائبين منذ 45 يوماً
                </p>
              </button>
            </div>
          </div>

          {/* Rule Form */}
          <form
            onSubmit={handleSaveRule}
            className="bg-white p-5 rounded-xl border border-slate-200 space-y-5"
          >
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingRuleId ? 'تعديل القاعدة الذكية' : 'إنشاء قاعدة ذكية جديدة'}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم القاعدة</label>
                <input
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="مثال: خصم 10% لكل عميل اشترى من قسم النسائي الشهر الماضي"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">شرط التفعيل</label>
                <select
                  value={ruleTrigger}
                  onChange={(e) => setRuleTrigger(e.target.value as SmartRuleTriggerType)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {(Object.entries(TRIGGER_LABELS) as Array<[SmartRuleTriggerType, string]>).map(
                    ([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الفترة الزمنية (بالأيام)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={ruleLookbackDays}
                  onChange={(e) => setRuleLookbackDays(Number(e.target.value) || 30)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  القسم المستهدف بالشرط
                </label>
                <select
                  value={ruleTargetCategory}
                  onChange={(e) => setRuleTargetCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الموقع الجغرافي (اختياري)
                </label>
                <select
                  value={ruleTargetZoneId}
                  onChange={(e) => setRuleTargetZoneId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  <option value={0}>كل المناطق</option>
                  {deliveryZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  مستوى الولاء
                </label>
                <select
                  value={ruleTargetTier}
                  onChange={(e) => setRuleTargetTier(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {LOYALTY_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  المنتجات المرسلة بالإيميل
                </label>
                <select
                  value={ruleProductMode}
                  onChange={(e) => setRuleProductMode(e.target.value as ProductSelectionMode)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {(Object.entries(PRODUCT_MODE_LABELS) as Array<[ProductSelectionMode, string]>).map(
                    ([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {ruleProductMode !== 'manual_pick' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    كولكشن المنتجات داخل الإيميل
                  </label>
                  <select
                    value={ruleProductCategory}
                    onChange={(e) => setRuleProductCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                {ruleProductMode === 'discounted_only' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      حد الخصم الأدنى للمنتجات (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={ruleMinDiscount}
                      onChange={(e) => setRuleMinDiscount(Number(e.target.value) || 10)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  اختر المنتجات المحددة لإرسالها مع القاعدة ({ruleManualProductIds.length}/6)
                </p>
                <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-3 gap-2 border border-slate-200 rounded-xl p-2 bg-slate-50">
                  {products.slice(0, 24).map((p) => {
                    const picked = ruleManualProductIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleManualProduct(p.id, 'rule')}
                        className={`p-2 rounded-lg border text-right flex items-center gap-2 cursor-pointer ${
                          picked ? 'border-rose-700 bg-rose-50' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="w-8 h-8 rounded overflow-hidden bg-slate-100 shrink-0">
                          <ProductImage src={p.imageUrl} alt={p.name} />
                        </div>
                        <span className="text-[11px] font-bold text-slate-900 truncate flex-1">
                          {p.name}
                        </span>
                        {picked && <CheckCircle2 className="w-3.5 h-3.5 text-rose-700 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Coupon Integration Section */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-rose-700" />
                  الربط التلقائي بنظام الكوبونات لإدراج الكود في الإيميل
                </span>
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setRuleCouponLinkMode('auto_create')}
                    className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      ruleCouponLinkMode === 'auto_create'
                        ? 'bg-rose-700 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    توليد كوبون تلقائياً في النظام
                  </button>
                  <button
                    type="button"
                    onClick={() => setRuleCouponLinkMode('existing')}
                    className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      ruleCouponLinkMode === 'existing'
                        ? 'bg-rose-700 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    اختيار كوبون حالي
                  </button>
                </div>
              </div>

              {ruleCouponLinkMode === 'auto_create' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      نسبة الخصم (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={95}
                      value={ruleDiscountPercent}
                      onChange={(e) => setRuleDiscountPercent(Number(e.target.value) || 10)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      رمز الكوبون (اختياري)
                    </label>
                    <input
                      type="text"
                      value={ruleCouponCode}
                      onChange={(e) => setRuleCouponCode(e.target.value.toUpperCase())}
                      placeholder="يُنشأ تلقائياً مثل SMART10-421"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      أدنى قيمة طلب ({settings.currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={ruleCouponMinOrder}
                      onChange={(e) => setRuleCouponMinOrder(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اختر الكوبون من نظام الكوبونات الحالي
                  </label>
                  <select
                    value={ruleCouponId}
                    onChange={(e) => setRuleCouponId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value={0}>-- اختر كوبون خصم --</option>
                    {coupons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} ·{' '}
                        {c.type === 'percent' ? `${c.value}%` : `${c.value} ${settings.currency}`}{' '}
                        {c.active ? '(مفعل)' : '(متوقف)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Email Template */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">عنوان الإيميل التلقائي</label>
                  <div className="flex gap-1">
                    {['{اسم_العميل}', '{كود_الخصم}', '{نسبة_الخصم}'].map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok, 'rule_subject')}
                        className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] font-mono text-slate-600 cursor-pointer"
                      >
                        +{tok}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={ruleEmailSubject}
                  onChange={(e) => setRuleEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">محتوى الرسالة التلقائي</label>
                  <div className="flex gap-1">
                    {['{كود_الخصم}', '{القسم}', '{اسم_المتجر}'].map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken(tok, 'rule_body')}
                        className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] font-mono text-slate-600 cursor-pointer"
                      >
                        +{tok}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={ruleEmailBody}
                  onChange={(e) => setRuleEmailBody(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRule}
                className="px-5 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {savingRule
                  ? 'جارٍ الحفظ...'
                  : editingRuleId
                    ? 'حفظ تعديلات القاعدة'
                    : 'حفظ القاعدة الذكية'}
              </button>
            </div>
          </form>

          {/* Saved Smart Rules List */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">
                القواعد الذكية المسجلة ({emailSmartRules.length})
              </h3>
            </div>

            {emailSmartRules.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                لم يتم إنشاء أي قواعد ذكية بعد. اختر أحد القوالب بالأعلى أو أنشئ قاعدتك الأولى الآن.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {emailSmartRules.map((rule) => {
                  const zoneName = rule.targetZoneId ? zoneMap.get(rule.targetZoneId) : null;
                  return (
                    <div
                      key={rule.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">{rule.name}</span>
                          <span
                            className={`text-[11px] font-bold ${
                              rule.active ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {rule.active ? '· نشطة' : '· متوقفة'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            {TRIGGER_LABELS[rule.triggerType as SmartRuleTriggerType] ||
                              rule.triggerType}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>القسم: {rule.targetCategory}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">آخر {rule.lookbackDays} يوم</span>
                          {zoneName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {zoneName}
                              </span>
                            </>
                          )}
                          {rule.couponCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-bold text-emerald-700">
                                كود {rule.couponCode} ({rule.discountPercent}%)
                              </span>
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          العملاء المطابقون حالياً: {rule.matchingCustomersCount ?? 0} · إجمالي
                          المرسل: {rule.totalSentCount}
                          {rule.lastRunAt ? ` · آخر تشغيل: ${formatDateAr(rule.lastRunAt)}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyRuleId === rule.id || !rule.active}
                          onClick={() => handleRunRuleNow(rule)}
                          className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          تشغيل وإرسال الآن ({rule.matchingCustomersCount ?? 0})
                        </button>
                        <button
                          type="button"
                          disabled={busyRuleId === rule.id}
                          onClick={() => handleToggleRuleActive(rule)}
                          className="px-3 py-2 rounded-lg border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          {rule.active ? 'إيقاف' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditRule(rule)}
                          title="تعديل"
                          className="p-2 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyRuleId === rule.id}
                          onClick={() => handleDeleteRule(rule.id)}
                          title="حذف"
                          className="p-2 rounded-lg border border-slate-200 hover:border-rose-600 text-slate-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Sent Campaigns History */}
      {subTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-bold text-slate-900 text-sm">
              سجل حملات وإيميلات المقترحات المرسلة ({filteredHistory.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="بحث باسم العميل أو الكود..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('all')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    historyFilter === 'all' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  الكل
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('with_coupon')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    historyFilter === 'with_coupon'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  مرفقة بكوبون
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('smart_rule')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    historyFilter === 'smart_rule'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  من قاعدة ذكية
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-semibold">المستلم</th>
                  <th className="py-3 px-4 font-semibold">الحملة والعنوان</th>
                  <th className="py-3 px-4 font-semibold">الكوبون المدمج</th>
                  <th className="py-3 px-4 font-semibold">المنتجات المقترحة</th>
                  <th className="py-3 px-4 font-semibold">التاريخ</th>
                  <th className="py-3 px-4 font-semibold text-center">المعاينة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      لا توجد حملات مرسلة مطابقة للبحث.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((camp) => (
                    <tr key={camp.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{camp.customerName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{camp.customerEmail}</p>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-bold text-slate-900 truncate">{camp.subject}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {camp.campaignName || 'حملة مقترحات'} · {camp.targetingSummary || ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        {camp.couponCode ? (
                          <span className="font-mono font-bold text-emerald-700">
                            {camp.couponCode}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[11px] text-slate-700 truncate max-w-[220px]">
                          {camp.recommendedProducts.map((rp) => rp.name).join(' · ')}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-500">
                        {formatDateAr(camp.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setViewedCampaign(camp)}
                          className="px-3 py-1 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          عرض الرسالة
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Single Customer Email Preview Modal */}
      {previewCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold">
                  إرسال مقترحات مخصصة — {previewCustomer.fullName}
                </h4>
                <p className="text-[11px] text-slate-300 font-mono">
                  إلى: {previewCustomer.email} · {previewCustomer.loyaltyPoints} نقطة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCustomer(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    إرفاق كوبون خصم (اختياري)
                  </label>
                  <select
                    value={singleModalCouponId}
                    onChange={(e) => setSingleModalCouponId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                  >
                    <option value={0}>بدون كوبون</option>
                    {activeCoupons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} ({c.type === 'percent' ? `${c.value}%` : `${c.value} ${settings.currency}`})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    عنوان مخصص (اختياري)
                  </label>
                  <input
                    type="text"
                    value={singleModalSubject}
                    onChange={(e) => setSingleModalSubject(e.target.value)}
                    placeholder="يُنشأ تلقائياً باسم العميل"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ملاحظة إضافية في الإيميل
                </label>
                <input
                  type="text"
                  value={singleModalNote}
                  onChange={(e) => setSingleModalNote(e.target.value)}
                  placeholder="مثال: شحن مجاني على هذه المختارات اليوم"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {previewCustomer.recommendedProducts.map((rp) => (
                  <div
                    key={rp.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center gap-3"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                      <ProductImage src={rp.imageUrl} alt={rp.name} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-rose-700 truncate">{rp.reason}</p>
                      <p className="text-xs font-bold text-slate-900 truncate">{rp.name}</p>
                      <p className="font-mono tabular-nums text-xs font-extrabold text-slate-800">
                        {rp.price.toFixed(2)} {settings.currency}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleCopyPreviewEmail(previewCustomer)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-slate-900 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedEmail ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    تم النسخ
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    نسخ نص الإيميل
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={sendingCampaign}
                onClick={() => handleSendSingleCustomer(previewCustomer)}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingCampaign ? 'جارٍ الإرسال...' : 'إرسال الإيميل الآن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sent Campaign Detail Modal */}
      {viewedCampaign && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold truncate">{viewedCampaign.subject}</h4>
                <p className="text-[11px] text-slate-300 font-mono truncate">
                  {viewedCampaign.customerName} · {viewedCampaign.customerEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewedCampaign(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {viewedCampaign.couponCode && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-900 flex items-center justify-between">
                  <span>كود الخصم المدرج بالإيميل:</span>
                  <span className="font-mono text-sm">{viewedCampaign.couponCode}</span>
                </div>
              )}
              {viewedCampaign.bodyNote && (
                <p className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                  {viewedCampaign.bodyNote}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {viewedCampaign.recommendedProducts.map((rp) => (
                  <div
                    key={rp.id}
                    className="p-2.5 rounded-xl border border-slate-200 flex items-center gap-2.5"
                  >
                    <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                      <ProductImage src={rp.imageUrl} alt={rp.name} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{rp.name}</p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-600">
                        {rp.price.toFixed(2)} {settings.currency}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
